"""secure WebAuthn passkey credentials and single-use challenges"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled


revision = "20261230_functional_passkeys"
down_revision = "20261229_merchant_checkout"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "webauthn_credentials" not in tables:
        op.create_table(
            "webauthn_credentials",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("credential_id", sa.LargeBinary(), nullable=False),
            sa.Column("public_key", sa.LargeBinary(), nullable=False),
            sa.Column("sign_count", sa.BigInteger(), nullable=False, server_default="0"),
            sa.Column("transports_json", sa.Text(), nullable=True),
            sa.Column("label", sa.String(length=80), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("credential_id", name="uq_webauthn_credentials_credential_id_v1"),
        )
        op.create_index(
            "ix_webauthn_credentials_user_id",
            "webauthn_credentials",
            ["user_id"],
        )
        op.create_index(
            "ix_webauthn_credentials_user_active_v1",
            "webauthn_credentials",
            ["user_id", "revoked_at"],
        )

    if "webauthn_challenges" not in tables:
        op.create_table(
            "webauthn_challenges",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
            sa.Column("operation", sa.String(length=24), nullable=False),
            sa.Column("challenge_hash", sa.String(length=64), nullable=False),
            sa.Column("requester_hash", sa.String(length=64), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("challenge_hash", name="uq_webauthn_challenges_hash_v1"),
        )
        op.create_index(
            "ix_webauthn_challenges_user_id",
            "webauthn_challenges",
            ["user_id"],
        )
        op.create_index(
            "ix_webauthn_challenges_requester_hash",
            "webauthn_challenges",
            ["requester_hash"],
        )
        op.create_index(
            "ix_webauthn_challenges_operation_created_v1",
            "webauthn_challenges",
            ["operation", "created_at"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "webauthn_challenges" in tables:
        op.drop_table("webauthn_challenges")
    if "webauthn_credentials" in tables:
        op.drop_table("webauthn_credentials")
