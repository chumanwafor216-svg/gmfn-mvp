"""allow user-scoped AI assistance attempts without a Shop"""

from alembic import op
import sqlalchemy as sa


revision = "20261129_global_assistant_scope"
down_revision = "20261128_ai_assistance_attempts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("ai_assistance_attempts") as batch_op:
        batch_op.alter_column(
            "shop_id",
            existing_type=sa.Integer(),
            nullable=True,
        )


def downgrade() -> None:
    op.execute(
        sa.text(
            "DELETE FROM ai_assistance_attempts "
            "WHERE shop_id IS NULL AND feature_key = "
            "'personal_assistant_voice_transcription'"
        )
    )
    with op.batch_alter_table("ai_assistance_attempts") as batch_op:
        batch_op.alter_column(
            "shop_id",
            existing_type=sa.Integer(),
            nullable=False,
        )
