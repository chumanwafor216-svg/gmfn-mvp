"""add one logical Vault container per merchant shop"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import (
    align_vault_logical_container_sequences,
    drop_vault_logical_container,
)

revision = "20261217_vault_logical_container"
down_revision = "20261215_product_media_gallery"
branch_labels = None
depends_on = None


def _has_table(bind, table_name: str) -> bool:
    return table_name in sa.inspect(bind).get_table_names()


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

    if not _has_table(bind, "vault_containers"):
        op.create_table(
            "vault_containers",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "shop_id",
                sa.Integer(),
                sa.ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("designed_positions", sa.Integer(), nullable=False, server_default="6"),
            sa.Column("released_pilot_positions", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("state", sa.String(length=20), nullable=False, server_default="active"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("shop_id", name="uq_vault_containers_shop_v1"),
        )
        op.create_index("ix_vault_containers_shop_id", "vault_containers", ["shop_id"], unique=False)
        op.create_index("ix_vault_containers_state", "vault_containers", ["state"], unique=False)
        op.create_index("ix_vault_containers_created_at", "vault_containers", ["created_at"], unique=False)

    if _has_table(bind, "vault_blocks") and not _has_column(bind, "vault_blocks", "container_id"):
        with op.batch_alter_table("vault_blocks") as batch_op:
            batch_op.add_column(
                sa.Column(
                    "container_id",
                    sa.Integer(),
                    sa.ForeignKey(
                        "vault_containers.id",
                        name="fk_vault_blocks_container_id_vault_containers",
                        ondelete="SET NULL",
                    ),
                    nullable=True,
                )
            )

    align_vault_logical_container_sequences(bind)

    if _has_table(bind, "vault_blocks") and not _has_index(bind, "vault_blocks", "ix_vault_blocks_container_id"):
        op.create_index("ix_vault_blocks_container_id", "vault_blocks", ["container_id"], unique=False)

    if _has_table(bind, "vault_blocks"):
        op.execute(
            sa.text(
                """
                INSERT INTO vault_containers (
                    shop_id, designed_positions, released_pilot_positions, state
                )
                SELECT DISTINCT shop_id, 6, 1, 'active'
                FROM vault_blocks
                WHERE shop_id IS NOT NULL
                  AND NOT EXISTS (
                      SELECT 1
                      FROM vault_containers existing
                      WHERE existing.shop_id = vault_blocks.shop_id
                  )
                """
            )
        )
        op.execute(
            sa.text(
                """
                UPDATE vault_blocks
                SET container_id = (
                    SELECT vault_containers.id
                    FROM vault_containers
                    WHERE vault_containers.shop_id = vault_blocks.shop_id
                )
                WHERE container_id IS NULL
                """
            )
        )
        op.execute(
            sa.text(
                """
                UPDATE vault_containers
                SET designed_positions = 6,
                    updated_at = CURRENT_TIMESTAMP
                WHERE designed_positions < 6
                """
            )
        )
        op.execute(
            sa.text(
                """
                WITH candidates AS (
                    SELECT
                        container.shop_id,
                        container.id AS container_id,
                        slots.slot_number,
                        ROW_NUMBER() OVER (
                            ORDER BY container.id, slots.slot_number
                        ) AS row_number
                    FROM vault_containers container
                    CROSS JOIN (
                        SELECT 1 AS slot_number
                        UNION ALL SELECT 2
                        UNION ALL SELECT 3
                        UNION ALL SELECT 4
                        UNION ALL SELECT 5
                        UNION ALL SELECT 6
                    ) slots
                    WHERE NOT EXISTS (
                        SELECT 1
                        FROM vault_blocks existing
                        WHERE existing.shop_id = container.shop_id
                          AND existing.slot_number = slots.slot_number
                    )
                ), current_max AS (
                    SELECT COALESCE(MAX(id), 0) AS max_id
                    FROM vault_blocks
                )
                INSERT INTO vault_blocks (id, shop_id, container_id, slot_number, state)
                SELECT current_max.max_id + candidates.row_number,
                       candidates.shop_id,
                       candidates.container_id,
                       candidates.slot_number,
                       'inactive'
                FROM candidates
                CROSS JOIN current_max
                """
            )
        )


def downgrade() -> None:
    bind = op.get_bind()

    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        drop_vault_logical_container()
        return
    if _has_table(bind, "vault_blocks") and _has_index(bind, "vault_blocks", "ix_vault_blocks_container_id"):
        op.drop_index("ix_vault_blocks_container_id", table_name="vault_blocks")
    if _has_table(bind, "vault_blocks") and _has_column(bind, "vault_blocks", "container_id"):
        with op.batch_alter_table("vault_blocks") as batch_op:
            batch_op.drop_column("container_id")
    if _has_table(bind, "vault_containers"):
        op.drop_index("ix_vault_containers_created_at", table_name="vault_containers")
        op.drop_index("ix_vault_containers_state", table_name="vault_containers")
        op.drop_index("ix_vault_containers_shop_id", table_name="vault_containers")
        op.drop_table("vault_containers")
