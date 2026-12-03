"""add anonymous public discovery enquiries"""

from alembic import op
import sqlalchemy as sa


revision = "20261203_public_discovery_guest_enquiries"
down_revision = "20261202_entrepreneur_market_identity"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "marketplace_public_discovery_enquiries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("publication_public_id", sa.String(length=64), nullable=False),
        sa.Column(
            "product_id",
            sa.Integer(),
            sa.ForeignKey("marketplace_products.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "shop_id",
            sa.Integer(),
            sa.ForeignKey("marketplace_shops.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "seller_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("shop_name_snapshot", sa.String(length=180), nullable=False),
        sa.Column("offer_name_snapshot", sa.String(length=180), nullable=False),
        sa.Column("buyer_name", sa.String(length=120), nullable=False),
        sa.Column("buyer_contact", sa.String(length=120), nullable=False),
        sa.Column("quantity", sa.String(length=80), nullable=False),
        sa.Column("buyer_area", sa.String(length=120), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="new"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint(
            "status IN ('new', 'opened', 'replied', 'closed')",
            name="ck_marketplace_public_discovery_enquiry_status_v1",
        ),
        sa.UniqueConstraint("public_id", name="uq_marketplace_public_discovery_enquiry_public_id_v1"),
    )
    op.create_index(
        "ix_marketplace_public_discovery_enquiry_public_id_v1",
        "marketplace_public_discovery_enquiries",
        ["public_id"],
        unique=False,
    )
    op.create_index(
        "ix_marketplace_public_discovery_enquiry_publication_created_v1",
        "marketplace_public_discovery_enquiries",
        ["publication_public_id", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_marketplace_public_discovery_enquiry_seller_status_v1",
        "marketplace_public_discovery_enquiries",
        ["seller_user_id", "status", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_marketplace_public_discovery_enquiry_seller_status_v1",
        table_name="marketplace_public_discovery_enquiries",
    )
    op.drop_index(
        "ix_marketplace_public_discovery_enquiry_publication_created_v1",
        table_name="marketplace_public_discovery_enquiries",
    )
    op.drop_index(
        "ix_marketplace_public_discovery_enquiry_public_id_v1",
        table_name="marketplace_public_discovery_enquiries",
    )
    op.drop_table("marketplace_public_discovery_enquiries")
