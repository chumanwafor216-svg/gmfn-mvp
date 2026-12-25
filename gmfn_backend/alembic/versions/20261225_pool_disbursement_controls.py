"""add destination snapshots and authoritative pool disbursement states"""

from alembic import op
import sqlalchemy as sa


revision = "20261225_pool_disbursement_controls"
down_revision = "20261224_marketplace_request_activity_detail"
branch_labels = None
depends_on = None


def _has_column(bind, table_name: str, column_name: str) -> bool:
    inspector = sa.inspect(bind)
    return any(column["name"] == column_name for column in inspector.get_columns(table_name))


def _add(table_name: str, column: sa.Column) -> None:
    if not _has_column(op.get_bind(), table_name, column.name):
        op.add_column(table_name, column)


def upgrade() -> None:
    _add("pool_events", sa.Column("payout_destination_id", sa.Integer(), nullable=True))
    _add("pool_events", sa.Column("payout_destination_snapshot_json", sa.Text(), nullable=True))
    _add("pool_events", sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True))
    _add("pool_events", sa.Column("approved_by_user_id", sa.Integer(), nullable=True))
    _add("pool_events", sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True))
    _add("pool_events", sa.Column("cancelled_by_user_id", sa.Integer(), nullable=True))
    _add("pool_events", sa.Column("disbursement_transaction_id", sa.String(length=128), nullable=True))
    _add("pool_events", sa.Column("disbursement_evidence_json", sa.Text(), nullable=True))

    bind = op.get_bind()
    inspector = sa.inspect(bind)
    indexes = {item["name"] for item in inspector.get_indexes("pool_events")}
    if "ix_pool_events_payout_destination_id" not in indexes:
        op.create_index("ix_pool_events_payout_destination_id", "pool_events", ["payout_destination_id"])
    if "ix_pool_events_disbursement_transaction_id" not in indexes:
        op.create_index(
            "ix_pool_events_disbursement_transaction_id",
            "pool_events",
            ["disbursement_transaction_id"],
            unique=False,
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    indexes = {item["name"] for item in inspector.get_indexes("pool_events")}
    if "ix_pool_events_disbursement_transaction_id" in indexes:
        op.drop_index("ix_pool_events_disbursement_transaction_id", table_name="pool_events")
    if "ix_pool_events_payout_destination_id" in indexes:
        op.drop_index("ix_pool_events_payout_destination_id", table_name="pool_events")
    for column_name in (
        "disbursement_evidence_json",
        "disbursement_transaction_id",
        "cancelled_by_user_id",
        "cancelled_at",
        "approved_by_user_id",
        "approved_at",
        "payout_destination_snapshot_json",
        "payout_destination_id",
    ):
        if _has_column(bind, "pool_events", column_name):
            op.drop_column("pool_events", column_name)
