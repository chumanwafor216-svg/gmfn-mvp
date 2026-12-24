"""add protected Vault video delivery entitlements"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import drop_vault_video_parent_columns


revision = "20261222_vault_video_entitlements"
down_revision = "20261221_storage_retention_leases"
branch_labels = None
depends_on = None


def _add_column_if_missing(bind, table_name: str, column: sa.Column) -> None:
    existing_columns = {
        item["name"] for item in sa.inspect(bind).get_columns(table_name)
    }
    if column.name not in existing_columns:
        op.add_column(table_name, column)


def upgrade() -> None:
    bind = op.get_bind()
    _add_column_if_missing(
        bind,
        "marketplace_products",
        sa.Column("full_video_storage_ref", sa.Text(), nullable=True),
    )
    _add_column_if_missing(
        bind,
        "marketplace_products",
        sa.Column("pipeline_credit_price", sa.String(length=32), nullable=True),
    )
    op.create_table(
        "vault_video_entitlements",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("protected_trade_id", sa.Integer(), nullable=True),
        sa.Column("pipeline_credit_ledger_entry_id", sa.Integer(), nullable=True),
        sa.Column("purchase_idempotency_key", sa.String(length=160), nullable=True),
        sa.Column("purchase_amount", sa.Numeric(18, 2), nullable=True),
        sa.Column("purchase_currency", sa.String(length=8), nullable=False, server_default="PC"),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("shop_id", sa.Integer(), nullable=False),
        sa.Column("seller_user_id", sa.Integer(), nullable=False),
        sa.Column("buyer_user_id", sa.Integer(), nullable=False),
        sa.Column("storage_ref", sa.Text(), nullable=True),
        sa.Column("filename", sa.String(length=255), nullable=True),
        sa.Column("content_type", sa.String(length=120), nullable=True),
        sa.Column("byte_size", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="awaiting_media"),
        sa.Column("granted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("download_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_downloaded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["protected_trade_id"], ["protected_trade_records.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["pipeline_credit_ledger_entry_id"], ["pipeline_credit_ledger_entries.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["product_id"], ["marketplace_products.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["shop_id"], ["marketplace_shops.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["seller_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["buyer_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("protected_trade_id", name="uq_vault_video_entitlements_trade_v1"),
        sa.UniqueConstraint("pipeline_credit_ledger_entry_id", name="uq_vault_video_entitlements_ledger_v1"),
        sa.UniqueConstraint("purchase_idempotency_key", name="uq_vault_video_entitlements_purchase_idem_v1"),
        sa.CheckConstraint(
            "status <> 'active' OR protected_trade_id IS NOT NULL OR pipeline_credit_ledger_entry_id IS NOT NULL",
            name="ck_vault_video_entitlements_purchase_source_v1",
        ),
    )
    op.create_index(
        "ix_vault_video_entitlements_buyer_status_v1",
        "vault_video_entitlements",
        ["buyer_user_id", "status"],
    )
    op.create_index(
        "ix_vault_video_entitlements_product_status_v1",
        "vault_video_entitlements",
        ["product_id", "status"],
    )
    op.create_index(
        "ix_vault_video_entitlements_id",
        "vault_video_entitlements",
        ["id"],
    )
    op.create_index(
        "ix_vault_video_entitlements_protected_trade_id",
        "vault_video_entitlements",
        ["protected_trade_id"],
    )
    op.create_index(
        "ix_vault_video_entitlements_pipeline_credit_ledger_entry_id",
        "vault_video_entitlements",
        ["pipeline_credit_ledger_entry_id"],
    )
    op.create_index(
        "ix_vault_video_entitlements_purchase_idempotency_key",
        "vault_video_entitlements",
        ["purchase_idempotency_key"],
    )
    op.create_index(
        "ix_vault_video_entitlements_shop_id",
        "vault_video_entitlements",
        ["shop_id"],
    )
    op.create_index(
        "ix_vault_video_entitlements_seller_user_id",
        "vault_video_entitlements",
        ["seller_user_id"],
    )
    op.create_index(
        "ix_vault_video_entitlements_buyer_user_id",
        "vault_video_entitlements",
        ["buyer_user_id"],
    )
    op.create_index(
        "ix_vault_video_entitlements_status",
        "vault_video_entitlements",
        ["status"],
    )
    op.create_index(
        "ix_vault_video_entitlements_expires_at",
        "vault_video_entitlements",
        ["expires_at"],
    )
    op.create_index(
        "ix_vault_video_entitlements_created_at",
        "vault_video_entitlements",
        ["created_at"],
    )


def downgrade() -> None:
    bind = op.get_bind()
    existing_columns = {
        column["name"]
        for column in sa.inspect(bind).get_columns("marketplace_products")
    }
    if not (
        bind.dialect.name == "postgresql"
        and migration_preflight_enabled()
    ) and {"pipeline_credit_price", "full_video_storage_ref"} & existing_columns:
        table_owner = bind.execute(
            sa.text(
                """
                SELECT pg_get_userbyid(c.relowner)
                FROM pg_class c
                JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public'
                  AND c.relname = 'marketplace_products'
                """
            )
        ).scalar_one_or_none()
        current_user = bind.execute(sa.text("SELECT current_user")).scalar_one()
        if table_owner == current_user:
            bind.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_products "
                    "DROP COLUMN IF EXISTS pipeline_credit_price"
                )
            )
            bind.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_products "
                    "DROP COLUMN IF EXISTS full_video_storage_ref"
                )
            )
        else:
            drop_vault_video_parent_columns()
    for index_name in (
        "ix_vault_video_entitlements_created_at",
        "ix_vault_video_entitlements_expires_at",
        "ix_vault_video_entitlements_status",
        "ix_vault_video_entitlements_buyer_user_id",
        "ix_vault_video_entitlements_seller_user_id",
        "ix_vault_video_entitlements_shop_id",
        "ix_vault_video_entitlements_protected_trade_id",
        "ix_vault_video_entitlements_purchase_idempotency_key",
        "ix_vault_video_entitlements_pipeline_credit_ledger_entry_id",
        "ix_vault_video_entitlements_id",
        "ix_vault_video_entitlements_product_status_v1",
        "ix_vault_video_entitlements_buyer_status_v1",
    ):
        op.drop_index(index_name, table_name="vault_video_entitlements")
    op.drop_table("vault_video_entitlements")
