"""tag pipeline-credit ledger entries with immutable market provenance"""

from alembic import op
import sqlalchemy as sa


revision = "20261220_pipeline_credit_market_provenance"
down_revision = "20261218_vault_pilot_and_appreciation_access"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("pipeline_credit_ledger_entries") as batch_op:
        batch_op.add_column(
            sa.Column("credit_market", sa.String(length=48), nullable=False, server_default="global")
        )
        batch_op.create_index(
            "ix_pipeline_credit_entries_account_market_v1",
            ["account_id", "credit_market", "created_at"],
        )


def downgrade() -> None:
    with op.batch_alter_table("pipeline_credit_ledger_entries") as batch_op:
        batch_op.drop_index("ix_pipeline_credit_entries_account_market_v1")
        batch_op.drop_column("credit_market")
