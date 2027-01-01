"""store business identity separately from the existing shop display name"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled

revision = "20270101_shop_business_identity"
down_revision = "20261230_social_community_publishing_hardening"
branch_labels = None
depends_on = None


def _has_column(bind, table_name: str, column_name: str) -> bool:
    return column_name in {item["name"] for item in sa.inspect(bind).get_columns(table_name)}


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    if not _has_column(bind, "marketplace_shops", "business_name"):
        op.add_column(
            "marketplace_shops",
            sa.Column("business_name", sa.String(length=160), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    if _has_column(bind, "marketplace_shops", "business_name"):
        op.drop_column("marketplace_shops", "business_name")
