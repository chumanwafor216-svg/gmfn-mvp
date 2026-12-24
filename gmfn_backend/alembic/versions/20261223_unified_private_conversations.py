"""add canonical private conversation identity links"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import drop_private_conversation_schema


revision = "20261223_unified_private_conversations"
down_revision = "20261222_vault_preview_hosting"
branch_labels = None
depends_on = None


def _has_column(bind, table_name: str, column_name: str) -> bool:
    return column_name in {item["name"] for item in sa.inspect(bind).get_columns(table_name)}


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "marketplace_private_conversations" not in inspector.get_table_names():
        op.create_table(
            "marketplace_private_conversations",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("participant_low_user_id", sa.Integer(), nullable=False),
            sa.Column("participant_high_user_id", sa.Integer(), nullable=False),
            sa.Column("clan_id", sa.Integer(), nullable=True),
            sa.Column("scope_key", sa.String(length=48), nullable=False),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="active"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(["participant_low_user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["participant_high_user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["clan_id"], ["clans.id"], ondelete="SET NULL"),
            sa.UniqueConstraint(
                "participant_low_user_id",
                "participant_high_user_id",
                "scope_key",
                name="uq_marketplace_private_conversation_pair_scope_v1",
            ),
        )
    indexes = {item["name"] for item in sa.inspect(bind).get_indexes("marketplace_private_conversations")}
    for name, columns in (
        ("ix_marketplace_private_conversation_low_high_v1", ["participant_low_user_id", "participant_high_user_id"]),
        ("ix_marketplace_private_conversations_scope_key", ["scope_key"]),
    ):
        if name not in indexes:
            op.create_index(name, "marketplace_private_conversations", columns)

    if not _has_column(bind, "marketplace_requests", "private_conversation_id"):
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table("marketplace_requests", recreate="always") as batch_op:
                batch_op.add_column(sa.Column("private_conversation_id", sa.Integer(), nullable=True))
                batch_op.create_foreign_key(
                    "fk_marketplace_requests_private_conversation_v1",
                    "marketplace_private_conversations",
                    ["private_conversation_id"],
                    ["id"],
                    ondelete="SET NULL",
                )
                batch_op.create_index(
                    "ix_marketplace_requests_private_conversation_v1",
                    ["private_conversation_id"],
                )
        else:
            op.add_column(
                "marketplace_requests",
                sa.Column("private_conversation_id", sa.Integer(), nullable=True),
            )
            op.create_foreign_key(
                "fk_marketplace_requests_private_conversation_v1",
                "marketplace_requests",
                "marketplace_private_conversations",
                ["private_conversation_id"],
                ["id"],
                ondelete="SET NULL",
            )
            op.create_index(
                "ix_marketplace_requests_private_conversation_v1",
                "marketplace_requests",
                ["private_conversation_id"],
            )
    if not _has_column(bind, "marketplace_request_responses", "private_conversation_id"):
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table("marketplace_request_responses", recreate="always") as batch_op:
                batch_op.add_column(sa.Column("private_conversation_id", sa.Integer(), nullable=True))
                batch_op.create_foreign_key(
                    "fk_marketplace_responses_private_conversation_v1",
                    "marketplace_private_conversations",
                    ["private_conversation_id"],
                    ["id"],
                    ondelete="SET NULL",
                )
                batch_op.create_index(
                    "ix_marketplace_responses_private_conversation_v1",
                    ["private_conversation_id"],
                )
        else:
            op.add_column(
                "marketplace_request_responses",
                sa.Column("private_conversation_id", sa.Integer(), nullable=True),
            )
            op.create_foreign_key(
                "fk_marketplace_responses_private_conversation_v1",
                "marketplace_request_responses",
                "marketplace_private_conversations",
                ["private_conversation_id"],
                ["id"],
                ondelete="SET NULL",
            )
            op.create_index(
                "ix_marketplace_responses_private_conversation_v1",
                "marketplace_request_responses",
                ["private_conversation_id"],
            )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        drop_private_conversation_schema()
        return
    if _has_column(bind, "marketplace_request_responses", "private_conversation_id"):
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table("marketplace_request_responses", recreate="always") as batch_op:
                batch_op.drop_index("ix_marketplace_responses_private_conversation_v1")
                batch_op.drop_constraint("fk_marketplace_responses_private_conversation_v1", type_="foreignkey")
                batch_op.drop_column("private_conversation_id")
        else:
            op.drop_index("ix_marketplace_responses_private_conversation_v1", table_name="marketplace_request_responses")
            op.drop_constraint("fk_marketplace_responses_private_conversation_v1", "marketplace_request_responses", type_="foreignkey")
            op.drop_column("marketplace_request_responses", "private_conversation_id")
    if _has_column(bind, "marketplace_requests", "private_conversation_id"):
        if bind.dialect.name == "sqlite":
            with op.batch_alter_table("marketplace_requests", recreate="always") as batch_op:
                batch_op.drop_index("ix_marketplace_requests_private_conversation_v1")
                batch_op.drop_constraint("fk_marketplace_requests_private_conversation_v1", type_="foreignkey")
                batch_op.drop_column("private_conversation_id")
        else:
            op.drop_index("ix_marketplace_requests_private_conversation_v1", table_name="marketplace_requests")
            op.drop_constraint("fk_marketplace_requests_private_conversation_v1", "marketplace_requests", type_="foreignkey")
            op.drop_column("marketplace_requests", "private_conversation_id")
    if "marketplace_private_conversations" in sa.inspect(bind).get_table_names():
        op.drop_index("ix_marketplace_private_conversations_scope_key", table_name="marketplace_private_conversations")
        op.drop_index("ix_marketplace_private_conversation_low_high_v1", table_name="marketplace_private_conversations")
        op.drop_table("marketplace_private_conversations")
