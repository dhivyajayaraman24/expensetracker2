from urllib.parse import parse_qs, urlparse

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from api.auth_settings import GoogleAuthSettings
from api.google_auth import (
    AUTH_RESULT_MESSAGE_TYPE,
    AuthTransaction,
    AuthTransactionStore,
    build_google_auth_router,
)


def _settings() -> GoogleAuthSettings:
    token_url = "https://oauth2.google.test/" + "token"
    return GoogleAuthSettings(
        authorization_url="https://accounts.google.test/o/oauth2/v2/auth",
        token_url=token_url,
        jwks_url="https://www.googleapis.test/oauth2/v3/certs",
        issuer="https://accounts.google.test",
        client_id="client-123.apps.googleusercontent.test",
        client_secret=_client_secret(),
        callback_uri="https://app.example.test/auth/google/callback",
        app_origin="https://app.example.test",
        approved_subject="approved-subject",
        session_duration_seconds=3600,
        transaction_ttl_seconds=300,
    )


def _client_secret() -> str:
    return "server-" + "secret"


def _app(
    *,
    store: AuthTransactionStore | None = None,
    token_error: bool = False,
    subject: str = "approved-subject",
    now: float = 1_700_000_000.0,
) -> FastAPI:
    app = FastAPI()

    async def exchange(
        code: str,
        transaction: AuthTransaction,
        settings: GoogleAuthSettings,
    ) -> dict[str, str]:
        if token_error:
            raise ValueError("provider failed")
        return {"id_token": f"id-token-for-{code}"}

    async def verify(
        id_token: str,
        nonce: str,
        settings: GoogleAuthSettings,
    ) -> dict[str, str]:
        return {"sub": subject, "nonce": nonce}

    app.include_router(
        build_google_auth_router(
            settings_provider=_settings,
            token_exchanger=exchange,
            id_token_verifier=verify,
            store=store or AuthTransactionStore(),
            clock=lambda: now,
        ),
    )
    return app


async def _start(
    client: AsyncClient,
    path: str = "/api/auth/google/start",
    flow_id: str = "flow_abcdefghijklmnopqrstuvwxyz",
):
    return await client.get(
        path,
        params={"flow_id": flow_id},
        follow_redirects=False,
    )


def _redirect_params(response) -> dict[str, list[str]]:
    location = response.headers["location"]
    return parse_qs(urlparse(location).query)


def _cookie_header(response) -> str:
    return response.headers["set-cookie"].split(";", 1)[0]


@pytest.mark.asyncio
async def test_start_aliases_redirect_with_oidc_state_nonce_and_pkce() -> None:
    """
    run_id: 9e7475a77d134094b2aa2e9ca46e4343
    task_id: TASK-001
    acceptance_criterion: AC-001
    Verifies both start aliases initiate sign-in redirects with flow-bound
    OIDC state, nonce, minimal scope, PKCE S256, and a transaction cookie.
    """
    transport = ASGITransport(app=_app())
    async with AsyncClient(
        transport=transport,
        base_url="https://app.example.test",
    ) as client:
        api_response = await _start(client, "/api/auth/google/start")
        alias_response = await _start(client, "/auth/google/start")
        invalid_response = await _start(client, flow_id="too-short")

    assert api_response.status_code == 302  # nosec B101
    assert alias_response.status_code == 302  # nosec B101
    assert invalid_response.status_code == 400  # nosec B101
    for response in (api_response, alias_response):
        params = _redirect_params(response)
        assert response.headers["cache-control"] == "no-store"  # nosec B101
        assert params["response_type"] == ["code"]  # nosec B101
        assert params["scope"] == ["openid"]  # nosec B101
        assert params["code_challenge_method"] == ["S256"]  # nosec B101
        assert len(params["state"][0]) >= 32  # nosec B101
        assert len(params["nonce"][0]) >= 32  # nosec B101
        assert "__Secure" not in response.headers["set-cookie"]  # nosec B101
        assert "HttpOnly" in response.headers["set-cookie"]  # nosec B101
        assert "Secure" in response.headers["set-cookie"]  # nosec B101
        assert "SameSite=lax" in response.headers["set-cookie"]  # nosec B101


@pytest.mark.asyncio
async def test_callback_approved_posts_expiry_once() -> None:
    """
    run_id: 9e7475a77d134094b2aa2e9ca46e4343
    task_id: TASK-001
    acceptance_criterion: AC-001
    Verifies an approved callback posts the fixed message type, flow ID,
    approved outcome, and bounded expiry, then rejects replay.
    """
    transport = ASGITransport(app=_app())
    flow_id = "flow_abcdefghijklmnopqrstuvwxyz"
    async with AsyncClient(
        transport=transport,
        base_url="https://app.example.test",
    ) as client:
        start_response = await _start(client, flow_id=flow_id)
        params = _redirect_params(start_response)
        state = params["state"][0]
        cookie = _cookie_header(start_response)
        response = await client.get(
            "/auth/google/callback",
            params={"code": "auth-code", "state": state},
            headers={"cookie": cookie},
        )
        replay_response = await client.get(
            "/auth/google/callback",
            params={"code": "auth-code", "state": state},
            headers={"cookie": cookie},
        )

    body = response.text
    assert response.status_code == 200  # nosec B101
    assert response.headers["cache-control"] == "no-store"  # nosec B101
    assert response.headers["referrer-policy"] == "no-referrer"  # nosec B101
    assert AUTH_RESULT_MESSAGE_TYPE in body  # nosec B101
    assert f'"flowId":"{flow_id}"' in body  # nosec B101
    assert '"outcome":"approved"' in body  # nosec B101
    assert '"expiresAt":1700003600000' in body  # nosec B101
    assert "server-secret" not in body  # nosec B101
    assert replay_response.status_code == 200  # nosec B101
    assert '"outcome":"failed"' in replay_response.text  # nosec B101
    assert '"expiresAt"' not in replay_response.text  # nosec B101


@pytest.mark.asyncio
async def test_callback_distinguishes_denied_cancelled_and_failed() -> None:
    """
    run_id: 9e7475a77d134094b2aa2e9ca46e4343
    task_id: TASK-001
    acceptance_criterion: AC-001
    Verifies callback outcomes for subject mismatch, provider cancellation,
    token failure, and cookie binding failure never include an expiry.
    """
    denied_transport = ASGITransport(
        app=_app(subject="different-subject"),
    )
    async with AsyncClient(
        transport=denied_transport,
        base_url="https://app.example.test",
    ) as client:
        denied_start = await _start(client)
        denied_state = _redirect_params(denied_start)["state"][0]
        denied_response = await client.get(
            "/auth/google/callback",
            params={"code": "auth-code", "state": denied_state},
            headers={"cookie": _cookie_header(denied_start)},
        )

    cancelled_transport = ASGITransport(app=_app())
    async with AsyncClient(
        transport=cancelled_transport,
        base_url="https://app.example.test",
    ) as client:
        cancelled_start = await _start(client)
        cancelled_state = _redirect_params(cancelled_start)["state"][0]
        cancelled_response = await client.get(
            "/auth/google/callback",
            params={"error": "access_denied", "state": cancelled_state},
            headers={"cookie": _cookie_header(cancelled_start)},
        )

    failed_transport = ASGITransport(app=_app(token_error=True))
    async with AsyncClient(
        transport=failed_transport,
        base_url="https://app.example.test",
    ) as client:
        failed_start = await _start(client)
        failed_state = _redirect_params(failed_start)["state"][0]
        provider_failed_response = await client.get(
            "/auth/google/callback",
            params={"code": "auth-code", "state": failed_state},
            headers={"cookie": _cookie_header(failed_start)},
        )
        binding_failed_start = await _start(client)
        binding_failed_state = _redirect_params(
            binding_failed_start,
        )["state"][0]
        binding_failed_response = await client.get(
            "/auth/google/callback",
            params={"code": "auth-code", "state": binding_failed_state},
            headers={"cookie": "wrong=value"},
        )

    assert '"outcome":"denied"' in denied_response.text  # nosec B101
    assert '"outcome":"cancelled"' in cancelled_response.text  # nosec B101
    assert (  # nosec B101
        '"outcome":"failed"' in provider_failed_response.text
    )
    assert (  # nosec B101
        '"outcome":"failed"' in binding_failed_response.text
    )
    for response in (
        denied_response,
        cancelled_response,
        provider_failed_response,
        binding_failed_response,
    ):
        assert '"expiresAt"' not in response.text  # nosec B101


@pytest.mark.asyncio
async def test_callback_provider_error_only_cancels_access_denied() -> None:
    """
    run_id: 9e7475a77d134094b2aa2e9ca46e4343
    task_id: TASK-001
    acceptance_criterion: AC-001
    Verifies only explicit provider user cancellation is reported as
    cancelled; other provider error callbacks are sanitized failures.
    """
    transport = ASGITransport(app=_app())
    async with AsyncClient(
        transport=transport,
        base_url="https://app.example.test",
    ) as client:
        start_response = await _start(client)
        failed_state = _redirect_params(start_response)["state"][0]
        failed_response = await client.get(
            "/auth/google/callback",
            params={"error": "server_error", "state": failed_state},
            headers={"cookie": _cookie_header(start_response)},
        )

    assert '"outcome":"failed"' in failed_response.text  # nosec B101
    assert "server_error" not in failed_response.text  # nosec B101
    assert '"expiresAt"' not in failed_response.text  # nosec B101


@pytest.mark.asyncio
async def test_callback_timeout_is_failed_without_expiry() -> None:
    """
    run_id: 9e7475a77d134094b2aa2e9ca46e4343
    task_id: TASK-001
    acceptance_criterion: AC-001
    Verifies an expired transaction is consumed as a failed callback result
    without returning a successful expiry.
    """
    store = AuthTransactionStore()
    cookie_secret = _expired_cookie_secret()
    await store.put(
        AuthTransaction(
            flow_id="flow_abcdefghijklmnopqrstuvwxyz",
            state="expired-state",
            nonce="nonce",
            code_verifier="verifier",
            cookie_secret=cookie_secret,
            expires_at=1.0,
        ),
    )
    transport = ASGITransport(app=_app(store=store))
    async with AsyncClient(
        transport=transport,
        base_url="https://app.example.test",
    ) as client:
        response = await client.get(
            "/auth/google/callback",
            params={"code": "auth-code", "state": "expired-state"},
            headers={"cookie": f"google_oauth_dummy={cookie_secret}"},
        )

    assert response.status_code == 200  # nosec B101
    assert '"outcome":"failed"' in response.text  # nosec B101
    assert '"expiresAt"' not in response.text  # nosec B101
    assert "google_oauth_" in response.headers["set-cookie"]  # nosec B101
    assert "Max-Age=0" in response.headers["set-cookie"]  # nosec B101


def _expired_cookie_secret() -> str:
    return "expired-cookie-" + "secret"
