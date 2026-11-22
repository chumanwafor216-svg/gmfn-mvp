from __future__ import annotations

import os


def migration_database_url() -> str:
    configured = str(os.getenv("MIGRATION_DATABASE_URL", "") or "").strip()
    if configured:
        return configured
    return str(os.getenv("DATABASE_URL", "") or "").strip()
