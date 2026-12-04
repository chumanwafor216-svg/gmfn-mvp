"""add optional story narrative to Market Wisdom cases"""

from alembic import op
import sqlalchemy as sa


revision = "20261205_market_wisdom_story"
down_revision = "20261204_market_wisdom_decision_case"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("market_wisdom_entries", sa.Column("story", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("market_wisdom_entries", "story")
