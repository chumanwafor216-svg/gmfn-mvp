"""add optional story narrative to Market Wisdom cases"""

from alembic import op
import sqlalchemy as sa

revision = "20261205_market_wisdom_story"
down_revision = "20261204_market_wisdom_decision_case"
branch_labels = None
depends_on = None


def _has_column(bind, table_name: str, column_name: str) -> bool:
    return any(column["name"] == column_name for column in sa.inspect(bind).get_columns(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    if not _has_column(bind, "market_wisdom_entries", "story"):
        op.add_column("market_wisdom_entries", sa.Column("story", sa.Text(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    if _has_column(bind, "market_wisdom_entries", "story"):
        op.drop_column("market_wisdom_entries", "story")