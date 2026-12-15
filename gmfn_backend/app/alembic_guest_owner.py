"""Owner-mediated helpers for the public guest continuity migrations."""

from contextlib import contextmanager
import os
import re
from typing import Iterator

import sqlalchemy as sa
from sqlalchemy.engine import Engine, make_url


ENQUIRY_TABLE = "marketplace_public_discovery_enquiries"


def _quoted_role(role: str) -> str:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", role):
        raise RuntimeError("Guest continuity database role is invalid")
    return '"' + role.replace('"', '""') + '"'


def application_role() -> str:
    configured_role = str(os.getenv("GSN_APPLICATION_DATABASE_ROLE", "") or "").strip()
    if not configured_role:
        configured_role = str(
            make_url(str(os.getenv("DATABASE_URL", "") or "")).username or ""
        ).strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", configured_role):
        raise RuntimeError("Public guest continuity application role is invalid")
    return configured_role


def migration_role() -> str:
    configured_role = str(
        os.getenv("GSN_MIGRATION_EXPECTED_ROLE", "gsn_migrator") or ""
    ).strip()
    _quoted_role(configured_role)
    return configured_role


def _owner_engine() -> tuple[Engine, str]:
    runtime_url = str(os.getenv("DATABASE_URL", "") or "").strip()
    if not runtime_url:
        raise RuntimeError(
            "Public guest continuity owner-controlled path requires DATABASE_URL"
        )
    owner_role = application_role()
    runtime_url_object = make_url(runtime_url)
    if str(runtime_url_object.username or "") != owner_role:
        raise RuntimeError(
            "Public guest continuity owner-controlled path selected another owner role"
        )
    return (
        sa.create_engine(
            runtime_url_object.set(drivername="postgresql+psycopg"),
            pool_pre_ping=True,
        ),
        owner_role,
    )


def _verify_owner_connection(connection: sa.Connection, owner_role: str) -> None:
    identity = connection.execute(
        sa.text(
            """
            SELECT current_database() AS database_name,
                   current_user AS current_user_name,
                   session_user AS session_user_name,
                   current_setting('ssl', true) AS ssl_enabled,
                   current_setting('server_version_num') AS server_version_num
            """
        )
    ).mappings().one()
    expected_database = str(
        os.getenv("GSN_MIGRATION_EXPECTED_DATABASE", "gmfn") or ""
    ).strip()
    if identity["database_name"] != expected_database:
        raise RuntimeError(
            "Public guest continuity owner-controlled path selected another database"
        )
    if identity["current_user_name"] != owner_role:
        raise RuntimeError(
            "Public guest continuity owner-controlled path selected another owner role"
        )
    if identity["session_user_name"] != owner_role:
        raise RuntimeError(
            "Public guest continuity owner-controlled path did not use the owner session"
        )
    if str(identity["ssl_enabled"]).lower() != "on":
        raise RuntimeError(
            "Public guest continuity owner-controlled path requires TLS"
        )
    if not str(identity["server_version_num"]).startswith("18"):
        raise RuntimeError(
            "Public guest continuity owner-controlled path requires PostgreSQL 18"
        )

    table_owner = connection.execute(
        sa.text(
            """
            SELECT pg_get_userbyid(c.relowner)
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relname = :table_name
            """
        ),
        {"table_name": ENQUIRY_TABLE},
    ).scalar_one_or_none()
    if table_owner != owner_role:
        raise RuntimeError(
            "Public guest continuity owner-controlled path requires "
            f"{ENQUIRY_TABLE} to remain owned by {owner_role}"
        )


def prepare_existing_enquiry() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role)
            for statement in (
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS guest_token_digest VARCHAR(64)",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS guest_token_expires_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS guest_token_revoked_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS claimed_user_id INTEGER",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS conversation_request_id INTEGER",
            ):
                connection.execute(sa.text(statement))

            foreign_keys = (
                (
                    "claimed_user_id",
                    "marketplace_public_discovery_enquiries_claimed_user_id_fkey",
                    "users",
                ),
                (
                    "conversation_request_id",
                    "marketplace_public_discovery_enquiries_conversation_request_id_fkey",
                    "marketplace_requests",
                ),
            )
            for column_name, constraint_name, parent_table in foreign_keys:
                exists = connection.execute(
                    sa.text(
                        """
                        SELECT EXISTS (
                            SELECT 1
                            FROM pg_constraint constraint_row
                            JOIN pg_attribute attribute_row
                              ON attribute_row.attrelid = constraint_row.conrelid
                             AND attribute_row.attnum = ANY(constraint_row.conkey)
                            WHERE constraint_row.conrelid =
                                  'public.marketplace_public_discovery_enquiries'::regclass
                              AND constraint_row.contype = 'f'
                              AND attribute_row.attname = :column_name
                        )
                        """
                    ),
                    {"column_name": column_name},
                ).scalar_one()
                if not exists:
                    connection.execute(
                        sa.text(
                            "ALTER TABLE public.marketplace_public_discovery_enquiries "
                            f"ADD CONSTRAINT {constraint_name} FOREIGN KEY ({column_name}) "
                            f"REFERENCES public.{parent_table}(id) ON DELETE SET NULL"
                        )
                    )

            for statement in (
                "CREATE UNIQUE INDEX IF NOT EXISTS "
                "ix_marketplace_public_discovery_enquiry_guest_token_v1 "
                "ON public.marketplace_public_discovery_enquiries (guest_token_digest)",
                "CREATE INDEX IF NOT EXISTS "
                "ix_marketplace_public_discovery_enquiry_guest_expiry_v1 "
                "ON public.marketplace_public_discovery_enquiries "
                "(guest_token_expires_at, guest_token_revoked_at)",
                "CREATE INDEX IF NOT EXISTS "
                "ix_marketplace_public_discovery_enquiry_claimed_user_v1 "
                "ON public.marketplace_public_discovery_enquiries (claimed_user_id)",
                "CREATE UNIQUE INDEX IF NOT EXISTS "
                "ix_marketplace_public_discovery_enquiry_conversation_v1 "
                "ON public.marketplace_public_discovery_enquiries (conversation_request_id)",
            ):
                connection.execute(sa.text(statement))
    finally:
        engine.dispose()


@contextmanager
def temporary_enquiry_references() -> Iterator[None]:
    engine, owner_role = _owner_engine()
    migration_role_name = migration_role()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role)
            connection.execute(
                sa.text(
                    "GRANT REFERENCES ON TABLE public.marketplace_public_discovery_enquiries "
                    f"TO {_quoted_role(migration_role_name)}"
                )
            )
        try:
            yield
        finally:
            with engine.begin() as connection:
                _verify_owner_connection(connection, owner_role)
                connection.execute(
                    sa.text(
                        "REVOKE REFERENCES ON TABLE "
                        "public.marketplace_public_discovery_enquiries "
                        f"FROM {_quoted_role(migration_role_name)}"
                    )
                )
    finally:
        engine.dispose()