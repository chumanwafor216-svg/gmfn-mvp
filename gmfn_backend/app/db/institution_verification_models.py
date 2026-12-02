from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


class InstitutionCertificateClaim(Base):
    """Private certificate details supplied by the requester."""

    __tablename__ = "institution_certificate_claims"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'withdrawn', 'corrected')",
            name="ck_institution_certificate_claim_status_v1",
        ),
        Index("ix_institution_certificate_claim_profile_created_v1", "institution_profile_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    institution_profile_id: Mapped[int] = mapped_column(
        ForeignKey("institution_profiles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    claimant_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    holder_entered_name: Mapped[str] = mapped_column(String(200), nullable=False)
    certificate_reference_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    certificate_reference_last4: Mapped[str] = mapped_column(String(4), nullable=False)
    award_label: Mapped[str] = mapped_column(String(200), nullable=False)
    program_label: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    issue_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    private_evidence_reference: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="active", server_default="active", index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now(), onupdate=func.now()
    )


class InstitutionVerificationRequest(Base):
    """One institution-certificate verification task assigned to one authority version."""

    __tablename__ = "institution_verification_requests"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'responded', 'expired', 'under_review')",
            name="ck_institution_verification_request_status_v1",
        ),
        CheckConstraint("selected_authority_version > 0", name="ck_institution_verification_authority_version_v1"),
        Index("ix_institution_verification_request_task_v1", "selected_authority_id", "status", "expires_at"),
        Index("ix_institution_verification_request_requester_v1", "requester_user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    public_token: Mapped[str] = mapped_column(String(80), nullable=False, unique=True, index=True)
    certificate_claim_id: Mapped[int] = mapped_column(
        ForeignKey("institution_certificate_claims.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    requester_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    institution_profile_id: Mapped[int] = mapped_column(
        ForeignKey("institution_profiles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    selected_authority_id: Mapped[int] = mapped_column(
        ForeignKey("institution_officer_authorities.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    selected_authority_version: Mapped[int] = mapped_column(Integer, nullable=False)
    purpose: Mapped[str] = mapped_column(String(240), nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="pending", server_default="pending", index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now(), onupdate=func.now()
    )


class InstitutionVerificationResponse(Base):
    """The first and only ordinary response for a verification request."""

    __tablename__ = "institution_verification_responses"
    __table_args__ = (
        CheckConstraint(
            "response_type IN ('confirmed_issued', 'not_confirmed', 'unable_to_verify', 'record_needs_correction')",
            name="ck_institution_verification_response_type_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    request_id: Mapped[int] = mapped_column(
        ForeignKey("institution_verification_requests.id", ondelete="RESTRICT"), nullable=False, unique=True, index=True
    )
    officer_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    authority_id: Mapped[int] = mapped_column(
        ForeignKey("institution_officer_authorities.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    authority_version: Mapped[int] = mapped_column(Integer, nullable=False)
    response_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    safe_reason_code: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    private_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    responded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now(), index=True
    )


class InstitutionVerificationOutcome(Base):
    """Current privacy-safe public projection; source history remains in response/review rows."""

    __tablename__ = "institution_verification_outcomes"
    __table_args__ = (
        CheckConstraint(
            "visible_status IN ('pending', 'confirmed_issued', 'not_confirmed', 'unable_to_verify', "
            "'record_needs_correction', 'expired', 'under_review', 'withdrawn')",
            name="ck_institution_verification_outcome_status_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    request_id: Mapped[int] = mapped_column(
        ForeignKey("institution_verification_requests.id", ondelete="RESTRICT"), nullable=False, unique=True, index=True
    )
    visible_status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="pending", server_default="pending", index=True
    )
    safe_summary: Mapped[str] = mapped_column(Text, nullable=False)
    responded_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    recheck_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now(), onupdate=func.now()
    )


class InstitutionVerificationReview(Base):
    """Append-preserving review record used to correct or withdraw a public outcome."""

    __tablename__ = "institution_verification_reviews"
    __table_args__ = (
        CheckConstraint(
            "status IN ('requested', 'resolved')",
            name="ck_institution_verification_review_status_v1",
        ),
        CheckConstraint(
            "resolution_type IS NULL OR resolution_type IN ('confirmed_issued', 'not_confirmed', "
            "'unable_to_verify', 'record_needs_correction', 'withdrawn')",
            name="ck_institution_verification_review_resolution_v1",
        ),
        Index(
            "uq_institution_verification_one_open_review_v1",
            "request_id",
            unique=True,
            sqlite_where=text("status = 'requested'"),
            postgresql_where=text("status = 'requested'"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    request_id: Mapped[int] = mapped_column(
        ForeignKey("institution_verification_requests.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    requested_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    reviewed_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="requested", server_default="requested", index=True
    )
    reason_code: Mapped[str] = mapped_column(String(80), nullable=False)
    private_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    resolution_type: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    resolution_reason_code: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    requested_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
