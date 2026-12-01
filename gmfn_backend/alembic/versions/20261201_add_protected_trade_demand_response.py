"""link protected trades to private DemandBox conversations"""

from alembic import op
import sqlalchemy as sa


revision = "20261201_trade_demand_response"
down_revision = "20261129_global_assistant_scope"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("protected_trade_records") as batch_op:
        batch_op.add_column(
            sa.Column("source_demand_response_id", sa.Integer(), nullable=True)
        )
        batch_op.create_foreign_key(
            "fk_ptr_source_demand_response",
            "marketplace_request_responses",
            ["source_demand_response_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch_op.create_unique_constraint(
            "uq_protected_trade_records_source_demand_response_id",
            ["source_demand_response_id"],
        )
        batch_op.create_index(
            "ix_protected_trade_records_source_demand_response_id",
            ["source_demand_response_id"],
            unique=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("protected_trade_records") as batch_op:
        batch_op.drop_index("ix_protected_trade_records_source_demand_response_id")
        batch_op.drop_constraint(
            "uq_protected_trade_records_source_demand_response_id",
            type_="unique",
        )
        batch_op.drop_constraint("fk_ptr_source_demand_response", type_="foreignkey")
        batch_op.drop_column("source_demand_response_id")
