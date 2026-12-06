"""add consented general member chat metadata"""

from alembic import op
import sqlalchemy as sa

revision = "20261210_general_chat"
down_revision = "20261209_marketplace_conversation_activity"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("marketplace_requests") as batch_op:
        batch_op.add_column(sa.Column("conversation_kind", sa.String(length=24), nullable=False, server_default="demand"))
        batch_op.add_column(sa.Column("direct_recipient_user_id", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("direct_status", sa.String(length=20), nullable=True))
        batch_op.create_foreign_key(
            "fk_marketplace_requests_direct_recipient_user_id_users",
            "users",
            ["direct_recipient_user_id"],
            ["id"],
            ondelete="SET NULL",
        )
    op.create_index("ix_marketplace_requests_conversation_kind", "marketplace_requests", ["conversation_kind"], unique=False)
    op.create_index("ix_marketplace_requests_direct_recipient_user_id", "marketplace_requests", ["direct_recipient_user_id"], unique=False)
    op.create_index("ix_marketplace_requests_direct_status", "marketplace_requests", ["direct_status"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_marketplace_requests_direct_status", table_name="marketplace_requests")
    op.drop_index("ix_marketplace_requests_direct_recipient_user_id", table_name="marketplace_requests")
    op.drop_index("ix_marketplace_requests_conversation_kind", table_name="marketplace_requests")
    with op.batch_alter_table("marketplace_requests") as batch_op:
        batch_op.drop_constraint("fk_marketplace_requests_direct_recipient_user_id_users", type_="foreignkey")
        batch_op.drop_column("direct_status")
        batch_op.drop_column("direct_recipient_user_id")
        batch_op.drop_column("conversation_kind")
