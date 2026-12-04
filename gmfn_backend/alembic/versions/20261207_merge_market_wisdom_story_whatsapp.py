"""merge the Legacy story and WhatsApp fallback migration branches"""

from alembic import op


revision = "20261207_merge_market_wisdom_story_whatsapp"
down_revision = (
    "20261205_market_wisdom_story",
    "20261206_add_whatsapp_notification_fallback",
)
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
