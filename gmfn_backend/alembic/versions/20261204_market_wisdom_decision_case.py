"""add optional decision case fields to Market Wisdom"""

from alembic import op
import sqlalchemy as sa

revision = "20261204_market_wisdom_decision_case"
down_revision = "20261203_public_discovery_guest_enquiries"
branch_labels = None
depends_on = None


def _has_column(bind, table_name: str, column_name: str) -> bool:
    return any(column["name"] == column_name for column in sa.inspect(bind).get_columns(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    columns = {
        "case_status": sa.String(length=120),
        "decision_prompt": sa.Text(),
        "decision_choices_json": sa.Text(),
        "outcome": sa.Text(),
        "mechanism": sa.Text(),
        "proof_next_week": sa.Text(),
    }
    for name, column_type in columns.items():
        if not _has_column(bind, "market_wisdom_entries", name):
            op.add_column("market_wisdom_entries", sa.Column(name, column_type, nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    for name in ("proof_next_week", "mechanism", "outcome", "decision_choices_json", "decision_prompt", "case_status"):
        if _has_column(bind, "market_wisdom_entries", name):
            op.drop_column("market_wisdom_entries", name)