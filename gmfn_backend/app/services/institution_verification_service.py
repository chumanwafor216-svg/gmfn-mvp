from __future__ import annotations

import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import uuid4

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.entrepreneur_market_models import EntrepreneurMarketEntry, InstitutionProfile
from app.db.institution_authority_models import InstitutionClaim, InstitutionOfficerAuthority
from app.db.institution_verification_models import (
    InstitutionCertificateClaim,
    InstitutionVerificationOutcome,
    InstitutionVerificationRequest,
    InstitutionVerificationResponse,
    InstitutionVerificationReview,
)
from app.db.models import User
from app.services.entrepreneur_market_service import EntrepreneurMarketError
from app.services.institution_authority_service import (
    CERTIFICATE_VERIFICATION_SCOPE,
    require_authority_enabled,
    require_effective_authority,
)
from app.services.notification_service import create_notification


VERIFICATION_FLAG = "GSN_INSTITUTION_VERIFICATION_V1_ENABLED"
REFERENCE_PEPPER_FLAG = "GSN_INSTITUTION_CERTIFICATE_REFERENCE_PEPPER"
DEFAULT_REQUEST_DAYS = 7
DEFAULT_RECHECK_DAYS = 180
RESPONSE_TYPES = {
    "confirmed_issued",
    "not_confirmed",
    "unable_to_verify",
    "record_needs_correction",
}
REVIEW_RESOLUTION_TYPES = RESPONSE_TYPES | {"withdrawn"}


def _truthy(value: str | None) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def require_verification_enabled() -> None:
    require_authority_enabled()
    if not _truthy(os.getenv(VERIFICATION_FLAG)):
        raise EntrepreneurMarketError(
            "institution_verification_disabled",
            "Institution certificate verification is not enabled.",
            status_code=503,
        )


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _iso(value: Optional[datetime]) -> Optional[str]:
    return _as_utc(value).isoformat() if value is not None else None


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


def _public_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex}"


def _public_token() -> str:
    return uuid4().hex + uuid4().hex


def _hash_certificate_reference(value: str) -> str:
    secret = (
        os.getenv(REFERENCE_PEPPER_FLAG)
        or os.getenv("GSN_ENTREPRENEUR_MARKET_REFERENCE_PEPPER")
        or os.getenv("GMFN_SECRET_KEY")
        or os.getenv("SECRET_KEY")
        or ""
    ).strip()
    if not secret:
        raise EntrepreneurMarketError(
            "institution_certificate_reference_secret_missing",
            "Certificate-reference protection is not configured.",
            status_code=503,
        )
    return hmac.new(secret.encode("utf-8"), value.encode("utf-8"), hashlib.sha256).hexdigest()


def _profile_or_not_connected(db: Session, public_id: str) -> tuple[InstitutionProfile, EntrepreneurMarketEntry]:
    profile = (
        db.query(InstitutionProfile)
        .filter(InstitutionProfile.public_id == str(public_id))
        .one_or_none()
    )
    if profile is None:
        raise EntrepreneurMarketError(
            "institution_not_connected",
            "This institution is not connected for certificate verification.",
            status_code=404,
        )
    entry = db.get(EntrepreneurMarketEntry, profile.entry_id)
    if profile.status != "draft" or entry is None or entry.status != "active":
        raise EntrepreneurMarketError(
            "institution_not_connected",
            "This institution is not connected for certificate verification.",
            status_code=409,
        )
    return profile, entry


def _request_or_404(db: Session, public_id: str) -> InstitutionVerificationRequest:
    request = (
        db.query(InstitutionVerificationRequest)
        .filter(InstitutionVerificationRequest.public_id == str(public_id))
        .one_or_none()
    )
    if request is None:
        raise EntrepreneurMarketError(
            "institution_verification_request_not_found",
            "Institution verification request not found.",
            status_code=404,
        )
    return request


def _claim_for_request(db: Session, request: InstitutionVerificationRequest) -> InstitutionCertificateClaim:
    claim = db.get(InstitutionCertificateClaim, request.certificate_claim_id)
    if claim is None:
        raise EntrepreneurMarketError(
            "institution_certificate_claim_not_found",
            "Certificate claim not found.",
            status_code=404,
        )
    return claim


def _outcome_for_request(db: Session, request: InstitutionVerificationRequest) -> InstitutionVerificationOutcome:
    outcome = (
        db.query(InstitutionVerificationOutcome)
        .filter(InstitutionVerificationOutcome.request_id == int(request.id))
        .one_or_none()
    )
    if outcome is None:
        raise EntrepreneurMarketError(
            "institution_verification_outcome_missing",
            "Institution verification outcome is unavailable.",
            status_code=500,
        )
    return outcome


def _select_effective_authority(
    db: Session,
    *,
    institution_profile_id: int,
    at: Optional[datetime] = None,
) -> InstitutionOfficerAuthority:
    effective_at = _as_utc(at) if at is not None else _now_utc()
    authority = (
        db.query(InstitutionOfficerAuthority)
        .join(InstitutionClaim, InstitutionClaim.id == InstitutionOfficerAuthority.institution_claim_id)
        .join(InstitutionProfile, InstitutionProfile.id == InstitutionOfficerAuthority.institution_profile_id)
        .join(EntrepreneurMarketEntry, EntrepreneurMarketEntry.id == InstitutionProfile.entry_id)
        .filter(InstitutionOfficerAuthority.institution_profile_id == int(institution_profile_id))
        .filter(InstitutionOfficerAuthority.scope == CERTIFICATE_VERIFICATION_SCOPE)
        .filter(InstitutionOfficerAuthority.status == "active")
        .filter(InstitutionOfficerAuthority.accepted_at.is_not(None))
        .filter(InstitutionOfficerAuthority.starts_at <= effective_at)
        .filter(
            or_(
                InstitutionOfficerAuthority.ends_at.is_(None),
                InstitutionOfficerAuthority.ends_at > effective_at,
            )
        )
        .filter(InstitutionClaim.status == "approved")
        .filter(InstitutionProfile.status == "draft")
        .filter(EntrepreneurMarketEntry.status == "active")
        .order_by(InstitutionOfficerAuthority.accepted_at.desc(), InstitutionOfficerAuthority.id.desc())
        .first()
    )
    if authority is None:
        raise EntrepreneurMarketError(
            "institution_not_connected",
            "This institution has no active authorised officer for certificate verification.",
            status_code=409,
        )
    return authority


def _safe_summary(status: str) -> str:
    return {
        "pending": "The institution has not answered this request yet.",
        "confirmed_issued": "The connected institution confirmed that it issued the referenced record.",
        "not_confirmed": "The connected institution did not confirm the referenced record.",
        "unable_to_verify": "The connected institution could not verify the referenced record from the information provided.",
        "record_needs_correction": "The connected institution says the supplied record details need correction before verification.",
        "expired": "The institution did not answer before this request expired.",
        "under_review": "This verification result is under review and should not be treated as final.",
        "withdrawn": "This verification outcome was withdrawn after review.",
    }[status]


def _notify(
    db: Session,
    *,
    user_id: int,
    kind: str,
    title: str,
    message: str,
    action_label: str,
    action_url: str = "/app/notifications",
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


def _notify_admins_for_review(db: Session, request: InstitutionVerificationRequest) -> None:
    for (user_id,) in db.query(User.id).filter(User.role == "admin").all():
        _notify(
            db,
            user_id=int(user_id),
            kind="institution_verification_review_requested",
            title="Institution verification review requested",
            message="A certificate-verification requester has asked for an outcome review.",
            action_label="Open review queue",
            action_url="/app/command-center/institution-verification-reviews",
        )


def _expire_request(db: Session, request: InstitutionVerificationRequest, *, now: Optional[datetime] = None) -> bool:
    effective_now = _as_utc(now) if now is not None else _now_utc()
    if request.status != "pending" or _as_utc(request.expires_at) > effective_now:
        return False
    request.status = "expired"
    outcome = _outcome_for_request(db, request)
    outcome.visible_status = "expired"
    outcome.safe_summary = _safe_summary("expired")
    outcome.responded_at = None
    outcome.recheck_at = None
    return True


def _institution_identity(
    db: Session,
    request: InstitutionVerificationRequest,
) -> tuple[InstitutionProfile, EntrepreneurMarketEntry]:
    profile = db.get(InstitutionProfile, request.institution_profile_id)
    entry = db.get(EntrepreneurMarketEntry, profile.entry_id) if profile is not None else None
    if profile is None or entry is None:
        raise EntrepreneurMarketError(
            "institution_not_connected",
            "This institution is no longer connected for certificate verification.",
            status_code=404,
        )
    return profile, entry


def create_verification_request(
    db: Session,
    *,
    requester_user_id: int,
    institution_profile_public_id: str,
    holder_entered_name: str,
    certificate_reference: str,
    award_label: str,
    program_label: Optional[str],
    issue_date,
    private_evidence_reference: Optional[str],
    purpose: str,
    expires_in_days: int,
) -> InstitutionVerificationRequest:
    require_verification_enabled()
    profile, _entry = _profile_or_not_connected(db, institution_profile_public_id)
    authority = _select_effective_authority(db, institution_profile_id=profile.id)
    reference = _required_text(certificate_reference, field="certificate_reference")
    normalized_reference = reference.upper()
    claim = InstitutionCertificateClaim(
        public_id=_public_id("icert"),
        institution_profile_id=profile.id,
        claimant_user_id=int(requester_user_id),
        holder_entered_name=_required_text(holder_entered_name, field="holder_entered_name"),
        certificate_reference_hash=_hash_certificate_reference(normalized_reference),
        certificate_reference_last4=normalized_reference[-4:],
        award_label=_required_text(award_label, field="award_label"),
        program_label=_clean_text(program_label),
        issue_date=issue_date,
        private_evidence_reference=_clean_text(private_evidence_reference),
        status="active",
    )
    db.add(claim)
    db.flush()
    now = _now_utc()
    request = InstitutionVerificationRequest(
        public_id=_public_id("iver"),
        public_token=_public_token(),
        certificate_claim_id=claim.id,
        requester_user_id=int(requester_user_id),
        institution_profile_id=profile.id,
        selected_authority_id=authority.id,
        selected_authority_version=authority.version,
        purpose=_required_text(purpose, field="purpose"),
        status="pending",
        created_at=now,
        expires_at=now + timedelta(days=max(1, min(int(expires_in_days), 30))),
    )
    db.add(request)
    db.flush()
    db.add(
        InstitutionVerificationOutcome(
            request_id=request.id,
            visible_status="pending",
            safe_summary=_safe_summary("pending"),
        )
    )
    _notify(
        db,
        user_id=authority.officer_user_id,
        kind="institution_verification_task",
        title="Certificate verification needs your answer",
        message="A requester has asked your institution to check a certificate record.",
        action_label="Open verification task",
    )
    db.flush()
    return request


def _private_request_item(db: Session, request: InstitutionVerificationRequest) -> dict[str, Any]:
    claim = _claim_for_request(db, request)
    profile, entry = _institution_identity(db, request)
    outcome = _outcome_for_request(db, request)
    response = (
        db.query(InstitutionVerificationResponse)
        .filter(InstitutionVerificationResponse.request_id == request.id)
        .one_or_none()
    )
    return {
        "request_id": request.public_id,
        "public_token": request.public_token,
        "status": request.status,
        "institution_profile_public_id": profile.public_id,
        "institution_display_name": profile.public_display_name or entry.display_name,
        "holder_entered_name": claim.holder_entered_name,
        "certificate_reference_last4": claim.certificate_reference_last4,
        "award_label": claim.award_label,
        "program_label": claim.program_label,
        "issue_date": claim.issue_date.isoformat() if claim.issue_date else None,
        "private_evidence_reference": claim.private_evidence_reference,
        "purpose": request.purpose,
        "outcome_status": outcome.visible_status,
        "response_type": response.response_type if response else None,
        "created_at": _iso(request.created_at),
        "expires_at": _iso(request.expires_at),
    }


def list_requester_verifications(db: Session, *, requester_user_id: int) -> list[dict[str, Any]]:
    require_verification_enabled()
    rows = (
        db.query(InstitutionVerificationRequest)
        .filter(InstitutionVerificationRequest.requester_user_id == int(requester_user_id))
        .order_by(InstitutionVerificationRequest.created_at.desc())
        .all()
    )
    changed = False
    for request in rows:
        changed = _expire_request(db, request) or changed
    if changed:
        db.flush()
    return [_private_request_item(db, request) for request in rows]


def list_officer_tasks(db: Session, *, officer_user_id: int) -> list[dict[str, Any]]:
    require_verification_enabled()
    now = _now_utc()
    rows = (
        db.query(InstitutionVerificationRequest)
        .join(
            InstitutionOfficerAuthority,
            InstitutionOfficerAuthority.id == InstitutionVerificationRequest.selected_authority_id,
        )
        .filter(InstitutionOfficerAuthority.officer_user_id == int(officer_user_id))
        .filter(InstitutionVerificationRequest.status == "pending")
        .order_by(InstitutionVerificationRequest.created_at.asc())
        .all()
    )
    items: list[dict[str, Any]] = []
    changed = False
    for request in rows:
        if _expire_request(db, request, now=now):
            changed = True
            continue
        try:
            authority = require_effective_authority(
                db,
                officer_user_id=officer_user_id,
                institution_profile_id=request.institution_profile_id,
                scope=CERTIFICATE_VERIFICATION_SCOPE,
                at=now,
            )
        except EntrepreneurMarketError:
            continue
        if authority.id != request.selected_authority_id or authority.version != request.selected_authority_version:
            continue
        items.append(_private_request_item(db, request))
    if changed:
        db.flush()
    return items


def list_open_verification_reviews(
    db: Session,
    *,
    actor_is_admin: bool,
) -> list[dict[str, Any]]:
    require_verification_enabled()
    if not actor_is_admin:
        raise EntrepreneurMarketError(
            "institution_verification_review_forbidden",
            "Only a platform administrator can open this review queue.",
            status_code=403,
        )
    rows = (
        db.query(InstitutionVerificationReview, InstitutionVerificationRequest)
        .join(
            InstitutionVerificationRequest,
            InstitutionVerificationRequest.id == InstitutionVerificationReview.request_id,
        )
        .filter(InstitutionVerificationReview.status == "requested")
        .filter(InstitutionVerificationRequest.status == "under_review")
        .order_by(InstitutionVerificationReview.requested_at.asc())
        .all()
    )
    items: list[dict[str, Any]] = []
    for review, request in rows:
        item = _private_request_item(db, request)
        response = (
            db.query(InstitutionVerificationResponse)
            .filter(InstitutionVerificationResponse.request_id == request.id)
            .one_or_none()
        )
        item["review"] = {
            "review_id": review.public_id,
            "reason_code": review.reason_code,
            "private_note": review.private_note,
            "requested_at": _iso(review.requested_at),
        }
        item["original_response"] = {
            "response_type": response.response_type if response else None,
            "safe_reason_code": response.safe_reason_code if response else None,
            "private_note": response.private_note if response else None,
            "responded_at": _iso(response.responded_at) if response else None,
        }
        items.append(item)
    return items


def respond_to_verification_task(
    db: Session,
    *,
    request_public_id: str,
    officer_user_id: int,
    response_type: str,
    safe_reason_code: Optional[str],
    private_note: Optional[str],
) -> InstitutionVerificationRequest:
    require_verification_enabled()
    request = _request_or_404(db, request_public_id)
    if request.status == "expired":
        raise EntrepreneurMarketError(
            "institution_verification_request_expired",
            "This verification request has expired and cannot be reopened silently.",
            status_code=409,
        )
    if _expire_request(db, request):
        raise EntrepreneurMarketError(
            "institution_verification_request_expired",
            "This verification request has expired and cannot be reopened silently.",
            status_code=409,
        )
    if request.status != "pending":
        raise EntrepreneurMarketError(
            "institution_verification_already_answered",
            "This verification request is no longer awaiting an ordinary response.",
            status_code=409,
        )
    normalized_response = str(response_type or "").strip()
    if normalized_response not in RESPONSE_TYPES:
        raise EntrepreneurMarketError("invalid_institution_verification_response", "Unsupported response type.")
    authority = require_effective_authority(
        db,
        officer_user_id=officer_user_id,
        institution_profile_id=request.institution_profile_id,
        scope=CERTIFICATE_VERIFICATION_SCOPE,
    )
    if authority.id != request.selected_authority_id or authority.version != request.selected_authority_version:
        raise EntrepreneurMarketError(
            "institution_verification_wrong_authority",
            "This request belongs to a different authority assignment.",
            status_code=403,
        )
    existing = (
        db.query(InstitutionVerificationResponse.id)
        .filter(InstitutionVerificationResponse.request_id == request.id)
        .first()
    )
    if existing is not None:
        raise EntrepreneurMarketError(
            "institution_verification_already_answered",
            "This authority has already answered the request.",
            status_code=409,
        )
    now = _now_utc()
    db.add(
        InstitutionVerificationResponse(
            public_id=_public_id("ivres"),
            request_id=request.id,
            officer_user_id=int(officer_user_id),
            authority_id=authority.id,
            authority_version=authority.version,
            response_type=normalized_response,
            safe_reason_code=_clean_text(safe_reason_code),
            private_note=_clean_text(private_note),
            responded_at=now,
        )
    )
    request.status = "responded"
    outcome = _outcome_for_request(db, request)
    outcome.visible_status = normalized_response
    outcome.safe_summary = _safe_summary(normalized_response)
    outcome.responded_at = now
    outcome.recheck_at = now + timedelta(days=DEFAULT_RECHECK_DAYS)
    _notify(
        db,
        user_id=request.requester_user_id,
        kind="institution_verification_answered",
        title="Institution verification answered",
        message="The connected institution has answered your certificate-verification request.",
        action_label="Open verification result",
    )
    db.flush()
    return request


def review_verification_outcome(
    db: Session,
    *,
    request_public_id: str,
    actor_user_id: int,
    actor_is_admin: bool,
    action: str,
    reason_code: str,
    private_note: Optional[str],
    resolution_type: Optional[str],
) -> InstitutionVerificationRequest:
    require_verification_enabled()
    request = _request_or_404(db, request_public_id)
    normalized_reason = _required_text(reason_code, field="reason_code")
    if action == "request_review":
        if actor_is_admin or request.requester_user_id != int(actor_user_id):
            raise EntrepreneurMarketError(
                "institution_verification_review_forbidden",
                "Only the requester can ask for review of this outcome.",
                status_code=403,
            )
        if request.status != "responded":
            raise EntrepreneurMarketError(
                "institution_verification_not_reviewable",
                "Only an answered verification can be reviewed.",
                status_code=409,
            )
        open_review = (
            db.query(InstitutionVerificationReview.id)
            .filter(InstitutionVerificationReview.request_id == request.id)
            .filter(InstitutionVerificationReview.status == "requested")
            .first()
        )
        if open_review is not None:
            raise EntrepreneurMarketError(
                "institution_verification_review_already_open",
                "A review is already open for this verification.",
                status_code=409,
            )
        db.add(
            InstitutionVerificationReview(
                public_id=_public_id("ivrev"),
                request_id=request.id,
                requested_by_user_id=int(actor_user_id),
                status="requested",
                reason_code=normalized_reason,
                private_note=_clean_text(private_note),
            )
        )
        request.status = "under_review"
        outcome = _outcome_for_request(db, request)
        outcome.visible_status = "under_review"
        outcome.safe_summary = _safe_summary("under_review")
        outcome.recheck_at = None
        _notify_admins_for_review(db, request)
        db.flush()
        return request
    if action != "resolve":
        raise EntrepreneurMarketError("invalid_institution_verification_review_action", "Unsupported review action.")
    if not actor_is_admin:
        raise EntrepreneurMarketError(
            "institution_verification_review_forbidden",
            "Only a platform administrator can resolve this review.",
            status_code=403,
        )
    normalized_resolution = str(resolution_type or "").strip()
    if normalized_resolution not in REVIEW_RESOLUTION_TYPES:
        raise EntrepreneurMarketError(
            "invalid_institution_verification_review_resolution",
            "Unsupported review resolution.",
        )
    review = (
        db.query(InstitutionVerificationReview)
        .filter(InstitutionVerificationReview.request_id == request.id)
        .filter(InstitutionVerificationReview.status == "requested")
        .order_by(InstitutionVerificationReview.requested_at.desc())
        .first()
    )
    if review is None or request.status != "under_review":
        raise EntrepreneurMarketError(
            "institution_verification_review_not_open",
            "No open review exists for this verification.",
            status_code=409,
        )
    now = _now_utc()
    review.status = "resolved"
    review.reviewed_by_user_id = int(actor_user_id)
    review.resolution_reason_code = normalized_reason
    review.private_note = _clean_text(private_note) or review.private_note
    review.resolution_type = normalized_resolution
    review.resolved_at = now
    request.status = "responded"
    outcome = _outcome_for_request(db, request)
    outcome.visible_status = normalized_resolution
    outcome.safe_summary = _safe_summary(normalized_resolution)
    outcome.responded_at = now
    outcome.recheck_at = None if normalized_resolution == "withdrawn" else now + timedelta(days=DEFAULT_RECHECK_DAYS)
    _notify(
        db,
        user_id=request.requester_user_id,
        kind="institution_verification_review_resolved",
        title="Institution verification review completed",
        message="The review has updated the public verification outcome without deleting its history.",
        action_label="Open verification result",
    )
    db.flush()
    return request


def public_verification_outcome(db: Session, *, public_token: str) -> dict[str, Any]:
    require_verification_enabled()
    request = (
        db.query(InstitutionVerificationRequest)
        .filter(InstitutionVerificationRequest.public_token == str(public_token))
        .one_or_none()
    )
    if request is None:
        raise EntrepreneurMarketError(
            "institution_verification_not_found",
            "Institution verification record not found.",
            status_code=404,
        )
    if _expire_request(db, request):
        db.flush()
    claim = _claim_for_request(db, request)
    profile, entry = _institution_identity(db, request)
    outcome = _outcome_for_request(db, request)
    return {
        "status": outcome.visible_status,
        "summary": outcome.safe_summary,
        "institution": {
            "name": profile.public_display_name or entry.display_name,
            "profile_public_id": profile.public_id,
        },
        "certificate_reference_fragment": f"...{claim.certificate_reference_last4}",
        "response_date": _iso(outcome.responded_at),
        "request_expires_at": _iso(request.expires_at),
        "recheck_at": _iso(outcome.recheck_at),
        "disclaimer": (
            "This shows the connected institution's recorded response to this reference. "
            "It does not expose private documents, student records, officer identity, or private notes, "
            "and it is not a guarantee by GSN."
        ),
    }
