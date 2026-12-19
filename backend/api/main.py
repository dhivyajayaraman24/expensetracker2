"""ASGI entry point and static delivery for the expense tracker."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from api.preview_access import build_preview_router, preview_routes_enabled


class HealthResponse(BaseModel):
    """Health check response body."""

    status: str


_REPO_ROOT = Path(__file__).resolve().parents[2]
_DIST_DIR = _REPO_ROOT / "frontend" / "dist"
_ASSETS_DIR = _DIST_DIR / "assets"
_INDEX_FILE = _DIST_DIR / "index.html"


def _file_inside_directory(file_path: Path, directory: Path) -> bool:
    try:
        file_path.resolve().relative_to(directory.resolve())
    except ValueError:
        return False
    return True


def _frontend_entry_response() -> FileResponse:
    if not _INDEX_FILE.is_file():
        raise HTTPException(
            status_code=404,
            detail="Frontend build is not available.",
        )
    return FileResponse(_INDEX_FILE, media_type="text/html")


app = FastAPI(title="Expense Tracker")
if preview_routes_enabled():
    app.include_router(build_preview_router())


@app.get(
    "/api/health",
    response_model=HealthResponse,
    summary="Application health",
    tags=["system"],
)
async def health() -> HealthResponse:
    """Return storage-independent application health."""
    return HealthResponse(status="ok")


@app.get("/", include_in_schema=False)
def serve_frontend_entry() -> FileResponse:
    """Serve the built React entry point for one-origin delivery."""
    return _frontend_entry_response()


@app.get("/assets/{asset_path:path}", include_in_schema=False)
def serve_frontend_asset(asset_path: str) -> FileResponse:
    """Serve a built React asset without falling through to the SPA entry."""
    asset_file = _ASSETS_DIR / asset_path
    if (
        not _file_inside_directory(asset_file, _ASSETS_DIR)
        or not asset_file.is_file()
    ):
        raise HTTPException(status_code=404, detail="Asset not found.")

    return FileResponse(asset_file)


@app.get("/{route_path:path}", include_in_schema=False)
def serve_spa_route(route_path: str) -> FileResponse:
    """Serve client routes while preserving API and asset 404 behavior."""
    if route_path.startswith(("api/", "assets/")):
        raise HTTPException(status_code=404, detail="Not found.")
    return _frontend_entry_response()
