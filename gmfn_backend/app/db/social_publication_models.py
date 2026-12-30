from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Optional

from sqlalchemy import Date, DateTime, ForeignKey, Index, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


class SocialOAuthSession(Base):
    __tablename__ = "social_oauth_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    state: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_subject: Mapped[Optional[str]] = mapped_column(String(160), nullable=True, index=True)
    code_verifier_encrypted: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    provider_token_encrypted: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    provider_refresh_token_encrypted: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    token_expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    candidate_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)

    __table_args__ = (
        Index("ix_social_oauth_sessions_user_provider_v1", "user_id", "provider"),
    )


class SocialPublicationConnection(Base):
    __tablename__ = "social_publication_connections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_subject: Mapped[Optional[str]] = mapped_column(String(160), nullable=True, index=True)
    destination_kind: Mapped[str] = mapped_column(String(40), nullable=False)
    destination_id: Mapped[str] = mapped_column(String(160), nullable=False)
    destination_name: Mapped[str] = mapped_column(String(200), nullable=False)
    access_token_encrypted: Mapped[str] = mapped_column(Text, nullable=False)
    refresh_token_encrypted: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    token_expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    scopes: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="connected", server_default="connected")
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)

    __table_args__ = (
        UniqueConstraint("user_id", "provider", "destination_id", name="uq_social_publication_connection_v1"),
        Index("ix_social_publication_connections_user_status_v1", "user_id", "status"),
    )


class SocialPublication(Base):
    __tablename__ = "social_publications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    source_type: Mapped[str] = mapped_column(String(40), nullable=False, default="public_shop", server_default="public_shop")
    source_reference: Mapped[str] = mapped_column(String(160), nullable=False)
    canonical_url: Mapped[str] = mapped_column(Text, nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    community_ids_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    timezone_name: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC", server_default="UTC")
    tariff_version: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    tariff_unit_credit_cost: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    consent_quote_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("pipeline_credit_service_quotes.id", ondelete="SET NULL"),
        nullable=True,
    )
    consent_snapshot_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    consented_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="created", server_default="created")
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_social_publications_user_requested_v1", "user_id", "requested_at"),
    )


class SocialPublicationAttempt(Base):
    __tablename__ = "social_publication_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    publication_id: Mapped[int] = mapped_column(ForeignKey("social_publications.id", ondelete="CASCADE"), nullable=False)
    connection_id: Mapped[int] = mapped_column(ForeignKey("social_publication_connections.id", ondelete="RESTRICT"), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="queued", server_default="queued")
    attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    provider_post_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    provider_permalink: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    provider_request_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    provider_evidence_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    community_delivery_confirmed_ids_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    delivery_status: Mapped[str] = mapped_column(String(40), nullable=False, default="not_confirmed", server_default="not_confirmed")
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    requested_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)

    __table_args__ = (
        UniqueConstraint("publication_id", "connection_id", name="uq_social_publication_attempt_v1"),
        Index("ix_social_publication_attempts_status_v1", "status", "updated_at"),
    )


class SocialPublicationSchedule(Base):
    __tablename__ = "social_publication_schedules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    frequency_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    connection_ids_json: Mapped[str] = mapped_column(Text, nullable=False)
    community_ids_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    timezone_name: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC", server_default="UTC")
    commitment_days: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    commitment_start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    commitment_end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    run_until_paused: Mapped[bool] = mapped_column(nullable=False, default=False, server_default="false")
    daily_credit_limit: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    tariff_version: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    tariff_unit_credit_cost: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    consent_quote_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("pipeline_credit_service_quotes.id", ondelete="SET NULL"),
        nullable=True,
    )
    consent_snapshot_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    consented_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    pricing_status: Mapped[str] = mapped_column(String(32), nullable=False, default="active", server_default="active")
    source_reference: Mapped[str] = mapped_column(String(160), nullable=False, default="public-shop")
    canonical_url: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False, default="My GSN Shop")
    message: Mapped[str] = mapped_column(Text, nullable=False)
    enabled: Mapped[bool] = mapped_column(nullable=False, default=False, server_default="false")
    next_run_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    last_run_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)

    __table_args__ = (
        Index("ix_social_publication_schedules_due_v1", "enabled", "next_run_at"),
        Index("ix_social_publication_schedules_pricing_status_v1", "pricing_status", "enabled"),
    )


class SocialPublicationCreditReservation(Base):
    __tablename__ = "social_publication_credit_reservations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    publication_id: Mapped[int] = mapped_column(
        ForeignKey("social_publications.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    account_id: Mapped[int] = mapped_column(
        ForeignKey("pipeline_credit_accounts.id", ondelete="RESTRICT"), nullable=False
    )
    reserved_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    credit_market: Mapped[str] = mapped_column(String(32), nullable=False, default="global", server_default="global")
    settled_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"), server_default="0")
    released_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0.00"), server_default="0")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="reserved", server_default="reserved")
    idempotency_key: Mapped[str] = mapped_column(String(192), nullable=False, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    settled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    released_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_social_publication_credit_reservations_account_status_v1", "account_id", "status"),
    )


class SocialPublicationCommunityCharge(Base):
    __tablename__ = "social_publication_community_charges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    reservation_id: Mapped[int] = mapped_column(
        ForeignKey("social_publication_credit_reservations.id", ondelete="CASCADE"), nullable=False
    )
    publication_id: Mapped[int] = mapped_column(
        ForeignKey("social_publications.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="RESTRICT"), nullable=False
    )
    charge_day: Mapped[date] = mapped_column(Date, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("1.00"), server_default="1")
    credit_market: Mapped[str] = mapped_column(String(32), nullable=False, default="global", server_default="global")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending", server_default="pending")
    ledger_entry_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("pipeline_credit_ledger_entries.id", ondelete="SET NULL"), nullable=True
    )
    confirmed_delivery_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "community_domain_id",
            "charge_day",
            name="uq_social_publication_community_charge_day_v1",
        ),
        Index("ix_social_publication_community_charges_publication_v1", "publication_id", "status"),
        Index("ix_social_publication_community_charges_reservation_v1", "reservation_id", "status"),
    )


class SocialPublicationCommunityRoute(Base):
    __tablename__ = "social_publication_community_routes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    publication_id: Mapped[int] = mapped_column(ForeignKey("social_publications.id", ondelete="CASCADE"), nullable=False)
    attempt_id: Mapped[int] = mapped_column(ForeignKey("social_publication_attempts.id", ondelete="CASCADE"), nullable=False)
    connection_id: Mapped[int] = mapped_column(ForeignKey("social_publication_connections.id", ondelete="RESTRICT"), nullable=False)
    community_domain_id: Mapped[int] = mapped_column(ForeignKey("community_domains.id", ondelete="RESTRICT"), nullable=False)
    route_status: Mapped[str] = mapped_column(String(40), nullable=False, default="authorised", server_default="authorised")
    provider_post_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    provider_request_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    provider_evidence_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)

    __table_args__ = (
        UniqueConstraint("publication_id", "attempt_id", "community_domain_id", name="uq_social_publication_community_route_v1"),
        Index("ix_social_publication_community_routes_status_v1", "publication_id", "route_status"),
    )


class SocialDataDeletionRequest(Base):
    __tablename__ = "social_data_deletion_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    confirmation_code: Mapped[str] = mapped_column(String(96), nullable=False, unique=True)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_subject_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="completed", server_default="completed")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=_now_utc)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_social_data_deletion_requests_subject_v1", "provider", "provider_subject_digest"),
    )
