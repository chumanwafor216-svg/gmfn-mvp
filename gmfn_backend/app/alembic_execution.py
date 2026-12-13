"""Select the database URL used by the controlled Alembic execution path."""

import os


def _truthy(value: object) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def database_url_from_environment() -> str:
    """Return the migration URL without silently substituting the runtime URL.

    Render's pre-deploy command sets ``GSN_MIGRATION_REQUIRED=1``.  That mode
    must have a dedicated migration connection; otherwise deployment fails
    before Alembic can touch the database.  Ordinary local Alembic use keeps
    the existing ``DATABASE_URL`` behaviour.
    """

    migration_url = str(os.getenv("GSN_MIGRATION_DATABASE_URL", "") or "").strip()
    migration_required = _truthy(os.getenv("GSN_MIGRATION_REQUIRED"))

    if migration_required:
        if not migration_url:
            raise RuntimeError(
                "GSN_MIGRATION_DATABASE_URL is required when "
                "GSN_MIGRATION_REQUIRED is enabled"
            )
        return migration_url

    if migration_url:
        raise RuntimeError(
            "GSN_MIGRATION_DATABASE_URL is set without "
            "GSN_MIGRATION_REQUIRED; refusing ambiguous Alembic execution"
        )

    return str(os.getenv("DATABASE_URL", "") or "").strip()
