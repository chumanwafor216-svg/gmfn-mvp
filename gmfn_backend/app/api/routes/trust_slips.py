from __future__ import annotations

import io
import re
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from html import escape
from typing import Any, Dict, Optional
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, is_user_activation_pending
from app.core.rate_limit import client_ip, rate_limiter
from app.db.database import get_db
from app.db.models import Clan, ClanMembership, MarketplaceShop, TrustSlip, User
from app.services.feature_entitlements_service import has_active_feature
from app.services.community_confirmation_service import build_community_confirmation_summary
from app.services.trust_events_services import log_trust_event
from app.services.trust_slip_decision_packs import (
    build_decision_pack_access_payload,
    build_decision_pack_evidence_extract,
    build_decision_pack_private_evidence_extract,
    build_decision_pack_profile,
    decision_pack_consent_share_to_holder_row,
    list_decision_pack_accesses_for_holder,
    list_decision_pack_consent_shares_for_holder,
    normalize_decision_pack_context,
    record_decision_pack_access,
    record_decision_pack_consent_share,
)
from app.services.trust_slip_share_invitations import (
    create_share_invitation,
    decision_context_from_share,
    resolve_share_invitation,
    share_invitation_public_payload,
    share_is_expired,
)
from app.services.trust_slips_services import (
    backfill_missing_trustslip_snapshots,
    build_trust_slip_visibility_view,
    ensure_trust_slip_snapshot,
    get_current_trust_slip_for_user,
    get_public_identity_status_context,
    get_trust_slip_payload,
    has_material_trustslip_change,
    issue_trust_slip_for_user,
    reissue_trust_slip,
)

try:
    import qrcode  # type: ignore
except Exception:
    qrcode = None


router = APIRouter(prefix="/trust-slips", tags=["trust-slips"])

FEATURE_MERCHANT_VERIFY = "merchant_verify"


def _is_admin(user: Any) -> bool:
    if user is None:
        return False
    return str(getattr(user, "role", "") or "").lower() == "admin"


def _trust_slip_issue_blocker_payload(exc: ValueError) -> Dict[str, str]:
    raw = str(exc or "").strip()
    lower = raw.lower()
    code = "trustslip_issue_blocked"
    message = "TrustSlip could not be issued right now. Check phone and community, then try again."
    action = "Check TrustSlip setup"

    if "phone" in lower:
        code = "phone_unverified"
        message = "Verify your phone first so GSN can issue your TrustSlip."
        action = "Verify phone"
    elif "selected community was not found" in lower:
        code = "selected_community_not_found"
        message = "Choose an active community before issuing TrustSlip."
        action = "Choose community"
    elif "selected community is not active" in lower:
        code = "selected_community_inactive"
        message = "Choose an active community before issuing TrustSlip."
        action = "Choose active community"
    elif "not an active member" in lower:
        code = "selected_community_membership_required"
        message = "You need active membership in that community before it can speak for this TrustSlip."
        action = "Choose your active community"
    elif "no active clan membership" in lower or "no active community" in lower:
        code = "community_membership_required"
        message = "Join or select an active community before issuing TrustSlip."
        action = "Open community"
    elif "user not found" in lower:
        code = "account_not_found"
        message = "Your account could not be confirmed right now. Sign in again and try once more."
        action = "Sign in again"
    elif "cannot reissue from" in lower:
        code = "trustslip_not_reissuable"
        message = "This TrustSlip cannot be reissued in its current state."
        action = "Review TrustSlip"

    return {
        "code": code,
        "message": message,
        "action": action,
    }


def _trust_slip_issue_http_exception(exc: ValueError) -> HTTPException:
    return HTTPException(status_code=400, detail=_trust_slip_issue_blocker_payload(exc))


def _require_admin(user: Any) -> None:
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin access required")


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _to_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _safe_str(value: Any, default: str = "") -> str:
    if value is None:
        return default
    s = str(value).strip()
    return s if s else default


def _html(value: Any, default: str = "") -> str:
    return escape(_safe_str(value, default), quote=True)


def _display_datetime(value: Any, default: str = "Not stated") -> str:
    raw = _safe_str(value)
    if not raw:
        return default
    try:
        cleaned = raw.replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        dt = dt.astimezone(timezone.utc)
        return dt.strftime("%d %b %Y, %H:%M UTC")
    except Exception:
        return raw


def _no_store_headers() -> Dict[str, str]:
    return {
        "Cache-Control": "no-store, max-age=0",
        "Pragma": "no-cache",
    }


def _throttle_public(request: Request, route_name: str) -> None:
    ip = client_ip(request.headers, fallback="unknown")
    key = f"{route_name}:{ip}"
    res = rate_limiter.check(key=key, max_requests=30, window_seconds=60)
    if not res.ok:
        raise HTTPException(
            status_code=429,
            detail=f"Too many requests. Try again in {res.reset_in_seconds}s.",
            headers={"Retry-After": str(res.reset_in_seconds)},
        )


def _mask_email(email: Optional[str]) -> Optional[str]:
    if not email:
        return None
    e = email.strip()
    if "@" not in e:
        return None
    user, domain = e.split("@", 1)
    if len(user) <= 2:
        user_mask = user[0] + "*"
    else:
        user_mask = user[:2] + "*" * (len(user) - 2)
    return f"{user_mask}@{domain}"


def _looks_like_public_identity_code(value: Any) -> bool:
    text = _safe_str(value).upper()
    return bool(re.match(r"^(GMFN|GSN|GMFM)-(U|P)-", text))


def _is_missing_public_holder_name(value: Any) -> bool:
    text = _safe_str(value).strip().lower()
    return text in {
        "",
        "-",
        "member name not set",
        "name not set",
        "name not shown",
        "not set",
        "not shown",
        "unknown",
    }


def _public_holder_name(holder: Optional[User], *fallbacks: Any) -> str:
    display_name = _safe_str(getattr(holder, "display_name", None) if holder else None)
    if (
        display_name
        and not _is_missing_public_holder_name(display_name)
        and not _looks_like_public_identity_code(display_name)
    ):
        return display_name

    for fallback in fallbacks:
        candidate = _safe_str(fallback)
        if (
            candidate
            and not _is_missing_public_holder_name(candidate)
            and not _looks_like_public_identity_code(candidate)
        ):
            return candidate

    public_id = _safe_str(getattr(holder, "gmfn_id", None) if holder else None)
    if public_id:
        return f"GSN holder {public_id}"

    return "GSN holder"


def _safe_visibility_level(user: Optional[User], requested_level: Optional[str]) -> str:
    raw = requested_level or getattr(user, "merchant_visibility_level", "standard") or "standard"
    level = str(raw).strip().lower()
    if level not in {"minimal", "standard", "detailed"}:
        return "standard"
    return level


def _public_visibility_level(
    *,
    stored_level: str,
    requested_level: Optional[str],
) -> str:
    ranks = {"minimal": 0, "standard": 1}
    stored = stored_level if stored_level in ranks else "standard"
    if not requested_level:
        return stored
    requested = str(requested_level).strip().lower()
    if requested == "detailed":
        return stored
    if requested not in ranks:
        return "minimal"
    return requested if ranks[requested] <= ranks[stored] else stored


def _verify_page_url(code: str, level: Optional[str] = None) -> str:
    base = f"/t/{quote(str(code), safe='')}"
    if level in {"minimal", "standard"}:
        return f"{base}?level={level}"
    return base


def _lite_page_url(code: str, level: Optional[str] = None) -> str:
    base = f"/t/{quote(str(code), safe='')}/lite"
    if level in {"minimal", "standard"}:
        return f"{base}?level={level}"
    return base


PUBLIC_TRUSTSLIP_BLOCKED_KEYS = {
    "email",
    "email_masked",
    "holder_email_masked",
    "phone",
    "phone_e164",
    "phone_number",
    "mobile",
    "contact",
    "contacts",
    "private_contact",
    "private_contacts",
    "internal_contacts",
    "sponsors",
    "owner",
    "score",
    "cci_score",
    "trust_score",
    "open_trust_score",
    "community_trust_score",
    "last_full_repayment_at",
    "days_since_last_full_repayment",
    "risk_flags",
    "evidence_summary",
    "commitment_discipline",
    "personal_commitment_discipline",
    "human_terms",
    "payment_reference",
    "account_number",
    "bank_account",
    "sort_code",
    "iban",
    "verifier_user_id",
    "verifier_name",
    "verifier_email",
    "verifier_phone",
    "private_notes",
    "admin_notes",
    "notes",
    "raw_event_type",
    "event_type",
    "community_footprint",
    "community_role_counts",
    "relationship_evidence_summary",
    "member_witness_count",
    "unique_counterparties",
    "sponsor_count",
    "active_clan_count",
    "active_community_count",
    "community_footprint_count",
    "community_member_count",
    "active_member_count",
    "total_member_count",
    "phone_recorded_at",
    "bank_verified_at",
    "driver_licence_recorded_at",
    "official_id_recorded_at",
    "membership_valid_until",
    "next_witness_renewal_at",
    "community_activity_latest_at",
}


def _public_trustslip_value(value: Any) -> Any:
    if isinstance(value, dict):
        out: Dict[str, Any] = {}
        for key, child in value.items():
            normalized = str(key).strip().lower()
            if normalized in PUBLIC_TRUSTSLIP_BLOCKED_KEYS:
                continue
            out[key] = _public_trustslip_value(child)
        return out
    if isinstance(value, list):
        return [_public_trustslip_value(item) for item in value]
    return value


def _public_trustslip_merchant_view(view: Dict[str, Any]) -> Dict[str, Any]:
    safe = _public_trustslip_value(view)
    return safe if isinstance(safe, dict) else {}


PUBLIC_TRUSTSLIP_IDENTITY_CONTEXT_KEYS = {
    "profile_image_url",
    "photo_recorded",
    "phone_recorded",
    "phone_status_label",
    "phone_verified",
    "bank_details_recorded",
    "bank_verified",
    "bank_evidence_status",
    "bank_verification_label",
    "driver_licence_recorded",
    "driver_licence_label",
    "official_id_recorded",
    "official_id_verified",
    "official_id_label",
    "passport_recorded",
    "passport_verified",
    "passport_verification_label",
    "community_identity_confirmed",
    "community_identity_label",
    "identity_status_label",
    "plain_language",
}

PUBLIC_TRUSTSLIP_COMMUNITY_CONTEXT_KEYS = {
    "community_name",
    "community_global_id",
    "community_code",
    "community_public_face_status",
    "community_public_face_label",
    "official_affiliate_status",
    "official_affiliate_label",
    "community_evidence_currentness_status",
    "community_evidence_currentness_label",
    "community_evidence_currentness_scope",
    "holder_role",
    "current_user_is_active_member",
    "membership_strength",
    "membership_strength_label",
    "membership_renewal_status",
    "membership_renewal_status_label",
    "next_witness_renewal_status",
    "next_witness_renewal_status_label",
    "membership_currentness_label",
    "membership_currentness_scope",
    "community_activity_categories",
    "community_activity_label",
    "community_activity_public_note",
    "plain_language",
}


def _public_identity_context(context: Any, *, visible: bool) -> Dict[str, Any]:
    if not visible or not isinstance(context, dict):
        return {}
    return _public_trustslip_merchant_view(
        {
            key: context.get(key)
            for key in PUBLIC_TRUSTSLIP_IDENTITY_CONTEXT_KEYS
            if key in context
        }
    )


def _public_community_context(
    context: Any,
    *,
    association_authorized: bool,
) -> Dict[str, Any]:
    if not association_authorized or not isinstance(context, dict):
        return {}
    return _public_trustslip_merchant_view(
        {
            key: context.get(key)
            for key in PUBLIC_TRUSTSLIP_COMMUNITY_CONTEXT_KEYS
            if key in context
        }
    )


def _public_evidence_scope(
    scope: Any,
    *,
    association_authorized: bool,
) -> Dict[str, Any]:
    if not isinstance(scope, dict):
        return {}
    allowed = {
        "reading_scope",
        "boundary",
    }
    if association_authorized:
        allowed.update({"primary_anchor_label", "primary_anchor_id"})
    projected = {
        key: scope.get(key)
        for key in allowed
        if scope.get(key) not in (None, "")
    }
    projected["reading_scope"] = (
        "primary_only" if association_authorized else "identity_only"
    )
    return projected


def _safe_public_path_key(value: Any) -> str:
    text = _safe_str(value)
    if not text:
        return ""
    blocked = {
        "n/a",
        "na",
        "none",
        "null",
        "hidden",
        "not shown",
        "not available",
        "-",
    }
    if text.lower() in blocked:
        return ""
    return text


def _member_credential_page_url(*, community_key: Any, member_key: Any) -> str:
    community = _safe_public_path_key(community_key)
    member = _safe_public_path_key(member_key)
    if not community or not member:
        return ""
    if not _looks_like_public_identity_code(member):
        return ""
    community_path = quote(community, safe="")
    member_path = quote(member, safe="")
    return f"/verify/community/{community_path}/member/{member_path}"


def _member_credential_page_for_holder(
    db: Session,
    *,
    clan: Optional[Clan],
    holder: Optional[User],
) -> str:
    if clan is None or holder is None:
        return ""
    if str(getattr(clan, "status", "") or "active").strip().lower() != "active":
        return ""
    if is_user_activation_pending(holder):
        return ""

    clan_id = int(getattr(clan, "id", 0) or 0)
    holder_id = int(getattr(holder, "id", 0) or 0)
    if clan_id <= 0 or holder_id <= 0:
        return ""

    membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == clan_id,
            ClanMembership.user_id == holder_id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if membership is None:
        return ""

    community_key = (
        _safe_str(getattr(clan, "community_code", None))
        or f"GSN-COM-{clan_id:04d}"
    )
    return _member_credential_page_url(
        community_key=community_key,
        member_key=getattr(holder, "gmfn_id", None),
    )


def _trust_slip_anchor_membership(
    db: Session,
    *,
    slip: TrustSlip,
    holder: Optional[User] = None,
) -> Optional[ClanMembership]:
    resolved_holder = holder or _slip_holder(db, slip)
    if resolved_holder is None:
        return None

    clan_id = int(getattr(slip, "clan_id", 0) or 0)
    holder_id = int(getattr(resolved_holder, "id", 0) or 0)
    if clan_id <= 0 or holder_id <= 0:
        return None

    clan = db.get(Clan, clan_id)
    if clan is None:
        return None
    if _safe_str(getattr(clan, "status", "active"), "active").lower() != "active":
        return None

    return (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == clan_id,
            ClanMembership.user_id == holder_id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )


def _holder_has_active_membership(db: Session, *, holder: User) -> bool:
    holder_id = int(getattr(holder, "id", 0) or 0)
    if holder_id <= 0:
        return False
    return (
        db.query(ClanMembership)
        .join(Clan, Clan.id == ClanMembership.clan_id)
        .filter(
            ClanMembership.user_id == holder_id,
            ClanMembership.left_at.is_(None),
            Clan.status == "active",
        )
        .first()
        is not None
    )


def _qr_png_bytes(url: str) -> bytes:
    if qrcode is None:
        raise HTTPException(
            status_code=501,
            detail="QR requires 'qrcode[pil]' (pip install qrcode[pil])",
        )
    img = qrcode.make(url)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _is_expired(expires_at: Optional[datetime]) -> bool:
    exp = _to_aware(expires_at)
    if exp is None:
        return False
    return exp < _now_utc()


def _get_holder_shop(
    db: Session,
    *,
    holder_user_id: int,
) -> Optional[MarketplaceShop]:
    return (
        db.query(MarketplaceShop)
        .filter(
            MarketplaceShop.owner_user_id == int(holder_user_id),
            MarketplaceShop.is_active.is_(True),
        )
        .order_by(MarketplaceShop.created_at.asc(), MarketplaceShop.id.asc())
        .first()
    )


def _merchant_verify_active_for_holder(
    db: Session,
    *,
    holder: Optional[User],
) -> bool:
    if holder is None or getattr(holder, "id", None) is None:
        return False

    shop = _get_holder_shop(db, holder_user_id=int(holder.id))

    if shop is not None and has_active_feature(
        db,
        owner_user_id=int(holder.id),
        feature_code=FEATURE_MERCHANT_VERIFY,
        shop_id=int(shop.id),
    ):
        return True

    return has_active_feature(
        db,
        owner_user_id=int(holder.id),
        feature_code=FEATURE_MERCHANT_VERIFY,
        shop_id=None,
    )


def _status_effective(
    status: str,
    expires_at: Optional[datetime],
    *,
    merchant_verify_active: bool = True,
    is_current: bool = True,
    membership_active: bool = True,
) -> str:
    s = (status or "").lower().strip()

    if s in {"revoked", "frozen"}:
        return s

    if not is_current:
        return "superseded"

    if _is_expired(expires_at) or s == "expired":
        return "expired"

    if s in {"active", "issued"}:
        if not membership_active:
            return "membership_inactive"
        if not merchant_verify_active:
            return "merchant_verify_inactive"
        return "active"

    return "invalid"


def _status_effective_for_slip(
    db: Session,
    *,
    slip: TrustSlip,
    holder: Optional[User],
    merchant_verify_active: bool,
) -> str:
    return _status_effective(
        getattr(slip, "status", "") or "",
        getattr(slip, "expires_at", None),
        merchant_verify_active=merchant_verify_active,
        is_current=bool(getattr(slip, "is_current", False))
        and not bool(getattr(slip, "superseded_by_trust_slip_id", None)),
        membership_active=bool(
            _trust_slip_anchor_membership(
                db,
                slip=slip,
                holder=holder,
            )
        ),
    )


def _trust_slip_needs_refresh(slip: Optional[TrustSlip]) -> bool:
    if slip is None:
        return False
    raw_status = _safe_str(getattr(slip, "status", "")).lower()
    if raw_status in {"frozen", "revoked"}:
        return False
    return raw_status == "expired" or _is_expired(getattr(slip, "expires_at", None))


def _merchant_badge(effective_status: str) -> tuple[str, str]:
    if effective_status == "active":
        return ("VALID NOW - CURRENT TRUSTSLIP FOUND", "#166534")
    if effective_status == "merchant_verify_inactive":
        return ("PUBLIC RECORD ONLY - MERCHANT VERIFY NOT ACTIVE", "#92400E")
    if effective_status == "expired":
        return ("FRESH TRUSTSLIP REQUIRED", "#92400E")
    if effective_status == "revoked":
        return ("REVOKED - VERIFICATION BLOCKED", "#991B1B")
    if effective_status == "frozen":
        return ("FROZEN - CONTACT GSN ADMIN", "#991B1B")
    if effective_status == "superseded":
        return ("SUPERSEDED - ASK FOR THE CURRENT TRUSTSLIP", "#991B1B")
    if effective_status == "membership_inactive":
        return ("MEMBERSHIP NOT CURRENT - GSN ID RETAINED", "#92400E")
    return ("NOT CURRENT - ASK FOR UPDATED VERIFICATION", "#991B1B")


def _band_short_label(value: Any) -> str:
    raw = _safe_str(value).upper()
    match = re.search(r"\b([A-F])\b", raw)
    band = match.group(1) if match else raw[:1]
    return {
        "A": "Strong evidence",
        "B": "Generally steady evidence",
        "C": "Mixed",
        "D": "Needs attention",
        "E": "High pressure",
        "F": "Not enough evidence",
    }.get(band, "")


def _band_with_label(value: Any, default: str = "Not shown") -> str:
    band = _safe_str(value, default)
    label = _band_short_label(band)
    if not label:
        return band
    return f"{band.upper()[:1]} - {label}"


def _slip_subject_user_id(slip: TrustSlip) -> int:
    user_id = getattr(slip, "holder_user_id", None)
    if user_id is None:
        raise HTTPException(status_code=500, detail="TrustSlip missing holder_user_id")
    return int(user_id)


def _slip_holder(db: Session, slip: TrustSlip) -> Optional[User]:
    user_id = getattr(slip, "holder_user_id", None)
    if user_id is None:
        return None
    return db.get(User, int(user_id))


def _payload_with_identity(
    db: Session,
    *,
    user_id: int,
    requested_level: Optional[str] = None,
    preferred_clan_id: Any = None,
) -> Dict[str, Any]:
    payload = get_trust_slip_payload(
        db,
        user_id=int(user_id),
        preferred_clan_id=preferred_clan_id,
    )
    user = db.get(User, int(user_id))
    visibility_level = _safe_visibility_level(user, requested_level)

    payload["gmfn_id"] = getattr(user, "gmfn_id", None) if user else None
    payload["phone_verified"] = bool(
        getattr(user, "phone_verified_at", None) and getattr(user, "phone_e164", None)
    ) if user else False
    payload["merchant_visibility_level"] = visibility_level
    payload["merchant_view"] = build_trust_slip_visibility_view(
        payload,
        level=visibility_level,
    )
    return payload


def _existing_slip_fallback_payload(
    db: Session,
    *,
    slip: TrustSlip,
    holder: User,
) -> Dict[str, Any]:
    clan = db.get(Clan, int(getattr(slip, "clan_id", 0) or 0))
    display_name = _public_holder_name(holder)
    community_name = _safe_str(
        getattr(clan, "marketplace_name", None) if clan else None,
        _safe_str(getattr(clan, "name", None) if clan else None, "Community record"),
    )
    created_at = getattr(slip, "created_at", None)
    expires_at = getattr(slip, "expires_at", None)
    phone_verified = bool(
        getattr(holder, "phone_verified_at", None)
        and getattr(holder, "phone_e164", None)
    )
    payload: Dict[str, Any] = {
        "code": getattr(slip, "code", None),
        "status": getattr(slip, "status", None),
        "is_current": bool(getattr(slip, "is_current", False)),
        "issued_reason": getattr(slip, "issued_reason", None),
        "supersedes_trust_slip_id": getattr(slip, "supersedes_trust_slip_id", None),
        "superseded_by_trust_slip_id": getattr(slip, "superseded_by_trust_slip_id", None),
        "gmfn_id": getattr(holder, "gmfn_id", None),
        "display_name": display_name,
        "community": community_name,
        "clan_id": int(getattr(slip, "clan_id", 0) or 0) or None,
        "created_at": created_at.isoformat() if created_at else None,
        "issued_at": created_at.isoformat() if created_at else None,
        "expires_at": expires_at.isoformat() if expires_at else None,
        "trust_limit": (
            str(getattr(slip, "trust_limit"))
            if getattr(slip, "trust_limit", None) is not None
            else None
        ),
        "currency": getattr(slip, "currency", None),
        "phone_verified": phone_verified,
        "identity_context": {
            "phone_verified": phone_verified,
            "identity_status_label": (
                "Phone verified; other identity evidence is not shown"
                if phone_verified
                else "Identity evidence is not shown"
            ),
        },
        "community_context": {
            "current_user_is_active_member": False,
        },
        "evidence_scope": {
            "reading_scope": "historical_anchor_only",
            "boundary": (
                "This fallback preserves the historical TrustSlip reference without "
                "claiming current community membership."
            ),
        },
        "merchant_visibility_level": _safe_visibility_level(holder, None),
        "not_a_bank_guarantee": True,
        "no_auto_debit": True,
        "disclaimer": (
            "TrustSlip is a decision aid, not a bank guarantee, payment instruction, "
            "or proof of current community membership."
        ),
    }
    payload["merchant_summary"] = {
        "code": payload["code"],
        "gmfn_id": payload["gmfn_id"],
        "display_name": display_name,
        "community": community_name,
        "expires_at": payload["expires_at"],
        "trust_limit": payload["trust_limit"],
        "currency": payload["currency"],
        "phone_verified": phone_verified,
    }
    payload["merchant_view"] = build_trust_slip_visibility_view(
        payload,
        level=payload["merchant_visibility_level"],
    )
    return payload


def _aligned_snapshot_for_slip(
    db: Session,
    *,
    slip: TrustSlip,
    requested_level: Optional[str] = None,
) -> Dict[str, Any]:
    holder = _slip_holder(db, slip)
    if holder is None:
        raise HTTPException(status_code=404, detail="TrustSlip holder not found")

    try:
        full_payload = _payload_with_identity(
            db,
            user_id=int(holder.id),
            requested_level=None,
            preferred_clan_id=getattr(slip, "clan_id", None),
        )
    except ValueError:
        full_payload = _existing_slip_fallback_payload(
            db,
            slip=slip,
            holder=holder,
        )

    snapshot = ensure_trust_slip_snapshot(
        db,
        slip=slip,
        user=holder,
        full_payload=full_payload,
    )

    stored_level = _safe_visibility_level(holder, snapshot.get("merchant_visibility_level"))
    effective_level = _public_visibility_level(
        stored_level=stored_level,
        requested_level=requested_level,
    )
    stored_full_summary = dict(snapshot.get("full_summary") or {})
    full_summary = {**full_payload, **stored_full_summary}

    # Older snapshots should keep their recorded trust facts, but additive
    # reader-context fields can be filled from the current payload so old
    # TrustSlip links do not look emptier than newly issued links.
    for key in (
        "profile_image_url",
        "identity_context",
        "community_context",
        "cci_explainer",
        "identity_status_label",
        "community_global_id",
        "community_code",
        "holder_role",
        "community_member_count",
        "active_member_count",
        "total_member_count",
    ):
        if not full_summary.get(key) and full_payload.get(key) is not None:
            full_summary[key] = full_payload.get(key)

    if effective_level != stored_level:
        merchant_view = build_trust_slip_visibility_view(
            dict(full_summary),
            level=effective_level,
        )
    else:
        merchant_view = dict(snapshot.get("merchant_view") or {})

    association_authorized = bool(
        _member_credential_page_for_holder(
            db,
            clan=db.get(Clan, int(getattr(slip, "clan_id", 0) or 0)),
            holder=holder,
        )
    )
    merchant_view = _public_trustslip_merchant_view(merchant_view)
    full_summary = _public_trustslip_merchant_view(full_summary)
    if not association_authorized:
        community_label = "Community association not shown"
        merchant_view["community"] = community_label
        merchant_view["community_context"] = {}
        merchant_view["evidence_scope"] = _public_evidence_scope(
            merchant_view.get("evidence_scope"),
            association_authorized=False,
        )
        merchant_view.setdefault("merchant_summary", {})["community"] = community_label
        full_summary["community"] = community_label
        full_summary["clan_name"] = community_label
        full_summary["community_context"] = {}
        full_summary["evidence_scope"] = _public_evidence_scope(
            full_summary.get("evidence_scope"),
            association_authorized=False,
        )
        full_summary.setdefault("merchant_summary", {})["community"] = community_label

    if "snapshot_checksum" not in snapshot and getattr(slip, "snapshot_checksum", None):
        snapshot["snapshot_checksum"] = getattr(slip, "snapshot_checksum", None)
    if "snapshot_version" not in snapshot and getattr(slip, "snapshot_version", None):
        snapshot["snapshot_version"] = getattr(slip, "snapshot_version", None)

    return {
        "holder": holder,
        "snapshot": snapshot,
        "merchant_view": merchant_view,
        "visibility_level": effective_level,
        "full_summary": full_summary,
    }


def _can_manage_trust_slip(
    *,
    current_user: User,
    holder: Optional[User],
    slip: TrustSlip,
) -> bool:
    if _is_admin(current_user):
        return True
    if holder is not None and getattr(holder, "id", None) is not None:
        return int(holder.id) == int(current_user.id)
    return int(getattr(slip, "holder_user_id", 0) or 0) == int(current_user.id)


def _is_valid_current_holder_trust_slip(
    db: Session,
    slip: Optional[TrustSlip],
    *,
    current_user: User,
) -> bool:
    if slip is None:
        return False
    if int(getattr(slip, "holder_user_id", 0) or 0) != int(current_user.id):
        return False
    if not bool(getattr(slip, "is_current", False)):
        return False
    if _trust_slip_needs_refresh(slip):
        return False
    status = _safe_str(getattr(slip, "status", "")).lower()
    if status not in {"active", "issued"}:
        return False
    if not _trust_slip_anchor_membership(
        db,
        slip=slip,
        holder=current_user,
    ):
        return False
    return bool(_safe_str(getattr(slip, "code", "")))


def _current_trust_slip_identity_payload(
    slip: TrustSlip,
    *,
    current_user: User,
) -> Dict[str, Any]:
    code = _safe_str(getattr(slip, "code", ""))
    if not code:
        raise HTTPException(status_code=500, detail="TrustSlip missing code")

    clan_id = int(getattr(slip, "clan_id", 0) or 0) or None
    created_at = getattr(slip, "created_at", None)
    expires_at = getattr(slip, "expires_at", None)

    return {
        "ok": True,
        "verified": True,
        "active": True,
        "code": code,
        "verification_code": code,
        "verification_token": code,
        "token": code,
        "public_verify_url": _verify_page_url(code),
        "trust_slip_id": int(slip.id),
        "clan_id": clan_id,
        "community_id": clan_id,
        "status": _safe_str(getattr(slip, "status", None), "active"),
        "effective_status": "active",
        "is_current": True,
        "membership_active": True,
        "membership_status": "active",
        "created_at": created_at.isoformat() if created_at else None,
        "issued_at": created_at.isoformat() if created_at else None,
        "expires_at": expires_at.isoformat() if expires_at else None,
        "gmfn_id": getattr(current_user, "gmfn_id", None),
    }

def _ensure_my_trust_slip_payload(
    db: Session,
    *,
    current_user: User,
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    current = get_current_trust_slip_for_user(db, user_id=int(current_user.id))
    current_status = _safe_str(
        getattr(current, "status", None) if current else None,
        "",
    ).lower()
    current_anchor_active = bool(
        current
        and _trust_slip_anchor_membership(
            db,
            slip=current,
            holder=current_user,
        )
    )
    holder_has_active_membership = _holder_has_active_membership(
        db,
        holder=current_user,
    )
    valid_current = _is_valid_current_holder_trust_slip(
        db,
        current,
        current_user=current_user,
    )

    if (
        current
        and current_status in {"active", "issued"}
        and not _trust_slip_needs_refresh(current)
        and not current_anchor_active
        and not holder_has_active_membership
    ):
        return {
            **_current_trust_slip_identity_payload(
                current,
                current_user=current_user,
            ),
            "verified": False,
            "active": False,
            "effective_status": "membership_inactive",
            "membership_active": False,
            "membership_status": "inactive",
            "reason": "active_membership_required",
            "detail": (
                "Your GSN ID remains yours, but this TrustSlip's community membership "
                "is no longer active. Join or reactivate a community before presenting "
                "current membership evidence."
            ),
            "community_context": {
                "current_user_is_active_member": False,
            },
            "merchant_verify_active": False,
            "merchant_verify_subscription_required": True,
        }

    if (
        not valid_current
        and (
            not getattr(current_user, "phone_verified_at", None)
            or not getattr(current_user, "phone_e164", None)
        )
    ):
        try:
            payload = _payload_with_identity(db, user_id=int(current_user.id))
        except ValueError as exc:
            if "No active clan membership found" not in str(exc):
                raise
            return {
                "ok": True,
                "active": False,
                "reason": "community_membership_required",
                "detail": "Join or create a community before activating TrustSlip.",
                "gmfn_id": getattr(current_user, "gmfn_id", None),
                "merchant_verify_active": False,
                "merchant_verify_subscription_required": True,
            }
        return {
            **payload,
            "ok": True,
            "active": False,
            "reason": "phone_unverified",
            "detail": "Verify your phone number to activate TrustSlip portability.",
            "gmfn_id": getattr(current_user, "gmfn_id", None),
            "merchant_verify_active": False,
            "merchant_verify_subscription_required": True,
        }

    if valid_current:
        identity_payload = _current_trust_slip_identity_payload(
            current,
            current_user=current_user,
        )
        try:
            payload = _payload_with_identity(db, user_id=int(current_user.id))
        except Exception:
            return {
                **identity_payload,
                "rich_evidence_status": "unavailable",
                "rich_evidence_unavailable": True,
                "rich_evidence_detail": (
                    "TrustSlip code and current status are available, but the richer "
                    "evidence summary could not be loaded right now."
                ),
                "evidence_summary": {
                    "status": "unavailable",
                    "plain_language": (
                        "GSN could not load the richer TrustSlip evidence summary for "
                        "this read. Use the code and public verification path, then "
                        "refresh for the fuller evidence view."
                    ),
                },
                "merchant_verify_active": False,
                "merchant_verify_subscription_required": True,
                "merchant_verify_detail": (
                    "External merchant verification status could not be loaded with "
                    "the richer TrustSlip evidence summary."
                ),
            }
        code = identity_payload["code"]
        try:
            merchant_verify_active = _merchant_verify_active_for_holder(
                db,
                holder=current_user,
            )
            merchant_verify_detail = (
                "External merchant verification is active."
                if merchant_verify_active
                else "External merchant verification requires an active merchant verification subscription."
            )
        except Exception:
            merchant_verify_active = False
            merchant_verify_detail = (
                "External merchant verification status could not be loaded for this TrustSlip read."
            )
        return {
            **payload,
            **identity_payload,
            "verification_token": code,
            "verification_code": code,
            "token": code,
            "public_verify_url": _verify_page_url(code),
            "rich_evidence_status": "available",
            "rich_evidence_unavailable": False,
            "merchant_verify_active": bool(merchant_verify_active),
            "merchant_verify_subscription_required": not bool(merchant_verify_active),
            "merchant_verify_detail": merchant_verify_detail,
        }

    issued_payload: Optional[Dict[str, Any]] = None
    membership_anchor_changed = bool(
        current
        and current_status in {"active", "issued"}
        and not current_anchor_active
        and holder_has_active_membership
    )
    if not current or _trust_slip_needs_refresh(current) or membership_anchor_changed:
        reissue_reason = (
            "membership_anchor_changed"
            if membership_anchor_changed
            else "expired_trustslip_auto_refresh"
        )
        try:
            issue_result = (
                reissue_trust_slip(
                    db,
                    user_id=int(current_user.id),
                    reason=reissue_reason,
                    include_payload=True,
                )
                if current
                else issue_trust_slip_for_user(
                    db,
                    user_id=int(current_user.id),
                    include_payload=True,
                )
            )
        except ValueError as exc:
            raise _trust_slip_issue_http_exception(exc)

        issued_payload = issue_result.pop("_holder_payload", None)
        code = issue_result.get("code")
        if bool(issue_result.get("issued", True)):
            log_trust_event(
                db,
                event_type="trust_slip.reissued" if current else "trust_slip.issued",
                clan_id=int(issue_result.get("clan_id") or 0),
                actor_user_id=int(current_user.id),
                subject_user_id=int(current_user.id),
                loan_id=None,
                guarantor_id=None,
                meta={
                    "reason": issue_result.get("reason"),
                    "trust_slip_id": issue_result.get("trust_slip_id") or issue_result.get("new_trust_slip_id"),
                    "old_trust_slip_id": issue_result.get("old_trust_slip_id"),
                    "code": code,
                    "gmfn_id": issue_result.get("gmfn_id"),
                },
                commit=False,
                refresh=False,
            )
            db.commit()

    payload = issued_payload or _payload_with_identity(db, user_id=int(current_user.id))
    code = payload.get("code") or payload.get("token")
    merchant_verify_active = _merchant_verify_active_for_holder(
        db,
        holder=current_user,
    )
    resolved_current = get_current_trust_slip_for_user(
        db,
        user_id=int(current_user.id),
    )
    membership_active = bool(
        resolved_current
        and _trust_slip_anchor_membership(
            db,
            slip=resolved_current,
            holder=current_user,
        )
    )
    effective_status = (
        _status_effective_for_slip(
            db,
            slip=resolved_current,
            holder=current_user,
            merchant_verify_active=merchant_verify_active,
        )
        if resolved_current
        else "invalid"
    )

    return {
        **payload,
        "verification_token": code,
        "verification_code": code,
        "token": code,
        "public_verify_url": _verify_page_url(code) if code else None,
        "effective_status": effective_status,
        "membership_active": membership_active,
        "membership_status": "active" if membership_active else "inactive",
        "merchant_verify_active": bool(merchant_verify_active),
        "merchant_verify_subscription_required": not bool(merchant_verify_active),
        "merchant_verify_detail": (
            "External merchant verification is active."
            if merchant_verify_active
            else (
                "External merchant verification requires an active merchant "
                "verification subscription."
            )
        ),
    }


def _reject_non_text_value(value: Any, field_name: str) -> Any:
    if value is None:
        return value
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")
    return value


def _reject_decimal_string_value(value: Any, field_name: str) -> Any:
    if value is None:
        return value
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be a decimal string.")
    return value


def _reject_int_boundary_value(value: Any, field_name: str) -> Any:
    if isinstance(value, bool):
        raise ValueError(f"{field_name} must be an integer, not a boolean.")
    if isinstance(value, float):
        raise ValueError(f"{field_name} must be an integer, not a float.")
    return value


def _reject_non_bool_value(value: Any, field_name: str) -> Any:
    if not isinstance(value, bool):
        raise ValueError(f"{field_name} must be boolean.")
    return value


class TrustSlipReleaseIn(BaseModel):
    supplier_name: Optional[str] = None
    supplier_phone: Optional[str] = None
    amount_released: Optional[Decimal] = Field(default=None, gt=Decimal("0"))
    note: Optional[str] = None

    @field_validator("supplier_name", "supplier_phone", "note", mode="before")
    @classmethod
    def reject_non_text_values(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, str(info.field_name))

    @field_validator("amount_released", mode="before")
    @classmethod
    def reject_non_decimal_string_amount(cls, value: Any) -> Any:
        return _reject_decimal_string_value(value, "amount_released")


class TrustSlipExtendIn(BaseModel):
    days: int = Field(default=7, ge=1, le=365)

    @field_validator("days", mode="before")
    @classmethod
    def reject_malformed_days(cls, value: Any) -> Any:
        return _reject_int_boundary_value(value, "days")


class TrustSlipReissueIn(BaseModel):
    reason: str = Field(default="manual_reissue", min_length=3, max_length=255)
    force: bool = False
    community_id: Optional[int] = Field(default=None, ge=1)
    clan_id: Optional[int] = Field(default=None, ge=1)

    @field_validator("reason", mode="before")
    @classmethod
    def reject_non_text_reason(cls, value: Any) -> Any:
        return _reject_non_text_value(value, "reason")

    @field_validator("force", mode="before")
    @classmethod
    def reject_non_bool_force(cls, value: Any) -> Any:
        return _reject_non_bool_value(value, "force")

    @field_validator("community_id", "clan_id", mode="before")
    @classmethod
    def reject_malformed_selected_community(cls, value: Any, info: Any) -> Any:
        if value is None or value == "":
            return None
        return _reject_int_boundary_value(value, str(info.field_name))


class TrustSlipDecisionPackConsentShareIn(BaseModel):
    decision_pack: str = Field(default="community_standing", min_length=1, max_length=64)
    export_format: str = Field(default="summary", min_length=1, max_length=24)
    category_count: int = Field(default=0, ge=0, le=1000)
    event_ref_count: int = Field(default=0, ge=0, le=1000)

    @field_validator("decision_pack", "export_format", mode="before")
    @classmethod
    def reject_non_text_values(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, str(info.field_name))

    @field_validator("category_count", "event_ref_count", mode="before")
    @classmethod
    def reject_malformed_counts(cls, value: Any, info: Any) -> Any:
        return _reject_int_boundary_value(value, str(info.field_name))


class TrustSlipShareInvitationCreateIn(BaseModel):
    decision_pack: str = Field(default="community_standing", min_length=1, max_length=64)
    access_scope: str = Field(default="public_decision_pack", min_length=1, max_length=64)
    verification_scope: Optional[str] = Field(default=None, max_length=64)
    verification_community_id: Optional[int] = None
    verification_community_ref: Optional[str] = Field(default=None, max_length=120)

    @field_validator("decision_pack", "access_scope", "verification_scope", "verification_community_ref", mode="before")
    @classmethod
    def reject_non_text_values(cls, value: Any, info: Any) -> Any:
        if value is None and str(info.field_name) == "verification_scope":
            return None
        if value is None and str(info.field_name) == "verification_community_ref":
            return None
        return _reject_non_text_value(value, str(info.field_name))

    @field_validator("verification_community_id", mode="before")
    @classmethod
    def reject_malformed_verification_community_id(cls, value: Any, info: Any) -> Any:
        if value is None or value == "":
            return None
        return _reject_int_boundary_value(value, str(info.field_name))


@router.get("/ping")
def ping() -> Dict[str, Any]:
    return {"ok": True, "service": "trust-slips"}


@router.get("/public-identity/{gmfn_id}")
def get_public_identity_by_gmfn_id(
    gmfn_id: str,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    for header_name, header_value in _no_store_headers().items():
        response.headers[header_name] = header_value
    _throttle_public(request, "public_identity_by_gmfn_id")

    public_id = _safe_str(gmfn_id)
    holder = db.query(User).filter(User.gmfn_id == public_id).first()
    if holder is None or not public_id:
        raise HTTPException(status_code=404, detail="GSN ID not found")

    slip = get_current_trust_slip_for_user(db, user_id=int(holder.id))
    identity_context = get_public_identity_status_context(db, user=holder)
    issued_at = getattr(slip, "created_at", None) if slip is not None else None
    expires_at = getattr(slip, "expires_at", None) if slip is not None else None
    profile_enabled = bool(
        getattr(holder, "public_professional_profile_enabled", False)
        and _safe_str(getattr(holder, "professional_headline", None))
    )

    return {
        "code": _safe_str(getattr(slip, "code", None)) or None,
        "holder_name": _public_holder_name(holder),
        "display_name": _public_holder_name(holder),
        "gmfn_id": public_id,
        "holder_gmfn_id": public_id,
        "profile_image_url": getattr(holder, "profile_image_url", None),
        "identity_context": identity_context,
        "phone_verified": bool(identity_context.get("phone_verified")),
        "public_professional_profile_enabled": profile_enabled,
        "professional_headline": (
            _safe_str(getattr(holder, "professional_headline", None)) or None
            if profile_enabled
            else None
        ),
        "professional_summary": (
            _safe_str(getattr(holder, "professional_summary", None)) or None
            if profile_enabled
            else None
        ),
        "status": getattr(slip, "status", None) if slip is not None else "pending",
        "verification_status": "available" if slip is not None else "pending",
        "is_current": bool(getattr(slip, "is_current", False)) if slip is not None else False,
        "created_at": issued_at.isoformat() if issued_at else None,
        "issued_at": issued_at.isoformat() if issued_at else None,
        "expires_at": expires_at.isoformat() if expires_at else None,
        "verification_note": (
            "Open the linked TrustSlip to check its current public status."
            if slip is not None
            else "This GSN ID remains shareable while TrustSlip verification is pending."
        ),
        "disclaimer": (
            "Public GSN identity only. Phone, email, named communities, exact location, "
            "private evidence, and verification signals are not disclosed here."
        ),
    }


@router.get("/me")
def get_my_trust_slip(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    return _ensure_my_trust_slip_payload(db, current_user=current_user)


@router.get("/me/summary")
def get_my_trust_slip_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    return _ensure_my_trust_slip_payload(db, current_user=current_user)


@router.get("/me/feature-summary")
def get_my_trust_slip_feature_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """Return the small TrustSlip status subset used by owner control surfaces."""
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    current = get_current_trust_slip_for_user(db, user_id=int(current_user.id))
    active = bool(
        current
        and _is_valid_current_holder_trust_slip(
            db,
            current,
            current_user=current_user,
        )
    )
    code = _safe_str(getattr(current, "code", "")) if active else ""
    merchant_verify_active = _merchant_verify_active_for_holder(
        db,
        holder=current_user,
    )

    return {
        "ok": True,
        "active": active,
        "status": (
            _safe_str(getattr(current, "status", None), "not_issued")
            if current
            else "not_issued"
        ),
        "code": code or None,
        "public_verify_url": _verify_page_url(code) if code else None,
        "merchant_verify_active": bool(merchant_verify_active),
        "merchant_verify_subscription_required": not bool(merchant_verify_active),
        "merchant_verify_detail": (
            "External merchant verification is active."
            if merchant_verify_active
            else "External merchant verification requires an active merchant verification subscription."
        ),
    }


@router.get("/me/decision-pack-accesses")
def get_my_trust_slip_decision_pack_accesses(
    limit: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    items = list_decision_pack_accesses_for_holder(
        db,
        holder_user_id=int(current_user.id),
        limit=int(limit),
    )
    return {
        "ok": True,
        "items": items,
        "privacy_note": "Decision Pack access records show public TrustSlip read context only. They do not store recipient name, email, phone, IP address, private notes, or private Trust Passport contents.",
        "evidence_note": "A public read is an access record, not behaviour evidence and not a TrustEvent.",
    }


@router.get("/me/decision-pack-evidence")
def get_my_trust_slip_decision_pack_evidence(
    decision_pack: str = Query(default="community_standing", min_length=1, max_length=64),
    limit: int = Query(default=80, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    slip = get_current_trust_slip_for_user(db, user_id=int(current_user.id))
    if slip is None:
        raise HTTPException(status_code=404, detail="No current TrustSlip found")

    context = normalize_decision_pack_context(
        {
            "decision_pack": decision_pack or "community_standing",
            "access_scope": "holder_private_decision_pack",
        }
    )
    extract = build_decision_pack_private_evidence_extract(
        db,
        slip=slip,
        context=context,
        limit=int(limit),
    )
    return {
        "ok": True,
        "evidence_extract": extract,
        "privacy_note": "This is the signed-in holder's private Decision Pack preview. It is not returned by the public TrustSlip verification route.",
        "boundary_note": "Use this to prepare consented sharing or live confirmation. Do not treat it as a public evidence paper, a score, approval, guarantee, or payment instruction.",
    }


@router.post("/me/decision-pack-consent-shares")
def record_my_trust_slip_decision_pack_consent_share(
    payload: TrustSlipDecisionPackConsentShareIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    slip = get_current_trust_slip_for_user(db, user_id=int(current_user.id))
    if slip is None:
        raise HTTPException(status_code=404, detail="No current TrustSlip found")

    context = normalize_decision_pack_context(
        {
            "decision_pack": payload.decision_pack or "community_standing",
            "access_scope": "holder_private_decision_pack",
        }
    )
    row = record_decision_pack_consent_share(
        db,
        slip=slip,
        context=context,
        export_format=payload.export_format,
        category_count=int(payload.category_count or 0),
        event_ref_count=int(payload.event_ref_count or 0),
    )
    return {
        "ok": True,
        "item": decision_pack_consent_share_to_holder_row(row) if row else None,
        "privacy_note": "This records that the signed-in holder copied a private Decision Pack export. It does not store recipient identity, copied text, raw TrustEvents, private notes, contacts, payment references, or bank details.",
        "evidence_note": "A holder consent-share record is an audit marker only. It is separate from public TrustSlip reads and it is not behaviour evidence or a TrustEvent.",
    }


@router.get("/me/decision-pack-consent-shares")
def get_my_trust_slip_decision_pack_consent_shares(
    limit: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    items = list_decision_pack_consent_shares_for_holder(
        db,
        holder_user_id=int(current_user.id),
        limit=int(limit),
    )
    return {
        "ok": True,
        "items": items,
        "privacy_note": "Consent-share history shows holder copy/export audit markers only. It does not store recipient identity, copied text, raw TrustEvents, private notes, contacts, payment references, or bank details.",
        "evidence_note": "A consent-share record is an audit marker, separate from public TrustSlip reads and not behaviour evidence or a TrustEvent.",
    }

@router.post("/me/issue")
def issue_my_trust_slip(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    try:
        result = issue_trust_slip_for_user(db, user_id=int(current_user.id))
    except ValueError as exc:
        raise _trust_slip_issue_http_exception(exc)

    code = result.get("code")

    if bool(result.get("issued")):
        log_trust_event(
            db,
            event_type="trust_slip.issued",
            clan_id=int(result.get("clan_id") or 0),
            actor_user_id=int(current_user.id),
            subject_user_id=int(current_user.id),
            loan_id=None,
            guarantor_id=None,
            meta={
                "reason": result.get("reason"),
                "trust_slip_id": result.get("trust_slip_id"),
                "code": code,
                "gmfn_id": result.get("gmfn_id"),
            },
            commit=False,
            refresh=False,
        )
        db.commit()

    merchant_verify_active = _merchant_verify_active_for_holder(
        db,
        holder=current_user,
    )

    return {
        **result,
        "verification_token": code,
        "verification_code": code,
        "token": code,
        "public_verify_url": _verify_page_url(code) if code else None,
        "merchant_verify_active": bool(merchant_verify_active),
        "merchant_verify_subscription_required": not bool(merchant_verify_active),
    }


@router.get("/me/reissue-check")
def get_my_trust_slip_reissue_check(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    slip = get_current_trust_slip_for_user(db, user_id=int(current_user.id))
    if not slip:
        return {
            "ok": True,
            "has_current_slip": False,
            "material_change": False,
            "changes": {},
        }

    if _trust_slip_needs_refresh(slip):
        return {
            "ok": True,
            "has_current_slip": True,
            "trust_slip_id": int(slip.id),
            "code": slip.code,
            "material_change": True,
            "changes": {
                "status": {
                    "old": "expired",
                    "new": "needs_current_trustslip",
                }
            },
        }

    out = has_material_trustslip_change(
        db,
        slip=slip,
        user=current_user,
    )
    return {
        "ok": True,
        "has_current_slip": True,
        "trust_slip_id": int(slip.id),
        "code": slip.code,
        "material_change": bool(out.get("material_change")),
        "changes": out.get("changes") or {},
    }


@router.post("/me/reissue")
def reissue_my_trust_slip(
    payload: TrustSlipReissueIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    slip = get_current_trust_slip_for_user(db, user_id=int(current_user.id))
    slip_needs_refresh = _trust_slip_needs_refresh(slip)
    selected_clan_id = int(payload.community_id or payload.clan_id or 0) or None
    force_reissue = bool(payload.force) or bool(selected_clan_id)
    if (
        selected_clan_id
        and slip
        and int(getattr(slip, "clan_id", 0) or 0) != int(selected_clan_id)
    ):
        force_reissue = True
    if slip and not slip_needs_refresh and not force_reissue:
        check = has_material_trustslip_change(
            db,
            slip=slip,
            user=current_user,
        )
        if not bool(check.get("material_change")):
            return {
                "ok": True,
                "reissued": False,
                "detail": "No material TrustSlip change detected.",
                "changes": {},
                "code": slip.code,
                "trust_slip_id": int(slip.id),
            }

    try:
        if slip:
            result = reissue_trust_slip(
                db,
                user_id=int(current_user.id),
                reason=payload.reason,
                preferred_clan_id=selected_clan_id,
            )
            event_type = "trust_slip.reissued"
            was_reissue = True
        else:
            result = issue_trust_slip_for_user(
                db,
                user_id=int(current_user.id),
                preferred_clan_id=selected_clan_id,
            )
            event_type = "trust_slip.issued"
            was_reissue = False
    except ValueError as exc:
        raise _trust_slip_issue_http_exception(exc)

    log_trust_event(
        db,
        event_type=event_type,
        clan_id=int(result.get("clan_id") or selected_clan_id or 0),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        loan_id=None,
        guarantor_id=None,
        meta={
            "reason": payload.reason,
            "new_trust_slip_id": result.get("new_trust_slip_id"),
            "old_trust_slip_id": result.get("old_trust_slip_id"),
            "code": result.get("code"),
            "clan_id": result.get("clan_id") or selected_clan_id,
        },
        commit=False,
        refresh=False,
    )
    db.commit()

    return {
        "ok": True,
        "issued": bool(result.get("issued", not was_reissue)),
        "reissued": bool(was_reissue),
        **result,
        "verification_token": result.get("code"),
        "verification_code": result.get("code"),
        "token": result.get("code"),
        "public_verify_url": (
            _verify_page_url(result.get("code")) if result.get("code") else None
        ),
    }


@router.post("/admin/backfill-snapshots")
def admin_backfill_trustslip_snapshots(
    only_current: bool = True,
    limit: int = 500,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)
    return backfill_missing_trustslip_snapshots(
        db,
        only_current=bool(only_current),
        limit=int(limit),
    )


def _trust_slip_share_path(token: str) -> str:
    return f"/t/s/{quote(str(token), safe='')}"


@router.post("/me/share-invitations")
def create_my_trust_slip_share_invitation(
    payload: TrustSlipShareInvitationCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    slip = get_current_trust_slip_for_user(db, user_id=int(current_user.id))
    if slip is None or not _safe_str(getattr(slip, "code", "")):
        raise HTTPException(status_code=409, detail="No current TrustSlip found")
    if int(getattr(slip, "holder_user_id", 0) or 0) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Only the TrustSlip holder can create this share invitation.")

    effective = _status_effective_for_slip(
        db,
        slip=slip,
        holder=current_user,
        merchant_verify_active=True,
    )
    if effective != "active" or not bool(getattr(slip, "is_current", True)):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "trustslip_not_shareable",
                "status": effective,
                "is_current": bool(getattr(slip, "is_current", True)),
                "message": "Refresh TrustSlip before creating a purpose-bound share invitation.",
            },
        )

    try:
        row, token = create_share_invitation(
            db,
            slip=slip,
            context_params={
                "decision_pack": payload.decision_pack,
                "access_scope": payload.access_scope,
                "verification_scope": payload.verification_scope or payload.access_scope,
            },
            verification_community_id=payload.verification_community_id,
            verification_community_ref=payload.verification_community_ref,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc) or "invalid_share_invitation") from exc

    share_path = _trust_slip_share_path(token)
    return {
        "ok": True,
        "share_token": token,
        "share_path": share_path,
        "share_url": share_path,
        "item": share_invitation_public_payload(row, token_path=share_path),
        "privacy_note": "This share invitation stores purpose and scope only. It does not store recipient identity, private Trust Passport records, copied text, or TrustSlip evidence snapshots.",
    }


@router.get("/share-invitations/{share_token}")
def resolve_trust_slip_share_invitation_public(
    share_token: str,
    request: Request,
    response: Response,
    level: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    for header_name, header_value in _no_store_headers().items():
        response.headers[header_name] = header_value
    _throttle_public(request, "trustslip_share_invitation")
    try:
        row = resolve_share_invitation(db, share_token)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc) or "trustslip_share_invitation_not_found") from exc

    slip = db.get(TrustSlip, int(row.trust_slip_id))
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    payload = verify_trust_slip_public(
        code=str(slip.code),
        request=request,
        response=response,
        level=level,
        db=db,
    )
    context = decision_context_from_share(row)
    share_path = _trust_slip_share_path(share_token)
    share_status = _safe_str(getattr(row, "status", "active")).lower() or "active"
    if share_is_expired(row):
        share_status = "expired"
    if getattr(row, "revoked_at", None):
        share_status = "revoked"

    if share_status != "active":
        payload.update(
            {
                "status": share_status,
                "effective_status": share_status,
                "verification_status": share_status,
                "verified": False,
                "valid": False,
                "is_current": False,
                "merchant_message": "This TrustSlip share invitation is not active.",
            }
        )

    decision_pack_evidence_extract = build_decision_pack_evidence_extract(
        db,
        slip=slip,
        context=context,
    )
    payload.update(
        build_decision_pack_access_payload(
            context,
            recorded=False,
        )
    )
    payload["decision_pack_profile"] = build_decision_pack_profile(
        context,
        public_payload=payload,
        evidence_extract=decision_pack_evidence_extract,
    )
    payload["share_invitation"] = share_invitation_public_payload(row, token_path=share_path)
    payload["share_invitation_status"] = share_status
    payload["public_verify_url"] = share_path
    payload["verify_page"] = share_path
    return payload


@router.get("/verify/{code}")
def verify_trust_slip_public(
    code: str,
    request: Request,
    response: Response,
    level: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    for header_name, header_value in _no_store_headers().items():
        response.headers[header_name] = header_value
    _throttle_public(request, "trustslip_verify_json")

    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    aligned = _aligned_snapshot_for_slip(
        db,
        slip=slip,
        requested_level=level,
    )

    holder = aligned["holder"]
    snapshot = aligned["snapshot"]
    merchant_view = aligned["merchant_view"]
    visibility_level = aligned["visibility_level"]
    full_summary = aligned["full_summary"]

    merchant_verify_active = _merchant_verify_active_for_holder(
        db,
        holder=holder,
    )

    effective = _status_effective_for_slip(
        db,
        slip=slip,
        holder=holder,
        merchant_verify_active=merchant_verify_active,
    )
    badge_text, _ = _merchant_badge(effective)

    merchant_summary = dict(merchant_view.get("merchant_summary") or {})
    holder_profile_image_url = getattr(holder, "profile_image_url", None)
    public_professional_profile_enabled = bool(
        visibility_level != "minimal"
        and getattr(holder, "public_professional_profile_enabled", False)
        and str(getattr(holder, "professional_headline", "") or "").strip()
    )
    public_professional_headline = (
        str(getattr(holder, "professional_headline", "") or "").strip()
        if public_professional_profile_enabled
        else None
    )
    public_professional_summary = (
        str(getattr(holder, "professional_summary", "") or "").strip() or None
        if public_professional_profile_enabled
        else None
    )

    gmfn_id = merchant_summary.get("gmfn_id") or getattr(holder, "gmfn_id", None)
    trust_limit = merchant_summary.get("trust_limit") or full_summary.get("trust_limit")
    currency = merchant_summary.get("currency") or full_summary.get("currency")
    expires_at = merchant_summary.get("expires_at") or full_summary.get("expires_at")

    created_at_value = (
        getattr(slip, "created_at", None).isoformat()
        if getattr(slip, "created_at", None)
        else None
    )

    last_release_at_value = (
        getattr(slip, "last_release_at", None).isoformat()
        if getattr(slip, "last_release_at", None)
        else None
    )

    display_name = _public_holder_name(
        holder,
        merchant_view.get("display_name"),
        merchant_summary.get("display_name"),
        full_summary.get("display_name"),
    )

    community = (
        merchant_view.get("community")
        or merchant_summary.get("community")
        or merchant_summary.get("clan_name")
        or full_summary.get("clan_name")
        or full_summary.get("community")
        or "-"
    )

    band = (
        merchant_view.get("band")
        or merchant_summary.get("band")
        or full_summary.get("trust_band")
        or full_summary.get("band")
        or "-"
    )

    merchant_view_out = {
        **_public_trustslip_merchant_view(merchant_view),
        "display_name": display_name,
        "gmfn_id": gmfn_id,
        "community": community,
        "profile_image_url": holder_profile_image_url,
        "identity_context": merchant_view.get("identity_context")
        or full_summary.get("identity_context")
        or {},
        "community_context": merchant_view.get("community_context")
        or full_summary.get("community_context")
        or {},
        "evidence_scope": merchant_view.get("evidence_scope")
        or merchant_summary.get("evidence_scope")
        or full_summary.get("evidence_scope")
        or {},
        "cci_explainer": merchant_view.get("cci_explainer")
        or merchant_summary.get("cci_explainer")
        or full_summary.get("cci_explainer")
        or {},
        "band": band,
        "visibility_level": visibility_level,
        "status": effective,
        "merchant_verify_active": bool(merchant_verify_active),
        "merchant_summary": {
            **merchant_summary,
            "code": merchant_summary.get("code") or slip.code,
            "gmfn_id": gmfn_id,
            "display_name": merchant_summary.get("display_name") or display_name,
            "community": merchant_summary.get("community") or community,
            "band": merchant_summary.get("band") or band,
            "expires_at": merchant_summary.get("expires_at") or expires_at,
        },
    }

    merchant_summary = dict(_public_trustslip_merchant_view(merchant_summary))
    merchant_view_out["merchant_summary"] = dict(
        _public_trustslip_merchant_view(merchant_view_out.get("merchant_summary") or {})
    )

    top_level_cci_score = merchant_view_out.get("cci_score") or merchant_summary.get("cci_score")
    top_level_cci_band = merchant_view_out.get("cci_band") or merchant_summary.get("cci_band")
    top_level_sponsor_count = (
        merchant_view_out.get("sponsor_count")
        if merchant_view_out.get("sponsor_count") is not None
        else merchant_summary.get("sponsor_count")
    )
    top_level_phone_verified = merchant_view_out.get("phone_verified")
    if top_level_phone_verified is None:
        top_level_phone_verified = merchant_summary.get("phone_verified")
    identity_context = merchant_view_out.get("identity_context") or {}
    if isinstance(identity_context, dict):
        identity_context["profile_image_url"] = holder_profile_image_url
        merchant_view_out["identity_context"] = identity_context
    else:
        identity_context = {"profile_image_url": holder_profile_image_url}
        merchant_view_out["identity_context"] = identity_context
    merchant_view_out.setdefault("merchant_summary", {})[
        "profile_image_url"
    ] = holder_profile_image_url
    community_context = merchant_view_out.get("community_context") or {}
    evidence_scope = merchant_view_out.get("evidence_scope") or {}
    if not isinstance(evidence_scope, dict):
        evidence_scope = {}
    cci_explainer = merchant_view_out.get("cci_explainer") or {}
    cci_public_label = _safe_str(
        cci_explainer.get("public_label"),
        _safe_str(top_level_cci_band, "Evidence not shown"),
    )
    cci_public_meaning = _safe_str(cci_explainer.get("public_meaning"))
    cci_public_boundary = _safe_str(
        cci_explainer.get("public_boundary"),
        "Descriptive evidence posture only; not a score of human worth, guarantee, or automatic approval.",
    )
    public_cci_explainer = _public_trustslip_merchant_view(cci_explainer)
    merchant_view_out["cci_explainer"] = public_cci_explainer
    merchant_view_out.setdefault("merchant_summary", {})[
        "cci_explainer"
    ] = public_cci_explainer
    member_credential_page = _member_credential_page_for_holder(
        db,
        clan=db.get(Clan, int(getattr(slip, "clan_id", 0) or 0)),
        holder=holder,
    )
    membership_active = bool(
        _trust_slip_anchor_membership(
            db,
            slip=slip,
            holder=holder,
        )
    )
    association_authorized = membership_active and bool(member_credential_page)
    if not association_authorized:
        community = (
            "Community membership not current"
            if effective == "membership_inactive"
            else "Community association not shown"
        )

    identity_context = _public_identity_context(
        identity_context,
        visible=visibility_level != "minimal",
    )
    community_context = _public_community_context(
        community_context,
        association_authorized=association_authorized,
    )
    evidence_scope = _public_evidence_scope(
        evidence_scope,
        association_authorized=association_authorized,
    )
    merchant_view_out["community"] = community
    merchant_view_out["identity_context"] = identity_context
    merchant_view_out["community_context"] = community_context
    merchant_view_out["evidence_scope"] = evidence_scope
    public_merchant_summary = merchant_view_out.setdefault("merchant_summary", {})
    public_merchant_summary["community"] = community
    public_merchant_summary["identity_context"] = identity_context
    public_merchant_summary["community_context"] = community_context
    public_merchant_summary["evidence_scope"] = evidence_scope
    if not association_authorized:
        for association_key in (
            "community_global_id",
            "community_code",
            "holder_role",
            "member_credential_page",
        ):
            merchant_view_out.pop(association_key, None)
            merchant_view_out.setdefault("merchant_summary", {}).pop(
                association_key,
                None,
            )
    if member_credential_page:
        merchant_view_out["member_credential_page"] = member_credential_page
    membership_currentness_label = (
        merchant_view_out.get("membership_currentness_label")
        or merchant_summary.get("membership_currentness_label")
        or full_summary.get("membership_currentness_label")
        or community_context.get("membership_currentness_label")
    )
    membership_currentness_scope = (
        merchant_view_out.get("membership_currentness_scope")
        or merchant_summary.get("membership_currentness_scope")
        or full_summary.get("membership_currentness_scope")
        or community_context.get("membership_currentness_scope")
    )
    if membership_currentness_label:
        merchant_view_out["membership_currentness_label"] = membership_currentness_label
        merchant_view_out.setdefault("merchant_summary", {})[
            "membership_currentness_label"
        ] = membership_currentness_label
    if membership_currentness_scope:
        merchant_view_out["membership_currentness_scope"] = membership_currentness_scope
        merchant_view_out.setdefault("merchant_summary", {})[
            "membership_currentness_scope"
        ] = membership_currentness_scope
    if not membership_active:
        membership_currentness_label = "Community membership not current"
        membership_currentness_scope = (
            "The holder's GSN ID remains stable, but this TrustSlip no longer proves "
            "active membership in its recorded community."
        )
        merchant_view_out["membership_currentness_label"] = membership_currentness_label
        merchant_view_out["membership_currentness_scope"] = membership_currentness_scope
        merchant_view_out.setdefault("merchant_summary", {})[
            "membership_currentness_label"
        ] = membership_currentness_label
        merchant_view_out.setdefault("merchant_summary", {})[
            "membership_currentness_scope"
        ] = membership_currentness_scope
    merchant_view_out = _public_trustslip_merchant_view(merchant_view_out)
    community_confirmation: Dict[str, Any] = {}
    if association_authorized:
        try:
            community_confirmation = build_community_confirmation_summary(
                db,
                community_id=int(getattr(slip, "clan_id")),
                subject_user_id=int(getattr(slip, "holder_user_id")),
            )
        except Exception:
            community_confirmation = {
                "relay_available": False,
                "plain_language": "Community confirmation could not be loaded for this TrustSlip.",
            }
    else:
        community_confirmation = {
            "relay_available": False,
            "plain_language": "No current public community association is available for this TrustSlip.",
        }
    community_confirmation_options = (
        []
        if visibility_level == "minimal" or not association_authorized
        else [
            {
                "community_id": int(getattr(slip, "clan_id")),
                "clan_id": int(getattr(slip, "clan_id")),
                "community_name": community,
                "community_code": community_context.get("community_code"),
                "holder_role": community_context.get("holder_role"),
                "role": community_context.get("holder_role"),
                "is_primary_anchor": True,
                "community_status": community_confirmation.get("community_status"),
                "active_member_count": community_confirmation.get("active_member_count"),
                "contactable_reference_count": community_confirmation.get(
                    "contactable_reference_count"
                ),
                "sponsor_signal_count": community_confirmation.get("sponsor_signal_count"),
                "last_community_confirmation": community_confirmation.get(
                    "last_community_confirmation"
                ),
                "relay_available": bool(community_confirmation.get("relay_available")),
                "instant_pulse_available": bool(
                    community_confirmation.get("instant_pulse_available")
                ),
                "plain_language": community_confirmation.get("plain_language"),
                "confirmation_scope_note": (
                    "Request responses from people connected to this community only."
                ),
            }
        ]
    )

    decision_pack_context = normalize_decision_pack_context(request.query_params)

    response_payload: Dict[str, Any] = {
        "code": slip.code,
        "token": slip.code,
        "verification_token": slip.code,
        "verification_code": slip.code,
        "public_verify_url": _verify_page_url(slip.code, visibility_level),
        "member_credential_page": member_credential_page or None,
        "holder_name": display_name,
        "display_name": display_name,
        "profile_image_url": merchant_view_out.get("profile_image_url") if visibility_level != "minimal" else None,
        "public_professional_profile_enabled": public_professional_profile_enabled,
        "professional_headline": public_professional_headline,
        "professional_summary": public_professional_summary,
        "gmfn_id": gmfn_id,
        "holder_gmfn_id": gmfn_id,
        "community_name": community,
        "community": community,
        "identity_context": identity_context if visibility_level != "minimal" else {},
        "community_context": community_context if visibility_level != "minimal" else {},
        "evidence_scope": evidence_scope,
        "community_confirmation": community_confirmation if visibility_level != "minimal" else {
            "relay_available": bool(community_confirmation.get("relay_available")),
            "plain_language": community_confirmation.get("plain_language"),
        },
        "community_confirmation_options": community_confirmation_options if visibility_level != "minimal" else [],
        "cci_explainer": public_cci_explainer if visibility_level != "minimal" else {},
        "identity_verified": bool(identity_context.get("official_id_verified")),
        "identity_status_label": identity_context.get("identity_status_label"),
        "community_global_id": community_context.get("community_global_id")
        if association_authorized
        else None,
        "community_code": community_context.get("community_code")
        if association_authorized
        else None,
        "holder_role": community_context.get("holder_role")
        if association_authorized
        else None,
        "community_member_count": None,
        "active_member_count": None,
        "total_member_count": None,
        "active_clan_count": None,
        "active_community_count": None,
        "trust_band": band,
        "band": band,
        "status": getattr(slip, "status", None),
        "effective_status": effective,
        "verification_status": effective,
        "merchant_verify_active": bool(merchant_verify_active),
        "merchant_verify_subscription_required": not bool(merchant_verify_active),
        "merchant_message": badge_text,
        "created_at": created_at_value,
        "issued_at": created_at_value,
        "expires_at": expires_at,
        "trust_limit": trust_limit,
        "trust_slip_limit": trust_limit,
        "currency": currency,
        "cci_score": None,
        "cci_score_visibility": "internal_index",
        "cci_band": top_level_cci_band,
        "cci_public_label": cci_public_label,
        "cci_public_meaning": cci_public_meaning,
        "cci_public_boundary": cci_public_boundary,
        "sponsor_count": None,
        "phone_verified": bool(top_level_phone_verified),
        "membership_active": membership_active,
        "membership_status": "active" if membership_active else "inactive",
        "membership_status_label": (
            "Active community membership confirmed"
            if membership_active
            else "Community membership not current"
        ),
        "community_association_public": association_authorized,
        "membership_currentness_label": membership_currentness_label,
        "membership_currentness_scope": membership_currentness_scope,
        "visibility_level": visibility_level,
        "last_release_at": last_release_at_value,
        "verify_page": _verify_page_url(slip.code, visibility_level),
        "lite_page": _lite_page_url(slip.code, visibility_level),
        "verified_at": _now_utc().isoformat(),
        "offline_note": "If network drops, screenshot this page. Use the code to re-verify later.",
        "verification_note": "GSN is non-custodial. This checks TrustSlip public validity only.",
        "disclaimer": merchant_view_out.get("disclaimer")
        or "TrustSlip is a decision aid, not a bank guarantee, not auto-debit, and not automatic approval.",
        "snapshot_version": snapshot.get("snapshot_version"),
        "snapshot_checksum": snapshot.get("snapshot_checksum") or getattr(slip, "snapshot_checksum", None),
        "is_current": bool(getattr(slip, "is_current", True)),
        "issued_reason": getattr(slip, "issued_reason", None),
        "supersedes_trust_slip_id": getattr(slip, "supersedes_trust_slip_id", None),
        "superseded_by_trust_slip_id": getattr(slip, "superseded_by_trust_slip_id", None),
        "merchant_view": merchant_view_out,
    }

    if decision_pack_context:
        decision_pack_access_recorded = False
        try:
            record_decision_pack_access(
                db,
                slip=slip,
                context=decision_pack_context,
                visibility_level=visibility_level,
                status=effective,
            )
            decision_pack_access_recorded = True
        except Exception:
            db.rollback()
        response_payload.update(
            build_decision_pack_access_payload(
                decision_pack_context,
                recorded=decision_pack_access_recorded,
            )
        )
        decision_pack_evidence_extract = build_decision_pack_evidence_extract(
            db,
            slip=slip,
            context=decision_pack_context,
        )
        response_payload["decision_pack_profile"] = build_decision_pack_profile(
            decision_pack_context,
            public_payload=response_payload,
            evidence_extract=decision_pack_evidence_extract,
        )

    return response_payload


@router.get("/verify/{code}/share-text")
def trust_slip_share_text_public(
    code: str,
    request: Request,
    response: Response,
    level: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    for header_name, header_value in _no_store_headers().items():
        response.headers[header_name] = header_value
    _throttle_public(request, "trustslip_share_text")

    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    holder = _slip_holder(db, slip)
    merchant_verify_active = _merchant_verify_active_for_holder(
        db,
        holder=holder,
    )

    effective = _status_effective_for_slip(
        db,
        slip=slip,
        holder=holder,
        merchant_verify_active=merchant_verify_active,
    )
    msg, _ = _merchant_badge(effective)

    visibility_level = _public_visibility_level(
        stored_level=_safe_visibility_level(holder, None) if holder else "standard",
        requested_level=level,
    )
    verify_page = _verify_page_url(code, visibility_level)
    holder_gmfn_id = getattr(holder, "gmfn_id", None) if holder else None
    clan_id = int(getattr(slip, "clan_id", 0) or 0)
    clan = db.get(Clan, clan_id) if clan_id else None
    member_credential_page = _member_credential_page_for_holder(
        db,
        clan=clan,
        holder=holder,
    )

    text_lines = [
        "GSN TrustSlip public check",
        "Open this link to check the current public TrustSlip record before you rely on it.",
        verify_page,
        f"TrustSlip code: {code}",
        f"GSN ID: {holder_gmfn_id or 'N/A'}",
        f"Public record level: {visibility_level}",
        f"Current reading: {msg}",
    ]
    if member_credential_page:
        text_lines.append(f"Member credential: {member_credential_page}")
    text_lines.append("Evidence only: not credit approval, payment instruction, or release permission.")
    text = "\n".join(text_lines)

    return {
        "code": code,
        "verify_page": verify_page,
        "member_credential_page": member_credential_page or None,
        "gmfn_id": holder_gmfn_id,
        "merchant_visibility_level": visibility_level,
        "merchant_verify_active": bool(merchant_verify_active),
        "text": text,
        "offline_note": "If the link fails, open /trust-slips/verify/{code} or show this message to GSN support.",
    }


@router.get("/verify/{code}/lite", response_class=HTMLResponse)
def trust_slip_verify_lite_page(
    code: str,
    request: Request,
    level: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> HTMLResponse:
    _throttle_public(request, "trustslip_verify_lite")

    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    aligned = _aligned_snapshot_for_slip(
        db,
        slip=slip,
        requested_level=level,
    )

    holder = aligned["holder"]
    merchant_view = aligned["merchant_view"]
    visibility_level = aligned["visibility_level"]
    full_summary = aligned["full_summary"]

    merchant_verify_active = _merchant_verify_active_for_holder(
        db,
        holder=holder,
    )

    effective = _status_effective_for_slip(
        db,
        slip=slip,
        holder=holder,
        merchant_verify_active=merchant_verify_active,
    )
    msg, color = _merchant_badge(effective)

    merchant_summary = merchant_view.get("merchant_summary") or {}
    trust_limit = _safe_str(merchant_summary.get("trust_limit") or full_summary.get("trust_limit"))
    currency = _safe_str(merchant_summary.get("currency") or full_summary.get("currency"))
    holder_gmfn_id = _safe_str(merchant_summary.get("gmfn_id") or getattr(holder, "gmfn_id", None), "N/A")
    member_credential_page = _member_credential_page_for_holder(
        db,
        clan=db.get(Clan, int(getattr(slip, "clan_id", 0) or 0)),
        holder=holder,
    )
    member_credential_row = (
        '<div class="row"><b>Member credential</b>'
        f'<span><a href="{_html(member_credential_page)}">Open scoped credential</a></span></div>'
        if member_credential_page
        else ""
    )
    expires_text = _display_datetime(
        merchant_summary.get("expires_at") or full_summary.get("expires_at"),
        "No expiry",
    )
    verified_text = _display_datetime(_now_utc().isoformat())
    status_label = {
        "active": "Current",
        "expired": "Fresh TrustSlip required",
        "merchant_verify_inactive": "Public record only",
        "revoked": "Revoked",
        "frozen": "Frozen",
        "superseded": "Superseded",
        "membership_inactive": "Community membership not current",
    }.get(effective, "Not current")
    action_text = (
        "Use this only as a quick confirmation. For support, trade, or credit decisions, open the full public verification paper."
        if effective == "active"
        else "Ask the holder to refresh their TrustSlip in GSN and share the new public code or QR before relying on it."
    )

    html = f"""<!doctype html>
<html>
  <head>
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>GSN TrustSlip Lite Verification</title>
    <style>
      * {{ box-sizing: border-box; }}
      body {{
        font-family: Inter, Arial, sans-serif;
        margin: 0;
        padding: 16px;
        background: #EEF5FD;
        color: #07172C;
      }}
      .paper {{
        position: relative;
        max-width: 520px;
        margin: 0 auto;
        border: 1px solid rgba(37,78,119,0.18);
        border-radius: 24px;
        background: #FFFFFF;
        box-shadow: 0 22px 54px rgba(7,23,44,0.13);
        overflow: hidden;
      }}
      .paper > *:not(.watermark-field) {{
        position: relative;
        z-index: 1;
      }}
      .watermark-field {{
        position: absolute;
        inset: 72px 18px 32px;
        z-index: 0;
        pointer-events: none;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 26px;
        opacity: .12;
        color: #164E94;
        transform: rotate(-7deg);
      }}
      .watermark-field span {{
        display: grid;
        place-items: center;
        min-height: 96px;
        border: 2px solid currentColor;
        border-radius: 999px;
        font-size: 24px;
        font-weight: 1000;
        letter-spacing: .08em;
      }}
      .head {{ padding: 18px 20px; border-bottom: 1px solid #D8E3EE; }}
      .eyebrow {{ color: #164E94; font-size: 12px; font-weight: 1000; letter-spacing: .08em; text-transform: uppercase; }}
      h1 {{ margin: 5px 0 0; font-size: 30px; line-height: 1; }}
      .brand {{ margin-top: 5px; color: #B7791F; font-size: 11px; font-weight: 1000; }}
      .body {{ padding: 18px 20px 20px; }}
      .badge {{
        padding: 15px;
        border-radius: 18px;
        background: {color};
        color: #fff;
        font-weight: 1000;
        text-align:center;
        line-height: 1.1;
        text-transform: uppercase;
      }}
      .note {{
        margin-top: 14px;
        border-left: 5px solid #D6AA45;
        border-radius: 14px;
        background: #FFF7E6;
        color: #5A3A00;
        padding: 12px 13px;
        font-size: 14px;
        font-weight: 850;
        line-height: 1.45;
      }}
      .row {{
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 10px;
        padding: 11px 0;
        border-bottom: 1px solid #D8E3EE;
        font-size: 15px;
        font-weight: 850;
      }}
      .row b {{ color: #07172C; }}
      .row span {{ text-align: right; overflow-wrap: anywhere; }}
      .row a {{ color: #0B63D1; font-weight: 1000; text-decoration: none; }}
      .row a:hover {{ text-decoration: underline; }}
      .muted {{ margin-top: 12px; font-size: 13px; color: #64748B; font-weight: 750; line-height: 1.45; }}
      code {{ background:#F1F7FF; padding:2px 6px; border-radius:6px; }}
    </style>
  </head>
  <body>
    <main class="paper">
      <div class="watermark-field" aria-hidden="true">
        <span>GSN</span><span>PUBLIC</span><span>TRUST</span><span>RECORD</span>
      </div>
      <header class="head">
        <div class="eyebrow">GSN public lite check</div>
        <h1>TrustSlip Lite</h1>
        <div class="brand">OPEN - TRUST - IMPACT</div>
      </header>
      <section class="body">
        <div class="badge">{_html(msg)}</div>
        <div class="note">{_html(action_text)}</div>
        <div class="row"><b>Status</b><span>{_html(status_label)}</span></div>
        <div class="row"><b>Trust-limit signal</b><span>{_html(trust_limit)} {_html(currency)}</span></div>
        <div class="row"><b>Code</b><span><code>{_html(code)}</code></span></div>
        <div class="row"><b>GSN ID</b><span><code>{_html(holder_gmfn_id)}</code></span></div>
        <div class="row"><b>Visibility</b><span>{_html(visibility_level)}</span></div>
        <div class="row"><b>Expires</b><span>{_html(expires_text)}</span></div>
        {member_credential_row}
        <div class="muted">Checked at: {_html(verified_text)}. If network drops, screenshot this page and re-check the code later.</div>
      </section>
    </main>
  </body>
</html>"""
    return HTMLResponse(content=html, headers=_no_store_headers())


@router.get("/verify/{code}/qr.png")
def trust_slip_verify_qr_png(
    code: str,
    request: Request,
    level: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> Response:
    _throttle_public(request, "trustslip_verify_qr")

    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    holder = _slip_holder(db, slip)
    visibility_level = _public_visibility_level(
        stored_level=_safe_visibility_level(holder, None) if holder else "standard",
        requested_level=level,
    )

    png = _qr_png_bytes(_verify_page_url(slip.code, visibility_level))
    return Response(content=png, media_type="image/png", headers=_no_store_headers())


@router.get("/verify/{code}/page", response_class=HTMLResponse)
def trust_slip_verify_page(
    code: str,
    request: Request,
    level: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> HTMLResponse:
    _throttle_public(request, "trustslip_verify_page")

    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    aligned = _aligned_snapshot_for_slip(
        db,
        slip=slip,
        requested_level=level,
    )

    holder = aligned["holder"]
    merchant_view = aligned["merchant_view"]
    visibility_level = aligned["visibility_level"]
    full_summary = aligned["full_summary"]

    merchant_verify_active = _merchant_verify_active_for_holder(
        db,
        holder=holder,
    )

    effective = _status_effective_for_slip(
        db,
        slip=slip,
        holder=holder,
        merchant_verify_active=merchant_verify_active,
    )
    badge_text, badge_color = _merchant_badge(effective)
    status_class = (
        "status-valid"
        if effective == "active"
        else "status-caution"
        if effective in {"expired", "merchant_verify_inactive", "membership_inactive"}
        else "status-blocked"
    )

    merchant_summary = merchant_view.get("merchant_summary") or {}
    trust_limit = _safe_str(merchant_summary.get("trust_limit") or full_summary.get("trust_limit"))
    currency = _safe_str(merchant_summary.get("currency") or full_summary.get("currency"))
    holder_gmfn_id = _safe_str(merchant_summary.get("gmfn_id") or getattr(holder, "gmfn_id", None), "Hidden")
    display_name = _public_holder_name(
        holder,
        merchant_view.get("display_name"),
        merchant_summary.get("display_name"),
        full_summary.get("display_name"),
    )
    community_name = _safe_str(
        merchant_view.get("community")
        or merchant_summary.get("community")
        or full_summary.get("community"),
        "Not shown",
    )
    band = _band_with_label(
        merchant_view.get("band") or merchant_summary.get("band") or full_summary.get("band"),
        "Not shown",
    )
    sponsor_count = _safe_str(
        merchant_view.get("sponsor_count")
        or merchant_summary.get("sponsor_count")
        or full_summary.get("sponsor_count"),
        "0",
    )
    phone_verified = bool(
        merchant_view.get("phone_verified")
        or merchant_summary.get("phone_verified")
        or full_summary.get("phone_verified")
    )
    phone_status = "Verified" if phone_verified else "Not shown"
    raw_expires_text = _safe_str(merchant_summary.get("expires_at") or full_summary.get("expires_at"), "No expiry")
    expires_text = _display_datetime(raw_expires_text, "No expiry")
    issued_text = _display_datetime(getattr(slip, "created_at", None), "Not stated")
    verified_text = _display_datetime(_now_utc().isoformat())
    cci_explainer = (
        merchant_view.get("cci_explainer")
        or merchant_summary.get("cci_explainer")
        or full_summary.get("cci_explainer")
        or {}
    )

    if effective == "active":
        plain_reading = (
            "This TrustSlip is current. It gives a public, community-backed trust summary "
            "for identity, support, trade, and low-risk decision checks. Use it as one "
            "careful input alongside your own judgement."
        )
        action_reading = (
            "You may continue with ordinary caution, match the decision to the visible "
            "evidence, and keep the TrustSlip code for later verification."
        )
    elif effective == "expired":
        plain_reading = (
            "This TrustSlip has passed its public verification window. It should not be "
            "used for a new decision until the holder refreshes it and shares a current "
            "TrustSlip."
        )
        action_reading = (
            "Ask the holder to open GSN, refresh their TrustSlip, and send the new public "
            "verification code or QR. Do not rely on this old code for support, release, "
            "credit, or emergency decisions."
        )
    else:
        plain_reading = (
            "This TrustSlip is not a current public decision paper. Treat it as a failed "
            "or limited verification and ask for a fresh TrustSlip before relying on it."
        )
        action_reading = (
            "Do not use this page as approval. Ask for a current public TrustSlip, or "
            "contact the holder/community through the normal GSN route."
        )

    cci_row = ""
    if merchant_summary.get("cci_score") not in (None, "", "-"):
        cci_band = _safe_str(merchant_summary.get("cci_band"), "")
        cci_label = _safe_str(
            cci_explainer.get("public_label"),
            _band_with_label(cci_band, "Evidence not shown"),
        )
        cci_boundary = _safe_str(
            cci_explainer.get("public_boundary"),
            "Descriptive evidence posture only; not a human score, guarantee, or automatic approval.",
        )
        cci_value = f"{cci_label}. {cci_boundary}"
        cci_row = f'<div class="row"><b>Cross-community consistency</b><span>{_html(cci_value)}</span></div>'
    member_credential_page = _member_credential_page_for_holder(
        db,
        clan=db.get(Clan, int(getattr(slip, "clan_id", 0) or 0)),
        holder=holder,
    )
    member_credential_row = (
        '<div class="row"><b>Member credential</b>'
        f'<span><a href="{_html(member_credential_page)}">Open scoped credential</a></span></div>'
        if member_credential_page
        else ""
    )
    member_credential_action = (
        f'<a class="btn secondary" href="{_html(member_credential_page)}">Member credential</a>'
        if member_credential_page
        else ""
    )

    status_label = {
        "active": "Current",
        "expired": "Fresh TrustSlip required",
        "merchant_verify_inactive": "Public record only",
        "revoked": "Revoked",
        "frozen": "Frozen",
        "superseded": "Superseded",
        "membership_inactive": "Community membership not current",
    }.get(effective, "Not current")
    safe_code_path = quote(str(code), safe="")
    print_link = f"/trust-slips/verify/{safe_code_path}/print?level={visibility_level}"
    lite_link = _lite_page_url(code, visibility_level)
    qr_img = f"/trust-slips/verify/{safe_code_path}/qr.png?level={visibility_level}"
    holder_refresh_link = "/app/trust-slip"

    html = f"""<!doctype html>
<html>
  <head>
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>GSN TrustSlip Verification Paper</title>
    <style>
      :root {{
        --navy: #07172C;
        --blue: #0B63D1;
        --gold: #D6AA45;
        --gold-soft: #FFF7E6;
        --line: #D8E3EE;
        --muted: #64748B;
        --status: {badge_color};
      }}
      * {{ box-sizing: border-box; }}
      body {{
        font-family: Inter, Arial, sans-serif;
        margin: 0;
        background: linear-gradient(180deg, #F6FAFF 0%, #EEF5FD 48%, #F8FBFF 100%);
        color: var(--navy);
        padding: 18px;
      }}
      .paper {{
        position: relative;
        max-width: 920px;
        margin: 0 auto;
        overflow: hidden;
        border: 1px solid rgba(37,78,119,0.18);
        border-radius: 28px;
        background: #FFFFFF;
        box-shadow: 0 28px 70px rgba(7,23,44,0.14);
      }}
      .paper::before {{
        content: "";
        display: block;
        height: 8px;
        background: linear-gradient(90deg, var(--navy), #164E94 48%, var(--gold));
      }}
      .watermark {{
        position: absolute;
        right: -70px;
        top: 120px;
        width: 260px;
        height: 260px;
        border-radius: 50%;
        border: 22px solid rgba(11,99,209,0.085);
        box-shadow: inset 0 0 0 10px rgba(214,170,69,0.08);
        pointer-events: none;
        z-index: 0;
      }}
      .watermark-field {{
        position: absolute;
        inset: 92px 26px 76px;
        z-index: 0;
        pointer-events: none;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 38px;
        opacity: .105;
        color: #164E94;
        transform: rotate(-7deg);
      }}
      .watermark-field span {{
        min-height: 116px;
        display: grid;
        place-items: center;
        border: 2px solid currentColor;
        border-radius: 999px;
        color: currentColor;
        font-size: clamp(22px, 4vw, 34px);
        font-weight: 1000;
        letter-spacing: .08em;
        text-transform: uppercase;
      }}
      .header,
      .body,
      .footer {{
        position: relative;
        z-index: 1;
      }}
      .trustmark {{
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        margin-bottom: 16px;
        border: 1px solid rgba(214,170,69,0.34);
        border-radius: 18px;
        background: linear-gradient(135deg, #FFFCF2, #F8FBFF);
        padding: 12px 14px;
        color: #5A3A00;
        font-size: 13px;
        font-weight: 900;
      }}
      .trustmark span {{
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }}
      .trustmark b {{
        color: var(--navy);
      }}
      .header {{
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 16px;
        padding: 26px 28px 18px;
        border-bottom: 1px solid rgba(216,227,238,0.82);
      }}
      .eyebrow {{
        color: #164E94;
        font-size: 13px;
        font-weight: 900;
        letter-spacing: .08em;
        text-transform: uppercase;
      }}
      h1 {{
        margin: 4px 0 0;
        font-size: clamp(34px, 7vw, 56px);
        line-height: .96;
        letter-spacing: 0;
      }}
      .subtitle {{
        margin: 10px 0 0;
        max-width: 620px;
        color: var(--muted);
        font-size: 17px;
        font-weight: 700;
        line-height: 1.45;
      }}
      .brand {{
        text-align: right;
        color: var(--navy);
        font-weight: 1000;
        font-size: 34px;
        line-height: 1;
      }}
      .brand small {{
        display: block;
        margin-top: 4px;
        color: #B7791F;
        font-size: 10px;
        font-weight: 1000;
        letter-spacing: .08em;
      }}
      .body {{
        position: relative;
        padding: 22px 28px 26px;
      }}
      .badge {{
        border-radius: 20px;
        padding: 18px;
        color: #FFFFFF;
        background: var(--status);
        box-shadow: 0 14px 32px rgba(7,23,44,0.16);
        font-size: clamp(21px, 5vw, 36px);
        font-weight: 1000;
        text-align: center;
        line-height: 1.05;
        text-transform: uppercase;
      }}
      .status-valid {{ background: #166534; }}
      .status-caution {{ background: linear-gradient(135deg, #92400E, #B7791F); }}
      .status-blocked {{ background: linear-gradient(135deg, #991B1B, #C02626); }}
      .plain {{
        background: #F8FBFF;
        border: 1px solid rgba(216,227,238,0.95);
        border-radius: 20px;
        padding: 18px;
        margin: 18px 0;
        line-height: 1.48;
        font-size: 18px;
        font-weight: 700;
      }}
      .plain strong {{ font-weight: 1000; }}
      .decision {{
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 12px;
        align-items: center;
        margin-top: 14px;
        border-radius: 18px;
        border: 1px solid rgba(37,78,119,0.14);
        background: #FFFFFF;
        padding: 12px 14px;
      }}
      .decision small {{
        display: block;
        color: var(--muted);
        font-size: 12px;
        font-weight: 900;
        text-transform: uppercase;
      }}
      .decision b {{
        display: block;
        margin-top: 3px;
        color: var(--navy);
        font-size: 17px;
      }}
      .decision-code {{
        border-radius: 14px;
        background: #F1F7FF;
        padding: 9px 11px;
        color: #164E94;
        font-size: 13px;
        font-weight: 1000;
      }}
      .instruction {{
        margin-top: 12px;
        border-left: 5px solid var(--gold);
        border-radius: 14px;
        background: var(--gold-soft);
        padding: 13px 14px;
        color: #5A3A00;
        font-size: 15px;
        font-weight: 850;
        line-height: 1.45;
      }}
      .grid {{
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
        margin-top: 18px;
      }}
      .card {{
        border: 1px solid rgba(216,227,238,0.92);
        border-radius: 18px;
        background: #FFFFFF;
        padding: 14px;
        min-height: 82px;
      }}
      .label {{
        color: var(--muted);
        font-size: 12px;
        font-weight: 1000;
        text-transform: uppercase;
      }}
      .value {{
        margin-top: 7px;
        color: var(--navy);
        font-size: 19px;
        font-weight: 1000;
        line-height: 1.25;
        overflow-wrap: anywhere;
      }}
      .row {{
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 12px;
        padding: 12px 0;
        border-bottom: 1px solid rgba(216,227,238,0.78);
        color: #334155;
        font-size: 16px;
        font-weight: 800;
      }}
      .row b {{ color: var(--navy); }}
      .row a {{
        color: #0B63D1;
        font-weight: 1000;
        text-decoration: none;
      }}
      .row a:hover {{ text-decoration: underline; }}
      .muted {{
        color: var(--muted);
        font-size: 13px;
        font-weight: 750;
        line-height: 1.45;
      }}
      .actions {{
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
        margin-top: 18px;
      }}
      .btn {{
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 54px;
        padding: 12px 14px;
        border-radius: 16px;
        background: #0B63D1;
        color: #FFFFFF;
        text-decoration: none;
        text-align: center;
        font-size: 15px;
        font-weight: 1000;
      }}
      .btn.secondary {{ background: #FFFFFF; color: var(--navy); border: 1px solid rgba(37,78,119,0.18); }}
      .btn.warning {{ background: #FFF7E6; color: #92400E; border: 1px solid rgba(180,83,9,0.26); }}
      .qr-wrap {{
        margin-top: 20px;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: 18px;
        align-items: center;
        border-radius: 20px;
        border: 1px solid rgba(216,227,238,0.92);
        background: #F8FBFF;
        padding: 16px;
      }}
      img.qr {{
        width: 180px;
        height: 180px;
        border: 1px solid rgba(37,78,119,0.14);
        border-radius: 18px;
        background: #FFFFFF;
        padding: 8px;
      }}
      .footer {{
        margin-top: 20px;
        border-radius: 0 0 28px 28px;
        background: var(--navy);
        color: #F2C766;
        padding: 14px 22px;
        font-size: 13px;
        font-weight: 900;
      }}
      @media (max-width: 720px) {{
        body {{ padding: 14px; }}
        .header {{ grid-template-columns: 1fr; padding: 22px 18px 16px; }}
        .brand {{ text-align: left; font-size: 28px; }}
        .body {{ padding: 18px; }}
        .decision {{ grid-template-columns: 1fr; }}
        .grid {{ grid-template-columns: 1fr; }}
        .actions {{ grid-template-columns: 1fr; }}
        .qr-wrap {{ grid-template-columns: 1fr; }}
        img.qr {{ width: 100%; height: auto; max-width: 240px; }}
      }}
      @media print {{
        .noprint {{ display: none; }}
        body {{ margin: 0; background: #FFFFFF; padding: 0; }}
        .paper {{ box-shadow: none; border: none; border-radius: 0; }}
      }}
    </style>
  </head>
  <body>
    <main class="paper">
      <div class="watermark"></div>
      <div class="watermark-field" aria-hidden="true">
        <span>GSN</span><span>Public</span><span>Trust</span>
        <span>Record</span><span>Verify</span><span>GSN</span>
        <span>Trust</span><span>Public</span><span>Record</span>
      </div>
      <header class="header">
        <div>
          <div class="eyebrow">Public Verification Paper</div>
          <h1>TrustSlip Verify</h1>
          <p class="subtitle">
            A public GSN trust check for identity, support, trade, and careful decision-making.
          </p>
        </div>
        <div class="brand">GSN<small>OPEN - TRUST - IMPACT</small></div>
      </header>

      <section class="body">
      <div class="trustmark">
        <span><b>Public / shareable / printable</b></span>
        <span>Protected public check - private details stay inside GSN</span>
      </div>
      <div class="badge {status_class}">{_html(badge_text)}</div>
      <div class="plain">
        <strong>What this means for you:</strong> {_html(plain_reading)}
        <div class="decision">
          <div>
            <small>Your next check</small>
            <b>{_html(status_label)}</b>
          </div>
          <div class="decision-code">Code: {_html(code)}</div>
        </div>
        <div class="instruction">
          {_html(action_reading)}
        </div>
      </div>

      <div class="grid">
        <div class="card"><div class="label">Holder</div><div class="value">{_html(display_name)}</div></div>
        <div class="card"><div class="label">GSN ID</div><div class="value">{_html(holder_gmfn_id)}</div></div>
        <div class="card"><div class="label">TrustSlip code</div><div class="value">{_html(code)}</div></div>
        <div class="card"><div class="label">Status</div><div class="value">{_html(status_label)}</div></div>
        <div class="card"><div class="label">Trust-limit signal</div><div class="value">{_html(trust_limit)} {_html(currency)}</div></div>
        <div class="card"><div class="label">Trust band</div><div class="value">{_html(band)}</div></div>
      </div>

      <div style="margin-top:18px;">
        <div class="row"><b>Community</b><span>{_html(community_name)}</span></div>
        <div class="row"><b>Community sponsor signals</b><span>{_html(sponsor_count)}</span></div>
        <div class="row"><b>Phone</b><span>{_html(phone_status)}</span></div>
        <div class="row"><b>Visibility</b><span>{_html(visibility_level)}</span></div>
        <div class="row"><b>Public check access</b><span>{"Active" if merchant_verify_active else "Public record only"}</span></div>
        <div class="row"><b>Issued</b><span>{_html(issued_text)}</span></div>
        <div class="row"><b>Expires</b><span>{_html(expires_text)}</span></div>
        <div class="row"><b>Not a bank guarantee</b><span>Yes</span></div>
        <div class="row"><b>No auto-debit</b><span>Yes</span></div>
        <div class="row"><b>Not credit approval</b><span>Yes</span></div>
        {cci_row}
        {member_credential_row}
      </div>

      <div class="row muted">
        <b>Checked at</b><span>{_html(verified_text)}</span>
      </div>

      <div class="actions noprint">
        <a class="btn" href="{print_link}">Print / save PDF</a>
        <a class="btn secondary" href="{lite_link}">Lite view</a>
        {member_credential_action}
        <a class="btn warning" href="{holder_refresh_link}">Request current TrustSlip</a>
      </div>

      <div class="qr-wrap noprint">
        <img class="qr" src="{qr_img}" alt="QR code"/>
        <div>
          <div class="label">Public verification QR</div>
          <div class="value" style="font-size:16px;">Scan to check this TrustSlip code again.</div>
          <p class="muted">
            If this page says fresh verification is required, ask the holder to refresh their TrustSlip in GSN and share the new QR or code.
          </p>
        </div>
      </div>

      <div class="muted" style="margin-top:16px;">
        Evidence note: GSN is non-custodial. This page checks TrustSlip public validity only.
        It is not a payment guarantee, not automatic lending, not auto-debit, and not a replacement
        for formal identity, medical, legal, or regulatory checks. It is not permission to release
        goods or money without current context.
      </div>
      </section>
      <div class="footer">GSN Trust Evidence - public evidence first, private details protected, you decide with the record in front of you.</div>
    </main>
  </body>
</html>"""
    return HTMLResponse(content=html, headers=_no_store_headers())


@router.get("/verify/{code}/print", response_class=HTMLResponse)
def trust_slip_verify_print(
    code: str,
    request: Request,
    level: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> HTMLResponse:
    _throttle_public(request, "trustslip_verify_print")
    resp = trust_slip_verify_page(code=code, request=request, level=level, db=db)
    return HTMLResponse(content=resp.body.decode("utf-8"), headers=_no_store_headers())


@router.get("/{code}/share")
def trust_slip_share_bundle(
    code: str,
    level: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    if getattr(current_user, "id", None) is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    aligned = _aligned_snapshot_for_slip(
        db,
        slip=slip,
        requested_level=level,
    )

    holder = aligned["holder"]
    merchant_view = aligned["merchant_view"]
    visibility_level = aligned["visibility_level"]
    full_summary = aligned["full_summary"]

    if not _can_manage_trust_slip(
        current_user=current_user,
        holder=holder,
        slip=slip,
    ):
        raise HTTPException(
            status_code=403,
            detail="Only the TrustSlip holder or an authorized GSN account can open this share bundle.",
        )

    merchant_verify_active = _merchant_verify_active_for_holder(
        db,
        holder=holder,
    )
    if not merchant_verify_active:
        raise HTTPException(
            status_code=403,
            detail="Merchant verification subscription is not active for this TrustSlip holder.",
        )

    effective = _status_effective_for_slip(
        db,
        slip=slip,
        holder=holder,
        merchant_verify_active=merchant_verify_active,
    )
    msg, _ = _merchant_badge(effective)

    merchant_summary = merchant_view.get("merchant_summary") or {}
    verify_page = _verify_page_url(code, visibility_level)
    holder_gmfn_id = merchant_summary.get("gmfn_id") or getattr(holder, "gmfn_id", None)
    member_credential_page = _member_credential_page_for_holder(
        db,
        clan=db.get(Clan, int(getattr(slip, "clan_id", 0) or 0)),
        holder=holder,
    )
    trust_limit = merchant_summary.get("trust_limit") or full_summary.get("trust_limit")
    currency = merchant_summary.get("currency") or full_summary.get("currency")
    expires_text = _display_datetime(
        merchant_summary.get("expires_at") or full_summary.get("expires_at"),
        "No expiry",
    )

    whatsapp_lines = [
        "GSN TrustSlip public check",
        "Open this link to check the current public TrustSlip record before you rely on it.",
        verify_page,
        f"TrustSlip code: {code}",
        f"GSN ID: {holder_gmfn_id or 'N/A'}",
        f"Public record level: {visibility_level}",
        f"Trust-limit signal: {trust_limit} {currency}",
        f"Expires: {expires_text}",
        f"Current reading: {msg}",
        "Evidence only - not approval to release goods, credit, or money.",
    ]
    if member_credential_page:
        whatsapp_lines.append(f"Member credential: {member_credential_page}")
    whatsapp_text = "\n".join(whatsapp_lines)

    sms_text = (
        f"GSN TrustSlip public check: {verify_page} | TrustSlip code: {code} | "
        f"GSN ID: {holder_gmfn_id or 'N/A'} | Public record level: {visibility_level} | "
        f"Trust-limit signal: {trust_limit} {currency} | Expires: {expires_text} | "
        "Evidence only, not release approval"
    )
    if member_credential_page:
        sms_text = f"{sms_text} | Member credential: {member_credential_page}"

    return {
        "code": code,
        "gmfn_id": holder_gmfn_id,
        "merchant_visibility_level": visibility_level,
        "merchant_verify_active": bool(merchant_verify_active),
        "verify_page": verify_page,
        "lite_page": _lite_page_url(code, visibility_level),
        "member_credential_page": member_credential_page or None,
        "expires_at": expires_text,
        "merchant_message": msg,
        "merchant_view": merchant_view,
        "whatsapp_text": whatsapp_text,
        "sms_text": sms_text,
        "note": "WhatsApp-first: copy and paste whatsapp_text. If network drops, merchant can screenshot the verify page.",
    }


@router.post("/{code}/release", response_model=Dict[str, Any])
def record_trust_slip_release(
    code: str,
    payload: TrustSlipReleaseIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)

    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    holder = _slip_holder(db, slip)

    now = _now_utc()
    slip.last_release_at = now
    db.add(slip)

    log_trust_event(
        db,
        event_type="trust_slip.release_logged",
        clan_id=int(getattr(slip, "clan_id", 0) or 0),
        actor_user_id=int(current_user.id),
        subject_user_id=_slip_subject_user_id(slip),
        loan_id=None,
        guarantor_id=None,
        meta={
            "supplier_name": payload.supplier_name,
            "supplier_phone": payload.supplier_phone,
            "amount_released": str(payload.amount_released) if payload.amount_released is not None else None,
            "note": payload.note,
            "verify_page": _verify_page_url(slip.code),
            "code": slip.code,
            "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None,
        },
        commit=False,
        refresh=False,
    )

    db.commit()
    db.refresh(slip)

    return {
        "ok": True,
        "code": slip.code,
        "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None,
        "status": getattr(slip, "status", None),
        "last_release_at": slip.last_release_at.isoformat() if slip.last_release_at else None,
        "event_type": "trust_slip.release_logged",
        "verify_page": _verify_page_url(slip.code),
    }


@router.get("/{code}/release/page", response_class=HTMLResponse)
def trust_slip_release_page(
    code: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> HTMLResponse:
    _require_admin(current_user)

    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    holder = _slip_holder(db, slip)
    holder_gmfn_id = getattr(holder, "gmfn_id", None) if holder else "N/A"
    verify_href = _verify_page_url(slip.code)
    safe_code = _html(code)
    safe_holder_gmfn_id = _html(holder_gmfn_id, "N/A")
    safe_post_path = _html(f"/trust-slips/{code}/release")
    safe_verify_href = _html(verify_href)

    html = f"""<!doctype html>
<html>
  <head>
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>GSN TrustSlip Release Evidence Paper</title>
    <style>
      :root {{
        --gsn-navy:#07172c;
        --gsn-blue:#0b63d1;
        --gsn-gold:#c8a85c;
        --gsn-muted:#526579;
        --gsn-paper:#fffdf7;
      }}
      * {{ box-sizing:border-box; }}
      body {{
        margin:0;
        font-family: Arial, system-ui, -apple-system, Segoe UI, sans-serif;
        background: linear-gradient(180deg, #eaf3ff 0%, #fffdf7 52%, #f8fbff 100%);
        color:var(--gsn-navy);
      }}
      .wrap {{ max-width:820px; margin:0 auto; padding:18px; }}
      .paper {{
        position:relative;
        overflow:hidden;
        border:1px solid rgba(200,168,92,0.42);
        border-radius:22px;
        padding:18px;
        background:rgba(255,253,247,0.96);
        box-shadow:0 18px 44px rgba(7,23,44,0.12);
      }}
      .paper:before {{
        content:"GSN";
        position:absolute;
        right:-18px;
        top:112px;
        color:rgba(11,99,209,0.055);
        font-size:112px;
        font-weight:1000;
        transform:rotate(-18deg);
        pointer-events:none;
      }}
      .authority {{
        position:relative;
        display:grid;
        gap:6px;
        padding:14px;
        border-radius:18px;
        background:linear-gradient(135deg, #ffffff, #f8fbff);
        border:1px solid rgba(200,168,92,0.26);
      }}
      .eyebrow {{
        color:var(--gsn-blue);
        font-size:11px;
        font-weight:900;
        text-transform:uppercase;
        letter-spacing:.08em;
      }}
      h1 {{ margin:0; font-size:24px; line-height:1.1; }}
      .muted {{ color:var(--gsn-muted); font-size:13px; line-height:1.5; }}
      .grid {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:10px; margin-top:14px; }}
      .fact {{
        position:relative;
        z-index:1;
        padding:12px;
        border-radius:16px;
        background:#ffffff;
        border:1px solid rgba(214,226,239,0.9);
      }}
      .label {{ color:var(--gsn-muted); font-size:11px; font-weight:900; text-transform:uppercase; }}
      .value {{ margin-top:4px; font-size:15px; font-weight:900; overflow-wrap:anywhere; }}
      .notice {{
        position:relative;
        z-index:1;
        margin-top:14px;
        padding:12px;
        border-radius:16px;
        background:#fff7df;
        border:1px solid rgba(200,168,92,0.35);
        color:#6b4a00;
        font-size:13px;
        line-height:1.5;
        font-weight:700;
      }}
      pre {{
        position:relative;
        z-index:1;
        margin:12px 0 0;
        padding:12px;
        border-radius:16px;
        background:#07172c;
        color:#f8fbff;
        overflow:auto;
        font-size:12px;
        line-height:1.45;
      }}
      .btn {{
        position:relative;
        z-index:1;
        display:inline-block;
        min-height:44px;
        padding:12px 14px;
        border-radius:999px;
        background:var(--gsn-blue);
        color:#fff;
        font-weight:900;
        text-decoration:none;
        margin-top:14px;
      }}
      .footer {{
        position:relative;
        z-index:1;
        margin-top:14px;
        padding-top:12px;
        border-top:1px solid rgba(214,226,239,0.9);
        color:var(--gsn-muted);
        font-size:12px;
        line-height:1.45;
      }}
    </style>
  </head>
  <body>
    <div class="wrap">
      <main class="paper">
        <section class="authority" aria-label="GSN release evidence authority marks">
          <div class="eyebrow">Global Support Network</div>
          <h1>GSN TrustSlip Release Evidence Paper</h1>
          <div class="muted">
            Protected GSN evidence helper. Security marks: GSN watermark, TrustSlip code,
            GSN ID, protected save path, no-store response, and limitation note.
          </div>
        </section>

        <section class="grid" aria-label="Release evidence identifiers">
          <div class="fact">
            <div class="label">TrustSlip code</div>
            <div class="value">{safe_code}</div>
          </div>
          <div class="fact">
            <div class="label">GSN ID</div>
            <div class="value">{safe_holder_gmfn_id}</div>
          </div>
          <div class="fact">
            <div class="label">Saved through</div>
            <div class="value">Protected GSN release action</div>
          </div>
        </section>

        <div class="notice">
          This page prepares a protected release evidence record only. It does not collect
          payment, confirm bank receipt, approve credit, guarantee delivery, or grant
          permission to release goods, credit, or money.
        </div>

        <p class="muted" style="position:relative;z-index:1;margin:14px 0 0;">
          Use the protected release action with the details shown below.
          Keep the note factual and do not include private information that is not needed
          for the evidence record.
        </p>
      <pre>{{
  "supplier_name": "Merchant name",
  "supplier_phone": "080...",
  "amount_released": "15000.00",
  "note": "Goods released"
}}</pre>

        <a class="btn" href="{safe_verify_href}">Back to current TrustSlip verification</a>
        <div class="footer">
          Global Support Network (GSN). Release evidence helper; not a bank
          guarantee, payment instruction, credit approval, delivery guarantee, or
          automatic release authority. Verify the current TrustSlip before relying
          on an old screenshot or printed copy.
        </div>
      </main>
    </div>
  </body>
</html>"""
    return HTMLResponse(content=html, headers=_no_store_headers())


@router.post("/{code}/revoke")
def revoke_trust_slip(
    code: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)
    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    holder = _slip_holder(db, slip)

    slip.status = "revoked"
    db.add(slip)
    log_trust_event(
        db,
        event_type="trust_slip.revoked",
        clan_id=int(getattr(slip, "clan_id", 0) or 0),
        actor_user_id=int(current_user.id),
        subject_user_id=_slip_subject_user_id(slip),
        loan_id=None,
        guarantor_id=None,
        meta={"code": slip.code, "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None},
        commit=False,
        refresh=False,
    )

    db.commit()
    db.refresh(slip)
    return {
        "ok": True,
        "code": slip.code,
        "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None,
        "status": slip.status,
    }


@router.post("/{code}/freeze")
def freeze_trust_slip(
    code: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)
    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    holder = _slip_holder(db, slip)

    slip.status = "frozen"
    db.add(slip)
    log_trust_event(
        db,
        event_type="trust_slip.frozen",
        clan_id=int(getattr(slip, "clan_id", 0) or 0),
        actor_user_id=int(current_user.id),
        subject_user_id=_slip_subject_user_id(slip),
        loan_id=None,
        guarantor_id=None,
        meta={"code": slip.code, "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None},
        commit=False,
        refresh=False,
    )

    db.commit()
    db.refresh(slip)
    return {
        "ok": True,
        "code": slip.code,
        "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None,
        "status": slip.status,
    }


@router.post("/{code}/unfreeze")
def unfreeze_trust_slip(
    code: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)
    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    holder = _slip_holder(db, slip)

    slip.status = "active"
    db.add(slip)
    log_trust_event(
        db,
        event_type="trust_slip.unfrozen",
        clan_id=int(getattr(slip, "clan_id", 0) or 0),
        actor_user_id=int(current_user.id),
        subject_user_id=_slip_subject_user_id(slip),
        loan_id=None,
        guarantor_id=None,
        meta={"code": slip.code, "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None},
        commit=False,
        refresh=False,
    )

    db.commit()
    db.refresh(slip)
    return {
        "ok": True,
        "code": slip.code,
        "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None,
        "status": slip.status,
    }


@router.post("/{code}/extend")
def extend_trust_slip_expiry(
    code: str,
    payload: TrustSlipExtendIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)
    slip = db.query(TrustSlip).filter(TrustSlip.code == code).first()
    if not slip:
        raise HTTPException(status_code=404, detail="TrustSlip not found")

    holder = _slip_holder(db, slip)

    now = _now_utc()
    days = int(payload.days or 7)
    slip.expires_at = now + timedelta(days=days)
    db.add(slip)

    log_trust_event(
        db,
        event_type="trust_slip.extended",
        clan_id=int(getattr(slip, "clan_id", 0) or 0),
        actor_user_id=int(current_user.id),
        subject_user_id=_slip_subject_user_id(slip),
        loan_id=None,
        guarantor_id=None,
        meta={
            "code": slip.code,
            "days": days,
            "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None,
            "expires_at": slip.expires_at.isoformat() if slip.expires_at else None,
        },
        commit=False,
        refresh=False,
    )

    db.commit()
    db.refresh(slip)
    return {
        "ok": True,
        "code": slip.code,
        "gmfn_id": getattr(holder, "gmfn_id", None) if holder else None,
        "status": slip.status,
        "expires_at": slip.expires_at.isoformat() if slip.expires_at else None,
    }


@router.get("/{user_id}")
def get_user_trust_slip_admin(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_admin(current_user)

    if user_id <= 0:
        raise HTTPException(status_code=400, detail="Invalid user_id")

    payload = _payload_with_identity(db, user_id=int(user_id))
    holder = db.get(User, int(user_id))
    merchant_verify_active = _merchant_verify_active_for_holder(
        db,
        holder=holder,
    )

    return {
        **payload,
        "merchant_verify_active": bool(merchant_verify_active),
        "merchant_verify_subscription_required": not bool(merchant_verify_active),
    }
