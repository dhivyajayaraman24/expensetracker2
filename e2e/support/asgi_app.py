"""E2E ASGI wrapper that keeps preview SQLite state under e2e/.tmp."""

from __future__ import annotations

import os
import sys
from pathlib import Path

E2E_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = E2E_ROOT.parent
BACKEND_ROOT = REPO_ROOT / "backend"

sys.path.insert(0, str(BACKEND_ROOT))

from api import seed_demo_access  # noqa: E402

sqlite_path = Path(os.getenv("E2E_SQLITE_DB_PATH", ".tmp/preview.sqlite3"))
if not sqlite_path.is_absolute():
    sqlite_path = E2E_ROOT / sqlite_path

seed_demo_access.SQLITE_DB_PATH = sqlite_path
sqlite_path.parent.mkdir(parents=True, exist_ok=True)

if os.getenv("SEED_INITIAL_LOGIN", "").strip().lower() in {"1", "true", "yes", "on"}:
    seed_demo_access.seed_preview_account()

from api.main import app  # noqa: E402
