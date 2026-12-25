"""link pool payouts to canonical bank evidence"""

from alembic import op
import sqlalchemy as sa


revision = "20261225_pool_disbursement_bank_evidence"
down_revision = "20261225_pool_disbursement_controls"
branch_labels = None
depends_on = None


def _has_column(bind, table_name: str, column_name: str) -> bool:
    inspector = sa.inspect(bind)
    return any(column["name"] == column_name for column in inspector.get_columns(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    if not _has_column(bind, "pool_events", "disbursement_bank_event_id"):
        op.add_column("pool_events", sa.Column("disbursement_bank_event_id", sa.Integer(), nullable=True))
    indexes = {item["name"] for item in sa.inspect(bind).get_indexes("pool_events")}
    if "ix_pool_events_disbursement_bank_event_id" not in indexes:
        op.create_index(
            "ix_pool_events_disbursement_bank_event_id",
            "pool_events",
            ["disbursement_bank_event_id"],
            unique=True,
        )


def downgrade() -> None:
    bind = op.get_bind()
    indexes = {item["name"] for item in sa.inspect(bind).get_indexes("pool_events")}
    if "ix_pool_events_disbursement_bank_event_id" in indexes:
        op.drop_index("ix_pool_events_disbursement_bank_event_id", table_name="pool_events")
    if _has_column(bind, "pool_events", "disbursement_bank_event_id"):
        op.drop_column("pool_events", "disbursement_bank_event_id")
