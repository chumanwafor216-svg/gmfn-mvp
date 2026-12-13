"""add ASP-01 source authorization and Meta deletion audit records"""

import os
import re

from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine import make_url


revision = "20261214_asp01_sources"
down_revision = "20261213_social_publication"
branch_labels = None
depends_on = None


APPLICATION_ROLE_ENV = "GSN_APPLICATION_DATABASE_ROLE"
SOCIAL_TABLE_PRIVILEGES = {
    "social_oauth_sessions": ("SELECT", "INSERT", "UPDATE", "DELETE"),
    "social_publication_connections": ("SELECT", "INSERT", "UPDATE", "DELETE"),
    "social_publications": ("SELECT", "INSERT", "UPDATE", "DELETE"),
    "social_publication_attempts": ("SELECT", "INSERT", "UPDATE", "DELETE"),
    "social_publication_schedules": ("SELECT", "INSERT", "UPDATE", "DELETE"),
    "social_data_deletion_requests": ("SELECT", "INSERT"),
}
SOCIAL_SEQUENCES = (
    "social_oauth_sessions_id_seq",
    "social_publication_connections_id_seq",
    "social_publications_id_seq",
    "social_publication_attempts_id_seq",
    "social_publication_schedules_id_seq",
    "social_data_deletion_requests_id_seq",
)


def _quoted_application_role() -> str:
    configured_role = _application_role()
    return '"' + configured_role.replace('"', '""') + '"'


def _application_role() -> str:
    configured_role = str(os.getenv(APPLICATION_ROLE_ENV, "") or "").strip()
    if not configured_role:
        runtime_url = str(os.getenv("DATABASE_URL", "") or "").strip()
        if runtime_url:
            configured_role = str(make_url(runtime_url).username or "").strip()
    if not configured_role:
        raise RuntimeError(
            f"{APPLICATION_ROLE_ENV} or a runtime DATABASE_URL username is required "
            "for ASP-01 application grants"
        )
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", configured_role):
        raise RuntimeError("ASP-01 application role is invalid")
    return configured_role


def _marketplace_request_columns(bind) -> dict[str, dict[str, object]]:
    return {
        row["column_name"]: row
        for row in bind.execute(
            sa.text(
                """
                SELECT column_name, data_type, character_maximum_length,
                       is_nullable, column_default
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'marketplace_requests'
                  AND column_name IN (
                      'visibility_scope',
                      'external_publication_authorized'
                  )
                """
            )
        ).mappings()
    }


def _verify_marketplace_request_columns(bind, owner_role: str) -> None:
    table_owner = bind.execute(
        sa.text(
            """
            SELECT pg_get_userbyid(c.relowner)
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relname = 'marketplace_requests'
            """
        )
    ).scalar_one_or_none()
    if table_owner != owner_role:
        raise RuntimeError(
            "ASP-01 owner-controlled column path requires marketplace_requests "
            f"to remain owned by {owner_role}"
        )

    columns = _marketplace_request_columns(bind)
    expected = {
        "visibility_scope": {
            "data_type": "character varying",
            "character_maximum_length": 32,
            "is_nullable": "NO",
            "default_fragment": "community_visible",
        },
        "external_publication_authorized": {
            "data_type": "boolean",
            "character_maximum_length": None,
            "is_nullable": "NO",
            "default_fragment": "false",
        },
    }
    for column_name, contract in expected.items():
        column = columns.get(column_name)
        if column is None:
            raise RuntimeError(
                f"ASP-01 column verification failed for {column_name}"
            )
        if any(
            column[key] != expected_value
            for key, expected_value in contract.items()
            if key != "default_fragment"
        ):
            raise RuntimeError(
                f"ASP-01 column definition is incompatible for {column_name}"
            )
        default_value = str(column["column_default"] or "").lower()
        if contract["default_fragment"] not in default_value:
            raise RuntimeError(
                f"ASP-01 column default is incompatible for {column_name}"
            )


def _ensure_owner_controlled_marketplace_columns(bind) -> None:
    if bind.dialect.name != "postgresql":
        return

    runtime_url = str(os.getenv("DATABASE_URL", "") or "").strip()
    if not runtime_url:
        raise RuntimeError(
            "ASP-01 owner-controlled column path requires DATABASE_URL"
        )
    owner_role = _application_role()
    migration_role = str(
        bind.execute(sa.text("SELECT current_user")).scalar_one()
    )
    if owner_role == migration_role:
        raise RuntimeError(
            "ASP-01 owner-controlled column path requires a distinct owner identity"
        )

    runtime_url_object = make_url(runtime_url)
    owner_engine = sa.create_engine(
        runtime_url_object.set(drivername="postgresql+psycopg"),
        pool_pre_ping=True,
    )
    try:
        with owner_engine.begin() as owner_connection:
            owner_identity = owner_connection.execute(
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
            migration_database = bind.execute(
                sa.text("SELECT current_database()")
            ).scalar_one()
            if owner_identity["database_name"] != migration_database:
                raise RuntimeError(
                    "ASP-01 owner-controlled column path selected another database"
                )
            if owner_identity["current_user_name"] != owner_role:
                raise RuntimeError(
                    "ASP-01 owner-controlled column path selected another owner role"
                )
            if owner_identity["session_user_name"] != owner_role:
                raise RuntimeError(
                    "ASP-01 owner-controlled column path did not use the owner session"
                )
            if str(owner_identity["ssl_enabled"]).lower() != "on":
                raise RuntimeError(
                    "ASP-01 owner-controlled column path requires TLS"
                )
            if not str(owner_identity["server_version_num"]).startswith("18"):
                raise RuntimeError(
                    "ASP-01 owner-controlled column path requires PostgreSQL 18"
                )

            table_owner = owner_connection.execute(
                sa.text(
                    """
                    SELECT pg_get_userbyid(c.relowner)
                    FROM pg_class c
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE n.nspname = 'public'
                      AND c.relname = 'marketplace_requests'
                    """
                )
            ).scalar_one_or_none()
            if table_owner != owner_role:
                raise RuntimeError(
                    "ASP-01 owner-controlled column path requires "
                    f"marketplace_requests to remain owned by {owner_role}"
                )
            existing_columns = _marketplace_request_columns(owner_connection)
            if "visibility_scope" not in existing_columns:
                owner_connection.execute(
                    sa.text(
                        """
                        ALTER TABLE public.marketplace_requests
                        ADD COLUMN IF NOT EXISTS visibility_scope
                        VARCHAR(32) DEFAULT 'community_visible' NOT NULL
                        """
                    )
                )
            if "external_publication_authorized" not in existing_columns:
                owner_connection.execute(
                    sa.text(
                        """
                        ALTER TABLE public.marketplace_requests
                        ADD COLUMN IF NOT EXISTS external_publication_authorized
                        BOOLEAN DEFAULT FALSE NOT NULL
                        """
                    )
                )
            _verify_marketplace_request_columns(owner_connection, owner_role)
    finally:
        owner_engine.dispose()


def _add_column_if_missing(bind, column_name: str, column: sa.Column) -> None:
    if bind.dialect.name == "postgresql":
        existing_columns = _marketplace_request_columns(bind)
    else:
        existing_columns = {
            item["name"] for item in sa.inspect(bind).get_columns("marketplace_requests")
        }
    if column_name not in existing_columns:
        op.add_column("marketplace_requests", column)


def _grant_application_access(bind) -> None:
    if bind.dialect.name != "postgresql":
        return
    role = _quoted_application_role()
    for table_name, privileges in SOCIAL_TABLE_PRIVILEGES.items():
        op.execute(
            f"GRANT {', '.join(privileges)} ON TABLE public.{table_name} TO {role}"
        )
    for sequence_name in SOCIAL_SEQUENCES:
        op.execute(
            f"GRANT USAGE, SELECT ON SEQUENCE public.{sequence_name} TO {role}"
        )


def upgrade() -> None:
    bind = op.get_bind()
    _ensure_owner_controlled_marketplace_columns(bind)
    _add_column_if_missing(
        bind,
        "visibility_scope",
        sa.Column(
            "visibility_scope",
            sa.String(length=32),
            nullable=False,
            server_default="community_visible",
        ),
    )
    _add_column_if_missing(
        bind,
        "external_publication_authorized",
        sa.Column(
            "external_publication_authorized",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.create_table(
        "social_data_deletion_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("confirmation_code", sa.String(length=96), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("provider_subject_digest", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="completed"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint(
            "confirmation_code",
            name="uq_social_data_deletion_confirmation_v1",
        ),
    )
    op.create_index(
        "ix_social_data_deletion_requests_subject_v1",
        "social_data_deletion_requests",
        ["provider", "provider_subject_digest"],
    )
    op.add_column(
        "social_oauth_sessions",
        sa.Column("provider_subject", sa.String(length=160), nullable=True),
    )
    op.create_index(
        "ix_social_oauth_sessions_provider_subject",
        "social_oauth_sessions",
        ["provider_subject"],
    )
    op.add_column(
        "social_publication_connections",
        sa.Column("provider_subject", sa.String(length=160), nullable=True),
    )
    op.create_index(
        "ix_social_publication_connections_provider_subject",
        "social_publication_connections",
        ["provider_subject"],
    )
    _grant_application_access(op.get_bind())


def downgrade() -> None:
    op.drop_index(
        "ix_social_data_deletion_requests_subject_v1",
        table_name="social_data_deletion_requests",
    )
    op.drop_table("social_data_deletion_requests")
    op.drop_index(
        "ix_social_publication_connections_provider_subject",
        table_name="social_publication_connections",
    )
    op.drop_column("social_publication_connections", "provider_subject")
    op.drop_index(
        "ix_social_oauth_sessions_provider_subject",
        table_name="social_oauth_sessions",
    )
    op.drop_column("social_oauth_sessions", "provider_subject")
    op.drop_column("marketplace_requests", "external_publication_authorized")
    op.drop_column("marketplace_requests", "visibility_scope")
