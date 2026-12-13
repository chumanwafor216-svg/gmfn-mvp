"""add disabled-by-default recorded product inspection evidence"""

import os
import re

from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine import make_url


revision = "20261212_recorded_product_inspection"
down_revision = "20261212_message_response_reactions"
branch_labels = None
depends_on = None


APPLICATION_ROLE_ENV = "GSN_APPLICATION_DATABASE_ROLE"
TAXONOMY_OWNER_ENV = "GSN_TAXONOMY_OWNER_ROLE"
APPLICATION_TABLE_PRIVILEGES = {
    "recorded_product_inspections": ("SELECT", "INSERT", "UPDATE"),
    "recorded_product_inspection_events": ("SELECT", "INSERT"),
}
APPLICATION_SEQUENCES = (
    "recorded_product_inspections_id_seq",
    "recorded_product_inspection_events_id_seq",
)


def _quoted_role_name(bind) -> str:
    """Resolve the application role without baking production into the migration."""

    configured_role = str(os.getenv(APPLICATION_ROLE_ENV, "") or "").strip()
    if not configured_role:
        runtime_url = str(os.getenv("DATABASE_URL", "") or "").strip()
        if runtime_url:
            try:
                configured_role = str(make_url(runtime_url).username or "").strip()
            except Exception as exc:
                raise RuntimeError(
                    "DATABASE_URL cannot be parsed to resolve the application role"
                ) from exc
    if not configured_role:
        raise RuntimeError(
            f"{APPLICATION_ROLE_ENV} or a runtime DATABASE_URL username is required "
            "for Recorded Product Inspection application grants"
        )
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", configured_role):
        raise RuntimeError("Recorded Product Inspection application role is invalid")
    return '"' + configured_role.replace('"', '""') + '"'


def _transfer_object_ownership(bind) -> None:
    """Transfer only the new inspection objects to the taxonomy owner."""

    if bind.dialect.name != "postgresql":
        return
    configured_role = str(
        os.getenv(TAXONOMY_OWNER_ENV, "gsn_taxonomy_owner") or ""
    ).strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", configured_role):
        raise RuntimeError("Recorded Product Inspection taxonomy owner is invalid")
    quoted_role = '"' + configured_role.replace('"', '""') + '"'
    for statement in (
        "ALTER TABLE public.recorded_product_inspections OWNER TO {role}",
        "ALTER TABLE public.recorded_product_inspection_events OWNER TO {role}",
        "ALTER SEQUENCE public.recorded_product_inspections_id_seq OWNER TO {role}",
        "ALTER SEQUENCE public.recorded_product_inspection_events_id_seq OWNER TO {role}",
    ):
        op.execute(statement.format(role=quoted_role))


def _grant_application_access(bind) -> None:
    if bind.dialect.name != "postgresql":
        return
    role = _quoted_role_name(bind)
    for table_name, privileges in APPLICATION_TABLE_PRIVILEGES.items():
        privilege_sql = ", ".join(privileges)
        op.execute(
            f"GRANT {privilege_sql} ON TABLE public.{table_name} TO {role}"
        )
    for sequence_name in APPLICATION_SEQUENCES:
        op.execute(
            f"GRANT USAGE, SELECT ON SEQUENCE public.{sequence_name} TO {role}"
        )


def upgrade() -> None:
    op.create_table(
        "recorded_product_inspections",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "marketplace_request_id",
            sa.Integer(),
            sa.ForeignKey("marketplace_requests.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "source_response_id",
            sa.Integer(),
            sa.ForeignKey("marketplace_request_responses.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("marketplace_products.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "protected_trade_id",
            sa.Integer(),
            sa.ForeignKey("protected_trade_records.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "requesting_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "seller_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("client_request_id", sa.String(length=80), nullable=False),
        sa.Column("instruction", sa.String(length=500), nullable=True),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="requested"),
        sa.Column("media_status", sa.String(length=16), nullable=False, server_default="unavailable"),
        sa.Column("storage_key", sa.String(length=220), nullable=True),
        sa.Column("original_filename", sa.String(length=180), nullable=True),
        sa.Column("mime_type", sa.String(length=80), nullable=True),
        sa.Column("byte_size", sa.Integer(), nullable=True),
        sa.Column("duration_seconds", sa.Numeric(6, 2), nullable=True),
        sa.Column("sha256", sa.String(length=64), nullable=True),
        sa.Column(
            "submitted_by_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "accepted_by_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("rejection_reason", sa.String(length=500), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint(
            "requesting_user_id",
            "client_request_id",
            name="uq_recorded_inspection_requester_client_id_v1",
        ),
    )
    op.create_index(
        "ix_recorded_product_inspections_marketplace_request_id",
        "recorded_product_inspections",
        ["marketplace_request_id"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_requesting_user_id",
        "recorded_product_inspections",
        ["requesting_user_id"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_seller_user_id",
        "recorded_product_inspections",
        ["seller_user_id"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_inspection_conversation_status_v1",
        "recorded_product_inspections",
        ["marketplace_request_id", "status"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_inspection_seller_status_v1",
        "recorded_product_inspections",
        ["seller_user_id", "status"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_product_id",
        "recorded_product_inspections",
        ["product_id"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_protected_trade_id",
        "recorded_product_inspections",
        ["protected_trade_id"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_source_response_id",
        "recorded_product_inspections",
        ["source_response_id"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_status",
        "recorded_product_inspections",
        ["status"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_media_status",
        "recorded_product_inspections",
        ["media_status"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_created_at",
        "recorded_product_inspections",
        ["created_at"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_expires_at",
        "recorded_product_inspections",
        ["expires_at"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspections_storage_key",
        "recorded_product_inspections",
        ["storage_key"],
        unique=True,
    )

    op.create_table(
        "recorded_product_inspection_events",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "inspection_id",
            sa.Integer(),
            sa.ForeignKey("recorded_product_inspections.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "actor_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("detail", sa.String(length=240), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index(
        "ix_recorded_product_inspection_events_inspection_id",
        "recorded_product_inspection_events",
        ["inspection_id"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_inspection_event_inspection_created_v1",
        "recorded_product_inspection_events",
        ["inspection_id", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspection_events_actor_user_id",
        "recorded_product_inspection_events",
        ["actor_user_id"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspection_events_event_type",
        "recorded_product_inspection_events",
        ["event_type"],
        unique=False,
    )
    op.create_index(
        "ix_recorded_product_inspection_events_created_at",
        "recorded_product_inspection_events",
        ["created_at"],
        unique=False,
    )
    _grant_application_access(op.get_bind())
    _transfer_object_ownership(op.get_bind())


def downgrade() -> None:
    raise RuntimeError(
        "Recorded product inspection downgrade is intentionally prohibited because it would delete commercial evidence."
    )
