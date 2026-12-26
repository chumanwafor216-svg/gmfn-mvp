"""add idempotent public discovery enquiry retry binding"""

from alembic import op
import sqlalchemy as sa


revision = "20261226_public_discovery_enquiry_idempotency"
down_revision = "20261225_pool_disbursement_bank_evidence"
branch_labels = None
depends_on = None


def _has_column(bind, table_name: str, column_name: str) -> bool:
    inspector = sa.inspect(bind)
    return any(column["name"] == column_name for column in inspector.get_columns(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    if not _has_column(bind, "marketplace_public_discovery_enquiries", "client_request_id"):
        op.add_column(
            "marketplace_public_discovery_enquiries",
            sa.Column("client_request_id", sa.String(length=96), nullable=True),
        )
    indexes = {item["name"] for item in sa.inspect(bind).get_indexes("marketplace_public_discovery_enquiries")}
    if "uq_marketplace_public_discovery_enquiry_client_request_v1" not in indexes:
        op.create_index(
            "uq_marketplace_public_discovery_enquiry_client_request_v1",
            "marketplace_public_discovery_enquiries",
            ["client_request_id"],
            unique=True,
        )


def downgrade() -> None:
    bind = op.get_bind()
    indexes = {item["name"] for item in sa.inspect(bind).get_indexes("marketplace_public_discovery_enquiries")}
    if "uq_marketplace_public_discovery_enquiry_client_request_v1" in indexes:
        op.drop_index(
            "uq_marketplace_public_discovery_enquiry_client_request_v1",
            table_name="marketplace_public_discovery_enquiries",
        )
    if _has_column(bind, "marketplace_public_discovery_enquiries", "client_request_id"):
        op.drop_column("marketplace_public_discovery_enquiries", "client_request_id")
