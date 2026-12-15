"""preserve approved product media lineage"""

from alembic import op
import sqlalchemy as sa


revision = "20261215_public_shop_media_lineage"
down_revision = "20261214_public_guest_notifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "marketplace_products",
        sa.Column("original_image_url", sa.Text(), nullable=True),
    )
    op.add_column(
        "marketplace_products",
        sa.Column("enhanced_image_url", sa.Text(), nullable=True),
    )
    op.add_column(
        "marketplace_products",
        sa.Column(
            "media_enhancement_status",
            sa.String(length=24),
            nullable=False,
            server_default="not_requested",
        ),
    )
    op.add_column(
        "marketplace_products",
        sa.Column("media_enhancement_approved_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "marketplace_products",
        sa.Column("media_enhancement_reverted_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("marketplace_products", "media_enhancement_reverted_at")
    op.drop_column("marketplace_products", "media_enhancement_approved_at")
    op.drop_column("marketplace_products", "media_enhancement_status")
    op.drop_column("marketplace_products", "enhanced_image_url")
    op.drop_column("marketplace_products", "original_image_url")
