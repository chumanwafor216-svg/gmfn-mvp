"""allow a governed Vault merchant introduction on existing Shop voice storage"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import drop_vault_shop_voice_parent_kind


revision: str = "20261215_shop_vault_voice_introductions"
down_revision: Union[str, Sequence[str], None] = "20261215_repair_commerce_taxonomy_runtime_access"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("shop_voice_attachments") as batch:
            batch.drop_constraint("ck_shop_voice_parent_kind_v1", type_="check")
            batch.create_check_constraint(
                "ck_shop_voice_parent_kind_v1",
                "parent_kind IN ('shop_welcome', 'vault_welcome', 'shop_update', 'product')",
            )
        return
    op.drop_constraint("ck_shop_voice_parent_kind_v1", "shop_voice_attachments", type_="check")
    op.create_check_constraint(
        "ck_shop_voice_parent_kind_v1",
        "shop_voice_attachments",
        "parent_kind IN ('shop_welcome', 'vault_welcome', 'shop_update', 'product')",
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        drop_vault_shop_voice_parent_kind()
        return
    remaining = bind.execute(
        sa.text(
            "SELECT 1 FROM shop_voice_attachments "
            "WHERE parent_kind = 'vault_welcome' LIMIT 1"
        )
    ).first()
    if remaining is not None:
        raise RuntimeError("Cannot downgrade while Vault voice introductions exist")
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("shop_voice_attachments") as batch:
            batch.drop_constraint("ck_shop_voice_parent_kind_v1", type_="check")
            batch.create_check_constraint(
                "ck_shop_voice_parent_kind_v1",
                "parent_kind IN ('shop_welcome', 'shop_update', 'product')",
            )
        return
    op.drop_constraint("ck_shop_voice_parent_kind_v1", "shop_voice_attachments", type_="check")
    op.create_check_constraint(
        "ck_shop_voice_parent_kind_v1",
        "shop_voice_attachments",
        "parent_kind IN ('shop_welcome', 'shop_update', 'product')",
    )
