"""add in-app message delivery and voice playback receipts"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "20261211_message_receipts"
down_revision = "20261211_general_chat_safety"
branch_labels = None
depends_on = None

TABLE = "marketplace_request_responses"


def _has_column(column_name: str) -> bool:
    return any(
        column["name"] == column_name
        for column in inspect(op.get_bind()).get_columns(TABLE)
    )


def upgrade() -> None:
    for name in ("delivered_at", "voice_played_at"):
        if not _has_column(name):
            op.add_column(
                TABLE,
                sa.Column(name, sa.DateTime(timezone=True), nullable=True),
            )


def downgrade() -> None:
    for name in ("voice_played_at", "delivered_at"):
        if _has_column(name):
            op.drop_column(TABLE, name)
