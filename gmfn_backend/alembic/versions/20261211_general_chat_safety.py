"""add safety controls for consented general chats"""

from alembic import op
import sqlalchemy as sa

revision = "20261211_general_chat_safety"
down_revision = "20261210_general_chat"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("marketplace_requests") as batch_op:
        batch_op.add_column(sa.Column("direct_blocked_by_user_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            "fk_marketplace_requests_direct_blocked_by_user_id_users",
            "users",
            ["direct_blocked_by_user_id"],
            ["id"],
            ondelete="SET NULL",
        )
    op.create_index(
        "ix_marketplace_requests_direct_blocked_by_user_id",
        "marketplace_requests",
        ["direct_blocked_by_user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_marketplace_requests_direct_blocked_by_user_id",
        table_name="marketplace_requests",
    )
    with op.batch_alter_table("marketplace_requests") as batch_op:
        batch_op.drop_constraint(
            "fk_marketplace_requests_direct_blocked_by_user_id_users",
            type_="foreignkey",
        )
        batch_op.drop_column("direct_blocked_by_user_id")
