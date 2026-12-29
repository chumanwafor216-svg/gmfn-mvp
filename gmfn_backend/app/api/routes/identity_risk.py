from __future__ import annotations

import secrets
from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.auth import is_user_activation_pending
from app.core.security import get_password_hash
from app.db.database import get_db
from app.db.models import Clan, ClanJoinRequest, ClanMembership, TrustEvent, User
from app.services.identity_reconciliation_service import reconcile_duplicate_identity
from app.services.identity_service import (
    get_identity_recovery_summary,
    get_identity_risk_summary,
    list_identity_risks,
    register_identity_observation,
    upsert_identity_recovery_profile,
    verify_identity_recovery_profile,
)
from app.services.passkey_service import issue_passkey_reverification_grant
from app.services.trust_events_services import build_trust_meta, log_trust_event

router = APIRouter(prefix="/identity-risk", tags=["identity-risk"])
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)


def _require_admin(current_user: User) -> None:
    if (getattr(current_user, "role", "") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Admin only")


def _clean_phone_query(value: object) -> str:
    return "".join(
        ch for ch in str(value or "").strip() if ch.isdigit() or ch == "+"
    )


def _phone_query_candidates(value: object) -> list[str]:
    cleaned = _clean_phone_query(value)
    candidates = [cleaned]
    if cleaned.startswith("00") and len(cleaned) > 4:
        candidates.append(f"+{cleaned[2:]}")
    if cleaned.startswith("+"):
        candidates.append(cleaned.replace("+", "00", 1))
    if cleaned.isdigit() and cleaned.startswith("0") and len(cleaned) == 11:
        national = cleaned[1:]
        candidates.append(f"+44{national}")
        candidates.append(f"+234{national}")
    return [item for index, item in enumerate(candidates) if item and item not in candidates[:index]]


def _reject_bool_float_integer(value: Any, field_name: str) -> Any:
    if value is None:
        return value
    if isinstance(value, bool):
        raise ValueError(f"{field_name} must be an integer, not a boolean.")
    if isinstance(value, float):
        raise ValueError(f"{field_name} must be an integer, not a float.")
    return value


def _reject_non_text_value(value: Any, field_name: str) -> Any:
    if value is None:
        return value
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")
    return value


def _reject_non_bool_value(value: Any, field_name: str) -> Any:
    if isinstance(value, bool):
        return value
    raise ValueError(f"{field_name} must be a boolean.")


def _iso(value: Any) -> str | None:
    return value.isoformat() if value else None


def _join_request_counts(db: Session, user_id: int) -> dict[str, int]:
    rows = (
        db.query(ClanJoinRequest.status)
        .filter(ClanJoinRequest.applicant_user_id == int(user_id))
        .all()
    )
    counts: dict[str, int] = {}
    for row in rows:
        status = str(row[0] or "unknown")
        counts[status] = counts.get(status, 0) + 1
    return counts


def _primary_membership_clan_id(db: Session, user_id: int) -> int | None:
    row = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == int(user_id),
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.id.asc())
        .first()
    )
    return int(row.clan_id) if row else None


def _identity_recovery_admin_state(
    db: Session,
    *,
    user_id: int,
    activation_pending: bool,
    phone_verified: bool,
) -> dict[str, Any]:
    recovery = get_identity_recovery_summary(db, user_id=int(user_id))
    configured = bool(recovery.get("configured"))
    locked = bool(recovery.get("locked"))

    if activation_pending:
        status_label = "Activation pending"
        recommended_first_step = (
            "Complete the original join/create activation path before password recovery."
        )
    elif not phone_verified:
        status_label = "Phone not verified"
        recommended_first_step = (
            "Confirm phone ownership before self-service password recovery can continue."
        )
    elif not configured:
        status_label = "Manual review required"
        recommended_first_step = (
            "Private recovery is not set. Owner or GSN support must review this account."
        )
    elif locked:
        status_label = "Recovery locked"
        recommended_first_step = (
            "Wait for the recovery lock to clear before the member retries recovery."
        )
    else:
        status_label = "Self-service ready"
        recommended_first_step = "Use password recovery from Sign in to GSN."

    return {
        "configured": configured,
        "locked": locked,
        "failed_attempts": int(recovery.get("failed_attempts") or 0),
        "last_verified_at": recovery.get("last_verified_at"),
        "locked_until": recovery.get("locked_until"),
        "status_label": status_label,
        "recommended_first_step": recommended_first_step,
    }


def _identity_lineage_row(db: Session, user: User) -> dict[str, Any]:
    user_id = int(user.id)
    active_memberships = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == user_id,
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.created_at.desc(), ClanMembership.id.desc())
        .all()
    )
    created_communities = (
        db.query(Clan)
        .filter(Clan.created_by_user_id == user_id)
        .order_by(Clan.created_at.desc(), Clan.id.desc())
        .limit(10)
        .all()
    )
    pending_join_count = (
        db.query(ClanJoinRequest)
        .filter(
            ClanJoinRequest.applicant_user_id == user_id,
            ClanJoinRequest.status == "pending",
        )
        .count()
    )
    activation_pending = is_user_activation_pending(user)
    phone_verified = bool(getattr(user, "phone_e164", None) and getattr(user, "phone_verified_at", None))
    private_recovery = _identity_recovery_admin_state(
        db,
        user_id=user_id,
        activation_pending=activation_pending,
        phone_verified=phone_verified,
    )
    if activation_pending and pending_join_count:
        protection_state = "pending_join_or_create"
        recommended_first_step = "Open the original join/create activation path before moving this phone."
    elif activation_pending:
        protection_state = "pending_identity"
        recommended_first_step = "Review whether this is abandoned before any admin release."
    else:
        protection_state = "active_or_protected"
        recommended_first_step = "Sign in to this GSN ID, or merge only after ownership checks."

    return {
        "user_id": user_id,
        "gmfn_id": getattr(user, "gmfn_id", None),
        "email": getattr(user, "email", None),
        "display_name": getattr(user, "display_name", None),
        "role": getattr(user, "role", None),
        "phone_e164": getattr(user, "phone_e164", None),
        "phone_verified": phone_verified,
        "phone_verified_at": _iso(getattr(user, "phone_verified_at", None)),
        "activation_pending": activation_pending,
        "private_recovery": private_recovery,
        "protection_state": protection_state,
        "recommended_first_step": recommended_first_step,
        "active_membership_count": len(active_memberships),
        "pending_join_request_count": int(pending_join_count),
        "join_request_counts": _join_request_counts(db, user_id),
        "created_community_count": (
            db.query(Clan)
            .filter(Clan.created_by_user_id == user_id)
            .count()
        ),
        "memberships": [
            {
                "clan_id": int(row.clan_id),
                "role": row.role,
                "created_at": _iso(row.created_at),
            }
            for row in active_memberships[:10]
        ],
        "created_communities": [
            {
                "id": int(row.id),
                "name": row.name,
                "community_code": row.community_code,
                "status": row.status,
                "created_at": _iso(row.created_at),
            }
            for row in created_communities
        ],
    }


class RecoveryQuestionIn(BaseModel):
    prompt: str = Field(..., min_length=4, max_length=180)
    answer: str = Field(..., min_length=2, max_length=180)

    @field_validator("prompt", "answer", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)


class RecoverySetupIn(BaseModel):
    questions: list[RecoveryQuestionIn] = Field(..., min_length=3, max_length=3)


class RecoveryVerifyIn(BaseModel):
    answers: list[str] = Field(..., min_length=3, max_length=3)
    operation: str | None = Field(default=None, max_length=64)

    @field_validator("answers", mode="before")
    @classmethod
    def _reject_non_text_answers(cls, value: Any) -> Any:
        if not isinstance(value, list):
            return value
        for answer in value:
            _reject_non_text_value(answer, "answers")
        return value


class AdminIdentityReconcileIn(BaseModel):
    canonical_user_id: int | None = Field(default=None, ge=1)
    canonical_gmfn_id: str | None = Field(default=None, min_length=6, max_length=64)
    duplicate_user_id: int | None = Field(default=None, ge=1)
    duplicate_gmfn_id: str | None = Field(default=None, min_length=6, max_length=64)
    owner_confirmed: bool = False
    execute: bool = False
    reviewer_note: str | None = Field(default=None, max_length=600)

    @field_validator("canonical_user_id", "duplicate_user_id", mode="before")
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_float_integer(value, info.field_name)

    @field_validator("canonical_gmfn_id", "duplicate_gmfn_id", "reviewer_note", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)

    @field_validator("owner_confirmed", "execute", mode="before")
    @classmethod
    def _reject_non_bool_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_bool_value(value, info.field_name)


class AdminManualRecoveryResetIn(BaseModel):
    gmfn_id: str = Field(..., min_length=6, max_length=64)
    phone_e164: str | None = Field(default=None, max_length=40)
    owner_proof_confirmed: bool = False
    stale_phone_review_confirmed: bool = False
    reviewer_note: str = Field(..., min_length=8, max_length=600)

    @field_validator("gmfn_id", "phone_e164", "reviewer_note", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)

    @field_validator("owner_proof_confirmed", "stale_phone_review_confirmed", mode="before")
    @classmethod
    def _reject_non_bool_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_bool_value(value, info.field_name)


def _temporary_recovery_password() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    blocks = [
        "".join(secrets.choice(alphabet) for _ in range(4)),
        "".join(secrets.choice(alphabet) for _ in range(4)),
        "".join(secrets.choice(alphabet) for _ in range(4)),
    ]
    return "GSN-" + "-".join(blocks)


def _gsn_id_candidates(value: object) -> list[str]:
    raw = str(value or "").strip().upper()
    if not raw:
        return []

    suffix = raw
    for prefix in ("GSN-GMFN-U-", "GMFN-GSN-U-", "GMFN-U-", "GSN-U-", "GEN-U-", "U-"):
        if suffix.startswith(prefix):
            suffix = suffix[len(prefix):]
            break

    candidates = [
        raw,
        f"GMFN-U-{suffix}",
        f"GSN-U-{suffix}",
        f"GSN-GMFN-U-{suffix}",
    ]
    return [
        item
        for index, item in enumerate(candidates)
        if item and item not in candidates[:index]
    ]


def _basic_user_snapshot(user: User) -> dict[str, Any]:
    return {
        "user_id": int(user.id),
        "gmfn_id": getattr(user, "gmfn_id", None),
        "email": getattr(user, "email", None),
        "display_name": getattr(user, "display_name", None),
        "phone_e164": getattr(user, "phone_e164", None),
        "phone_verified": bool(
            getattr(user, "phone_e164", None)
            and getattr(user, "phone_verified_at", None)
        ),
    }


def _already_reconciled_duplicate_payload(
    db: Session,
    *,
    canonical_user: User,
    duplicate_gmfn_id: str | None,
    owner_confirmed: bool,
    execute: bool,
) -> dict[str, Any] | None:
    candidate_ids = {item.upper() for item in _gsn_id_candidates(duplicate_gmfn_id)}
    if not candidate_ids:
        return None

    rows = (
        db.query(TrustEvent)
        .filter(
            TrustEvent.event_type == "identity.duplicate_reconciled",
            TrustEvent.subject_user_id == int(canonical_user.id),
        )
        .order_by(TrustEvent.id.desc())
        .limit(50)
        .all()
    )

    for event in rows:
        meta = event.meta or {}
        duplicate_payload = meta.get("duplicate_user") if isinstance(meta, dict) else None
        if not isinstance(duplicate_payload, dict):
            continue
        before = duplicate_payload.get("before")
        after = duplicate_payload.get("after")
        before_id = (
            str((before or {}).get("gmfn_id") or "").strip().upper()
            if isinstance(before, dict)
            else ""
        )
        after_id = (
            str((after or {}).get("gmfn_id") or "").strip().upper()
            if isinstance(after, dict)
            else ""
        )
        if before_id not in candidate_ids and after_id not in candidate_ids:
            continue

        return {
            "ok": True,
            "mode": "already_reconciled",
            "owner_confirmed": bool(owner_confirmed),
            "canonical_user": _basic_user_snapshot(canonical_user),
            "duplicate_user": duplicate_payload,
            "operations": [],
            "audit_event_id": int(event.id),
            "warning": (
                "This duplicate GSN ID was already retired into the canonical "
                "identity. Do not run merge again. If the member cannot sign in, "
                "use Exact GSN ID recovery to issue a temporary password for the "
                "surviving canonical GSN ID."
            ),
            "next_action": "manual_recovery_reset",
            "execute_requested": bool(execute),
        }

    return None

def _resolve_reconcile_user(
    db: Session,
    *,
    user_id: int | None,
    gmfn_id: str | None,
    label: str,
) -> User:
    if user_id is None and not str(gmfn_id or "").strip():
        raise HTTPException(
            status_code=400,
            detail=f"{label} user_id or gmfn_id is required",
        )

    query = db.query(User)
    if user_id is not None:
        user = query.filter(User.id == int(user_id)).first()
    else:
        candidate_ids = _gsn_id_candidates(gmfn_id)
        user = query.filter(User.gmfn_id.in_(candidate_ids)).first()

    if user is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"{label} user was not found. Check the GSN ID spelling "
                "(GSN, not GEN). If this duplicate was already merged, use "
                "Exact GSN ID recovery for the surviving account."
            ),
        )
    return user


def _resolve_manual_recovery_user(
    db: Session,
    *,
    gmfn_id: str,
    phone_e164: str | None,
) -> User:
    candidate_ids = _gsn_id_candidates(gmfn_id)
    user = (
        db.query(User)
        .filter(User.gmfn_id.in_(candidate_ids))
        .with_for_update()
        .first()
    )
    if user is None:
        raise HTTPException(status_code=404, detail="No active GSN identity matches that GSN ID.")

    recorded_phone = _clean_phone_query(getattr(user, "phone_e164", None))
    phone_candidates = _phone_query_candidates(phone_e164)
    if recorded_phone:
        if not phone_candidates:
            raise HTTPException(
                status_code=400,
                detail="Recorded phone is required for this GSN identity.",
            )
        if recorded_phone not in {_clean_phone_query(item) for item in phone_candidates}:
            raise HTTPException(
                status_code=404,
                detail="No active GSN identity matches that GSN ID and recorded phone.",
            )

    return user


@router.post("/observe")
def observe_identity(
    request: Request,
    client_hint: str | None = Header(default=None, alias="X-Client-Fingerprint"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    return register_identity_observation(
        db,
        user_id=int(current_user.id),
        user_agent=request.headers.get("user-agent"),
        ip_address=request.client.host if request.client else None,
        client_hint=client_hint,
    )


@router.get("/me")
def my_identity_risk(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    return get_identity_risk_summary(
        db,
        user_id=int(current_user.id),
    )


@router.get("/recovery/me")
def my_identity_recovery(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    return get_identity_recovery_summary(
        db,
        user_id=int(current_user.id),
    )


@router.post("/recovery/setup")
def setup_identity_recovery(
    payload: RecoverySetupIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    try:
        return upsert_identity_recovery_profile(
            db,
            user_id=int(current_user.id),
            prompts_and_answers=[item.model_dump() for item in payload.questions],
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/recovery/verify")
def verify_identity_recovery(
    payload: RecoveryVerifyIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    access_token: str | None = Depends(oauth2_scheme),
) -> Dict[str, Any]:
    operation = str(payload.operation or "").strip()
    if operation and operation != "passkey_management":
        raise HTTPException(status_code=400, detail="Unsupported recovery operation.")
    try:
        result = verify_identity_recovery_profile(
            db,
            user_id=int(current_user.id),
            answers=[str(item or "").strip() for item in payload.answers],
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except PermissionError as exc:
        raise HTTPException(status_code=423, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if result.get("verified") and operation == "passkey_management":
        if not access_token:
            raise HTTPException(status_code=401, detail="An authenticated session is required for passkey verification.")
        result["passkey_reverification_token"] = issue_passkey_reverification_grant(
            db,
            user=current_user,
            access_token=access_token,
        )
        result["passkey_reverification_expires_in_seconds"] = 300

    return result


@router.get("/admin")
def admin_identity_risk(
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)

    return list_identity_risks(
        db,
        limit=int(limit),
    )


@router.get("/admin/phone-lineage")
def admin_phone_identity_lineage(
    phone_e164: str = Query(..., min_length=6, max_length=40),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)

    candidates = _phone_query_candidates(phone_e164)
    rows = (
        db.query(User)
        .filter(User.phone_e164.in_(candidates))
        .order_by(User.id.asc())
        .all()
        if candidates
        else []
    )

    return {
        "ok": True,
        "query_phone_e164": _clean_phone_query(phone_e164),
        "candidate_count": len(candidates),
        "candidates": candidates,
        "match_count": len(rows),
        "matches": [_identity_lineage_row(db, row) for row in rows],
        "lineage_note": (
            "Read-only admin diagnostic. This does not release, merge, verify, "
            "or move a phone number."
        ),
    }


@router.post("/admin/manual-recovery-reset")
def admin_manual_recovery_reset(
    payload: AdminManualRecoveryResetIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)

    if not bool(payload.owner_proof_confirmed):
        raise HTTPException(
            status_code=400,
            detail="Owner proof confirmation is required before manual recovery reset.",
        )

    reviewer_note = str(payload.reviewer_note or "").strip()
    if len(reviewer_note) < 8:
        raise HTTPException(
            status_code=400,
            detail="Reviewer note is required before manual recovery reset.",
        )

    user = _resolve_manual_recovery_user(
        db,
        gmfn_id=payload.gmfn_id,
        phone_e164=payload.phone_e164,
    )

    if is_user_activation_pending(user):
        raise HTTPException(
            status_code=409,
            detail="Activate this GSN identity before manual password recovery.",
        )

    has_recorded_phone = bool(getattr(user, "phone_e164", None))
    has_verified_phone = bool(has_recorded_phone and getattr(user, "phone_verified_at", None))
    used_unverified_recorded_phone = bool(has_recorded_phone and not has_verified_phone)
    if used_unverified_recorded_phone and not bool(payload.stale_phone_review_confirmed):
        raise HTTPException(
            status_code=409,
            detail="Stale phone review confirmation is required before manual recovery reset.",
        )

    recovery = get_identity_recovery_summary(db, user_id=int(user.id))
    if recovery.get("configured") and has_verified_phone:
        raise HTTPException(
            status_code=409,
            detail="Private recovery is already configured. Use self-service password recovery before manual reset.",
        )

    issued_at = datetime.now(timezone.utc)
    temporary_password = _temporary_recovery_password()
    user.hashed_password = get_password_hash(temporary_password)
    db.add(user)

    meta = build_trust_meta(
        reason="manual_recovery_reset",
        note=reviewer_note,
        trust_delta="0.00",
        system=True,
        extra={
            "gmfn_id": getattr(user, "gmfn_id", None),
            "phone_mask": (
                "***" + "".join(ch for ch in str(getattr(user, "phone_e164", "")) if ch.isdigit())[-4:]
                if getattr(user, "phone_e164", None)
                else None
            ),
            "supplied_phone_mask": (
                "***" + "".join(ch for ch in str(payload.phone_e164 or "") if ch.isdigit())[-4:]
                if payload.phone_e164
                else None
            ),
            "owner_proof_confirmed": True,
            "recovery_reset_without_recorded_phone": not has_recorded_phone,
            "recovery_reset_with_unverified_recorded_phone": used_unverified_recorded_phone,
            "private_recovery_configured_before_reset": bool(recovery.get("configured")),
            "temporary_password_shown_once": True,
            "issued_at": issued_at.isoformat(),
            "next_required_step": "Member must sign in with the temporary password and set private recovery.",
        },
    )
    log_trust_event(
        db,
        event_type="identity.manual_recovery_reset",
        clan_id=_primary_membership_clan_id(db, int(user.id)),
        actor_user_id=int(current_user.id),
        subject_user_id=int(user.id),
        meta=meta,
        commit=False,
        refresh=False,
    )

    db.commit()

    return {
        "ok": True,
        "gmfn_id": getattr(user, "gmfn_id", None),
        "display_name": getattr(user, "display_name", None),
        "temporary_password": temporary_password,
        "temporary_password_shown_once": True,
        "issued_at": issued_at.isoformat(),
        "next_step": (
            "Give this temporary password to the verified account owner only. "
            "They must sign in, change the password, and set private recovery."
        ),
    }


@router.post("/admin/reconcile-duplicate")
def admin_reconcile_duplicate_identity(
    payload: AdminIdentityReconcileIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)

    canonical = _resolve_reconcile_user(
        db,
        user_id=payload.canonical_user_id,
        gmfn_id=payload.canonical_gmfn_id,
        label="Canonical",
    )
    try:
        duplicate = _resolve_reconcile_user(
            db,
            user_id=payload.duplicate_user_id,
            gmfn_id=payload.duplicate_gmfn_id,
            label="Duplicate",
        )
    except HTTPException as exc:
        if exc.status_code == 404 and payload.duplicate_gmfn_id:
            already_reconciled = _already_reconciled_duplicate_payload(
                db,
                canonical_user=canonical,
                duplicate_gmfn_id=payload.duplicate_gmfn_id,
                owner_confirmed=payload.owner_confirmed,
                execute=payload.execute,
            )
            if already_reconciled is not None:
                return already_reconciled
        raise

    try:
        return reconcile_duplicate_identity(
            db,
            canonical_user=canonical,
            duplicate_user=duplicate,
            actor_user_id=int(current_user.id),
            owner_confirmed=bool(payload.owner_confirmed),
            execute=bool(payload.execute),
            reviewer_note=str(payload.reviewer_note or "").strip(),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
