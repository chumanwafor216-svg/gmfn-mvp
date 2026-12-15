"""preserve approved product media lineage"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import (
    drop_product_media_lineage,
    prepare_product_media_lineage,
)


revision = "20261215_public_shop_media_lineage"
down_revision = "20261214_public_guest_notifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        if not migration_preflight_enabled():
            prepare_product_media_lineage()
        return
    existing_columns = {
        column["name"] for column in sa.inspect(bind).get_columns("marketplace_products")
    }
    columns = (
        ("original_image_url", sa.Column("original_image_url", sa.Text(), nullable=True)),
        ("enhanced_image_url", sa.Column("enhanced_image_url", sa.Text(), nullable=True)),
        (
            "media_enhancement_status",
            sa.Column(
                "media_enhancement_status",
                sa.String(length=24),
                nullable=False,
                server_default="not_requested",
            ),
        ),
        (
            "media_enhancement_approved_at",
            sa.Column(
                "media_enhancement_approved_at",
                sa.DateTime(timezone=True),
                nullable=True,
            ),
        ),
        (
            "media_enhancement_reverted_at",
            sa.Column(
                "media_enhancement_reverted_at",
                sa.DateTime(timezone=True),
                nullable=True,
            ),
        ),
    )
    for name, column in columns:
        if name not in existing_columns:
            op.add_column("marketplace_products", column)


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        drop_product_media_lineage()
        return
    op.drop_column("marketplace_products", "media_enhancement_reverted_at")
    op.drop_column("marketplace_products", "media_enhancement_approved_at")
    op.drop_column("marketplace_products", "media_enhancement_status")
    op.drop_column("marketplace_products", "enhanced_image_url")
    op.drop_column("marketplace_products", "original_image_url")
