"""add an independent written Vault welcome message"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import drop_vault_welcome_message


revision = "20261217_vault_welcome_message"
down_revision = "20261217_digital_appreciation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    inspector = sa.inspect(bind)
    columns = {column["name"] for column in inspector.get_columns("marketplace_shops")}
    if "vault_welcome_message" not in columns:
        op.add_column(
            "marketplace_shops",
            sa.Column("vault_welcome_message", sa.Text(), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        drop_vault_welcome_message()
        return
    inspector = sa.inspect(bind)
    columns = {column["name"] for column in inspector.get_columns("marketplace_shops")}
    if "vault_welcome_message" in columns:
        op.drop_column("marketplace_shops", "vault_welcome_message")
