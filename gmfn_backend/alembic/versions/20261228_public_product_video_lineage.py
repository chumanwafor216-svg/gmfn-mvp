"""preserve public product video lineage"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled


revision = "20261228_public_product_video_lineage"
down_revision = "20261228_spotlight_moderation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    existing_columns = {
        column["name"] for column in sa.inspect(bind).get_columns("marketplace_products")
    }
    columns = (
        ("original_video_url", sa.Column("original_video_url", sa.Text(), nullable=True)),
        (
            "compatible_original_video_url",
            sa.Column("compatible_original_video_url", sa.Text(), nullable=True),
        ),
        ("enhanced_video_url", sa.Column("enhanced_video_url", sa.Text(), nullable=True)),
        (
            "video_enhancement_status",
            sa.Column(
                "video_enhancement_status",
                sa.String(length=24),
                nullable=False,
                server_default="not_requested",
            ),
        ),
        (
            "video_enhancement_approved_at",
            sa.Column("video_enhancement_approved_at", sa.DateTime(timezone=True), nullable=True),
        ),
        (
            "video_enhancement_reverted_at",
            sa.Column("video_enhancement_reverted_at", sa.DateTime(timezone=True), nullable=True),
        ),
    )
    for name, column in columns:
        if name not in existing_columns:
            op.add_column("marketplace_products", column)


def downgrade() -> None:
    if (
        op.get_bind().dialect.name == "postgresql"
        and migration_preflight_enabled()
    ):
        return
    for column_name in (
        "video_enhancement_reverted_at",
        "video_enhancement_approved_at",
        "video_enhancement_status",
        "enhanced_video_url",
        "compatible_original_video_url",
        "original_video_url",
    ):
        op.drop_column("marketplace_products", column_name)
