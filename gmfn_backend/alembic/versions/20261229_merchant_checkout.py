"""merchant-bound protected checkout and payment attempts"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled


revision = "20261229_merchant_checkout"
down_revision = "20261228_public_product_video_lineage"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "merchant_stripe_accounts" not in tables:
        op.create_table(
            "merchant_stripe_accounts",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("merchant_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("connected_account_id", sa.String(length=64), nullable=False),
            sa.Column("country", sa.String(length=2), nullable=True),
            sa.Column("default_currency", sa.String(length=8), nullable=True),
            sa.Column("stripe_mode", sa.String(length=8), nullable=False, server_default="test"),
            sa.Column("onboarding_status", sa.String(length=24), nullable=False, server_default="pending"),
            sa.Column("details_submitted", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("charges_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("payouts_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("livemode", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("merchant_user_id", name="uq_merchant_stripe_accounts_merchant_v1"),
            sa.UniqueConstraint("connected_account_id", name="uq_merchant_stripe_accounts_connected_v1"),
        )
        op.create_index(
            "ix_merchant_stripe_accounts_ready_v1",
            "merchant_stripe_accounts",
            ["onboarding_status", "charges_enabled", "payouts_enabled"],
        )
        op.create_index(
            "ix_merchant_stripe_accounts_merchant_user_id",
            "merchant_stripe_accounts",
            ["merchant_user_id"],
            unique=True,
        )
        op.create_index(
            "ix_merchant_stripe_accounts_connected_account_id",
            "merchant_stripe_accounts",
            ["connected_account_id"],
            unique=True,
        )

    if "protected_trade_payment_attempts" not in tables:
        op.create_table(
            "protected_trade_payment_attempts",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("trade_id", sa.Integer(), sa.ForeignKey("protected_trade_records.id", ondelete="CASCADE"), nullable=False),
            sa.Column("buyer_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
            sa.Column("seller_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
            sa.Column("merchant_stripe_account_id", sa.Integer(), sa.ForeignKey("merchant_stripe_accounts.id", ondelete="RESTRICT"), nullable=True),
            sa.Column("payment_method", sa.String(length=24), nullable=False),
            sa.Column("provider_key", sa.String(length=48), nullable=False, server_default="stripe-connect"),
            sa.Column("idempotency_key", sa.String(length=160), nullable=False),
            sa.Column("request_fingerprint", sa.String(length=64), nullable=False),
            sa.Column("amount_minor", sa.Integer(), nullable=False),
            sa.Column("currency", sa.String(length=8), nullable=False),
            sa.Column("provider_session_id", sa.String(length=128), nullable=True),
            sa.Column("provider_payment_intent_id", sa.String(length=128), nullable=True),
            sa.Column("provider_event_id", sa.String(length=128), nullable=True),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="created"),
            sa.Column("failure_code", sa.String(length=96), nullable=True),
            sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("meta_json", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("trade_id", "idempotency_key", name="uq_protected_trade_payment_attempt_idem_v1"),
            sa.UniqueConstraint("provider_session_id", name="uq_protected_trade_payment_attempt_session_v1"),
            sa.UniqueConstraint("provider_payment_intent_id", name="uq_protected_trade_payment_attempt_intent_v1"),
            sa.UniqueConstraint("provider_event_id", name="uq_protected_trade_payment_attempt_event_v1"),
        )
        op.create_index(
            "ix_protected_trade_payment_attempt_trade_id",
            "protected_trade_payment_attempts",
            ["trade_id"],
        )
        op.create_index(
            "ix_protected_trade_payment_attempt_buyer_user_id",
            "protected_trade_payment_attempts",
            ["buyer_user_id"],
        )
        op.create_index(
            "ix_protected_trade_payment_attempt_seller_user_id",
            "protected_trade_payment_attempts",
            ["seller_user_id"],
        )
        op.create_index(
            "ix_protected_trade_payment_attempt_merchant_stripe_account_id",
            "protected_trade_payment_attempts",
            ["merchant_stripe_account_id"],
        )
        op.create_index(
            "ix_protected_trade_payment_attempt_provider_status_v1",
            "protected_trade_payment_attempts",
            ["provider_key", "status"],
        )

    if "pipeline_credit_acquisition_payment_attempts" not in tables:
        op.create_table(
            "pipeline_credit_acquisition_payment_attempts",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "acquisition_order_id",
                sa.Integer(),
                sa.ForeignKey("pipeline_credit_acquisition_orders.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("provider_key", sa.String(length=48), nullable=False),
            sa.Column("merchant_key", sa.String(length=128), nullable=False),
            sa.Column("idempotency_key", sa.String(length=160), nullable=False),
            sa.Column("request_fingerprint", sa.String(length=64), nullable=False),
            sa.Column("amount_minor", sa.Integer(), nullable=False),
            sa.Column("currency", sa.String(length=8), nullable=False),
            sa.Column("provider_session_id", sa.String(length=128), nullable=True),
            sa.Column("provider_payment_intent_id", sa.String(length=128), nullable=True),
            sa.Column("provider_event_id", sa.String(length=128), nullable=True),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="created"),
            sa.Column("failure_code", sa.String(length=96), nullable=True),
            sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("meta_json", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint(
                "acquisition_order_id", "idempotency_key",
                name="uq_pipeline_credit_acq_payment_idem_v1",
            ),
            sa.UniqueConstraint("provider_session_id", name="uq_pipeline_credit_acq_payment_session_v1"),
            sa.UniqueConstraint("provider_payment_intent_id", name="uq_pipeline_credit_acq_payment_intent_v1"),
            sa.UniqueConstraint("provider_event_id", name="uq_pipeline_credit_acq_payment_event_v1"),
        )
        op.create_index(
            "ix_pipeline_credit_acq_payment_order_v1",
            "pipeline_credit_acquisition_payment_attempts",
            ["acquisition_order_id"],
        )
        op.create_index(
            "ix_pipeline_credit_acq_payment_status_v1",
            "pipeline_credit_acquisition_payment_attempts",
            ["provider_key", "status"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    inspector = sa.inspect(bind)
    if "protected_trade_payment_attempts" in set(inspector.get_table_names()):
        op.drop_table("protected_trade_payment_attempts")
    if "merchant_stripe_accounts" in set(inspector.get_table_names()):
        op.drop_table("merchant_stripe_accounts")
    if "pipeline_credit_acquisition_payment_attempts" in set(inspector.get_table_names()):
        op.drop_table("pipeline_credit_acquisition_payment_attempts")
