"""add viewer Spotlight hide and structured moderation case metadata"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import (
    drop_spotlight_moderation_schema,
    prepare_spotlight_moderation_schema,
)


revision: str = "20261228_spotlight_moderation"
down_revision: Union[str, Sequence[str], None] = "20261227_public_discovery_retry_protection"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        prepare_spotlight_moderation_schema()
        return
    op.add_column(
        "spotlight_campaign_preferences",
        sa.Column("hidden", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.create_index(
        "ix_spotlight_campaign_preferences_user_hidden",
        "spotlight_campaign_preferences",
        ["user_id", "hidden", "updated_at"],
        unique=False,
    )
    op.add_column(
        "support_cases",
        sa.Column("context_json", sa.Text(), nullable=True),
    )
    op.add_column(
        "support_cases",
        sa.Column("idempotency_key", sa.String(length=160), nullable=True),
    )
    op.create_index(
        "uq_support_cases_requester_idempotency_key",
        "support_cases",
        ["requester_user_id", "idempotency_key"],
        unique=True,
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        drop_spotlight_moderation_schema()
        return
    op.drop_index(
        "uq_support_cases_requester_idempotency_key",
        table_name="support_cases",
    )
    op.drop_column("support_cases", "idempotency_key")
    op.drop_column("support_cases", "context_json")
    op.drop_index(
        "ix_spotlight_campaign_preferences_user_hidden",
        table_name="spotlight_campaign_preferences",
    )
    op.drop_column("spotlight_campaign_preferences", "hidden")
