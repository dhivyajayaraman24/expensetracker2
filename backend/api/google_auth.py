"""Google OpenID Connect popup authentication adapter."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import html
import json
import re
import secrets
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Protocol
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import HTMLResponse, RedirectResponse

from api.auth_settings import GoogleAuthSettings, load_google_auth_settings

AUTH_RESULT_MESSAGE_TYPE = "expense-tracker.google-auth.result"
FLOW_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{22,128}$")
COOKIE_PREFIX = "google_oauth_"
OIDC_SCOPE = "openid"
PKCE_METHOD = "S256"
TOKEN_TIMEOUT_SECONDS = 5.0


class TokenExchanger(Protocol):
    """Exchange an authorization code for token response data."""

    async def __call__(
        self,
        code: str,
        transaction: AuthTransaction,
        settings: GoogleAuthSettings,
    ) -> dict[str, Any]:
        """Return provider token response data."""


class IdTokenVerifier(Protocol):
    """Verify an ID token and return its claims."""

    async def __call__(
        self,
        id_token: str,
        nonce: str,
        settings: GoogleAuthSettings,
    ) -> dict[str, Any]:
        """Return validated ID token claims."""


@dataclass(frozen=True)
class AuthTransaction:
    """Short-lived, single-use Google authorization transaction."""

    flow_id: str
    state: str
    nonce: str
    code_verifier: str
    cookie_secret: str
    expires_at: float


class AuthTransactionStore:
    """Process-local transient transaction store.

    Deploy with one backend process when this store is used. A shared external
    store is required before scaling callbacks across multiple workers.
    """

    def __init__(self) -> None:
        self._transactions: dict[str, AuthTransaction] = {}
        self._lock = asyncio.Lock()

    async def put(self, transaction: AuthTransaction) -> None:
        """Store a transaction until it expires or is consumed."""
        async with self._lock:
            self._prune_expired(time.time())
            self._transactions[transaction.state] = transaction

    async def consume(self, state_value: str) -> AuthTransaction | None:
        """Atomically remove and return an unexpired transaction."""
        transaction = await self.consume_any(state_value)
        if transaction is None or transaction.expires_at <= time.time():
            return None
        return transaction

    async def consume_any(self, state_value: str) -> AuthTransaction | None:
        """Atomically remove and return a transaction, even after timeout."""
        async with self._lock:
            transaction = self._transactions.pop(state_value, None)
        return transaction

    def _prune_expired(self, now: float) -> None:
        expired_states = [
            state_value
            for state_value, transaction in self._transactions.items()
            if transaction.expires_at <= now
        ]
        for state_value in expired_states:
            self._transactions.pop(state_value, None)


async def exchange_code_for_tokens(
    code: str,
    transaction: AuthTransaction,
    settings: GoogleAuthSettings,
) -> dict[str, Any]:
    """Exchange a code for provider tokens over bounded HTTPS."""
    payload = {
        "grant_type": "authorization_code",
        "code": code,
        "client_id": settings.client_id,
        "client_secret": settings.client_secret,
        "redirect_uri": settings.callback_uri,
        "code_verifier": transaction.code_verifier,
    }
    async with httpx.AsyncClient(timeout=TOKEN_TIMEOUT_SECONDS) as client:
        response = await client.post(settings.token_url, data=payload)
    response.raise_for_status()
    token_body = response.json()
    if not isinstance(token_body, dict):
        raise TypeError("Provider token response was not an object.")
    return token_body


async def verify_google_id_token(
    id_token: str,
    nonce: str,
    settings: GoogleAuthSettings,
) -> dict[str, Any]:
    """Verify an ID token signature and security-sensitive claims."""
    header = jwt.get_unverified_header(id_token)
    if header.get("alg") != "RS256":
        raise ValueError("Unsupported ID token algorithm.")

    kid = header.get("kid")
    async with httpx.AsyncClient(timeout=TOKEN_TIMEOUT_SECONDS) as client:
        response = await client.get(settings.jwks_url)
    response.raise_for_status()
    jwks = response.json()
    keys = jwks.get("keys", []) if isinstance(jwks, dict) else []
    key_data = next(
        (
            item
            for item in keys
            if isinstance(item, dict) and item.get("kid") == kid
        ),
        None,
    )
    if key_data is None:
        raise ValueError("ID token signing key was not found.")

    signing_key = jwt.PyJWK(key_data).key
    claims = jwt.decode(
        id_token,
        signing_key,
        algorithms=["RS256"],
        audience=settings.client_id,
        issuer=settings.issuer,
        options={"require": ["exp", "iat", "iss", "aud", "sub"]},
    )
    if claims.get("nonce") != nonce:
        raise ValueError("ID token nonce did not match.")
    return dict(claims)


def build_google_auth_router(
    *,
    settings_provider: Callable[[], GoogleAuthSettings]
    = load_google_auth_settings,
    token_exchanger: TokenExchanger = exchange_code_for_tokens,
    id_token_verifier: IdTokenVerifier = verify_google_id_token,
    store: AuthTransactionStore | None = None,
    clock: Callable[[], float] = time.time,
) -> APIRouter:
    """Build Google OIDC start and callback routes."""
    router = APIRouter(tags=["auth"])
    transaction_store = store or AuthTransactionStore()

    @router.get(
        "/api/auth/google/start",
        include_in_schema=True,
        summary="Start Google sign-in",
    )
    @router.get(
        "/auth/google/start",
        include_in_schema=True,
        summary="Start Google sign-in alias",
    )
    async def start_google_sign_in(flow_id: str) -> RedirectResponse:
        settings = _active_settings(settings_provider)
        if FLOW_ID_PATTERN.fullmatch(flow_id) is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid authentication flow.",
            )

        state_value = _random_url_token()
        nonce = _random_url_token()
        code_verifier = _random_url_token(96)
        transaction = AuthTransaction(
            flow_id=flow_id,
            state=state_value,
            nonce=nonce,
            code_verifier=code_verifier,
            cookie_secret=_random_url_token(),
            expires_at=clock() + settings.transaction_ttl_seconds,
        )
        await transaction_store.put(transaction)

        authorization_url = _authorization_url(settings, transaction)
        response = RedirectResponse(
            authorization_url,
            status_code=status.HTTP_302_FOUND,
        )
        response.set_cookie(
            _cookie_name(state_value),
            transaction.cookie_secret,
            max_age=settings.transaction_ttl_seconds,
            secure=True,
            httponly=True,
            samesite="lax",
            path="/auth/google/callback",
        )
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @router.get(
        "/auth/google/callback",
        include_in_schema=True,
        summary="Complete Google sign-in",
    )
    async def google_callback(request: Request) -> HTMLResponse:
        settings = _active_settings(settings_provider)
        state_value = request.query_params.get("state", "")
        transaction = await transaction_store.consume_any(state_value)
        if transaction is None:
            return _callback_response(settings, "", "failed")

        cookie_name = _cookie_name(state_value)
        if transaction.expires_at <= clock():
            return _callback_response(
                settings,
                transaction.flow_id,
                "failed",
                clear_cookie=cookie_name,
            )

        if request.cookies.get(cookie_name) != transaction.cookie_secret:
            return _callback_response(
                settings,
                transaction.flow_id,
                "failed",
                clear_cookie=cookie_name,
            )

        provider_error = request.query_params.get("error")
        if provider_error is not None:
            outcome = "cancelled" if provider_error == "access_denied" else "failed"
            return _callback_response(
                settings,
                transaction.flow_id,
                outcome,
                clear_cookie=cookie_name,
            )

        code = request.query_params.get("code")
        if not code:
            return _callback_response(
                settings,
                transaction.flow_id,
                "failed",
                clear_cookie=cookie_name,
            )

        try:
            tokens = await token_exchanger(code, transaction, settings)
            id_token = tokens.get("id_token")
            if not isinstance(id_token, str) or not id_token:
                raise ValueError("Provider response omitted ID token.")
            claims = await id_token_verifier(
                id_token,
                transaction.nonce,
                settings,
            )
        except (httpx.HTTPError, jwt.PyJWTError, ValueError, TypeError):
            return _callback_response(
                settings,
                transaction.flow_id,
                "failed",
                clear_cookie=cookie_name,
            )

        if claims.get("sub") != settings.approved_subject:
            return _callback_response(
                settings,
                transaction.flow_id,
                "denied",
                clear_cookie=cookie_name,
            )

        expiry_ms = int(
            (clock() + settings.session_duration_seconds) * 1000,
        )
        return _callback_response(
            settings,
            transaction.flow_id,
            "approved",
            expiry_ms=expiry_ms,
            clear_cookie=cookie_name,
        )

    return router


def _active_settings(
    settings_provider: Callable[[], GoogleAuthSettings],
) -> GoogleAuthSettings:
    try:
        return settings_provider()
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication is unavailable.",
        ) from exc


def _authorization_url(
    settings: GoogleAuthSettings,
    transaction: AuthTransaction,
) -> str:
    query = urlencode(
        {
            "response_type": "code",
            "client_id": settings.client_id,
            "redirect_uri": settings.callback_uri,
            "scope": OIDC_SCOPE,
            "state": transaction.state,
            "nonce": transaction.nonce,
            "code_challenge": _pkce_challenge(transaction.code_verifier),
            "code_challenge_method": PKCE_METHOD,
        },
    )
    separator = "&" if "?" in settings.authorization_url else "?"
    return f"{settings.authorization_url}{separator}{query}"


def _callback_response(
    settings: GoogleAuthSettings,
    flow_id: str,
    outcome: str,
    *,
    expiry_ms: int | None = None,
    clear_cookie: str | None = None,
) -> HTMLResponse:
    message: dict[str, Any] = {
        "type": AUTH_RESULT_MESSAGE_TYPE,
        "flowId": flow_id,
        "outcome": outcome,
    }
    if outcome == "approved" and expiry_ms is not None:
        message["expiresAt"] = expiry_ms

    serialized_message = json.dumps(message, separators=(",", ":"))
    serialized_origin = json.dumps(settings.app_origin)
    body = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="referrer" content="no-referrer">
  <title>Authentication complete</title>
</head>
<body>
  <p>{html.escape(_body_instruction(outcome))}</p>
  <script>
    const message = {serialized_message};
    const targetOrigin = {serialized_origin};
    if (window.opener && !window.opener.closed) {{
      window.opener.postMessage(message, targetOrigin);
      window.close();
    }}
  </script>
</body>
</html>"""
    response = HTMLResponse(body)
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    if clear_cookie is not None:
        response.delete_cookie(
            clear_cookie,
            path="/auth/google/callback",
            secure=True,
            httponly=True,
            samesite="lax",
        )
    return response


def _body_instruction(outcome: str) -> str:
    if outcome == "approved":
        return "Authentication is complete. You may close this window."
    return "Authentication did not complete. You may close this window."


def _cookie_name(state_value: str) -> str:
    digest = hashlib.sha256(state_value.encode("utf-8")).hexdigest()[:24]
    return f"{COOKIE_PREFIX}{digest}"


def _pkce_challenge(code_verifier: str) -> str:
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _random_url_token(byte_count: int = 32) -> str:
    return secrets.token_urlsafe(byte_count)
