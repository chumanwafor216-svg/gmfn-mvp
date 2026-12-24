"""widen marketplace request activity detail for protected purchase context"""

from alembic import op
import sqlalchemy as sa


revision = "20261224_marketplace_request_activity_detail"
down_revision = "20261223_member_commerce_profile"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if op.get_bind().dialect.name == "sqlite":
        with op.batch_alter_table(
            "marketplace_request_activities", recreate="always"
        ) as batch_op:
            batch_op.alter_column(
                "detail",
                existing_type=sa.String(length=240),
                type_=sa.String(length=512),
                existing_nullable=True,
            )
    else:
        op.alter_column(
            "marketplace_request_activities",
            "detail",
            existing_type=sa.String(length=240),
            type_=sa.String(length=512),
            existing_nullable=True,
        )


def downgrade() -> None:
    bind = op.get_bind()
    too_long = bind.execute(
        sa.text(
            """
            SELECT 1
            FROM marketplace_request_activities
            WHERE detail IS NOT NULL AND length(detail) > 240
            LIMIT 1
            """
        )
    ).first()
    if too_long is not None:
        raise RuntimeError(
            "Unsafe marketplace activity rollback refused: detail exceeds 240 characters"
        )
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table(
            "marketplace_request_activities", recreate="always"
        ) as batch_op:
            batch_op.alter_column(
                "detail",
                existing_type=sa.String(length=512),
                type_=sa.String(length=240),
                existing_nullable=True,
            )
    else:
        op.alter_column(
            "marketplace_request_activities",
            "detail",
            existing_type=sa.String(length=512),
            type_=sa.String(length=240),
            existing_nullable=True,
        )
