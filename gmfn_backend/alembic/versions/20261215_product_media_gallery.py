"""add an ordered photo gallery while retaining the legacy cover image"""

import json

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import drop_product_media_lineage

revision = "20261215_product_media_gallery"
down_revision = "20261215_shop_vault_voice_introductions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    columns = {
        column["name"]
        for column in sa.inspect(bind).get_columns("marketplace_products")
    }
    if "image_urls_json" not in columns:
        op.add_column(
            "marketplace_products",
            sa.Column("image_urls_json", sa.Text(), nullable=True),
        )
    rows = bind.execute(
        sa.text(
            "SELECT id, image_url FROM marketplace_products "
            "WHERE image_url IS NOT NULL AND image_urls_json IS NULL"
        )
    ).mappings()
    for row in rows:
        bind.execute(
            sa.text(
                "UPDATE marketplace_products "
                "SET image_urls_json = :image_urls_json WHERE id = :id"
            ),
            {
                "id": row["id"],
                "image_urls_json": json.dumps([str(row["image_url"]).strip()]),
            },
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        drop_product_media_lineage()
        return
    columns = {
        column["name"]
        for column in sa.inspect(bind).get_columns("marketplace_products")
    }
    if "image_urls_json" in columns:
        op.drop_column("marketplace_products", "image_urls_json")
