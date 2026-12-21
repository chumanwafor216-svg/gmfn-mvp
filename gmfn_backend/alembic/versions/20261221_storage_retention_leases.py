"""add customer-funded storage retention leases"""

from alembic import op
import sqlalchemy as sa


revision = "20261221_storage_retention_leases"
down_revision = "20261220_pipeline_credit_market_provenance"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "pipeline_credit_storage_leases",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("quote_id", sa.Integer(), nullable=False),
        sa.Column("spend_order_id", sa.Integer(), nullable=False),
        sa.Column("account_id", sa.Integer(), nullable=False),
        sa.Column("owner_user_id", sa.Integer(), nullable=False),
        sa.Column("clan_id", sa.Integer(), nullable=True),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("content_type", sa.String(length=120), nullable=False),
        sa.Column("media_type", sa.String(length=24), nullable=False),
        sa.Column("object_key", sa.String(length=760), nullable=False),
        sa.Column("requested_size_bytes", sa.Integer(), nullable=False),
        sa.Column("actual_size_bytes", sa.Integer(), nullable=True),
        sa.Column("retention_days", sa.Integer(), nullable=False),
        sa.Column("quoted_credit_cost", sa.Numeric(precision=18, scale=2), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("upload_expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["quote_id"],
            ["pipeline_credit_service_quotes.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["spend_order_id"],
            ["pipeline_credit_service_spend_orders.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["pipeline_credit_accounts.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("quote_id", name="uq_pipeline_credit_storage_leases_quote_v1"),
        sa.UniqueConstraint("spend_order_id", name="uq_pipeline_credit_storage_leases_spend_v1"),
        sa.UniqueConstraint("object_key", name="uq_pipeline_credit_storage_leases_object_v1"),
    )
    op.create_index(
        "ix_pipeline_credit_storage_leases_owner_user_id",
        "pipeline_credit_storage_leases",
        ["owner_user_id"],
    )
    op.create_index(
        "ix_pipeline_credit_storage_leases_clan_id",
        "pipeline_credit_storage_leases",
        ["clan_id"],
    )
    op.create_index(
        "ix_pipeline_credit_storage_leases_status_upload_expiry_v1",
        "pipeline_credit_storage_leases",
        ["status", "upload_expires_at"],
    )
    op.create_index(
        "ix_pipeline_credit_storage_leases_status_retention_expiry_v1",
        "pipeline_credit_storage_leases",
        ["status", "expires_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_pipeline_credit_storage_leases_status_retention_expiry_v1",
        table_name="pipeline_credit_storage_leases",
    )
    op.drop_index(
        "ix_pipeline_credit_storage_leases_status_upload_expiry_v1",
        table_name="pipeline_credit_storage_leases",
    )
    op.drop_index("ix_pipeline_credit_storage_leases_clan_id", table_name="pipeline_credit_storage_leases")
    op.drop_index(
        "ix_pipeline_credit_storage_leases_owner_user_id",
        table_name="pipeline_credit_storage_leases",
    )
    op.drop_table("pipeline_credit_storage_leases")
