"""add bounded AI assistance attempts and allowances"""

from alembic import op
import sqlalchemy as sa


revision = "20261128_ai_assistance_attempts"
down_revision = "20261126_add_demand_response_read_state"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ai_assistance_attempts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("clan_id", sa.Integer(), nullable=True),
        sa.Column("shop_id", sa.Integer(), nullable=False),
        sa.Column("feature_key", sa.String(80), nullable=False),
        sa.Column("client_request_id", sa.String(96), nullable=False),
        sa.Column("source_fingerprint", sa.String(64), nullable=False),
        sa.Column("original_text", sa.Text(), nullable=True),
        sa.Column("suggestion_text", sa.Text(), nullable=True),
        sa.Column("status", sa.String(32), nullable=False),
        sa.Column("provider_key", sa.String(40), nullable=False),
        sa.Column("provider_request_id", sa.String(120), nullable=True),
        sa.Column("provider_attempt_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("rejection_code", sa.String(80), nullable=True),
        sa.Column("result_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("content_purge_after", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["clan_id"], ["clans.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["shop_id"], ["marketplace_shops.id"], ondelete="CASCADE"),
        sa.UniqueConstraint(
            "user_id", "feature_key", "client_request_id", name="uq_ai_assistance_attempt_identity"
        ),
    )
    op.create_index("ix_ai_assistance_attempt_owner_created", "ai_assistance_attempts", ["user_id", "created_at"])
    op.create_index("ix_ai_assistance_attempt_status_expiry", "ai_assistance_attempts", ["status", "result_expires_at"])
    op.create_index("ix_ai_assistance_attempts_source_fingerprint", "ai_assistance_attempts", ["source_fingerprint"])
    op.create_table(
        "ai_assistance_allowances",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("feature_key", sa.String(80), nullable=False),
        sa.Column("scope_type", sa.String(24), nullable=False),
        sa.Column("scope_id", sa.Integer(), nullable=False),
        sa.Column("period_key", sa.String(24), nullable=False),
        sa.Column("used_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("limit_count", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint(
            "feature_key", "scope_type", "scope_id", "period_key",
            name="uq_ai_assistance_allowance_scope_period",
        ),
    )


def downgrade() -> None:
    op.drop_table("ai_assistance_allowances")
    op.drop_index("ix_ai_assistance_attempts_source_fingerprint", table_name="ai_assistance_attempts")
    op.drop_index("ix_ai_assistance_attempt_status_expiry", table_name="ai_assistance_attempts")
    op.drop_index("ix_ai_assistance_attempt_owner_created", table_name="ai_assistance_attempts")
    op.drop_table("ai_assistance_attempts")
