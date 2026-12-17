"""scope protected learning comments to a Vault block

Revision ID: 20261217_vault_discussion_scope
Revises: 20261217_vault_contextual_resources
"""

from alembic import op
import sqlalchemy as sa


revision = "20261217_vault_discussion_scope"
down_revision = "20261217_vault_contextual_resources"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("marketplace_requests") as batch_op:
        batch_op.add_column(sa.Column("vault_block_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            "fk_marketplace_requests_vault_block_id",
            "vault_blocks",
            ["vault_block_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_marketplace_requests_vault_block_id", ["vault_block_id"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("marketplace_requests") as batch_op:
        batch_op.drop_index("ix_marketplace_requests_vault_block_id")
        batch_op.drop_constraint("fk_marketplace_requests_vault_block_id", type_="foreignkey")
        batch_op.drop_column("vault_block_id")
