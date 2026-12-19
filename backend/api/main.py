"""ASGI entry point and static delivery for the expense tracker."""

import logging
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel

from api.google_auth import build_google_auth_router
from api.preview_access import build_preview_router, preview_routes_enabled


class HealthResponse(BaseModel):
    """Health check response body."""

    status: str


_REPO_ROOT = Path(__file__).resolve().parents[2]
_DIST_DIR = _REPO_ROOT / "frontend" / "dist"
_ASSETS_DIR = _DIST_DIR / "assets"
_INDEX_FILE = _DIST_DIR / "index.html"
_AUTH_LOG_PATHS = {
    "/api/auth/google/start",
    "/auth/google/start",
    "/auth/google/callback",
}
_SENSITIVE_LOG_FIELDS = {
    "client_secret",
    "code",
    "code_verifier",
    "credential",
    "credentials",
    "id_token",
    "state",
    "subject",
    "sub",
    "token",
    "verifier",
}


class AuthQueryRedactionFilter(logging.Filter):
    """Redact Google auth query strings from formatted access log fields."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple):
            record.args = tuple(
                _redact_auth_log_value(value) for value in record.args
            )
        elif isinstance(record.args, dict):
            record.args = {
                key: _redact_auth_log_value(value)
                for key, value in record.args.items()
            }
        return True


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


def _redact_auth_log_value(value: object) -> object:
    if not isinstance(value, str):
        return value

    if " " in value:
        return " ".join(_redact_auth_log_value(part) for part in value.split())

    split_value = urlsplit(value)
    if split_value.path not in _AUTH_LOG_PATHS or not split_value.query:
        return value

    query_items = parse_qsl(split_value.query, keep_blank_values=True)
    redacted_query = urlencode(
        [
            (
                key,
                "[redacted]" if key.lower() in _SENSITIVE_LOG_FIELDS else item,
            )
            for key, item in query_items
        ],
    )
    return urlunsplit(
        (
            split_value.scheme,
            split_value.netloc,
            split_value.path,
            redacted_query,
            split_value.fragment,
        ),
    )


def _install_auth_log_redaction() -> None:
    access_logger = logging.getLogger("uvicorn.access")
    if not any(
        isinstance(active_filter, AuthQueryRedactionFilter)
        for active_filter in access_logger.filters
    ):
        access_logger.addFilter(AuthQueryRedactionFilter())


app = FastAPI(title="Expense Tracker")
_install_auth_log_redaction()
app.include_router(build_google_auth_router())
if preview_routes_enabled():
    app.include_router(build_preview_router())


@app.middleware("http")
async def suppress_auth_query_string(
    request: Request,
    call_next,
):
    """Remove auth query strings from mutable ASGI scope before access logs."""
    response = await call_next(request)
    if request.url.path in _AUTH_LOG_PATHS:
        request.scope["query_string"] = b""
    return response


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
