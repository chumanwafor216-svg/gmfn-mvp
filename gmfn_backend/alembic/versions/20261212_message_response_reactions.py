"""add persistent reactions to private message responses"""

from alembic import op
import sqlalchemy as sa


revision = "20261212_message_response_reactions"
down_revision = "20261211_message_receipts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "marketplace_request_response_reactions",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column(
            "response_id",
            sa.Integer(),
            sa.ForeignKey("marketplace_request_responses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("emoji", sa.String(length=32), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint(
            "response_id",
            "user_id",
            name="uq_marketplace_response_reaction_member_v1",
        ),
    )
    op.create_index(
        "ix_marketplace_response_reaction_response_v1",
        "marketplace_request_response_reactions",
        ["response_id", "emoji"],
        unique=False,
    )
    op.create_index(
        "ix_marketplace_request_response_reactions_id",
        "marketplace_request_response_reactions",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_marketplace_request_response_reactions_response_id",
        "marketplace_request_response_reactions",
        ["response_id"],
        unique=False,
    )
    op.create_index(
        "ix_marketplace_request_response_reactions_user_id",
        "marketplace_request_response_reactions",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_marketplace_request_response_reactions_user_id",
        table_name="marketplace_request_response_reactions",
    )
    op.drop_index(
        "ix_marketplace_request_response_reactions_response_id",
        table_name="marketplace_request_response_reactions",
    )
    op.drop_index(
        "ix_marketplace_response_reaction_response_v1",
        table_name="marketplace_request_response_reactions",
    )
    op.drop_index(
        "ix_marketplace_request_response_reactions_id",
        table_name="marketplace_request_response_reactions",
    )
    op.drop_table("marketplace_request_response_reactions")
