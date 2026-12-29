from __future__ import annotations

from datetime import datetime, timezone
import json
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, Numeric, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, synonym

from app.db.database import Base


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


class MerchantStripeAccount(Base):
    __tablename__ = "merchant_stripe_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    merchant_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    connected_account_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    country: Mapped[Optional[str]] = mapped_column(String(2), nullable=True)
    default_currency: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)
    stripe_mode: Mapped[str] = mapped_column(String(8), nullable=False, default="test", server_default="test")
    onboarding_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="pending", server_default="pending", index=True
    )
    details_submitted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    charges_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    payouts_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    livemode: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    last_synced_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)

    __table_args__ = (
        Index("ix_merchant_stripe_accounts_ready_v1", "onboarding_status", "charges_enabled", "payouts_enabled"),
    )


class ProtectedTradePaymentAttempt(Base):
    __tablename__ = "protected_trade_payment_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trade_id: Mapped[int] = mapped_column(
        ForeignKey("protected_trade_records.id", ondelete="CASCADE"), nullable=False, index=True
    )
    buyer_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    seller_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    merchant_stripe_account_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("merchant_stripe_accounts.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    payment_method: Mapped[str] = mapped_column(String(24), nullable=False)
    provider_key: Mapped[str] = mapped_column(String(48), nullable=False, default="stripe-connect", server_default="stripe-connect")
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False)
    request_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False)
    provider_session_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, unique=True)
    provider_payment_intent_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, unique=True)
    provider_event_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, unique=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="created", server_default="created", index=True)
    failure_code: Mapped[Optional[str]] = mapped_column(String(96), nullable=True)
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)

    __table_args__ = (
        UniqueConstraint("trade_id", "idempotency_key", name="uq_protected_trade_payment_attempt_idem_v1"),
        Index("ix_protected_trade_payment_attempt_provider_status_v1", "provider_key", "status"),
    )

    def _get_meta(self) -> Optional[dict]:
        if not self.meta_json:
            return None
        try:
            value = json.loads(self.meta_json)
        except Exception:
            return None
        return value if isinstance(value, dict) else None

    def _set_meta(self, value: Optional[dict]) -> None:
        self.meta_json = json.dumps(value, ensure_ascii=False) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))
