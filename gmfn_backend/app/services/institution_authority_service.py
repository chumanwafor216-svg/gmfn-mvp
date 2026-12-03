from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import uuid4

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.db.entrepreneur_market_models import EntrepreneurMarketEntry, InstitutionProfile
from app.db.institution_authority_models import (
    InstitutionAuthorityEvent,
    InstitutionClaim,
    InstitutionOfficerAuthority,
)
from app.db.models import User
from app.services.entrepreneur_market_service import (
    EntrepreneurMarketError,
    require_foundation_enabled,
)
from app.services.notification_service import create_notification


AUTHORITY_FLAG = "GSN_INSTITUTION_AUTHORITY_V1_ENABLED"
CERTIFICATE_VERIFICATION_SCOPE = "certificate_verification"


def _truthy(value: str | None) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def require_authority_enabled() -> None:
    require_foundation_enabled()
    if not _truthy(os.getenv(AUTHORITY_FLAG)):
        raise EntrepreneurMarketError(
            "institution_authority_disabled",
            "Institution claim and officer authority are not enabled.",
            status_code=503,
        )


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _iso(value: Optional[datetime]) -> Optional[str]:
    return value.isoformat() if value is not None else None


def _public_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex}"


def _clean_text(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = " ".join(str(value).strip().split())
    return cleaned or None


def _required_text(value: str, *, field: str) -> str:
    cleaned = _clean_text(value)
    if not cleaned:
        raise EntrepreneurMarketError("invalid_field", f"{field} is required.")
    return cleaned


def _profile_or_404(db: Session, public_id: str) -> InstitutionProfile:
    profile = (
        db.query(InstitutionProfile)
        .filter(InstitutionProfile.public_id == str(public_id))
        .one_or_none()
    )
    if profile is None:
        raise EntrepreneurMarketError(
            "institution_profile_not_found",
            "Institution Profile not found.",
            status_code=404,
        )
    entry = db.get(EntrepreneurMarketEntry, profile.entry_id)
    if entry is None or entry.entry_type != "institution":
        raise EntrepreneurMarketError(
            "institution_entry_required",
            "The claim must point to an institution entry.",
            status_code=409,
        )
    if entry.status != "active" or profile.status != "draft":
        raise EntrepreneurMarketError(
            "institution_profile_unavailable",
            "This institution profile is not available for a current authority claim.",
            status_code=409,
        )
    return profile


def _claim_or_404(db: Session, public_id: str) -> InstitutionClaim:
    claim = db.query(InstitutionClaim).filter(InstitutionClaim.public_id == str(public_id)).one_or_none()
    if claim is None:
        raise EntrepreneurMarketError("institution_claim_not_found", "Institution claim not found.", status_code=404)
    return claim


def _authority_or_404(db: Session, public_id: str) -> InstitutionOfficerAuthority:
    authority = (
        db.query(InstitutionOfficerAuthority)
        .filter(InstitutionOfficerAuthority.public_id == str(public_id))
        .one_or_none()
    )
    if authority is None:
        raise EntrepreneurMarketError(
            "institution_officer_authority_not_found",
            "Institution officer authority not found.",
            status_code=404,
        )
    return authority


def _event(
    db: Session,
    *,
    event_type: str,
    claim: InstitutionClaim,
    actor_user_id: int,
    authority: Optional[InstitutionOfficerAuthority] = None,
    subject_user_id: Optional[int] = None,
    reason_code: Optional[str] = None,
) -> InstitutionAuthorityEvent:
    row = InstitutionAuthorityEvent(
        public_id=_public_id("iae"),
        institution_profile_id=claim.institution_profile_id,
        institution_claim_id=claim.id,
        institution_officer_authority_id=authority.id if authority is not None else None,
        event_type=event_type,
        actor_user_id=int(actor_user_id),
        subject_user_id=subject_user_id,
        authority_version=authority.version if authority is not None else None,
        reason_code=_clean_text(reason_code),
    )
    db.add(row)
    return row


def _notify(
    db: Session,
    *,
    user_id: int,
    kind: str,
    title: str,
    message: str,
    action_url: str,
    action_label: str,
) -> None:
    create_notification(
        db,
        user_id=int(user_id),
        kind=kind,
        title=title,
        message=message,
        action_url=action_url,
        action_label=action_label,
        commit=False,
        refresh=False,
    )


def _notify_admins_for_review(db: Session, claim: InstitutionClaim) -> None:
    admin_ids = [row[0] for row in db.query(User.id).filter(func.lower(User.role) == "admin").all()]
    for admin_id in admin_ids:
        _notify(
            db,
            user_id=int(admin_id),
            kind="institution_claim_review",
            title="Institution claim needs review",
            message="A person says they represent an institution. Check the evidence before approving authority.",
            action_url="/app/command-center/institution-claims",
            action_label="Review claim",
        )


def serialize_claim(claim: InstitutionClaim) -> dict[str, Any]:
    return {
        "public_id": claim.public_id,
        "institution_profile_id": claim.institution_profile_id,
        "claimant_user_id": claim.claimant_user_id,
        "claimant_title": claim.claimant_title,
        "authority_basis": claim.authority_basis,
        "evidence_type": claim.evidence_type,
        "evidence_summary": claim.evidence_summary,
        "status": claim.status,
        "review_reference": claim.review_reference,
        "decision_reason_code": claim.decision_reason_code,
        "reviewed_by_user_id": claim.reviewed_by_user_id,
        "submitted_at": _iso(claim.submitted_at),
        "reviewed_at": _iso(claim.reviewed_at),
        "state_changed_at": _iso(claim.state_changed_at),
        "created_at": _iso(claim.created_at),
        "updated_at": _iso(claim.updated_at),
    }


def serialize_authority(db: Session, authority: InstitutionOfficerAuthority) -> dict[str, Any]:
    officer = db.get(User, authority.officer_user_id)
    profile = db.get(InstitutionProfile, authority.institution_profile_id)
    entry = db.get(EntrepreneurMarketEntry, profile.entry_id) if profile is not None else None
    return {
        "public_id": authority.public_id,
        "institution_profile_id": authority.institution_profile_id,
        "institution_claim_id": authority.institution_claim_id,
        "officer_user_id": authority.officer_user_id,
        "officer_email": officer.email if officer is not None else None,
        "officer_display_name": officer.display_name if officer is not None else None,
        "institution_profile_public_id": profile.public_id if profile is not None else None,
        "institution_display_name": (
            (profile.public_display_name or (entry.display_name if entry is not None else None))
            if profile is not None
            else None
        ),
        "scope": authority.scope,
        "status": authority.status,
        "version": authority.version,
        "starts_at": _iso(authority.starts_at),
        "ends_at": _iso(authority.ends_at),
        "accepted_at": _iso(authority.accepted_at),
        "reason_code": authority.reason_code,
        "state_changed_at": _iso(authority.state_changed_at),
        "created_at": _iso(authority.created_at),
        "updated_at": _iso(authority.updated_at),
    }


def search_claimable_institutions(
    db: Session,
    *,
    query: Optional[str],
    limit: int = 8,
) -> list[dict[str, Any]]:
    """Return only the minimum institution identity needed to start an authority claim."""
    require_authority_enabled()
    normalized_query = _clean_text(query)
    rows = (
        db.query(InstitutionProfile, EntrepreneurMarketEntry)
        .join(EntrepreneurMarketEntry, EntrepreneurMarketEntry.id == InstitutionProfile.entry_id)
        .filter(EntrepreneurMarketEntry.entry_type == "institution")
        .filter(EntrepreneurMarketEntry.status == "active")
        .filter(InstitutionProfile.status == "draft")
    )
    if normalized_query:
        pattern = f"%{normalized_query.casefold()}%"
        rows = rows.filter(
            or_(
                func.lower(InstitutionProfile.public_display_name).like(pattern),
                func.lower(InstitutionProfile.legal_name).like(pattern),
                func.lower(EntrepreneurMarketEntry.display_name).like(pattern),
            )
        )
    results = rows.order_by(InstitutionProfile.public_display_name.asc()).limit(max(1, min(limit, 20))).all()
    return [
        {
            "institution_profile_public_id": profile.public_id,
            "institution_display_name": profile.public_display_name or entry.display_name,
            "institution_type": profile.institution_type,
            "country_code": profile.country_code,
        }
        for profile, entry in results
    ]


def submit_claim(
    db: Session,
    *,
    actor_user_id: int,
    institution_profile_public_id: str,
    claimant_title: str,
    authority_basis: str,
    evidence_type: str,
    evidence_summary: str,
) -> InstitutionClaim:
    require_authority_enabled()
    profile = _profile_or_404(db, institution_profile_public_id)
    existing = (
        db.query(InstitutionClaim)
        .filter(InstitutionClaim.institution_profile_id == profile.id)
        .filter(InstitutionClaim.claimant_user_id == int(actor_user_id))
        .filter(InstitutionClaim.status.in_(("submitted", "approved")))
        .one_or_none()
    )
    if existing is not None:
        raise EntrepreneurMarketError(
            "institution_claim_already_open",
            "You already have a current claim for this institution.",
            status_code=409,
        )
    claim = InstitutionClaim(
        public_id=_public_id("icl"),
        institution_profile_id=profile.id,
        claimant_user_id=int(actor_user_id),
        claimant_title=_required_text(claimant_title, field="claimant_title"),
        authority_basis=authority_basis,
        evidence_type=evidence_type,
        evidence_summary=_required_text(evidence_summary, field="evidence_summary"),
        status="submitted",
    )
    db.add(claim)
    db.flush()
    _event(db, event_type="claim_submitted", claim=claim, actor_user_id=actor_user_id)
    _notify_admins_for_review(db, claim)
    db.flush()
    return claim


def list_claims_for_user(db: Session, *, user_id: int) -> list[InstitutionClaim]:
    require_authority_enabled()
    return (
        db.query(InstitutionClaim)
        .filter(InstitutionClaim.claimant_user_id == int(user_id))
        .order_by(InstitutionClaim.submitted_at.desc())
        .all()
    )


def list_review_queue(db: Session) -> list[InstitutionClaim]:
    require_authority_enabled()
    return (
        db.query(InstitutionClaim)
        .filter(InstitutionClaim.status == "submitted")
        .order_by(InstitutionClaim.submitted_at.asc())
        .all()
    )


def review_claim(
    db: Session,
    *,
    claim_public_id: str,
    reviewer_user_id: int,
    decision: str,
    review_reference: Optional[str],
    reason_code: Optional[str],
) -> InstitutionClaim:
    require_authority_enabled()
    claim = _claim_or_404(db, claim_public_id)
    if claim.status != "submitted":
        raise EntrepreneurMarketError(
            "institution_claim_not_reviewable",
            "Only a submitted institution claim can be reviewed.",
            status_code=409,
        )
    now = _now_utc()
    if decision == "approved":
        reference = _required_text(review_reference or "", field="review_reference")
        other_approved = (
            db.query(InstitutionClaim.id)
            .filter(InstitutionClaim.institution_profile_id == claim.institution_profile_id)
            .filter(InstitutionClaim.status == "approved")
            .filter(InstitutionClaim.id != claim.id)
            .first()
        )
        if other_approved is not None:
            raise EntrepreneurMarketError(
                "institution_already_claimed",
                "Suspend the current approved claim before approving a replacement.",
                status_code=409,
            )
        claim.review_reference = reference
        event_type = "claim_approved"
        title = "Institution claim approved"
        message = "Your institution claim is approved. You can now invite an officer for a specific task."
    elif decision == "rejected":
        claim.review_reference = _clean_text(review_reference)
        event_type = "claim_rejected"
        title = "Institution claim needs correction"
        message = "Your institution claim was not approved. Read the reason and submit a corrected claim if appropriate."
    else:
        raise EntrepreneurMarketError("invalid_claim_decision", "Unsupported institution claim decision.")
    claim.status = decision
    claim.decision_reason_code = _clean_text(reason_code)
    claim.reviewed_by_user_id = int(reviewer_user_id)
    claim.reviewed_at = now
    claim.state_changed_at = now
    _event(
        db,
        event_type=event_type,
        claim=claim,
        actor_user_id=reviewer_user_id,
        subject_user_id=claim.claimant_user_id,
        reason_code=reason_code,
    )
    _notify(
        db,
        user_id=claim.claimant_user_id,
        kind="institution_claim_decision",
        title=title,
        message=message,
        action_url="/app/institution-claim",
        action_label="Open institution claim",
    )
    db.flush()
    return claim


def withdraw_claim(db: Session, *, claim_public_id: str, actor_user_id: int) -> InstitutionClaim:
    require_authority_enabled()
    claim = _claim_or_404(db, claim_public_id)
    if claim.claimant_user_id != int(actor_user_id):
        raise EntrepreneurMarketError("institution_claim_forbidden", "You cannot withdraw this claim.", status_code=403)
    if claim.status != "submitted":
        raise EntrepreneurMarketError(
            "institution_claim_not_withdrawable",
            "Only a submitted claim can be withdrawn.",
            status_code=409,
        )
    claim.status = "withdrawn"
    claim.state_changed_at = _now_utc()
    _event(db, event_type="claim_withdrawn", claim=claim, actor_user_id=actor_user_id)
    db.flush()
    return claim


def suspend_claim(
    db: Session,
    *,
    claim_public_id: str,
    reviewer_user_id: int,
    reason_code: Optional[str],
) -> InstitutionClaim:
    require_authority_enabled()
    claim = _claim_or_404(db, claim_public_id)
    if claim.status != "approved":
        raise EntrepreneurMarketError(
            "institution_claim_not_suspendable",
            "Only an approved claim can be suspended.",
            status_code=409,
        )
    now = _now_utc()
    claim.status = "suspended"
    claim.decision_reason_code = _clean_text(reason_code)
    claim.reviewed_by_user_id = int(reviewer_user_id)
    claim.reviewed_at = now
    claim.state_changed_at = now
    _event(
        db,
        event_type="claim_suspended",
        claim=claim,
        actor_user_id=reviewer_user_id,
        subject_user_id=claim.claimant_user_id,
        reason_code=reason_code,
    )
    _notify(
        db,
        user_id=claim.claimant_user_id,
        kind="institution_claim_suspended",
        title="Institution authority suspended",
        message="This institution claim can no longer authorize officers. Existing history remains unchanged.",
        action_url="/app/institution-claim",
        action_label="Review claim",
    )
    db.flush()
    return claim


def invite_officer(
    db: Session,
    *,
    claim_public_id: str,
    actor_user_id: int,
    officer_email: str,
    scope: str,
    starts_at: Optional[datetime],
    ends_at: Optional[datetime],
) -> InstitutionOfficerAuthority:
    require_authority_enabled()
    claim = _claim_or_404(db, claim_public_id)
    if claim.claimant_user_id != int(actor_user_id):
        raise EntrepreneurMarketError("institution_claim_forbidden", "Only the approved claimant can invite officers.", status_code=403)
    if claim.status != "approved":
        raise EntrepreneurMarketError(
            "institution_claim_not_approved",
            "The institution claim must be approved before inviting an officer.",
            status_code=409,
        )
    if scope != CERTIFICATE_VERIFICATION_SCOPE:
        raise EntrepreneurMarketError("institution_authority_scope_not_supported", "This authority scope is not supported.")
    normalized_email = str(officer_email or "").strip().lower()
    officer = db.query(User).filter(func.lower(User.email) == normalized_email).one_or_none()
    if officer is None:
        raise EntrepreneurMarketError(
            "institution_officer_account_required",
            "The officer must have a GSN account before authority can be assigned.",
            status_code=404,
        )
    start = _as_utc(starts_at) if starts_at is not None else _now_utc()
    end = _as_utc(ends_at) if ends_at is not None else None
    if end is not None and end <= start:
        raise EntrepreneurMarketError("invalid_authority_dates", "Authority end date must be later than its start date.")
    existing = (
        db.query(InstitutionOfficerAuthority)
        .filter(InstitutionOfficerAuthority.institution_profile_id == claim.institution_profile_id)
        .filter(InstitutionOfficerAuthority.officer_user_id == officer.id)
        .filter(InstitutionOfficerAuthority.scope == scope)
        .filter(InstitutionOfficerAuthority.status.in_(("invited", "active")))
        .one_or_none()
    )
    if existing is not None:
        raise EntrepreneurMarketError(
            "institution_officer_authority_already_open",
            "This officer already has a current invitation or authority for that task.",
            status_code=409,
        )
    latest_version = (
        db.query(func.max(InstitutionOfficerAuthority.version))
        .filter(InstitutionOfficerAuthority.institution_profile_id == claim.institution_profile_id)
        .filter(InstitutionOfficerAuthority.officer_user_id == officer.id)
        .filter(InstitutionOfficerAuthority.scope == scope)
        .scalar()
        or 0
    )
    authority = InstitutionOfficerAuthority(
        public_id=_public_id("ioa"),
        institution_profile_id=claim.institution_profile_id,
        institution_claim_id=claim.id,
        officer_user_id=officer.id,
        scope=scope,
        status="invited",
        version=int(latest_version) + 1,
        starts_at=start,
        ends_at=end,
        invited_by_user_id=int(actor_user_id),
        state_changed_by_user_id=int(actor_user_id),
    )
    db.add(authority)
    db.flush()
    _event(
        db,
        event_type="authority_invited",
        claim=claim,
        authority=authority,
        actor_user_id=actor_user_id,
        subject_user_id=officer.id,
    )
    _notify(
        db,
        user_id=officer.id,
        kind="institution_officer_invitation",
        title="Institution task invitation",
        message="An approved institution representative invited you to answer certificate verification requests. Accept before you can act.",
        action_url="/app/institution-officer-authority",
        action_label="Review invitation",
    )
    db.flush()
    return authority


def list_authorities_for_claim(
    db: Session,
    *,
    claim_public_id: str,
    actor_user_id: int,
    actor_is_admin: bool,
) -> list[InstitutionOfficerAuthority]:
    require_authority_enabled()
    claim = _claim_or_404(db, claim_public_id)
    if not actor_is_admin and claim.claimant_user_id != int(actor_user_id):
        raise EntrepreneurMarketError("institution_claim_forbidden", "You cannot manage these officers.", status_code=403)
    return (
        db.query(InstitutionOfficerAuthority)
        .filter(InstitutionOfficerAuthority.institution_claim_id == claim.id)
        .order_by(InstitutionOfficerAuthority.created_at.desc())
        .all()
    )


def list_authorities_for_officer(db: Session, *, officer_user_id: int) -> list[InstitutionOfficerAuthority]:
    require_authority_enabled()
    return (
        db.query(InstitutionOfficerAuthority)
        .filter(InstitutionOfficerAuthority.officer_user_id == int(officer_user_id))
        .order_by(InstitutionOfficerAuthority.created_at.desc())
        .all()
    )


def respond_to_invitation(
    db: Session,
    *,
    authority_public_id: str,
    officer_user_id: int,
    response: str,
) -> InstitutionOfficerAuthority:
    require_authority_enabled()
    authority = _authority_or_404(db, authority_public_id)
    if authority.officer_user_id != int(officer_user_id):
        raise EntrepreneurMarketError("institution_authority_forbidden", "This invitation is not yours.", status_code=403)
    if authority.status != "invited":
        raise EntrepreneurMarketError(
            "institution_authority_not_invited",
            "Only a pending invitation can be accepted or declined.",
            status_code=409,
        )
    claim = db.get(InstitutionClaim, authority.institution_claim_id)
    if claim is None or claim.status != "approved":
        raise EntrepreneurMarketError(
            "institution_claim_not_approved",
            "The institution claim is no longer approved.",
            status_code=409,
        )
    now = _now_utc()
    authority.state_changed_by_user_id = int(officer_user_id)
    authority.state_changed_at = now
    if response == "accepted":
        authority.status = "active"
        authority.accepted_at = now
        event_type = "authority_accepted"
    elif response == "declined":
        authority.status = "declined"
        event_type = "authority_declined"
    else:
        raise EntrepreneurMarketError("invalid_authority_response", "Unsupported invitation response.")
    _event(
        db,
        event_type=event_type,
        claim=claim,
        authority=authority,
        actor_user_id=officer_user_id,
        subject_user_id=officer_user_id,
    )
    db.flush()
    return authority


def change_authority_state(
    db: Session,
    *,
    authority_public_id: str,
    actor_user_id: int,
    actor_is_admin: bool,
    status: str,
    reason_code: Optional[str],
) -> InstitutionOfficerAuthority:
    require_authority_enabled()
    authority = _authority_or_404(db, authority_public_id)
    claim = db.get(InstitutionClaim, authority.institution_claim_id)
    if claim is None:
        raise EntrepreneurMarketError("institution_claim_not_found", "Institution claim not found.", status_code=404)
    if not actor_is_admin and claim.claimant_user_id != int(actor_user_id):
        raise EntrepreneurMarketError("institution_authority_forbidden", "You cannot change this authority.", status_code=403)
    if status not in {"suspended", "revoked"}:
        raise EntrepreneurMarketError("invalid_authority_status", "Unsupported authority status.")
    allowed = {"suspended": {"active"}, "revoked": {"invited", "active", "suspended"}}
    if authority.status not in allowed[status]:
        raise EntrepreneurMarketError(
            "institution_authority_state_conflict",
            f"A {authority.status} authority cannot be {status}.",
            status_code=409,
        )
    authority.status = status
    authority.reason_code = _clean_text(reason_code)
    authority.state_changed_by_user_id = int(actor_user_id)
    authority.state_changed_at = _now_utc()
    _event(
        db,
        event_type=f"authority_{status}",
        claim=claim,
        authority=authority,
        actor_user_id=actor_user_id,
        subject_user_id=authority.officer_user_id,
        reason_code=reason_code,
    )
    _notify(
        db,
        user_id=authority.officer_user_id,
        kind="institution_authority_changed",
        title=f"Institution authority {status}",
        message="You can no longer answer new requests under this authority. Earlier history has not been changed.",
        action_url="/app/institution-officer-authority",
        action_label="Review authority",
    )
    db.flush()
    return authority


def require_effective_authority(
    db: Session,
    *,
    officer_user_id: int,
    institution_profile_id: int,
    scope: str,
    at: Optional[datetime] = None,
) -> InstitutionOfficerAuthority:
    """Fail-closed resolver for future institution-issued verification answers."""

    require_authority_enabled()
    effective_at = _as_utc(at) if at is not None else _now_utc()
    authority = (
        db.query(InstitutionOfficerAuthority)
        .join(InstitutionClaim, InstitutionClaim.id == InstitutionOfficerAuthority.institution_claim_id)
        .join(InstitutionProfile, InstitutionProfile.id == InstitutionOfficerAuthority.institution_profile_id)
        .join(EntrepreneurMarketEntry, EntrepreneurMarketEntry.id == InstitutionProfile.entry_id)
        .filter(InstitutionOfficerAuthority.officer_user_id == int(officer_user_id))
        .filter(InstitutionOfficerAuthority.institution_profile_id == int(institution_profile_id))
        .filter(InstitutionOfficerAuthority.scope == str(scope))
        .filter(InstitutionOfficerAuthority.status == "active")
        .filter(InstitutionOfficerAuthority.accepted_at.is_not(None))
        .filter(InstitutionOfficerAuthority.starts_at <= effective_at)
        .filter(
            (InstitutionOfficerAuthority.ends_at.is_(None))
            | (InstitutionOfficerAuthority.ends_at > effective_at)
        )
        .filter(InstitutionClaim.status == "approved")
        .filter(InstitutionProfile.status == "draft")
        .filter(EntrepreneurMarketEntry.status == "active")
        .order_by(InstitutionOfficerAuthority.version.desc())
        .first()
    )
    if authority is None:
        raise EntrepreneurMarketError(
            "institution_authority_not_effective",
            "You do not have current authority for this institution task.",
            status_code=403,
        )
    return authority
