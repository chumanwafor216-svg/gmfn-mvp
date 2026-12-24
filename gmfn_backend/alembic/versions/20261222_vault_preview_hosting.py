"""add creator-funded public Vault preview hosting metadata"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import drop_vault_video_parent_columns


revision = "20261222_vault_preview_hosting"
down_revision = "20261222_vault_video_refund_contract"
branch_labels = None
depends_on = None


def _add_column_if_missing(bind, table_name: str, column: sa.Column) -> None:
    existing_columns = {item["name"] for item in sa.inspect(bind).get_columns(table_name)}
    if column.name not in existing_columns:
        op.add_column(table_name, column)


def upgrade() -> None:
    bind = op.get_bind()
    _add_column_if_missing(
        bind,
        "pipeline_credit_storage_leases",
        sa.Column(
            "service_code",
            sa.String(length=96),
            nullable=False,
            server_default="storage.retained_file",
        ),
    )
    _add_column_if_missing(
        bind,
        "pipeline_credit_storage_leases",
        sa.Column("expected_duration_seconds", sa.Numeric(precision=10, scale=3), nullable=True),
    )
    _add_column_if_missing(
        bind,
        "pipeline_credit_storage_leases",
        sa.Column("actual_duration_seconds", sa.Numeric(precision=10, scale=3), nullable=True),
    )
    _add_column_if_missing(
        bind,
        "pipeline_credit_storage_leases",
        sa.Column("content_sha256", sa.String(length=64), nullable=True),
    )
    _add_column_if_missing(
        bind,
        "pipeline_credit_storage_leases",
        sa.Column("preview_product_id", sa.Integer(), nullable=True),
    )
    _add_column_if_missing(
        bind,
        "pipeline_credit_storage_leases",
        sa.Column("preview_block_id", sa.Integer(), nullable=True),
    )
    _add_column_if_missing(
        bind,
        "pipeline_credit_storage_leases",
        sa.Column("auto_renew_enabled", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
    )
    indexes = {item["name"] for item in sa.inspect(bind).get_indexes("pipeline_credit_storage_leases")}
    if "ix_pipeline_credit_storage_leases_preview_product_id" not in indexes:
        op.create_index(
            "ix_pipeline_credit_storage_leases_preview_product_id",
            "pipeline_credit_storage_leases",
            ["preview_product_id"],
        )
    if "ix_pipeline_credit_storage_leases_preview_block_id" not in indexes:
        op.create_index(
            "ix_pipeline_credit_storage_leases_preview_block_id",
            "pipeline_credit_storage_leases",
            ["preview_block_id"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    if not (bind.dialect.name == "postgresql" and migration_preflight_enabled()):
        drop_vault_video_parent_columns()
    op.drop_index(
        "ix_pipeline_credit_storage_leases_preview_block_id",
        table_name="pipeline_credit_storage_leases",
    )
    op.drop_index(
        "ix_pipeline_credit_storage_leases_preview_product_id",
        table_name="pipeline_credit_storage_leases",
    )
    op.drop_column("pipeline_credit_storage_leases", "auto_renew_enabled")
    op.drop_column("pipeline_credit_storage_leases", "preview_block_id")
    op.drop_column("pipeline_credit_storage_leases", "preview_product_id")
    op.drop_column("pipeline_credit_storage_leases", "content_sha256")
    op.drop_column("pipeline_credit_storage_leases", "actual_duration_seconds")
    op.drop_column("pipeline_credit_storage_leases", "expected_duration_seconds")
    op.drop_column("pipeline_credit_storage_leases", "service_code")
