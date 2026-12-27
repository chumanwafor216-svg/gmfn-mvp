"""add durable idempotency keys for public discovery demands"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled


revision = "20261227_public_discovery_retry_protection"
down_revision = "20261227_commerce_taxonomy_relationships"
branch_labels = None
depends_on = None


def _has_column(bind, table_name: str, column_name: str) -> bool:
    return any(
        column["name"] == column_name
        for column in sa.inspect(bind).get_columns(table_name)
    )


def _has_index(bind, table_name: str, index_name: str) -> bool:
    return any(
        index["name"] == index_name
        for index in sa.inspect(bind).get_indexes(table_name)
    )


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    if not _has_column(bind, "marketplace_public_discovery_enquiries", "idempotency_key"):
        op.add_column(
            "marketplace_public_discovery_enquiries",
            sa.Column("idempotency_key", sa.String(length=160), nullable=True),
        )
    if not _has_index(
        bind,
        "marketplace_public_discovery_enquiries",
        "uq_marketplace_public_discovery_enquiry_idempotency_v1",
    ):
        op.create_index(
            "uq_marketplace_public_discovery_enquiry_idempotency_v1",
            "marketplace_public_discovery_enquiries",
            ["idempotency_key"],
            unique=True,
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    if _has_index(
        bind,
        "marketplace_public_discovery_enquiries",
        "uq_marketplace_public_discovery_enquiry_idempotency_v1",
    ):
        op.drop_index(
            "uq_marketplace_public_discovery_enquiry_idempotency_v1",
            table_name="marketplace_public_discovery_enquiries",
        )
    if _has_column(bind, "marketplace_public_discovery_enquiries", "idempotency_key"):
        op.drop_column("marketplace_public_discovery_enquiries", "idempotency_key")
