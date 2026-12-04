"""add an objective completion boundary to Legacy cases"""

from alembic import op
import sqlalchemy as sa


revision = "20261208_market_wisdom_completion_boundary"
down_revision = "20261207_merge_market_wisdom_story_whatsapp"
branch_labels = None
depends_on = None


def _has_column(bind, table_name: str, column_name: str) -> bool:
    return any(
        column["name"] == column_name
        for column in sa.inspect(bind).get_columns(table_name)
    )


def upgrade() -> None:
    bind = op.get_bind()
    if not _has_column(bind, "market_wisdom_entries", "completion_boundary"):
        op.add_column(
            "market_wisdom_entries",
            sa.Column("completion_boundary", sa.Text(), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    if _has_column(bind, "market_wisdom_entries", "completion_boundary"):
        op.drop_column("market_wisdom_entries", "completion_boundary")