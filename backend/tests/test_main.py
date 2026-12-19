from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

from api import main


def expect_equal(actual: object, expected: object, label: str) -> None:
    """Fail with pytest without relying on optimized-away assert statements."""
    if actual != expected:
        pytest.fail(f"{label}: expected {expected!r}, got {actual!r}")


def expect_contains(member: object, container: object, label: str) -> None:
    """Fail with pytest when a required value is not present."""
    if member not in container:
        pytest.fail(f"{label}: expected {member!r} to be present in {container!r}")


@pytest.mark.asyncio
async def test_health_returns_ok() -> None:
    """
    run_id: a467711e701f4e4582ce66d6cb2bf158
    task_id: TASK-001
    acceptance_criterion: AC-001
    Verifies the FastAPI preview process exposes status ok.
    """
    transport = ASGITransport(app=main.app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/health")

    assert response.status_code == 200  # nosec B101
    assert response.json() == {"status": "ok"}  # nosec B101


@pytest.mark.asyncio
async def test_production_static_entry_asset_and_missing_asset(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """
    run_id: a467711e701f4e4582ce66d6cb2bf158
    task_id: TASK-001
    acceptance_criterion: AC-001
    Verifies built entry and assets are served while unknown assets return 404.
    """
    dist_dir = tmp_path / "dist"
    assets_dir = dist_dir / "assets"
    assets_dir.mkdir(parents=True)
    index_file = dist_dir / "index.html"
    asset_file = assets_dir / "app.css"
    index_file.write_text("<!doctype html><div id=\"root\"></div>", encoding="utf-8")
    asset_file.write_text("body { color: black; }", encoding="utf-8")

    monkeypatch.setattr(main, "_DIST_DIR", dist_dir)
    monkeypatch.setattr(main, "_ASSETS_DIR", assets_dir)
    monkeypatch.setattr(main, "_INDEX_FILE", index_file)

    transport = ASGITransport(app=main.app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        entry_response = await client.get("/")
        asset_response = await client.get("/assets/app.css")
        missing_response = await client.get("/assets/missing.css")

    assert entry_response.status_code == 200  # nosec B101
    assert (  # nosec B101
        "text/html" in entry_response.headers["content-type"]
    )
    assert asset_response.status_code == 200  # nosec B101
    assert (  # nosec B101
        "text/css" in asset_response.headers["content-type"]
    )
    assert missing_response.status_code == 404  # nosec B101
