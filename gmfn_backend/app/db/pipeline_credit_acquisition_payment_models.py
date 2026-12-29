from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


class PipelineCreditAcquisitionPaymentAttempt(Base):
    __tablename__ = "pipeline_credit_acquisition_payment_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    acquisition_order_id: Mapped[int] = mapped_column(
        ForeignKey("pipeline_credit_acquisition_orders.id", ondelete="CASCADE"), nullable=False
    )
    provider_key: Mapped[str] = mapped_column(String(48), nullable=False)
    merchant_key: Mapped[str] = mapped_column(String(128), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False)
    request_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False)
    provider_session_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    provider_payment_intent_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    provider_event_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="created", server_default="created")
    failure_code: Mapped[Optional[str]] = mapped_column(String(96), nullable=True)
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)

    __table_args__ = (
        UniqueConstraint("acquisition_order_id", "idempotency_key", name="uq_pipeline_credit_acq_payment_idem_v1"),
        UniqueConstraint("provider_session_id", name="uq_pipeline_credit_acq_payment_session_v1"),
        UniqueConstraint("provider_payment_intent_id", name="uq_pipeline_credit_acq_payment_intent_v1"),
        UniqueConstraint("provider_event_id", name="uq_pipeline_credit_acq_payment_event_v1"),
        Index("ix_pipeline_credit_acq_payment_order_v1", "acquisition_order_id"),
        Index("ix_pipeline_credit_acq_payment_status_v1", "provider_key", "status"),
    )

