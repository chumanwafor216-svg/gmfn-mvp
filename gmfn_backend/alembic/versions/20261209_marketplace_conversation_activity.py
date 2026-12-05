"""store short-lived conversation activity state"""

from alembic import op
import sqlalchemy as sa


revision = "20261209_marketplace_conversation_activity"
down_revision = "20261208_market_wisdom_completion_boundary"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "marketplace_conversation_activity",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("marketplace_request_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("state", sa.String(length=16), server_default="offline", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["marketplace_request_id"], ["marketplace_requests.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "marketplace_request_id",
            "user_id",
            name="uq_marketplace_conversation_activity_request_user_v1",
        ),
    )
    op.create_index(
        "ix_marketplace_conversation_activity_id",
        "marketplace_conversation_activity",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_marketplace_conversation_activity_marketplace_request_id",
        "marketplace_conversation_activity",
        ["marketplace_request_id"],
        unique=False,
    )
    op.create_index(
        "ix_marketplace_conversation_activity_user_id",
        "marketplace_conversation_activity",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_marketplace_conversation_activity_expires_at",
        "marketplace_conversation_activity",
        ["expires_at"],
        unique=False,
    )
    op.create_index(
        "ix_marketplace_conversation_activity_expiry_v1",
        "marketplace_conversation_activity",
        ["marketplace_request_id", "expires_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_marketplace_conversation_activity_expiry_v1",
        table_name="marketplace_conversation_activity",
    )
    op.drop_index(
        "ix_marketplace_conversation_activity_expires_at",
        table_name="marketplace_conversation_activity",
    )
    op.drop_index(
        "ix_marketplace_conversation_activity_user_id",
        table_name="marketplace_conversation_activity",
    )
    op.drop_index(
        "ix_marketplace_conversation_activity_marketplace_request_id",
        table_name="marketplace_conversation_activity",
    )
    op.drop_index(
        "ix_marketplace_conversation_activity_id",
        table_name="marketplace_conversation_activity",
    )
    op.drop_table("marketplace_conversation_activity")
