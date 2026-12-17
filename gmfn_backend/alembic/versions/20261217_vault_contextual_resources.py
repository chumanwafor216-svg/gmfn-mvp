"""add Vault contextual educational resources"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import drop_vault_contextual_resources


revision = "20261217_vault_contextual_resources"
down_revision = "20261217_vault_welcome_message"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    op.create_table(
        "vault_educational_resources",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("block_id", sa.Integer(), sa.ForeignKey("vault_blocks.id", ondelete="CASCADE"), nullable=False),
        sa.Column("shop_id", sa.Integer(), sa.ForeignKey("marketplace_shops.id", ondelete="CASCADE"), nullable=False),
        sa.Column("owner_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(length=180), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("resource_kind", sa.String(length=24), nullable=False),
        sa.Column("access_mode", sa.String(length=24), nullable=False, server_default="protected"),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="published"),
        sa.Column("external_url", sa.Text(), nullable=True),
        sa.Column("storage_ref", sa.Text(), nullable=True),
        sa.Column("original_filename", sa.String(length=255), nullable=True),
        sa.Column("mime_type", sa.String(length=120), nullable=True),
        sa.Column("byte_size", sa.Integer(), nullable=True),
        sa.Column("allow_download", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_vault_educational_resources_id", "vault_educational_resources", ["id"], unique=False)
    op.create_index("ix_vault_resources_block_status", "vault_educational_resources", ["block_id", "status"], unique=False)
    op.create_index("ix_vault_resources_shop_status", "vault_educational_resources", ["shop_id", "status"], unique=False)
    op.create_index("ix_vault_educational_resources_owner_user_id", "vault_educational_resources", ["owner_user_id"], unique=False)
    op.create_index("ix_vault_educational_resources_resource_kind", "vault_educational_resources", ["resource_kind"], unique=False)
    op.create_index("ix_vault_educational_resources_status", "vault_educational_resources", ["status"], unique=False)
    op.create_index("ix_vault_educational_resources_created_at", "vault_educational_resources", ["created_at"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        drop_vault_contextual_resources()
        return
    op.drop_index("ix_vault_educational_resources_created_at", table_name="vault_educational_resources")
    op.drop_index("ix_vault_educational_resources_status", table_name="vault_educational_resources")
    op.drop_index("ix_vault_educational_resources_resource_kind", table_name="vault_educational_resources")
    op.drop_index("ix_vault_educational_resources_owner_user_id", table_name="vault_educational_resources")
    op.drop_index("ix_vault_resources_shop_status", table_name="vault_educational_resources")
    op.drop_index("ix_vault_resources_block_status", table_name="vault_educational_resources")
    op.drop_index("ix_vault_educational_resources_id", table_name="vault_educational_resources")
    op.drop_table("vault_educational_resources")
