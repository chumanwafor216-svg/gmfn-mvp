"""Select and validate the controlled Alembic execution path."""

import os
import re
from collections.abc import Callable
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import make_url


EXPECTED_PARENT_TABLES = (
    "marketplace_products",
    "marketplace_request_responses",
    "marketplace_requests",
    "marketplace_shops",
    "pipeline_credit_accounts",
    "pipeline_credit_service_quotes",
    "pipeline_credit_service_spend_orders",
    "pipeline_credit_acquisition_orders",
    "pipeline_credit_ledger_entries",
    "protected_trade_records",
    "users",
    "community_domains",
)


def _truthy(value: object) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def migration_preflight_enabled() -> bool:
    return _truthy(os.getenv("GSN_MIGRATION_REQUIRED"))


def alembic_config_url(value: str) -> str:
    """Escape percent signs before passing a URL through Alembic ConfigParser."""
    return value.replace("%", "%%")


def _configured(name: str, default: str) -> str:
    return str(os.getenv(name, default) or "").strip()


def _quote_identifier(value: str, label: str) -> str:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", value):
        raise RuntimeError(f"{label} is invalid")
    return '"' + value.replace('"', '""') + '"'


def _configured_application_role() -> str:
    configured_role = str(os.getenv("GSN_APPLICATION_DATABASE_ROLE", "") or "").strip()
    if not configured_role:
        runtime_url = str(os.getenv("DATABASE_URL", "") or "").strip()
        if runtime_url:
            configured_role = str(make_url(runtime_url).username or "").strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", configured_role):
        raise _preflight_failure("the application owner role is invalid or missing")
    return configured_role


def database_url_from_environment() -> str:
    """Return the migration URL without silently substituting the runtime URL.

    Render's pre-deploy command sets GSN_MIGRATION_REQUIRED=1. That mode
    must have a dedicated migration connection; otherwise deployment fails
    before Alembic can touch the database. Ordinary local Alembic use keeps
    the existing DATABASE_URL behaviour.
    """

    migration_url = str(os.getenv("GSN_MIGRATION_DATABASE_URL", "") or "").strip()
    migration_required = migration_preflight_enabled()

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


def _preflight_failure(message: str) -> RuntimeError:
    return RuntimeError(f"GSN migration preflight failed: {message}")


def pending_migration_revisions(
    script_directory: Any,
    *,
    current_revision: str,
    head_revision: str,
) -> frozenset[str]:
    revisions: set[str] = set()
    revision_id = head_revision
    while revision_id != current_revision:
        if revision_id in revisions:
            raise _preflight_failure("the migration path contains a cycle")
        revisions.add(revision_id)
        revision = script_directory.get_revision(revision_id)
        if revision is None:
            raise _preflight_failure("the migration path is incomplete")
        down_revision = revision.down_revision
        if isinstance(down_revision, (tuple, list)):
            if len(down_revision) != 1:
                raise _preflight_failure("the migration path contains a branch")
            revision_id = down_revision[0]
        else:
            revision_id = down_revision
        if revision_id is None:
            raise _preflight_failure(
                "the migration path does not reach the current revision"
            )
    return frozenset(revisions)


def verify_migration_preflight(connection: Any, script_directory: Any) -> dict[str, str]:
    """Verify the selected migration connection before any schema mutation.

    This performs only metadata, privilege, version, and session-role checks.
    It never runs Alembic and never writes application data.
    """

    if getattr(connection.dialect, "name", "") != "postgresql":
        raise _preflight_failure("PostgreSQL is required for the controlled migration path")

    expected_database = _configured("GSN_MIGRATION_EXPECTED_DATABASE", "gmfn")
    expected_role = _configured("GSN_MIGRATION_EXPECTED_ROLE", "gsn_migrator")
    owner_role = _configured("GSN_TAXONOMY_OWNER_ROLE", "gsn_taxonomy_owner")
    expected_current = _configured(
        "GSN_MIGRATION_EXPECTED_CURRENT_REVISION",
        "20261230_social_community_publishing_hardening",
    )
    expected_head = _configured(
        "GSN_MIGRATION_EXPECTED_HEAD",
        "20270101_shop_business_identity",
    )

    identity = connection.execute(
        text(
            """
            SELECT
                current_database() AS database_name,
                current_user AS current_user_name,
                session_user AS session_user_name,
                current_setting('ssl', true) AS ssl_enabled,
                current_setting('server_version_num') AS server_version_num
            """
        )
    ).mappings().one()

    if identity["database_name"] != expected_database:
        raise _preflight_failure("unexpected database identity")
    if identity["current_user_name"] != expected_role:
        raise _preflight_failure("unexpected migration current_user")
    if identity["session_user_name"] != expected_role:
        raise _preflight_failure("unexpected migration session_user")
    if str(identity["ssl_enabled"]).lower() != "on":
        raise _preflight_failure("TLS is not active")
    if not str(identity["server_version_num"]).startswith("18"):
        raise _preflight_failure("PostgreSQL 18 is required")

    privileges = connection.execute(
        text(
            """
            SELECT
                has_database_privilege(current_user, current_database(), 'CONNECT')
                    AS migrator_database_connect,
                has_database_privilege(current_user, current_database(), 'CREATE')
                    AS migrator_database_create,
                has_schema_privilege(current_user, 'public', 'USAGE')
                    AS migrator_schema_usage,
                has_schema_privilege(current_user, 'public', 'CREATE')
                    AS migrator_schema_create,
                has_table_privilege(
                    current_user, 'public.alembic_version', 'SELECT'
                ) AS version_select,
                has_table_privilege(
                    current_user, 'public.alembic_version', 'INSERT'
                ) AS version_insert,
                has_table_privilege(
                    current_user, 'public.alembic_version', 'UPDATE'
                ) AS version_update,
                has_table_privilege(
                    current_user, 'public.alembic_version', 'DELETE'
                ) AS version_delete
            """
        ),
        {"owner_role": owner_role},
    ).mappings().one()

    required_privileges = (
        "migrator_database_connect",
        "migrator_database_create",
        "migrator_schema_usage",
        "migrator_schema_create",
        "version_select",
        "version_insert",
        "version_update",
        "version_delete",
    )
    if not all(bool(privileges[name]) for name in required_privileges):
        raise _preflight_failure("required migration or taxonomy-owner grants are missing")

    if expected_head in {
        "20261214_public_guest_notifications",
        "20261215_public_shop_media_lineage",
        "20261215_repair_commerce_taxonomy_schema",
        "20261215_repair_commerce_taxonomy_runtime_access",
        "20261215_shop_vault_voice_introductions",
        "20261215_product_media_gallery",
        "20261227_public_discovery_retry_protection",
        "20261228_spotlight_moderation",
        "20261228_public_product_video_lineage",
        "20261230_social_community_publishing",
        "20261230_social_community_publishing_hardening",
        "20270101_shop_business_identity",
    }:
        application_role = _configured_application_role()
        if application_role == expected_role:
            raise _preflight_failure(
                "the public guest owner-mediated path requires a distinct application owner"
            )
        owner_row = connection.execute(
            text(
                """
                SELECT pg_get_userbyid(c.relowner) AS table_owner
                FROM pg_class c
                JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public'
                  AND c.relname = 'marketplace_public_discovery_enquiries'
                """
            )
        ).mappings().one_or_none()
        if owner_row is None or owner_row["table_owner"] != application_role:
            raise _preflight_failure(
                "marketplace_public_discovery_enquiries is not owned by the configured "
                "application owner for the owner-mediated migration path"
            )

    for table_name in EXPECTED_PARENT_TABLES:
        has_reference = connection.execute(
            text(
                """
                SELECT has_table_privilege(
                    current_user, :table_name, 'REFERENCES'
                )
                """
            ),
            {"table_name": f"public.{table_name}"},
        ).scalar_one()
        if not has_reference:
            raise _preflight_failure(f"REFERENCES grant is missing for {table_name}")

    set_role_user = None
    try:
        connection.exec_driver_sql(
            f"SET ROLE {_quote_identifier(owner_role, 'taxonomy owner role')}"
        )
        set_role_user = connection.execute(text("SELECT current_user")).scalar_one()
    except Exception as exc:
        raise _preflight_failure("taxonomy-owner SET ROLE is unavailable") from exc
    finally:
        try:
            connection.exec_driver_sql("RESET ROLE")
        except Exception:
            pass

    if set_role_user != owner_role:
        raise _preflight_failure("SET ROLE did not select the taxonomy owner")

    try:
        current_versions = tuple(
            connection.execute(
                text(
                    """
                    SELECT version_num
                    FROM public.alembic_version
                    ORDER BY version_num
                    """
                )
            ).scalars().all()
        )
    except Exception as exc:
        raise _preflight_failure("Alembic version state cannot be read") from exc

    if current_versions not in ((expected_current,), (expected_head,)):
        raise _preflight_failure("unexpected current Alembic revision")

    heads = tuple(script_directory.get_heads())
    if heads != (expected_head,):
        raise _preflight_failure("the expected migration head is not the sole migration head")

    head_revision = script_directory.get_revision(expected_head)
    if head_revision is None:
        raise _preflight_failure("expected migration head is absent from the graph")

    path_revision = expected_head
    seen_revisions = set()
    while path_revision != expected_current:
        if path_revision in seen_revisions:
            raise _preflight_failure("the migration path contains a cycle")
        seen_revisions.add(path_revision)
        revision = script_directory.get_revision(path_revision)
        if revision is None:
            raise _preflight_failure("the expected migration path is incomplete")
        down_revision = revision.down_revision
        down_revisions = (
            tuple(down_revision)
            if isinstance(down_revision, (tuple, list))
            else (down_revision,)
        )
        if len(down_revisions) != 1 or down_revisions[0] is None:
            raise _preflight_failure("the expected migration path contains a branch")
        path_revision = down_revisions[0]
    if path_revision != expected_current:
        raise _preflight_failure("an unrelated or additional migration is pending")

    return {
        "database": expected_database,
        "current_user": expected_role,
        "owner_role": owner_role,
        "current_revision": current_versions[0],
        "pending_revision": expected_head,
    }


def run_migration_preflight(
    connection: Any,
    script_directory: Any,
    *,
    caller_supplied_connection: bool = True,
) -> dict[str, str]:
    """Run preflight without taking ownership from an injected connection."""

    preflight_started_transaction = not connection.in_transaction()
    try:
        return verify_migration_preflight(connection, script_directory)
    finally:
        if (
            connection.in_transaction()
            and (preflight_started_transaction or not caller_supplied_connection)
        ):
            connection.rollback()


def run_alembic_preparation(
    connection: Any,
    preparation: Callable[[], None],
    *,
    caller_supplied_connection: bool,
) -> None:
    """Run connection preparation without taking ownership from the caller.

    Alembic's CLI connection is owned by this module, so a preparation that
    triggers SQLAlchemy autobegin must be committed before Alembic opens the
    migration transaction. An injected connection remains under its caller's
    transaction boundary; Alembic will reuse that transaction when present.
    """

    preparation()
    if not caller_supplied_connection and connection.in_transaction():
        connection.commit()
