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
    return '"' + configured_role.replace('"', '""') + '"'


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
    op.add_column(
        "marketplace_requests",
        sa.Column(
            "visibility_scope",
            sa.String(length=32),
            nullable=False,
            server_default="community_visible",
        ),
    )
    op.add_column(
        "marketplace_requests",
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
