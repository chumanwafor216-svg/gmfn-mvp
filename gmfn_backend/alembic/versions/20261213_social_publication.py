"""add merchant social publication connections and outcomes"""

from alembic import op
import sqlalchemy as sa


revision = "20261213_social_publication"
down_revision = "20261212_recorded_product_inspection"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "social_oauth_sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("state", sa.String(length=128), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("code_verifier_encrypted", sa.Text(), nullable=True),
        sa.Column("provider_token_encrypted", sa.Text(), nullable=True),
        sa.Column("provider_refresh_token_encrypted", sa.Text(), nullable=True),
        sa.Column("token_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("candidate_json", sa.Text(), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("state", name="uq_social_oauth_session_state_v1"),
    )
    op.create_index("ix_social_oauth_sessions_state", "social_oauth_sessions", ["state"], unique=True)
    op.create_index("ix_social_oauth_sessions_user_provider_v1", "social_oauth_sessions", ["user_id", "provider"])

    op.create_table(
        "social_publication_connections",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("destination_kind", sa.String(length=40), nullable=False),
        sa.Column("destination_id", sa.String(length=160), nullable=False),
        sa.Column("destination_name", sa.String(length=200), nullable=False),
        sa.Column("access_token_encrypted", sa.Text(), nullable=False),
        sa.Column("refresh_token_encrypted", sa.Text(), nullable=True),
        sa.Column("token_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("scopes", sa.Text(), nullable=False, server_default=""),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="connected"),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "provider", "destination_id", name="uq_social_publication_connection_v1"),
    )
    op.create_index("ix_social_publication_connections_user_status_v1", "social_publication_connections", ["user_id", "status"])

    op.create_table(
        "social_publications",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("idempotency_key", sa.String(length=160), nullable=False),
        sa.Column("source_type", sa.String(length=40), nullable=False, server_default="public_shop"),
        sa.Column("source_reference", sa.String(length=160), nullable=False),
        sa.Column("canonical_url", sa.Text(), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="created"),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("idempotency_key", name="uq_social_publication_idempotency_v1"),
    )
    op.create_index("ix_social_publications_user_requested_v1", "social_publications", ["user_id", "requested_at"])

    op.create_table(
        "social_publication_attempts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("publication_id", sa.Integer(), sa.ForeignKey("social_publications.id", ondelete="CASCADE"), nullable=False),
        sa.Column("connection_id", sa.Integer(), sa.ForeignKey("social_publication_connections.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="queued"),
        sa.Column("attempt_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("provider_post_id", sa.String(length=255), nullable=True),
        sa.Column("provider_permalink", sa.Text(), nullable=True),
        sa.Column("provider_request_id", sa.String(length=255), nullable=True),
        sa.Column("last_error", sa.Text(), nullable=True),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("publication_id", "connection_id", name="uq_social_publication_attempt_v1"),
    )
    op.create_index("ix_social_publication_attempts_status_v1", "social_publication_attempts", ["status", "updated_at"])

    op.create_table(
        "social_publication_schedules",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("frequency_minutes", sa.Integer(), nullable=False),
        sa.Column("connection_ids_json", sa.Text(), nullable=False),
        sa.Column("source_reference", sa.String(length=160), nullable=False, server_default="public-shop"),
        sa.Column("canonical_url", sa.Text(), nullable=False, server_default=""),
        sa.Column("title", sa.String(length=200), nullable=False, server_default="My GSN Shop"),
        sa.Column("message", sa.Text(), nullable=False, server_default="Open my GSN Shop"),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("next_run_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_social_publication_schedules_due_v1", "social_publication_schedules", ["enabled", "next_run_at"])


def downgrade() -> None:
    op.drop_index("ix_social_publication_schedules_due_v1", table_name="social_publication_schedules")
    op.drop_table("social_publication_schedules")
    op.drop_index("ix_social_publication_attempts_status_v1", table_name="social_publication_attempts")
    op.drop_table("social_publication_attempts")
    op.drop_index("ix_social_publications_user_requested_v1", table_name="social_publications")
    op.drop_table("social_publications")
    op.drop_index("ix_social_publication_connections_user_status_v1", table_name="social_publication_connections")
    op.drop_table("social_publication_connections")
    op.drop_index("ix_social_oauth_sessions_user_provider_v1", table_name="social_oauth_sessions")
    op.drop_index("ix_social_oauth_sessions_state", table_name="social_oauth_sessions")
    op.drop_table("social_oauth_sessions")
