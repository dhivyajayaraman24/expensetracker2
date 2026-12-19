"""Seed a disposable preview login account for first boot."""

from __future__ import annotations

import os
import sqlite3
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from api.passwords import hash_password

SQLITE_DB_PATH = Path(__file__).resolve().parents[1] / "preview_access.sqlite3"
PREVIEW_TABLE = "preview_account"
PRODUCTION_ENVIRONMENTS = {"prod", "production"}
SQLITE_CREATE_TABLE = """
CREATE TABLE IF NOT EXISTS preview_account (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)
"""
POSTGRESQL_CREATE_TABLE = """
CREATE TABLE IF NOT EXISTS preview_account (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)
"""


class SeedConfigurationError(Exception):
    """Raised when preview access seeding is not configured safely."""


class PreviewAccessStoreError(Exception):
    """Raised when preview account persistence fails."""


class PreviewAccessEnvironment(BaseSettings):
    """Environment-backed settings for disposable preview access."""

    model_config = SettingsConfigDict(extra="ignore")

    seed_initial_login: bool = Field(
        default=False,
        validation_alias="SEED_INITIAL_LOGIN",
    )
    database_url: str | None = Field(
        default=None,
        validation_alias="DATABASE_URL",
    )
    seed_admin_email: str | None = Field(
        default=None,
        validation_alias="SEED_ADMIN_EMAIL",
    )
    seed_admin_password: str | None = Field(
        default=None,
        validation_alias="SEED_ADMIN_PASSWORD",
    )
    seed_admin_role: str | None = Field(
        default=None,
        validation_alias="SEED_ADMIN_ROLE",
    )
    seed_admin_force_reset: bool = Field(
        default=False,
        validation_alias="SEED_ADMIN_FORCE_RESET",
    )
    preview_access_enabled: bool = Field(
        default=False,
        validation_alias="PREVIEW_ACCESS_ENABLED",
    )
    show_login_credentials: bool = Field(
        default=False,
        validation_alias="SHOW_LOGIN_CREDENTIALS",
    )
    environment: str = Field(
        default="development",
        validation_alias=AliasChoices(
            "APP_ENV",
            "ENVIRONMENT",
            "FASTAPI_ENV",
            "NODE_ENV",
        ),
    )


@dataclass(frozen=True)
class SeedSettings:
    """Environment-backed settings for preview account seeding."""

    enabled: bool
    database_url: str | None
    email: str | None
    password: str | None
    role: str | None
    force_reset: bool
    environment: str


@dataclass(frozen=True)
class SeedResult:
    """Result summary for a seed operation."""

    created: bool
    updated: bool
    email: str


def normalize_email(email: str) -> str:
    """Normalize email for case-insensitive preview identity matching."""
    return email.strip().lower()


def is_production_environment(environment: str | None = None) -> bool:
    """Return whether an environment name represents production."""
    if environment is not None:
        return environment.strip().lower() in PRODUCTION_ENVIRONMENTS

    for name in ("APP_ENV", "ENVIRONMENT", "FASTAPI_ENV", "NODE_ENV"):
        value = os.getenv(name)
        if value and value.strip().lower() in PRODUCTION_ENVIRONMENTS:
            return True
    return False


def _empty_to_none(value: str | None) -> str | None:
    if value is None or not value.strip():
        return None
    return value


def load_preview_environment() -> PreviewAccessEnvironment:
    """Load all preview seed/access settings with Pydantic Settings."""
    return PreviewAccessEnvironment()


def load_seed_settings() -> SeedSettings:
    """Load preview seed settings from the backend process environment."""
    environment = load_preview_environment()
    return SeedSettings(
        enabled=environment.seed_initial_login,
        database_url=_empty_to_none(environment.database_url),
        email=_empty_to_none(environment.seed_admin_email),
        password=_empty_to_none(environment.seed_admin_password),
        role=_empty_to_none(environment.seed_admin_role),
        force_reset=environment.seed_admin_force_reset,
        environment=environment.environment,
    )


def validate_seed_settings(settings: SeedSettings) -> tuple[str, str, str]:
    """Validate enabled seed settings and return normalized values."""
    if not settings.enabled:
        raise SeedConfigurationError("Preview account seeding is disabled.")

    if is_production_environment(settings.environment):
        raise SeedConfigurationError(
            "Refusing to seed preview access in a production environment.",
        )

    missing = [
        name
        for name, value in (
            ("SEED_ADMIN_EMAIL", settings.email),
            ("SEED_ADMIN_PASSWORD", settings.password),
            ("SEED_ADMIN_ROLE", settings.role),
        )
        if not value or not value.strip()
    ]
    if missing:
        raise SeedConfigurationError(
            "Missing required preview seed setting(s): "
            + ", ".join(missing)
            + ".",
        )

    email_setting = settings.email
    password_setting = settings.password
    role_setting = settings.role
    if (
        email_setting is None
        or password_setting is None
        or role_setting is None
    ):
        raise SeedConfigurationError(
            "Missing required preview seed setting(s).",
        )

    email = normalize_email(email_setting)
    if "@" not in email or email.startswith("@") or email.endswith("@"):
        raise SeedConfigurationError("SEED_ADMIN_EMAIL must be a valid email.")

    return email, password_setting, role_setting.strip()


def _postgresql_selected(database_url: str | None) -> bool:
    return bool(database_url)


def _connect_sqlite() -> sqlite3.Connection:
    try:
        SQLITE_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(SQLITE_DB_PATH)
        connection.row_factory = sqlite3.Row
        return connection
    except sqlite3.Error as exc:
        raise PreviewAccessStoreError(
            "Unable to open local SQLite preview database. "
            "Check backend directory write permissions.",
        ) from exc


def _connect_postgresql(database_url: str) -> Any:
    try:
        import psycopg
    except ImportError as exc:
        raise PreviewAccessStoreError(
            "DATABASE_URL selected PostgreSQL, but psycopg is unavailable. "
            "Install backend requirements and retry.",
        ) from exc

    try:
        return psycopg.connect(database_url)
    except Exception as exc:
        raise PreviewAccessStoreError(
            "Unable to connect to PostgreSQL from DATABASE_URL. "
            "Check the database URL, network access, and credentials.",
        ) from exc


def _ensure_sqlite_schema(connection: sqlite3.Connection) -> None:
    connection.execute(SQLITE_CREATE_TABLE)


def _ensure_postgresql_schema(connection: Any) -> None:
    with connection.cursor() as cursor:
        cursor.execute(POSTGRESQL_CREATE_TABLE)


def _seed_sqlite(settings: SeedSettings) -> SeedResult:
    email, password, role = validate_seed_settings(settings)
    password_hash = hash_password(password)

    try:
        with _connect_sqlite() as connection:
            _ensure_sqlite_schema(connection)
            row = connection.execute(
                "SELECT id FROM preview_account WHERE email = ?",
                (email,),
            ).fetchone()
            if row is None:
                connection.execute(
                    """
                    INSERT INTO preview_account
                    (email, password_hash, role)
                    VALUES (?, ?, ?)
                    """,
                    (email, password_hash, role),
                )
                return SeedResult(created=True, updated=False, email=email)

            if settings.force_reset:
                connection.execute(
                    """
                    UPDATE preview_account
                    SET password_hash = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE email = ?
                    """,
                    (password_hash, email),
                )
                return SeedResult(created=False, updated=True, email=email)

            return SeedResult(created=False, updated=False, email=email)
    except sqlite3.Error as exc:
        raise PreviewAccessStoreError(
            "Unable to seed local SQLite preview database. "
            "Check backend directory write permissions.",
        ) from exc


def _seed_postgresql(settings: SeedSettings) -> SeedResult:
    email, password, role = validate_seed_settings(settings)
    database_url = settings.database_url
    if database_url is None:
        raise SeedConfigurationError(
            "DATABASE_URL is required for PostgreSQL preview seeding.",
        )
    password_hash = hash_password(password)

    try:
        with _connect_postgresql(database_url) as connection:
            _ensure_postgresql_schema(connection)
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT id FROM preview_account WHERE email = %s",
                    (email,),
                )
                row = cursor.fetchone()
                if row is None:
                    cursor.execute(
                        """
                        INSERT INTO preview_account
                        (email, password_hash, role)
                        VALUES (%s, %s, %s)
                        """,
                        (email, password_hash, role),
                    )
                    return SeedResult(
                        created=True,
                        updated=False,
                        email=email,
                    )

                if settings.force_reset:
                    cursor.execute(
                        """
                        UPDATE preview_account
                        SET password_hash = %s, updated_at = now()
                        WHERE email = %s
                        """,
                        (password_hash, email),
                    )
                    return SeedResult(
                        created=False,
                        updated=True,
                        email=email,
                    )

                return SeedResult(created=False, updated=False, email=email)
    except PreviewAccessStoreError:
        raise
    except Exception as exc:
        raise PreviewAccessStoreError(
            "Unable to seed PostgreSQL preview database. "
            "Check table permissions and DATABASE_URL credentials.",
        ) from exc


def seed_preview_account(settings: SeedSettings | None = None) -> SeedResult:
    """Seed the configured preview account if enabled."""
    active_settings = settings or load_seed_settings()
    if not active_settings.enabled:
        raise SeedConfigurationError("Preview account seeding is disabled.")

    if _postgresql_selected(active_settings.database_url):
        return _seed_postgresql(active_settings)
    return _seed_sqlite(active_settings)


def run_seed(settings: SeedSettings | None = None) -> int:
    """Run seeding and print a sanitized operational result."""
    active_settings = settings or load_seed_settings()
    if not active_settings.enabled:
        print("Preview account seeding disabled; no changes made.")
        return 0

    try:
        result = seed_preview_account(active_settings)
    except SeedConfigurationError as exc:
        print(
            f"Preview account seed configuration error: {exc}",
            file=sys.stderr,
        )
        return 2
    except PreviewAccessStoreError as exc:
        print(f"Preview account seed database error: {exc}", file=sys.stderr)
        return 1

    if result.created:
        action = "created"
    elif result.updated:
        action = "updated"
    else:
        action = "kept"
    print(f"Preview account {action} for {result.email}.")
    return 0


def main() -> None:
    """CLI entry point for python -m api.seed_demo_access."""
    raise SystemExit(run_seed())


if __name__ == "__main__":
    main()
