"""Preview-only login routes for seeded disposable access."""

from __future__ import annotations

import sqlite3
from typing import Any

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, Field

from api.passwords import verify_password
from api.seed_demo_access import (
    SeedSettings,
    _connect_postgresql,
    _connect_sqlite,
    _ensure_postgresql_schema,
    _ensure_sqlite_schema,
    is_production_environment,
    load_preview_environment,
    load_seed_settings,
    normalize_email,
)


class PreviewStatusResponse(BaseModel):
    """Preview access status response."""

    enabled: bool


class PreviewLoginRequest(BaseModel):
    """Preview login request body."""

    email: str = Field(min_length=3)
    password: str = Field(min_length=1)


class PreviewLoginResponse(BaseModel):
    """Preview login result with no session, cookie, or token."""

    ok: bool
    preview_only: bool = True
    role: str | None = None


class PreviewCredentialsResponse(BaseModel):
    """Configured preview credentials for disposable harness display."""

    email: str
    role: str
    password: str


def preview_routes_enabled(settings: SeedSettings | None = None) -> bool:
    """Return whether preview routes should be mounted."""
    runtime_settings = load_preview_environment()
    environment = (
        settings.environment
        if settings is not None
        else runtime_settings.environment
    )
    if is_production_environment(environment):
        return False
    return runtime_settings.preview_access_enabled


def credentials_disclosure_enabled() -> bool:
    """Return whether configured credentials may be displayed."""
    return load_preview_environment().show_login_credentials


def build_preview_router(
    settings: SeedSettings | None = None,
) -> APIRouter:
    """Build the preview-only access router."""
    router = APIRouter(prefix="/api/preview", tags=["preview"])

    def active_settings() -> SeedSettings:
        return settings or load_seed_settings()

    @router.get(
        "/status",
        response_model=PreviewStatusResponse,
        summary="Preview access status",
    )
    def preview_status(response: Response) -> PreviewStatusResponse:
        response.headers["Cache-Control"] = "no-store"
        return PreviewStatusResponse(enabled=True)

    @router.post(
        "/login",
        response_model=PreviewLoginResponse,
        summary="Preview-only login verification",
    )
    def preview_login(
        login: PreviewLoginRequest,
        response: Response,
    ) -> PreviewLoginResponse:
        response.headers["Cache-Control"] = "no-store"
        account = find_preview_account(active_settings(), login.email)
        if account is None or not verify_password(
            login.password,
            account["password_hash"],
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid credentials.",
            )

        return PreviewLoginResponse(ok=True, role=account["role"])

    @router.get(
        "/login-credentials",
        response_model=PreviewCredentialsResponse,
        summary="Configured preview login credentials",
    )
    def preview_credentials(response: Response) -> PreviewCredentialsResponse:
        response.headers["Cache-Control"] = "no-store"
        current_settings = active_settings()
        if (
            not credentials_disclosure_enabled()
            or not current_settings.email
            or not current_settings.password
            or not current_settings.role
        ):
            raise HTTPException(status_code=404, detail="Not found.")

        return PreviewCredentialsResponse(
            email=normalize_email(current_settings.email),
            role=current_settings.role,
            password=current_settings.password,
        )

    return router


def find_preview_account(
    settings: SeedSettings,
    email: str,
) -> dict[str, Any] | None:
    """Find a seeded preview account by normalized email."""
    normalized_email = normalize_email(email)
    if settings.database_url:
        return _find_postgresql_account(
            settings.database_url,
            normalized_email,
        )
    return _find_sqlite_account(normalized_email)


def _find_sqlite_account(email: str) -> dict[str, Any] | None:
    try:
        with _connect_sqlite() as connection:
            _ensure_sqlite_schema(connection)
            row = connection.execute(
                """
                SELECT email, password_hash, role
                FROM preview_account
                WHERE email = ?
                """,
                (email,),
            ).fetchone()
    except sqlite3.Error as exc:
        raise HTTPException(
            status_code=503,
            detail="Preview access store is unavailable.",
        ) from exc

    if row is None:
        return None
    return {
        "email": row["email"],
        "password_hash": row["password_hash"],
        "role": row["role"],
    }


def _find_postgresql_account(
    database_url: str,
    email: str,
) -> dict[str, Any] | None:
    try:
        with _connect_postgresql(database_url) as connection:
            _ensure_postgresql_schema(connection)
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT email, password_hash, role
                    FROM preview_account
                    WHERE email = %s
                    """,
                    (email,),
                )
                row = cursor.fetchone()
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Preview access store is unavailable.",
        ) from exc

    if row is None:
        return None

    email_value, password_hash, role = row
    return {
        "email": email_value,
        "password_hash": password_hash,
        "role": role,
    }
