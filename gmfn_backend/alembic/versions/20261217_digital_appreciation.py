"""add practice-only digital appreciation records

The tables keep purchased Pipeline Credits, gift transactions, creator gift
receipts and free reactions as distinct records. They do not create a cash
wallet or enable monetary redemption.
"""

from alembic import op
import sqlalchemy as sa


revision = "20261217_digital_appreciation"
down_revision = "20261217_vault_logical_container"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "digital_appreciation_emblems",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("label", sa.String(length=80), nullable=False),
        sa.Column("icon_key", sa.String(length=48), nullable=False),
        sa.Column("credit_price", sa.Numeric(18, 2), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="practice"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("code", name="uq_digital_appreciation_emblems_code_v1"),
    )
    op.create_index("ix_digital_appreciation_emblems_code", "digital_appreciation_emblems", ["code"], unique=False)
    op.create_index("ix_digital_appreciation_emblems_status", "digital_appreciation_emblems", ["status"], unique=False)

    op.create_table(
        "creator_gift_accounts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("owner_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="non_cashable"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("owner_user_id", name="uq_creator_gift_accounts_owner_v1"),
    )
    op.create_index("ix_creator_gift_accounts_owner_user_id", "creator_gift_accounts", ["owner_user_id"], unique=False)

    op.create_table(
        "digital_practice_credit_accounts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("owner_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("balance", sa.Numeric(18, 2), nullable=False, server_default="0"),
        sa.Column("version", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="practice_only"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("owner_user_id", name="uq_digital_practice_credit_accounts_owner_v1"),
    )
    op.create_index("ix_digital_practice_credit_accounts_owner_user_id", "digital_practice_credit_accounts", ["owner_user_id"], unique=False)

    op.create_table(
        "digital_practice_credit_ledger_entries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("digital_practice_credit_accounts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("balance_after", sa.Numeric(18, 2), nullable=False),
        sa.Column("entry_type", sa.String(length=32), nullable=False),
        sa.Column("workflow_key", sa.String(length=96), nullable=False),
        sa.Column("idempotency_key", sa.String(length=160), nullable=False),
        sa.Column("reference_type", sa.String(length=64), nullable=True),
        sa.Column("reference_id", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("idempotency_key", name="uq_digital_practice_credit_ledger_idem_v1"),
    )
    op.create_index("ix_digital_practice_credit_ledger_account_v1", "digital_practice_credit_ledger_entries", ["account_id", "created_at"], unique=False)

    op.create_table(
        "digital_gift_transactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("transaction_reference", sa.String(length=96), nullable=False),
        sa.Column("idempotency_key", sa.String(length=160), nullable=False),
        sa.Column("sender_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("recipient_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("emblem_id", sa.Integer(), sa.ForeignKey("digital_appreciation_emblems.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("unit_credit_price", sa.Numeric(18, 2), nullable=False),
        sa.Column("total_credit_price", sa.Numeric(18, 2), nullable=False),
        sa.Column("context_type", sa.String(length=48), nullable=False),
        sa.Column("context_id", sa.String(length=128), nullable=True),
        sa.Column("session_key", sa.String(length=128), nullable=True),
        sa.Column("pipeline_credit_ledger_entry_id", sa.Integer(), nullable=True),
        sa.Column("practice_credit_ledger_entry_id", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("valuation_version", sa.String(length=32), nullable=False, server_default="practice-v1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("idempotency_key", name="uq_digital_gift_transactions_idem_v1"),
        sa.UniqueConstraint("transaction_reference", name="uq_digital_gift_transactions_ref_v1"),
    )
    op.create_index("ix_digital_gift_transactions_sender_user_id", "digital_gift_transactions", ["sender_user_id"], unique=False)
    op.create_index("ix_digital_gift_transactions_recipient_user_id", "digital_gift_transactions", ["recipient_user_id", "created_at"], unique=False)
    op.create_index("ix_digital_gift_transactions_context", "digital_gift_transactions", ["context_type", "context_id", "session_key"], unique=False)
    op.create_index("ix_digital_gift_transactions_status", "digital_gift_transactions", ["status"], unique=False)
    op.create_index("ix_digital_gift_transactions_created_at", "digital_gift_transactions", ["created_at"], unique=False)
    op.create_index("ix_digital_gift_transactions_ledger", "digital_gift_transactions", ["pipeline_credit_ledger_entry_id"], unique=False)
    op.create_index("ix_digital_gift_transactions_practice_ledger", "digital_gift_transactions", ["practice_credit_ledger_entry_id"], unique=False)

    op.create_table(
        "creator_gift_ledger_entries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("gift_account_id", sa.Integer(), sa.ForeignKey("creator_gift_accounts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("gift_transaction_id", sa.Integer(), sa.ForeignKey("digital_gift_transactions.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("recipient_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("emblem_id", sa.Integer(), sa.ForeignKey("digital_appreciation_emblems.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("historical_value", sa.Numeric(18, 2), nullable=False),
        sa.Column("reconciled_value", sa.Numeric(18, 2), nullable=True),
        sa.Column("reconciliation_status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("session_key", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("gift_transaction_id", name="uq_creator_gift_ledger_transaction_v1"),
    )
    op.create_index("ix_creator_gift_ledger_account", "creator_gift_ledger_entries", ["gift_account_id", "created_at"], unique=False)
    op.create_index("ix_creator_gift_ledger_recipient_session", "creator_gift_ledger_entries", ["recipient_user_id", "session_key", "created_at"], unique=False)
    op.create_index("ix_creator_gift_ledger_status", "creator_gift_ledger_entries", ["reconciliation_status"], unique=False)

    op.create_table(
        "digital_free_reactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("reaction_reference", sa.String(length=96), nullable=False),
        sa.Column("idempotency_key", sa.String(length=160), nullable=False),
        sa.Column("sender_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("recipient_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("reaction_code", sa.String(length=48), nullable=False),
        sa.Column("context_type", sa.String(length=48), nullable=False),
        sa.Column("context_id", sa.String(length=128), nullable=True),
        sa.Column("session_key", sa.String(length=128), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="recorded"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("reaction_reference", name="uq_digital_free_reactions_ref_v1"),
        sa.UniqueConstraint("idempotency_key", name="uq_digital_free_reactions_idem_v1"),
    )
    op.create_index("ix_digital_free_reactions_sender", "digital_free_reactions", ["sender_user_id"], unique=False)
    op.create_index("ix_digital_free_reactions_recipient", "digital_free_reactions", ["recipient_user_id", "created_at"], unique=False)
    op.create_index("ix_digital_free_reactions_context", "digital_free_reactions", ["context_type", "context_id", "session_key"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_digital_free_reactions_context", table_name="digital_free_reactions")
    op.drop_index("ix_digital_free_reactions_recipient", table_name="digital_free_reactions")
    op.drop_index("ix_digital_free_reactions_sender", table_name="digital_free_reactions")
    op.drop_table("digital_free_reactions")
    op.drop_index("ix_creator_gift_ledger_status", table_name="creator_gift_ledger_entries")
    op.drop_index("ix_creator_gift_ledger_recipient_session", table_name="creator_gift_ledger_entries")
    op.drop_index("ix_creator_gift_ledger_account", table_name="creator_gift_ledger_entries")
    op.drop_table("creator_gift_ledger_entries")
    op.drop_index("ix_digital_gift_transactions_created_at", table_name="digital_gift_transactions")
    op.drop_index("ix_digital_gift_transactions_status", table_name="digital_gift_transactions")
    op.drop_index("ix_digital_gift_transactions_context", table_name="digital_gift_transactions")
    op.drop_index("ix_digital_gift_transactions_recipient_user_id", table_name="digital_gift_transactions")
    op.drop_index("ix_digital_gift_transactions_sender_user_id", table_name="digital_gift_transactions")
    op.drop_index("ix_digital_gift_transactions_ledger", table_name="digital_gift_transactions")
    op.drop_index("ix_digital_gift_transactions_practice_ledger", table_name="digital_gift_transactions")
    op.drop_table("digital_gift_transactions")
    op.drop_index("ix_digital_practice_credit_ledger_account_v1", table_name="digital_practice_credit_ledger_entries")
    op.drop_table("digital_practice_credit_ledger_entries")
    op.drop_index("ix_digital_practice_credit_accounts_owner_user_id", table_name="digital_practice_credit_accounts")
    op.drop_table("digital_practice_credit_accounts")
    op.drop_index("ix_creator_gift_accounts_owner_user_id", table_name="creator_gift_accounts")
    op.drop_table("creator_gift_accounts")
    op.drop_index("ix_digital_appreciation_emblems_status", table_name="digital_appreciation_emblems")
    op.drop_index("ix_digital_appreciation_emblems_code", table_name="digital_appreciation_emblems")
    op.drop_table("digital_appreciation_emblems")
