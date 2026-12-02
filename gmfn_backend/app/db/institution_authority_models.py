from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


class InstitutionClaim(Base):
    """Reviewed claim that a user currently represents an institution."""

    __tablename__ = "institution_claims"
    __table_args__ = (
        CheckConstraint(
            "authority_basis IN ('owner', 'director', 'registrar', 'authorised_representative', 'other')",
            name="ck_institution_claim_authority_basis_v1",
        ),
        CheckConstraint(
            "evidence_type IN ('employment_letter', 'board_resolution', 'government_registry', 'official_email', 'other')",
            name="ck_institution_claim_evidence_type_v1",
        ),
        CheckConstraint(
            "status IN ('submitted', 'approved', 'rejected', 'withdrawn', 'suspended')",
            name="ck_institution_claim_status_v1",
        ),
        CheckConstraint(
            "status NOT IN ('approved', 'rejected', 'suspended') OR "
            "(reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)",
            name="ck_institution_claim_review_v1",
        ),
        CheckConstraint(
            "status != 'approved' OR review_reference IS NOT NULL",
            name="ck_institution_claim_approval_reference_v1",
        ),
        Index(
            "uq_institution_claim_one_approved_v1",
            "institution_profile_id",
            unique=True,
            sqlite_where=text("status = 'approved'"),
            postgresql_where=text("status = 'approved'"),
        ),
        Index(
            "uq_institution_claim_one_open_per_claimant_v1",
            "institution_profile_id",
            "claimant_user_id",
            unique=True,
            sqlite_where=text("status IN ('submitted', 'approved')"),
            postgresql_where=text("status IN ('submitted', 'approved')"),
        ),
        Index("ix_institution_claim_review_queue_v1", "status", "submitted_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    institution_profile_id: Mapped[int] = mapped_column(
        ForeignKey("institution_profiles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    claimant_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    claimant_title: Mapped[str] = mapped_column(String(120), nullable=False)
    authority_basis: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    evidence_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    evidence_summary: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="submitted", server_default="submitted", index=True
    )
    review_reference: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    decision_reason_code: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    reviewed_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    state_changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now(), onupdate=func.now()
    )


class InstitutionOfficerAuthority(Base):
    """Versioned, scoped authority for an institution officer."""

    __tablename__ = "institution_officer_authorities"
    __table_args__ = (
        CheckConstraint(
            "scope IN ('certificate_verification')",
            name="ck_institution_officer_authority_scope_v1",
        ),
        CheckConstraint(
            "status IN ('invited', 'active', 'declined', 'suspended', 'revoked', 'expired')",
            name="ck_institution_officer_authority_status_v1",
        ),
        CheckConstraint(
            "status != 'active' OR accepted_at IS NOT NULL",
            name="ck_institution_officer_authority_acceptance_v1",
        ),
        CheckConstraint(
            "ends_at IS NULL OR ends_at > starts_at",
            name="ck_institution_officer_authority_dates_v1",
        ),
        CheckConstraint("version > 0", name="ck_institution_officer_authority_version_v1"),
        Index(
            "uq_institution_officer_authority_open_scope_v1",
            "institution_profile_id",
            "officer_user_id",
            "scope",
            unique=True,
            sqlite_where=text("status IN ('invited', 'active')"),
            postgresql_where=text("status IN ('invited', 'active')"),
        ),
        Index(
            "ix_institution_officer_authority_effective_v1",
            "institution_profile_id",
            "scope",
            "status",
            "starts_at",
            "ends_at",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    institution_profile_id: Mapped[int] = mapped_column(
        ForeignKey("institution_profiles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    institution_claim_id: Mapped[int] = mapped_column(
        ForeignKey("institution_claims.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    officer_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    scope: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="invited", server_default="invited", index=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    starts_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    ends_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    invited_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    accepted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    state_changed_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    state_changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    reason_code: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now(), onupdate=func.now()
    )


class InstitutionAuthorityEvent(Base):
    """Append-only authority history used by future verification answers."""

    __tablename__ = "institution_authority_events"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ("
            "'claim_submitted', 'claim_approved', 'claim_rejected', 'claim_withdrawn', "
            "'claim_suspended', 'authority_invited', 'authority_accepted', "
            "'authority_declined', 'authority_suspended', 'authority_revoked')",
            name="ck_institution_authority_event_type_v1",
        ),
        Index("ix_institution_authority_event_claim_created_v1", "institution_claim_id", "created_at"),
        Index(
            "ix_institution_authority_event_authority_created_v1",
            "institution_officer_authority_id",
            "created_at",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    institution_profile_id: Mapped[int] = mapped_column(
        ForeignKey("institution_profiles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    institution_claim_id: Mapped[int] = mapped_column(
        ForeignKey("institution_claims.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    institution_officer_authority_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("institution_officer_authorities.id", ondelete="RESTRICT"), nullable=True
    )
    event_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    actor_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    subject_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    authority_version: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    reason_code: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
