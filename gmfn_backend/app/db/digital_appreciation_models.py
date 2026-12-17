from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Index, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class DigitalAppreciationEmblem(Base):
    __tablename__ = "digital_appreciation_emblems"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(48), nullable=False, unique=True, index=True)
    label: Mapped[str] = mapped_column(String(80), nullable=False)
    icon_key: Mapped[str] = mapped_column(String(48), nullable=False)
    credit_price: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="practice", server_default="practice", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)


class CreatorGiftAccount(Base):
    __tablename__ = "creator_gift_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="non_cashable", server_default="non_cashable")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)


class DigitalPracticeCreditAccount(Base):
    __tablename__ = "digital_practice_credit_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    balance: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"), server_default="0")
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="practice_only", server_default="practice_only")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)


class DigitalPracticeCreditLedgerEntry(Base):
    __tablename__ = "digital_practice_credit_ledger_entries"

    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_digital_practice_credit_ledger_idem_v1"),
        Index("ix_digital_practice_credit_ledger_account_v1", "account_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("digital_practice_credit_accounts.id", ondelete="CASCADE"), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    balance_after: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    entry_type: Mapped[str] = mapped_column(String(32), nullable=False)
    workflow_key: Mapped[str] = mapped_column(String(96), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False)
    reference_type: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    reference_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now, index=True)


class DigitalGiftTransaction(Base):
    __tablename__ = "digital_gift_transactions"

    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_digital_gift_transactions_idem_v1"),
        UniqueConstraint("transaction_reference", name="uq_digital_gift_transactions_ref_v1"),
        Index("ix_digital_gift_transactions_recipient_v1", "recipient_user_id", "created_at"),
        Index("ix_digital_gift_transactions_context_v1", "context_type", "context_id", "session_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    transaction_reference: Mapped[str] = mapped_column(String(96), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False)
    sender_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    recipient_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    emblem_id: Mapped[int] = mapped_column(ForeignKey("digital_appreciation_emblems.id", ondelete="RESTRICT"), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    unit_credit_price: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    total_credit_price: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    context_type: Mapped[str] = mapped_column(String(48), nullable=False)
    context_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    session_key: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    pipeline_credit_ledger_entry_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    practice_credit_ledger_entry_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending", server_default="pending", index=True)
    valuation_version: Mapped[str] = mapped_column(String(32), nullable=False, default="practice-v1", server_default="practice-v1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now, index=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class CreatorGiftLedgerEntry(Base):
    __tablename__ = "creator_gift_ledger_entries"

    __table_args__ = (
        UniqueConstraint("gift_transaction_id", name="uq_creator_gift_ledger_transaction_v1"),
        Index("ix_creator_gift_ledger_account_v1", "gift_account_id", "created_at"),
        Index("ix_creator_gift_ledger_session_v1", "recipient_user_id", "session_key", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gift_account_id: Mapped[int] = mapped_column(ForeignKey("creator_gift_accounts.id", ondelete="CASCADE"), nullable=False)
    gift_transaction_id: Mapped[int] = mapped_column(ForeignKey("digital_gift_transactions.id", ondelete="RESTRICT"), nullable=False)
    recipient_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    emblem_id: Mapped[int] = mapped_column(ForeignKey("digital_appreciation_emblems.id", ondelete="RESTRICT"), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    historical_value: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    reconciled_value: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    reconciliation_status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending", server_default="pending", index=True)
    session_key: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now, index=True)


class DigitalFreeReaction(Base):
    __tablename__ = "digital_free_reactions"

    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_digital_free_reactions_idem_v1"),
        Index("ix_digital_free_reactions_recipient_v1", "recipient_user_id", "created_at"),
        Index("ix_digital_free_reactions_context_v1", "context_type", "context_id", "session_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    reaction_reference: Mapped[str] = mapped_column(String(96), nullable=False, unique=True)
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False)
    sender_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    recipient_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    reaction_code: Mapped[str] = mapped_column(String(48), nullable=False)
    context_type: Mapped[str] = mapped_column(String(48), nullable=False)
    context_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    session_key: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="recorded", server_default="recorded")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now, index=True)

