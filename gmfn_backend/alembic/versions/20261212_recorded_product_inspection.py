"""add disabled-by-default recorded product inspection evidence"""

from alembic import op
import sqlalchemy as sa


revision = "20261212_recorded_product_inspection"
down_revision = "20261212_message_response_reactions"
branch_labels = None
depends_on = None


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


def downgrade() -> None:
    raise RuntimeError(
        "Recorded product inspection downgrade is intentionally prohibited because it would delete commercial evidence."
    )

