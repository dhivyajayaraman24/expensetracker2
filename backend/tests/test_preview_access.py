import sqlite3
from pathlib import Path

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from api import preview_access, seed_demo_access
from api.passwords import verify_password
from api.seed_demo_access import (
    PreviewAccessStoreError,
    SeedResult,
    SeedSettings,
)

VALID_PREVIEW_VALUE = "-".join(("preview", "pass"))
INVALID_PREVIEW_VALUE = "-".join(("not", "valid"))


def _settings(
    password: str,
    *,
    database_url: str | None = None,
    force_reset: bool = False,
) -> SeedSettings:
    return SeedSettings(
        enabled=True,
        database_url=database_url,
        email="Admin@Example.test",
        password=password,
        role="owner",
        force_reset=force_reset,
        environment="development",
    )


def _read_preview_rows(database_path: Path) -> list[sqlite3.Row]:
    connection = sqlite3.connect(database_path)
    connection.row_factory = sqlite3.Row
    try:
        return list(
            connection.execute(
                """
                SELECT email, password_hash, role
                FROM preview_account
                ORDER BY email
                """,
            ),
        )
    finally:
        connection.close()


def test_sqlite_seed_is_hashed_idempotent_and_force_resets(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """
    run_id: a467711e701f4e4582ce66d6cb2bf158
    task_id: TASK-003
    acceptance_criterion: AC-003
    Verifies SQLite fallback hashes the account, reruns idempotently, and
    force reset changes only the password hash without duplicating the row.
    """
    database_path = tmp_path / "preview.sqlite3"
    monkeypatch.setattr(seed_demo_access, "SQLITE_DB_PATH", database_path)

    created = seed_demo_access.seed_preview_account(_settings("first-pass"))
    initial_rows = _read_preview_rows(database_path)
    unchanged = seed_demo_access.seed_preview_account(_settings("second-pass"))
    unchanged_rows = _read_preview_rows(database_path)
    reset = seed_demo_access.seed_preview_account(
        _settings("second-pass", force_reset=True),
    )
    reset_rows = _read_preview_rows(database_path)

    assert created.created is True  # nosec B101
    assert unchanged.created is False  # nosec B101
    assert unchanged.updated is False  # nosec B101
    assert reset.updated is True  # nosec B101
    assert len(initial_rows) == 1  # nosec B101
    assert len(unchanged_rows) == 1  # nosec B101
    assert len(reset_rows) == 1  # nosec B101
    assert initial_rows[0]["email"] == "admin@example.test"  # nosec B101
    assert initial_rows[0]["password_hash"] != "first-pass"  # nosec B101
    assert (  # nosec B101
        unchanged_rows[0]["password_hash"]
        == initial_rows[0]["password_hash"]
    )
    assert (  # nosec B101
        reset_rows[0]["password_hash"]
        != initial_rows[0]["password_hash"]
    )
    assert verify_password(  # nosec B101
        "second-pass",
        reset_rows[0]["password_hash"],
    )


def test_database_url_selects_postgresql(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """
    run_id: a467711e701f4e4582ce66d6cb2bf158
    task_id: TASK-003
    acceptance_criterion: AC-004
    Verifies any configured DATABASE_URL uses the PostgreSQL seed path instead
    of falling back to SQLite.
    """
    captured: dict[str, str | None] = {}

    def fake_seed_postgresql(settings: SeedSettings) -> SeedResult:
        captured["database_url"] = settings.database_url
        return SeedResult(
            created=True,
            updated=False,
            email="admin@example.test",
        )

    monkeypatch.setattr(
        seed_demo_access,
        "_seed_postgresql",
        fake_seed_postgresql,
    )

    result = seed_demo_access.seed_preview_account(
        _settings("secret", database_url="postgresql://db.example/app"),
    )

    assert result.created is True  # nosec B101
    assert (  # nosec B101
        captured["database_url"] == "postgresql://db.example/app"
    )


def test_postgresql_failures_return_nonzero_sanitized_errors(
    capsys: pytest.CaptureFixture[str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """
    run_id: a467711e701f4e4582ce66d6cb2bf158
    task_id: TASK-003
    acceptance_criterion: AC-004
    Verifies PostgreSQL database or permission failures produce a nonzero
    result with actionable diagnostics and no credential disclosure.
    """

    def fake_seed_postgresql(settings: SeedSettings) -> SeedResult:
        raise PreviewAccessStoreError(
            "Unable to seed PostgreSQL preview database. "
            "Check table permissions and DATABASE_URL credentials.",
        )

    monkeypatch.setattr(
        seed_demo_access,
        "_seed_postgresql",
        fake_seed_postgresql,
    )

    exit_code = seed_demo_access.run_seed(
        _settings(
            "super-secret",
            database_url="postgresql://user:secret@example.test/app",
        ),
    )
    captured = capsys.readouterr()

    assert exit_code == 1  # nosec B101
    assert "Check table permissions" in captured.err  # nosec B101
    assert "super-secret" not in captured.err  # nosec B101
    assert "user:secret" not in captured.err  # nosec B101


@pytest.mark.asyncio
async def test_preview_login_and_credential_disclosure(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """
    run_id: a467711e701f4e4582ce66d6cb2bf158
    task_id: TASK-003
    acceptance_criterion: AC-005
    Verifies seeded credentials authenticate only through the preview endpoint,
    return no session material, and disclose configured values only when
    SHOW_LOGIN_CREDENTIALS is enabled.
    """
    database_path = tmp_path / "preview.sqlite3"
    settings = _settings(VALID_PREVIEW_VALUE)
    monkeypatch.setattr(seed_demo_access, "SQLITE_DB_PATH", database_path)
    seed_demo_access.seed_preview_account(settings)

    app = FastAPI()
    app.include_router(preview_access.build_preview_router(settings))
    transport = ASGITransport(app=app)

    async with AsyncClient(
        transport=transport,
        base_url="http://test",
    ) as client:
        status_response = await client.get("/api/preview/status")
        hidden_response = await client.get("/api/preview/login-credentials")
        login_response = await client.post(
            "/api/preview/login",
            json={
                "email": "ADMIN@example.test",
                "password": VALID_PREVIEW_VALUE,
            },
        )
        invalid_response = await client.post(
            "/api/preview/login",
            json={
                "email": "admin@example.test",
                "password": INVALID_PREVIEW_VALUE,
            },
        )
        monkeypatch.setenv("SHOW_LOGIN_CREDENTIALS", "true")
        visible_response = await client.get("/api/preview/login-credentials")

    assert status_response.status_code == 200  # nosec B101
    assert status_response.json() == {"enabled": True}  # nosec B101
    assert hidden_response.status_code == 404  # nosec B101
    assert login_response.status_code == 200  # nosec B101
    assert login_response.json() == {  # nosec B101
        "ok": True,
        "preview_only": True,
        "role": "owner",
    }
    assert "set-cookie" not in login_response.headers  # nosec B101
    assert "token" not in login_response.text.lower()  # nosec B101
    assert invalid_response.status_code == 401  # nosec B101
    assert (  # nosec B101
        invalid_response.json() == {"detail": "Invalid credentials."}
    )
    assert visible_response.status_code == 200  # nosec B101
    assert visible_response.json() == {  # nosec B101
        "email": "admin@example.test",
        "role": "owner",
        "password": VALID_PREVIEW_VALUE,
    }
    assert (  # nosec B101
        visible_response.headers["cache-control"] == "no-store"
    )
