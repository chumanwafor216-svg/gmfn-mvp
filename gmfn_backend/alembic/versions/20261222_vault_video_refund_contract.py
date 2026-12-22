"""add Vault video delivery and Pipeline Credit refund evidence"""

from alembic import op
import sqlalchemy as sa

from app.alembic_guest_owner import drop_vault_video_parent_columns


revision = "20261222_vault_video_refund_contract"
down_revision = "20261222_vault_video_entitlements"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("vault_video_entitlements") as batch:
        batch.add_column(sa.Column("refund_ledger_entry_id", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("delivery_started_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("refunded_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("refund_reason", sa.String(length=64), nullable=True))
        batch.create_foreign_key(
            "fk_vault_video_entitlements_refund_ledger_v1",
            "pipeline_credit_ledger_entries",
            ["refund_ledger_entry_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch.create_unique_constraint(
            "uq_vault_video_entitlements_refund_ledger_v1",
            ["refund_ledger_entry_id"],
        )
    op.create_index(
        "ix_vault_video_entitlements_refund_ledger_entry_id",
        "vault_video_entitlements",
        ["refund_ledger_entry_id"],
    )
    op.create_index(
        "ix_vault_video_entitlements_delivery_started_at",
        "vault_video_entitlements",
        ["delivery_started_at"],
    )
    op.create_index(
        "ix_vault_video_entitlements_refunded_at",
        "vault_video_entitlements",
        ["refunded_at"],
    )


def downgrade() -> None:
    drop_vault_video_parent_columns()
    op.drop_index("ix_vault_video_entitlements_refunded_at", table_name="vault_video_entitlements")
    op.drop_index("ix_vault_video_entitlements_delivery_started_at", table_name="vault_video_entitlements")
    op.drop_index("ix_vault_video_entitlements_refund_ledger_entry_id", table_name="vault_video_entitlements")
    with op.batch_alter_table("vault_video_entitlements") as batch:
        batch.drop_constraint("uq_vault_video_entitlements_refund_ledger_v1", type_="unique")
        batch.drop_constraint("fk_vault_video_entitlements_refund_ledger_v1", type_="foreignkey")
        batch.drop_column("refund_reason")
        batch.drop_column("refunded_at")
        batch.drop_column("delivery_started_at")
        batch.drop_column("refund_ledger_entry_id")
