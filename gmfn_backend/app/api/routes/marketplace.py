from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import json
from math import ceil, floor
import os
from pathlib import Path
import re
from typing import Any, Dict, Literal, Optional
from urllib.parse import quote

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from jose import JWTError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, oauth2_scheme
from app.core.security import decode_token
from app.db.database import get_db
from app.db.models import (
    Clan,
    ClanMembership,
    CommunityDomain,
    CommunityDomainPolicy,
    MarketplaceAttentionEvent,
    MarketplaceBroadcast,
    MarketplaceProduct,
    MarketplaceProductCapability,
    MarketplaceProductLike,
    MarketplaceProductRepost,
    MarketplaceProductSave,
    MarketplaceReview,
    MarketplaceShop,
    CommerceTaxonomyConcept,
    CommerceTaxonomyConceptVersion,
    CommerceTaxonomyRelease,
    ProtectedTradeRecord,
    ShopDiaryEntry,
    ShopFollower,
    ShopVoiceAttachment,
    SpotlightCampaign,
    SpotlightCampaignPreference,
    SpotlightCampaignPacingState,
    SpotlightContentVersion,
    SpotlightExposureEvent,
    SpotlightPresentationLease,
    SupportCase,
    TrustEvent,
    User,
    VaultAccessLink,
    VaultBlock,
    VaultPrivateOffer,
)
from app.db.notification_models import Notification
from app.db.pipeline_credit_models import PipelineCreditStorageLease
from app.services.feature_entitlements_service import (
    consume_feature_units,
    get_active_feature_quantity,
    has_active_feature,
)
from app.services.expected_payments_service import calc_spotlight_subscription_amount
from app.services.community_domain_feature_policy import (
    COMMUNITY_DOMAIN_FEATURE_MODE_OFF,
    COMMUNITY_DOMAIN_FEATURE_SPOTLIGHT,
    community_domain_feature_mode_for_clan,
    require_domain_marketplace_shops_enabled,
    require_domain_spotlight_enabled,
    require_domain_vault_enabled,
)
from app.services.community_domain_delegation_service import (
    DELEGATION_POWER_MARKETPLACE_OPERATION,
    has_clan_domain_direct_delegation_scope,
)
from app.services.community_meeting_service import list_community_meetings
from app.services.notification_service import create_notification
from app.services.marketplace_media_cleanup_service import (
    canonical_marketplace_media_target,
    delete_unreferenced_marketplace_media,
    process_marketplace_media_deletion_tasks,
    queue_marketplace_media_deletions,
)
from app.services.marketplace_media_quality_service import (
    is_verified_compatible_original_video_url,
    is_verified_marketplace_video_url,
    is_verified_marketplace_video_lineage_url,
)
from app.services.storage_service import (
    StorageServiceError,
    build_storage_reference,
    create_presigned_download,
    is_vault_private_media_reference,
    is_vault_private_video_reference,
)
from app.services.storage_retention_service import VAULT_PREVIEW_SERVICE_CODE
from app.services.marketplace_shop_privacy_service import (
    ShopPrivacyDecision,
    ShopPrivacyScope,
    contact_ready_for_shop,
    project_shop_contact_fields,
    project_spotlight_shop_contact_fields,
    resolve_shop_privacy_decision,
)
from app.services.marketplace_public_discovery_service import (
    public_discovery_enabled,
    public_discovery_pilot_allows,
    public_discovery_pilot_listing_ids,
    public_discovery_pilot_merchant_ids,
    public_discovery_pilot_restriction_enabled,
    public_discovery_pilot_scope_ready,
    product_taxonomy_projection,
)
from app.services.spotlight_retention_service import (
    compact_spotlight_payloads_for_deleted_product,
)
from app.services.demand_audio_service import PRIVATE_SHOP_VOICE_DIRECTORY
from app.services.shop_voice_service import (
    SHOP_VOICE_PRODUCT,
    SHOP_VOICE_WELCOME,
    shop_voice_payload,
)
from app.api.routes.support_cases import _case_payload, create_support_case_record
from app.services.web_push_service import dispatch_web_push_for_notifications
from app.services.trust_events_services import log_trust_event
from app.services.vault_domain_service import (
    archive_vault_offer_for_product,
    attach_product_to_vault_block,
    ensure_vault_blocks,
    expire_vault_blocks,
    find_vault_block_for_product,
    sync_legacy_entitlements_to_blocks,
    vault_media_replacement_obligations,
)
from app.services.spotlight_presentation_service import (
    SPOTLIGHT_PRESENTATION_MAX_ITEMS_PER_WINDOW,
    SPOTLIGHT_PRESENTATION_REPLAY_TTL_SECONDS,
    SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP,
    PRESENTATION_REJECTION_OWNER_PREVIEW,
    list_spotlight_presentation_replays,
    list_spotlight_presentation_visibility,
    presentation_policy,
    record_spotlight_presentation_qualification,
    record_spotlight_presentation_supply,
    revalidate_spotlight_presentation,
    select_spotlight_presentation,
)
from app.services.spotlight_pacing_state_service import (
    SPOTLIGHT_GSN_HOUSE_PILOT_MAX_DELIVERY_ROUNDS,
)
from app.services.spotlight_delivery_pacing_service import (
    SPOTLIGHT_PACING_FUTURE_PROFILE_PEAK,
    SpotlightDeliveryWindowPolicy,
)
from app.services.shop_subscription_service import (
    shop_discovery_filter,
    shop_is_discoverable,
    shop_subscription_required,
    shop_subscription_context,
)
from app.services.spotlight_lifecycle_service import (
    SPOTLIGHT_CORRECTION_HOLD,
    SPOTLIGHT_SERVING,
    SPOTLIGHT_SERVING_CONTRACT_VERSION,
    SpotlightLifecycleError,
    activation_expiry,
    authorized_expiry,
    ensure_initial_content_version,
    lifecycle_writers_enabled,
    permanently_withdraw,
    place_correction_hold,
    replace_content,
    row_is_serving,
)
from app.services.spotlight_slice2_simulation_service import (
    SpotlightSlice2SimulationError,
    preview_programmes as preview_spotlight_simulation_programmes,
    simulation_programme_board,
    spotlight_slice2_simulation_enabled,
)
from app.services.spotlight_commercial_service import (
    SpotlightCommercialError,
    apply_remedy as apply_spotlight_commercial_remedy,
    booking_report as spotlight_commercial_booking_report,
    capacity_preview as spotlight_commercial_capacity_preview,
    programme_board as spotlight_commercial_programme_board,
    record_capacity_evidence as record_spotlight_capacity_evidence,
    reconcile_booking as reconcile_spotlight_commercial_booking,
    set_booking_lifecycle as set_spotlight_commercial_booking_lifecycle,
    spotlight_commercial_enabled,
    validate_spotlight_quote_context,
)
router = APIRouter(prefix="/marketplace", tags=["marketplace"])

COMMUNITY_GOVERNANCE_PROFILE_SELECTED_EVENT = "community.governance_profile_selected"
MARKETPLACE_LISTING_SUBMISSION_EVENT = "marketplace.listing.submitted"
MARKETPLACE_LISTING_REVIEW_EVENT = "marketplace.listing.review_decided"
MARKETPLACE_LISTING_REVIEW_PANEL_HASH = "marketplace-listing-review-panel"


FREE_COMMUNITY_PRODUCT_SLOTS = 12
SHOP_PILOT_RELEASED_PRODUCT_SLOTS = 1
SHOP_PILOT_SHOP_IDS_ENV = "GSN_SHOP_PILOT_SHOP_IDS"
MAX_EXTRA_PUBLIC_SHOP_BLOCKS = 0

TOTAL_DISTRIBUTION_SLOTS = 10
ORIGIN_SPOTLIGHT_RESERVED_SLOTS = 1
MAX_REPOST_SLOTS = TOTAL_DISTRIBUTION_SLOTS - ORIGIN_SPOTLIGHT_RESERVED_SLOTS

VISIBILITY_COMMUNITY = "community_visible"
VISIBILITY_VAULT = "vault_private"

SPOTLIGHT_FREE = "free"
SPOTLIGHT_PAID = "paid"
SPOTLIGHT_STANDARD_ROTATION_WEIGHT = 1
SPOTLIGHT_PAID_ROTATION_WEIGHT = 3

FEATURE_VAULT_SLOT = "vault_slot"
FEATURE_SPOTLIGHT_PRIORITY = "spotlight_priority"

# Historical test-week capacity override. It is kept only so older status
# payloads can report whether that date-limited bypass is active; current free
# Spotlight fairness is enforced by the daily global-identity rule below.
SPOTLIGHT_CAPACITY_PILOT_OVERRIDE_UNTIL = datetime(2026, 5, 17, 23, 59, 59, tzinfo=timezone.utc)

# Live pilot fairness rule: one global member identity gets one free
# direct-community Spotlight run per UTC day. Paid Spotlight and Network Repost
# credits stay separate.
FREE_SPOTLIGHT_DAILY_LIMIT_PER_AUTHOR = 1

SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE = "active"
SPOTLIGHT_CAMPAIGN_STATUS_ENDED = "ended"
SPOTLIGHT_CAMPAIGN_STATUS_EXPIRED = "expired"
SPOTLIGHT_CAMPAIGN_SOURCE_DIRECT = "direct_broadcast"
SPOTLIGHT_CAMPAIGN_SOURCE_REPOST = "network_repost"
SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE = "gsn_house"
SPOTLIGHT_CAMPAIGN_SOURCE_MIXED = "mixed"
SPOTLIGHT_COMMERCIAL_MODE_HOUSE = "house"
SPOTLIGHT_DISTRIBUTION_SCOPE_SELECTED_COMMUNITIES = "selected_communities"
GSN_HOUSE_PUBLISHER_EMAIL = "gsn-house-publisher@system.invalid"
GSN_HOUSE_PUBLISHER_ID = "GSN-HOUSE"
GSN_HOUSE_PUBLISHER_NAME = "Global Support Network"
GSN_HOUSE_PILOT_ACTIVE_INVENTORY_LIMIT = 300
GSN_HOUSE_SCHEDULE_MIN_INTERVAL_MINUTES = 5
GSN_HOUSE_SCHEDULE_MAX_INTERVAL_MINUTES = 24 * 60
GSN_CENTRAL_ADVERTISING_POLICY_KEY = "domain.central_advertising"
SPOTLIGHT_CONTENT_KIND_BROADCAST = "broadcast_snapshot"
SPOTLIGHT_CONTENT_KIND_PRODUCT = "marketplace_product"
SPOTLIGHT_CAMPAIGN_CONTENT_MISMATCH_DETAIL = (
    "A different Spotlight campaign is already active. Take it down before publishing different Spotlight content."
)
SPOTLIGHT_OPPORTUNITY_INTENTS = {"offer", "need", "unspecified"}


def _require_verified_marketplace_video(
    value: Any,
    *,
    allowed_legacy_values: tuple[Any, ...] = (),
    allow_private_vault_video: bool = False,
) -> Optional[str]:
    video_url = _safe_str(value) or None
    if video_url is None:
        return None
    if any(video_url == _safe_str(existing) for existing in allowed_legacy_values):
        return video_url
    if allow_private_vault_video and is_vault_private_video_reference(video_url):
        return video_url
    if is_verified_marketplace_video_url(video_url) or is_verified_marketplace_video_lineage_url(video_url):
        return video_url
    raise HTTPException(
        status_code=400,
        detail={
            "code": "verified_video_required",
            "message": (
                "This video has not passed the GSN quality gate. "
                "Upload a clear, playable video; GSN will prepare and keep only the first 10 seconds."
            ),
        },
    )


def _require_verified_marketplace_video_lineage(value: Any) -> Optional[str]:
    video_url = _safe_str(value) or None
    if video_url is None:
        return None
    if is_verified_marketplace_video_lineage_url(video_url) or is_verified_marketplace_video_url(video_url):
        return video_url
    raise HTTPException(
        status_code=400,
        detail={
            "code": "verified_video_lineage_required",
            "message": "Video previews must use a GSN-managed retained product video.",
        },
    )


def _require_verified_prepared_marketplace_video(value: Any) -> Optional[str]:
    video_url = _safe_str(value) or None
    if video_url is None:
        return None
    if is_verified_marketplace_video_url(video_url):
        return video_url
    raise HTTPException(
        status_code=400,
        detail={
            "code": "verified_prepared_video_required",
            "message": "The prepared product video must be a GSN-managed qv1 video.",
        },
    )


def _require_verified_compatible_original_video(value: Any) -> Optional[str]:
    video_url = _safe_str(value) or None
    if video_url is None:
        return None
    if is_verified_compatible_original_video_url(video_url):
        return video_url
    raise HTTPException(
        status_code=400,
        detail={
            "code": "verified_compatible_original_video_required",
            "message": "The compatible original video must be a GSN-managed qv0c MP4.",
        },
    )
SPOTLIGHT_OPPORTUNITY_CATEGORIES = {
    "employment",
    "business_service",
    "product",
    "property",
    "education_training",
    "professional_service",
    "community_support",
    "event",
    "volunteering",
    "buy_sell",
    "other",
    "unspecified",
}
SPOTLIGHT_OPPORTUNITY_GEO_SCOPES = {
    "community",
    "local",
    "regional",
    "national",
    "remote",
    "global",
    "unspecified",
}
SPOTLIGHT_OPPORTUNITY_AVAILABILITY_STATES = {
    "available",
    "unavailable",
    "unspecified",
}
SHOP_IMAGE_ATTRS = (
    "image_url",
    "photo_url",
    "cover_image_url",
    "banner_url",
    "logo_url",
    "shop_logo_url",
)


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _spotlight_capacity_pilot_override_active(now: Optional[datetime] = None) -> bool:
    current_time = now or _now_utc()
    return current_time <= SPOTLIGHT_CAPACITY_PILOT_OVERRIDE_UNTIL


def _safe_str(value: Any, default: str = "") -> str:
    if value is None:
        return default
    s = str(value).strip()
    return s if s else default


def _product_image_urls(value: Any, fallback: Any = None) -> list[str]:
    values: Any = value
    if isinstance(value, str):
        try:
            values = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            values = [value]
    if not isinstance(values, list):
        values = []

    normalized: list[str] = []
    for item in values:
        url = _safe_str(item)
        if url and url not in normalized:
            normalized.append(url[:4000])
        if len(normalized) >= 8:
            break

    fallback_url = _safe_str(fallback)
    if fallback_url and fallback_url not in normalized:
        normalized.insert(0, fallback_url[:4000])
    return normalized[:8]


def _product_image_urls_json(value: Any, fallback: Any = None) -> Optional[str]:
    urls = _product_image_urls(value, fallback)
    return json.dumps(urls, separators=(",", ":")) if urls else None



def _public_trust_posture(user: User | None) -> tuple[Any | None, str | None]:
    if not user or not getattr(user, "trust_score_updated_at", None):
        return None, None

    score = getattr(user, "trust_score", None)
    band = (
        _safe_str(getattr(user, "trust_band", None))
        or _safe_str(getattr(user, "trust_class", None))
        or None
    )
    return score, band

def _json_load(value: Optional[str]) -> dict[str, Any]:
    if not value:
        return {}
    try:
        data = json.loads(value)
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def _community_governance_profile_for_clan(
    db: Session,
    *,
    clan_id: int,
) -> Optional[dict[str, Any]]:
    event = (
        db.query(TrustEvent)
        .filter(TrustEvent.clan_id == int(clan_id))
        .filter(TrustEvent.event_type == COMMUNITY_GOVERNANCE_PROFILE_SELECTED_EVENT)
        .order_by(TrustEvent.created_at.desc(), TrustEvent.id.desc())
        .first()
    )
    if event is None:
        return None

    meta = _json_load(getattr(event, "meta_json", None))
    profile = {
        key: meta[key]
        for key in (
            "community_type",
            "community_type_label",
            "governance_weight",
            "governance_weight_label",
            "preset_key",
            "preset_label",
            "verification_mode",
            "policies",
            "requirements",
            "truth_boundary",
            "requested_preset_key",
            "preset_correction",
        )
        if key in meta
    }
    if not profile:
        return None

    created_at = getattr(event, "created_at", None)
    profile["source_event_id"] = int(event.id)
    profile["recorded_at"] = created_at.isoformat() if created_at else None
    return profile


def _marketplace_governance_policy_for_clan(
    db: Session,
    *,
    clan_id: int,
) -> dict[str, Any]:
    profile = _community_governance_profile_for_clan(db, clan_id=int(clan_id))
    policies = (
        profile.get("policies")
        if isinstance(profile, dict) and isinstance(profile.get("policies"), dict)
        else {}
    )
    profile_key = (
        _safe_str(profile.get("preset_key"))
        if isinstance(profile, dict)
        else ""
    )
    enabled = bool(policies.get("enable_member_service_listings", True))
    approval_required = bool(policies.get("require_admin_approval_for_listings", False))
    raw_review_days = _safe_int(policies.get("listing_review_after_days"), 0)
    review_after_days = (
        raw_review_days if raw_review_days > 0 else (30 if approval_required else None)
    )

    return {
        "has_governance_profile": profile is not None,
        "governance_profile_key": profile_key or None,
        "member_service_listings_enabled": enabled,
        "admin_approval_required_for_listings": approval_required,
        "listing_review_required": approval_required,
        "listing_review_after_days": review_after_days,
        "listing_expiry_enforced": False,
        "truth_boundary": (
            "This reflects the recorded community setup. It can block disabled "
            "member listings, disclose review expectations, and mark a review "
            "date when review is required, but it is not a full listing approval "
            "queue or expiry engine yet."
        ),
    }


def _listing_review_due_at(
    created_at: Any,
    policy: Optional[dict[str, Any]],
) -> Optional[str]:
    if not isinstance(policy, dict) or not bool(policy.get("listing_review_required")):
        return None
    review_days = _safe_int(policy.get("listing_review_after_days"), 0)
    if review_days <= 0 or not isinstance(created_at, datetime):
        return None
    base = created_at
    if base.tzinfo is None:
        base = base.replace(tzinfo=timezone.utc)
    else:
        base = base.astimezone(timezone.utc)
    return (base + timedelta(days=review_days)).isoformat()

def _require_member_service_listings_enabled(
    db: Session,
    *,
    clan_id: int,
) -> dict[str, Any]:
    policy = _marketplace_governance_policy_for_clan(db, clan_id=int(clan_id))
    if policy["member_service_listings_enabled"]:
        return policy

    raise HTTPException(
        status_code=403,
        detail={
            "code": "community_member_service_listings_disabled",
            "message": (
                "This community setup has member service listings turned off. "
                "Ask an admin to enable member service listings before creating "
                "a shop or listing."
            ),
            "community_id": int(clan_id),
            "governance_profile_key": policy.get("governance_profile_key"),
            "marketplace_governance_policy": policy,
        },
    )


def _public_identity_name(*values: Any, fallback: str) -> str:
    for value in values:
        text = _safe_str(value)
        if not text:
            continue

        lowered = text.lower()
        if "@" in lowered:
            continue
        if lowered.endswith(".local"):
            continue
        digits = "".join(ch for ch in text if ch.isdigit())
        if len(digits) >= 7 and len(digits) >= max(1, len(text.replace(" ", "")) - 2):
            continue

        return text

    return fallback


def _public_product_display_text(value: Any) -> str:
    text = _safe_str(value)
    if not text:
        return ""

    text = re.sub(r"^\[BLOCK:\d+\]\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"^\[LABEL:.+?\]\s*", "", text, flags=re.IGNORECASE)
    return text.strip()


def _public_product_block_number(value: Any) -> Optional[int]:
    match = re.match(r"^\[BLOCK:(\d+)\]\s*", _safe_str(value), flags=re.IGNORECASE)
    if not match:
        return None

    block_number = _safe_int(match.group(1), 0)
    if block_number < 1:
        return None

    return block_number


def _uploads_root() -> Path:
    raw = str(os.getenv("GMFN_UPLOADS_DIR", "uploads") or "").strip()
    return Path(raw or "uploads").expanduser()


def _local_upload_exists(media_url: Any) -> bool:
    value = _safe_str(media_url)
    if not value:
        return False

    lowered = value.lower()
    if (
        lowered.startswith("http://")
        or lowered.startswith("https://")
        or lowered.startswith("blob:")
        or lowered.startswith("data:")
    ):
        return True

    if not value.startswith("/uploads/"):
        return True

    cleaned = value.split("?", 1)[0].split("#", 1)[0].replace("\\", "/")
    relative = cleaned[len("/uploads/") :].lstrip("/")
    if not relative:
        return False

    try:
        root = _uploads_root().resolve()
        candidate = (root / relative).resolve()
        candidate.relative_to(root)
    except Exception:
        return False

    return candidate.is_file()


def _available_media_url(media_url: Any) -> Optional[str]:
    value = _safe_str(media_url)
    if not value:
        return None
    return value if _local_upload_exists(value) else None


def _stored_media_url(media_url: Any) -> Optional[str]:
    value = _safe_str(media_url)
    return value or None


def _media_url_available(media_url: Any) -> bool:
    return bool(_local_upload_exists(media_url))


def _require_usable_spotlight_media(
    *,
    image_url: Any,
    video_url: Any,
    allowed_legacy_video_values: tuple[Any, ...] = (),
) -> tuple[Optional[str], Optional[str]]:
    normalized_image_url = _safe_str(image_url) or None
    normalized_video_url = _require_verified_marketplace_video(
        video_url,
        allowed_legacy_values=allowed_legacy_video_values,
    )
    if normalized_image_url is None and normalized_video_url is None:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "spotlight_media_required",
                "message": (
                    "Add a ready picture or verified short video before publishing Spotlight. "
                    "If this page reached Publish while saying no media is ready, close and "
                    "reopen GSN, then choose Add video and wait for Video ready."
                ),
            },
        )
    if normalized_image_url is not None and not _media_url_available(normalized_image_url):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "spotlight_media_not_ready",
                "message": "The Spotlight picture is not ready. Upload it again before publishing.",
            },
        )
    return normalized_image_url, normalized_video_url


def _safe_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except Exception:
        return default


def _clan_public_code(clan: Optional[Clan]) -> Optional[str]:
    if clan is None:
        return None
    saved = _safe_str(getattr(clan, "community_code", None))
    if saved:
        return saved
    clan_id = _safe_int(getattr(clan, "id", None), 0)
    return f"GMFN-C-{clan_id:06d}" if clan_id else None


def _community_code_candidates(value: Any) -> list[str]:
    raw = _safe_str(value).upper()
    if not raw:
        return []
    compact = re.sub(r"\s+", "", raw)
    candidates = {compact}

    for prefix in ("GSN-C-", "GMFM-C-"):
        if compact.startswith(prefix):
            candidates.add(f"GMFN-C-{compact[len(prefix):]}")

    if compact.startswith("GSN-COM-"):
        candidates.add(f"GMFN-COM-{compact[len('GSN-COM-'):]}")

    return sorted(candidates)


def _resolve_repost_target_clan(db: Session, payload: Any) -> Clan:
    target_clan_id = _safe_int(getattr(payload, "target_clan_id", None), 0)
    target_code = _safe_str(getattr(payload, "target_community_code", None))

    if target_clan_id:
        clan = db.query(Clan).filter(Clan.id == target_clan_id).first()
    elif target_code:
        clan = None
        numeric_id = _safe_int(target_code, 0)
        candidates = _community_code_candidates(target_code)
        if candidates:
            clan = (
                db.query(Clan)
                .filter(func.upper(Clan.community_code).in_(candidates))
                .first()
            )
        if clan is None:
            match = re.search(r"(?:GMFN|GMFM|GSN)-C-(\d+)$", target_code.upper().strip())
            if match:
                numeric_id = _safe_int(match.group(1), 0)
        if clan is None and numeric_id:
            clan = db.query(Clan).filter(Clan.id == numeric_id).first()
    else:
        raise HTTPException(
            status_code=400,
            detail="Enter the target community ID for this Network Spotlight placement.",
        )

    if clan is None:
        raise HTTPException(
            status_code=404,
            detail="Target community not found. Use the community ID, for example GSN-C-000008.",
        )

    status = _safe_str(getattr(clan, "status", None)).lower()
    if status != "active":
        raise HTTPException(
            status_code=400,
            detail="Target community is not open for Network Spotlight placement.",
        )

    return clan


_REPOST_TARGET_STOP_WORDS = {
    "and",
    "are",
    "best",
    "brand",
    "community",
    "delivery",
    "fresh",
    "from",
    "general",
    "good",
    "item",
    "market",
    "marketplace",
    "new",
    "offer",
    "product",
    "products",
    "shop",
    "the",
    "trusted",
    "with",
}


def _repost_target_tokens(*values: Any) -> list[str]:
    seen: set[str] = set()
    tokens: list[str] = []
    for value in values:
        text = _public_product_display_text(value).lower()
        for token in re.findall(r"[a-z0-9]{3,}", text):
            if token in _REPOST_TARGET_STOP_WORDS:
                continue
            if token in seen:
                continue
            seen.add(token)
            tokens.append(token)
    return tokens[:12]


def _match_repost_tokens(tokens: list[str], *values: Any) -> list[str]:
    haystack = " ".join(_safe_str(value).lower() for value in values if value is not None)
    if not haystack or not tokens:
        return []
    return [token for token in tokens if token in haystack]


def _is_admin(user: Any) -> bool:
    return str(getattr(user, "role", "")).lower() == "admin"


def _require_platform_admin(user: Any) -> None:
    if _is_admin(user):
        return
    raise HTTPException(
        status_code=403,
        detail={
            "code": "platform_admin_required",
            "message": "Only a GSN platform administrator can publish a GSN house campaign.",
        },
    )


def _ordered_unique_clan_ids(values: list[int]) -> list[int]:
    seen: set[int] = set()
    result: list[int] = []
    for value in values:
        clan_id = _safe_int(value, 0)
        if clan_id <= 0 or clan_id in seen:
            continue
        seen.add(clan_id)
        result.append(clan_id)
    return result


def _gsn_house_governance_boundary() -> dict[str, Any]:
    return {
        "publisher": GSN_HOUSE_PUBLISHER_NAME,
        "community_endorsement": False,
        "trust_signal": False,
        "member_advertising_credit_consumed": False,
        "plain_language": (
            "This is a GSN-authored service announcement. Active free communities "
            "receive governed GSN advertising by default. An eligible Community Domain "
            "may record an exclusion. Delivery never means the community endorses the "
            "message or the advertised subject."
        ),
    }


def _gsn_house_destination_decision(db: Session, *, clan_id: int) -> dict[str, Any]:
    clan = db.get(Clan, int(clan_id))
    if clan is None:
        return {
            "clan_id": int(clan_id),
            "community_name": None,
            "community_code": None,
            "community_domain_id": None,
            "community_domain_name": None,
            "eligible": False,
            "reason_code": "community_not_found",
            "reason": "The selected community does not exist.",
        }

    community_name = (
        _safe_str(getattr(clan, "marketplace_name", None))
        or _safe_str(getattr(clan, "name", None))
        or f"Community {int(clan_id)}"
    )
    community_code = _safe_str(getattr(clan, "community_code", None)) or None
    if _safe_str(getattr(clan, "status", None), "active").lower() != "active":
        return {
            "clan_id": int(clan_id),
            "community_name": community_name,
            "community_code": community_code,
            "community_domain_id": None,
            "community_domain_name": None,
            "eligible": False,
            "reason_code": "community_not_active",
            "reason": "GSN house campaigns can only enter active communities.",
        }

    domain = (
        db.query(CommunityDomain)
        .filter(CommunityDomain.clan_id == int(clan_id))
        .order_by(CommunityDomain.updated_at.desc(), CommunityDomain.id.desc())
        .first()
    )
    base = {
        "clan_id": int(clan_id),
        "community_name": community_name,
        "community_code": community_code,
        "community_domain_id": int(domain.id) if domain is not None else None,
        "community_domain_name": (
            _safe_str(getattr(domain, "display_name", None)) or None
            if domain is not None
            else None
        ),
    }
    if domain is None:
        return {
            **base,
            "eligible": True,
            "reason_code": "eligible_free_community",
            "reason": (
                "This active free community receives governed GSN advertising "
                "unless a later community plan records an exclusion."
            ),
        }
    if _safe_str(getattr(domain, "status", None)).lower() != "active":
        return {
            **base,
            "eligible": False,
            "reason_code": "community_domain_not_active",
            "reason": "The Community Domain is not active.",
        }

    spotlight_mode, _ = community_domain_feature_mode_for_clan(
        db,
        clan_id=int(clan_id),
        feature_key=COMMUNITY_DOMAIN_FEATURE_SPOTLIGHT,
        default="admin_only",
    )
    if spotlight_mode == COMMUNITY_DOMAIN_FEATURE_MODE_OFF:
        return {
            **base,
            "eligible": False,
            "reason_code": "community_domain_spotlight_disabled",
            "reason": "Spotlight is disabled by this Community Domain policy.",
        }

    policy = (
        db.query(CommunityDomainPolicy)
        .filter(CommunityDomainPolicy.community_domain_id == int(domain.id))
        .filter(CommunityDomainPolicy.policy_key == GSN_CENTRAL_ADVERTISING_POLICY_KEY)
        .filter(CommunityDomainPolicy.status == "active")
        .order_by(CommunityDomainPolicy.updated_at.desc(), CommunityDomainPolicy.id.desc())
        .first()
    )
    config = _json_load(getattr(policy, "config_json", None) if policy is not None else None)
    if config.get("allow_gsn_house_campaigns") is False:
        return {
            **base,
            "eligible": False,
            "reason_code": "gsn_house_campaign_excluded",
            "reason": "This Community Domain has explicitly excluded GSN house campaigns.",
        }

    return {
        **base,
        "eligible": True,
        "reason_code": "eligible",
        "reason": (
            "This active Community Domain has no central-advertising exclusion, "
            "so governed GSN house campaigns are allowed."
        ),
    }


def _gsn_house_destination_preview(
    db: Session,
    *,
    clan_ids: list[int],
    promotion_count: int = 1,
    schedule: Optional[dict[str, Any]] = None,
    expires_at: Optional[datetime] = None,
    current_time: Optional[datetime] = None,
) -> dict[str, Any]:
    requested = _ordered_unique_clan_ids(clan_ids)
    if not requested:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "valid_community_required",
                "message": "Select at least one valid community.",
            },
        )
    decisions = [
        _gsn_house_destination_decision(db, clan_id=clan_id)
        for clan_id in requested
    ]
    eligible = [row for row in decisions if bool(row["eligible"])]
    excluded = [row for row in decisions if not bool(row["eligible"])]
    eligible_ids = [int(row["clan_id"]) for row in eligible]
    member_counts = {
        int(clan_id): int(count or 0)
        for clan_id, count in (
            db.query(ClanMembership.clan_id, func.count(func.distinct(ClanMembership.user_id)))
            .filter(ClanMembership.clan_id.in_(eligible_ids or [-1]))
            .filter(ClanMembership.left_at.is_(None))
            .group_by(ClanMembership.clan_id)
            .all()
        )
    }
    eligible = [
        {**row, "addressable_active_member_accounts": member_counts.get(int(row["clan_id"]), 0)}
        for row in eligible
    ]
    distinct_audience = (
        db.query(func.count(func.distinct(ClanMembership.user_id)))
        .filter(ClanMembership.clan_id.in_(eligible_ids or [-1]))
        .filter(ClanMembership.left_at.is_(None))
        .scalar()
    )
    scheduled_opportunities = (
        max(1, int(schedule.get('requested_slot_count') or 1))
        if schedule is not None
        else 1
    )
    chargeable_days = (
        _gsn_house_campaign_chargeable_days(
            starts_at=current_time,
            expires_at=expires_at,
        )
        if current_time is not None and expires_at is not None
        else 1
    )
    commercial_units_per_promotion = (
        scheduled_opportunities if schedule is not None else chargeable_days
    )
    chargeable_units = (
        max(1, int(promotion_count))
        * len(eligible_ids)
        * commercial_units_per_promotion
    )
    quoted_amount = calc_spotlight_subscription_amount(chargeable_units)
    return {
        "requested_clan_ids": requested,
        "eligible_clan_ids": [int(row["clan_id"]) for row in eligible],
        "eligible_destinations": eligible,
        "eligible_count": len(eligible),
        "excluded_destinations": excluded,
        "excluded_count": len(excluded),
        "governance_boundary": _gsn_house_governance_boundary(),
        "audience": {
            "metric": "addressable_active_member_accounts",
            "distinct_accounts": int(distinct_audience or 0),
            "connected_now": None,
            "connected_now_status": "not_recorded",
        },
        "commercial_equivalence": {
            "status": "quotation_only",
            "promotion_count": max(1, int(promotion_count)),
            "eligible_destination_count": len(eligible_ids),
            "chargeable_days": chargeable_days,
            "scheduled_opportunities_per_promotion": scheduled_opportunities,
            "repost_equivalent_credits": chargeable_units,
            "quoted_amount_gbp": format(quoted_amount, '.2f'),
            "formula": (
                "promotion count x eligible destinations x scheduled opportunities"
                if schedule is not None
                else "promotion count x eligible destinations x chargeable days"
            ),
            "financial_effect": "none",
            "peak_time_surcharge_status": (
                "policy_undecided_not_quoted"
                if schedule is not None
                else "not_applicable"
            ),
        },
        "schedule": (
            {
                "mode": "timed_interval",
                "timed": True,
                "starts_at": _iso_or_none(schedule.get('starts_at')),
                "ends_at": _iso_or_none(schedule.get('ends_at')),
                "interval_minutes": int(schedule.get('interval_minutes') or 0),
                "timezone_label": _safe_str(schedule.get('timezone_label')) or None,
                "requested_slot_count": scheduled_opportunities,
                "guarantee": "eligible_presentation_opportunity_not_clock_playback_or_reach",
                "premium_pricing_status": "peak_time_surcharge_policy_undecided",
            }
            if schedule is not None
            else {
                "mode": "normal",
                "timed": False,
                "premium_pricing_status": "not_applicable",
            }
        ),
    }


def _gsn_house_destination_catalogue(
    db: Session,
    *,
    query: Optional[str],
    limit: int,
    offset: int = 0,
) -> dict[str, Any]:
    # Begin with communities, not Community Domains. An active community that
    # has not completed Community Domain setup is still a valid search result;
    # it must be shown as blocked with the reason instead of disappearing.
    q = db.query(Clan)
    cleaned_query = _safe_str(query)
    if cleaned_query:
        pattern = f"%{cleaned_query}%"
        matching_domain_clan_ids = (
            db.query(CommunityDomain.clan_id)
            .filter(CommunityDomain.clan_id.isnot(None))
            .filter(
                or_(
                    CommunityDomain.display_name.ilike(pattern),
                    CommunityDomain.domain_name.ilike(pattern),
                )
            )
        )
        q = q.filter(
            or_(
                Clan.name.ilike(pattern),
                Clan.marketplace_name.ilike(pattern),
                Clan.community_code.ilike(pattern),
                Clan.id.in_(matching_domain_clan_ids),
            )
        )
    matching_total = q.count()
    rows = (
        q.order_by(
            func.lower(func.coalesce(Clan.marketplace_name, Clan.name)).asc(),
            Clan.id.asc(),
        )
        .offset(int(offset))
        .limit(int(limit))
        .all()
    )
    decisions = [
        _gsn_house_destination_decision(db, clan_id=int(clan.id))
        for clan in rows
    ]
    return {
        "items": decisions,
        "returned_count": len(decisions),
        "matching_total": int(matching_total),
        "eligible_count": sum(1 for row in decisions if bool(row["eligible"])),
        "excluded_count": sum(1 for row in decisions if not bool(row["eligible"])),
        "offset": int(offset),
        "limit": int(limit),
        "has_more": int(offset) + len(decisions) < int(matching_total),
        "next_offset": (
            int(offset) + len(decisions)
            if int(offset) + len(decisions) < int(matching_total)
            else None
        ),
        "previous_offset": max(0, int(offset) - int(limit)) if int(offset) > 0 else None,
        "query": cleaned_query or None,
        "governance_boundary": _gsn_house_governance_boundary(),
    }


def _get_or_create_gsn_house_publisher(db: Session) -> User:
    publisher = (
        db.query(User)
        .filter(
            (User.email == GSN_HOUSE_PUBLISHER_EMAIL)
            | (User.gmfn_id == GSN_HOUSE_PUBLISHER_ID)
        )
        .first()
    )
    if publisher is not None:
        if (
            _safe_str(getattr(publisher, "email", None)).lower()
            != GSN_HOUSE_PUBLISHER_EMAIL
            or _safe_str(getattr(publisher, "gmfn_id", None)) != GSN_HOUSE_PUBLISHER_ID
            or _safe_str(getattr(publisher, "role", None)).lower() != "system"
        ):
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "gsn_house_publisher_identity_conflict",
                    "message": (
                        "The reserved GSN house publisher identity conflicts with an "
                        "existing account. Publication has been stopped."
                    ),
                },
            )
        return publisher

    publisher = User(
        email=GSN_HOUSE_PUBLISHER_EMAIL,
        hashed_password="!",
        display_name=GSN_HOUSE_PUBLISHER_NAME,
        role="system",
        gmfn_id=GSN_HOUSE_PUBLISHER_ID,
    )
    db.add(publisher)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        publisher = (
            db.query(User)
            .filter(User.gmfn_id == GSN_HOUSE_PUBLISHER_ID)
            .first()
        )
        if publisher is None or _safe_str(getattr(publisher, "role", None)).lower() != "system":
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "gsn_house_publisher_identity_conflict",
                    "message": "The reserved GSN house publisher identity could not be created safely.",
                },
            )
    return publisher


def _iso_or_none(value: Any) -> Optional[str]:
    return value.isoformat() if isinstance(value, datetime) else None


def _gsn_house_campaign_operational_state(
    campaign: SpotlightCampaign,
    *,
    now: Optional[datetime] = None,
) -> str:
    current_time = now or _now_utc()
    serving_status = _safe_str(
        getattr(campaign, "serving_status", None),
        SPOTLIGHT_SERVING,
    ).lower()
    if serving_status == "withdrawn":
        return "stopped"
    if serving_status == SPOTLIGHT_CORRECTION_HOLD:
        return "on_hold"
    expiry = authorized_expiry(campaign)
    if expiry is not None and current_time >= expiry:
        return "expired"
    if _safe_str(getattr(campaign, "status", None)).lower() == SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE:
        return "live"
    return _safe_str(getattr(campaign, "status", None), "ended").lower()


def _gsn_house_campaign_withdrawal_audit(
    db: Session,
    *,
    campaign_id: int,
) -> Optional[dict[str, Any]]:
    rows = (
        db.query(TrustEvent)
        .filter(TrustEvent.event_type == "marketplace.gsn_house_campaign.withdrawn")
        .order_by(TrustEvent.id.desc())
        .limit(200)
        .all()
    )
    for row in rows:
        meta = _json_load(getattr(row, "meta_json", None))
        if _safe_int(meta.get("spotlight_campaign_id"), 0) != int(campaign_id):
            continue
        return {
            "event_id": int(row.id),
            "actor_user_id": int(row.actor_user_id),
            "reason": _safe_str(meta.get("reason")) or None,
            "invalidated_presentation_count": _safe_int(
                meta.get("invalidated_presentation_count"),
                0,
            ),
            "created_at": _iso_or_none(getattr(row, "created_at", None)),
        }
    return None


def _gsn_house_destination_withdrawal_dedupe_key(
    *,
    campaign_id: int,
    placement_broadcast_id: int,
) -> str:
    return hashlib.sha256(
        (
            f"gsn-house-destination-withdrawal:{int(campaign_id)}:"
            f"{int(placement_broadcast_id)}"
        ).encode("utf-8")
    ).hexdigest()


def _gsn_house_destination_withdrawal_audits(
    db: Session,
    *,
    campaign_id: int,
    placements: list[MarketplaceBroadcast],
) -> dict[int, dict[str, Any]]:
    expected_keys = {
        _gsn_house_destination_withdrawal_dedupe_key(
            campaign_id=int(campaign_id),
            placement_broadcast_id=int(placement.id),
        )
        for placement in placements
    }
    if not expected_keys:
        return {}
    rows = (
        db.query(TrustEvent)
        .filter(
            TrustEvent.event_type
            == "marketplace.gsn_house_campaign.destination_withdrawn"
        )
        .filter(TrustEvent.dedupe_key.in_(expected_keys))
        .order_by(TrustEvent.id.desc())
        .all()
    )
    audits: dict[int, dict[str, Any]] = {}
    for row in rows:
        meta = _json_load(getattr(row, "meta_json", None))
        if _safe_int(meta.get("spotlight_campaign_id"), 0) != int(campaign_id):
            continue
        event_clan_id = _safe_int(getattr(row, "clan_id", None), 0)
        if event_clan_id <= 0 or event_clan_id in audits:
            continue
        audits[event_clan_id] = {
            "event_id": int(row.id),
            "actor_user_id": int(row.actor_user_id),
            "clan_id": int(event_clan_id),
            "placement_broadcast_id": _safe_int(
                meta.get("placement_broadcast_id"),
                0,
            )
            or None,
            "reason": _safe_str(meta.get("reason")) or None,
            "invalidated_presentation_count": _safe_int(
                meta.get("invalidated_presentation_count"),
                0,
            ),
            "remaining_serving_destination_count": _safe_int(
                meta.get("remaining_serving_destination_count"),
                0,
            ),
            "created_at": _iso_or_none(getattr(row, "created_at", None)),
        }
    return audits


def _gsn_house_destination_withdrawal_audit(
    db: Session,
    *,
    campaign_id: int,
    clan_id: int,
    placement: MarketplaceBroadcast,
) -> Optional[dict[str, Any]]:
    return _gsn_house_destination_withdrawal_audits(
        db,
        campaign_id=int(campaign_id),
        placements=[placement],
    ).get(int(clan_id))


def _gsn_house_campaign_report(
    db: Session,
    *,
    campaign: SpotlightCampaign,
    now: Optional[datetime] = None,
) -> dict[str, Any]:
    current_time = now or _now_utc()
    campaign_id = int(campaign.id)
    placements = (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.spotlight_campaign_id == campaign_id)
        .order_by(MarketplaceBroadcast.id.asc())
        .all()
    )
    content = (
        db.query(SpotlightContentVersion)
        .filter(SpotlightContentVersion.campaign_id == campaign_id)
        .filter(SpotlightContentVersion.version == int(campaign.content_version or 1))
        .one_or_none()
    )
    first_placement = placements[0] if placements else None
    destination_withdrawal_audits = (
        _gsn_house_destination_withdrawal_audits(
            db,
            campaign_id=campaign_id,
            placements=placements,
        )
        if any(
            _safe_str(getattr(row, "serving_status", None)).lower()
            == "withdrawn"
            for row in placements
        )
        else {}
    )
    destination_rows: list[dict[str, Any]] = []
    for placement in placements:
        decision = _gsn_house_destination_decision(
            db,
            clan_id=int(placement.clan_id),
        )
        placement_serving = row_is_serving(placement, now=current_time)
        policy_eligible = bool(decision.get("eligible"))
        destination_rows.append(
            {
                **decision,
                "placement_broadcast_id": int(placement.id),
                "placement_serving_status": _safe_str(
                    getattr(placement, "serving_status", None),
                    SPOTLIGHT_SERVING,
                ),
                "placement_authorized_expires_at": _iso_or_none(
                    authorized_expiry(placement)
                ),
                "policy_eligible": policy_eligible,
                "delivery_eligible": bool(policy_eligible and placement_serving),
                "destination_withdrawal_audit": (
                    destination_withdrawal_audits.get(int(placement.clan_id))
                    if _safe_str(
                        getattr(placement, "serving_status", None)
                    ).lower()
                    == "withdrawn"
                    else None
                ),
            }
        )
    pacing = (
        db.query(SpotlightCampaignPacingState)
        .filter(SpotlightCampaignPacingState.campaign_id == campaign_id)
        .one_or_none()
    )
    default_max_rounds = (
        SPOTLIGHT_GSN_HOUSE_PILOT_MAX_DELIVERY_ROUNDS
        if _safe_str(getattr(campaign, "source_kind", None)).lower()
        == SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE
        else 10
    )
    max_rounds = max(
        int(getattr(pacing, "max_delivery_rounds", default_max_rounds) or 0),
        0,
    )
    consumed_rounds = max(
        int(getattr(pacing, "consumed_delivery_rounds", 0) or 0),
        0,
    )
    qualifying_count, unique_viewer_count = (
        db.query(
            func.count(SpotlightExposureEvent.id),
            func.count(func.distinct(SpotlightExposureEvent.viewer_user_id)),
        )
        .filter(SpotlightExposureEvent.campaign_id == campaign_id)
        .filter(SpotlightExposureEvent.event_type == "qualifying_impression")
        .one()
    )
    issued_presentations = (
        db.query(func.count(SpotlightPresentationLease.id))
        .filter(SpotlightPresentationLease.campaign_id == campaign_id)
        .scalar()
        or 0
    )
    schedule_report = _gsn_house_schedule_from_pacing(
        pacing,
        now=current_time,
        qualified_presentations=int(qualifying_count or 0),
    )
    currently_eligible_clan_ids = [
        int(row['clan_id'])
        for row in destination_rows
        if bool(row.get('delivery_eligible'))
    ]
    addressable_accounts = (
        db.query(func.count(func.distinct(ClanMembership.user_id)))
        .filter(ClanMembership.clan_id.in_(currently_eligible_clan_ids or [-1]))
        .filter(ClanMembership.left_at.is_(None))
        .scalar()
        or 0
    )
    scheduled_opportunities = max(
        1,
        int(schedule_report.get('requested_slot_count') or 1),
    )
    campaign_started_at = _as_aware_utc(
        getattr(campaign, "activated_at", None)
        or getattr(campaign, "created_at", None)
    ) or current_time
    campaign_expires_at = _as_aware_utc(authorized_expiry(campaign))
    chargeable_days = _gsn_house_campaign_chargeable_days(
        starts_at=campaign_started_at,
        expires_at=campaign_expires_at,
    )
    commercial_units_per_promotion = (
        scheduled_opportunities
        if bool(schedule_report.get('timed'))
        else chargeable_days
    )
    repost_equivalent_credits = len(placements) * commercial_units_per_promotion
    repost_equivalent_amount = calc_spotlight_subscription_amount(repost_equivalent_credits)
    state = _gsn_house_campaign_operational_state(campaign, now=current_time)
    return {
        "campaign_id": campaign_id,
        "state": state,
        "status": _safe_str(getattr(campaign, "status", None)) or None,
        "serving_status": _safe_str(getattr(campaign, "serving_status", None)) or None,
        "source_kind": _safe_str(getattr(campaign, "source_kind", None)) or None,
        "publisher": GSN_HOUSE_PUBLISHER_NAME,
        "publisher_gmfn_id": GSN_HOUSE_PUBLISHER_ID,
        "created_at": _iso_or_none(getattr(campaign, "created_at", None)),
        "activated_at": _iso_or_none(getattr(campaign, "activated_at", None)),
        "expires_at": _iso_or_none(authorized_expiry(campaign)),
        "ended_at": _iso_or_none(getattr(campaign, "ended_at", None)),
        "can_stop": state in {"live", "on_hold"},
        "content": {
            "message": _safe_str(
                getattr(content, "message", None)
                if content is not None
                else getattr(first_placement, "message", None)
            ),
            "image_url": (
                getattr(content, "image_url", None)
                if content is not None
                else getattr(first_placement, "image_url", None)
            ),
            "video_url": (
                getattr(content, "video_url", None)
                if content is not None
                else getattr(first_placement, "video_url", None)
            ),
            "advertiser_contact_phone": (
                _safe_str(
                    getattr(first_placement, "advertiser_contact_phone", None)
                )
                or None
            ),
        },
        "delivery": {
            "placement_count": len(placements),
            "currently_eligible_destination_count": sum(
                1 for row in destination_rows if bool(row.get("delivery_eligible"))
            ),
            "currently_excluded_destination_count": sum(
                1 for row in destination_rows if not bool(row.get("delivery_eligible"))
            ),
            "currently_policy_eligible_destination_count": sum(
                1 for row in destination_rows if bool(row.get("policy_eligible"))
            ),
            "withdrawn_destination_count": sum(
                1
                for row in destination_rows
                if _safe_str(row.get("placement_serving_status")).lower()
                == "withdrawn"
            ),
            "max_delivery_rounds": max_rounds,
            "consumed_delivery_rounds": consumed_rounds,
            "remaining_delivery_rounds": max(max_rounds - consumed_rounds, 0),
            "issued_presentation_count": int(issued_presentations),
            "qualified_presentation_count": int(qualifying_count or 0),
            "unique_qualified_viewer_accounts": int(unique_viewer_count or 0),
        },
        "schedule": schedule_report,
        "destinations": destination_rows,
        "audience": {
            "metric": "addressable_active_member_accounts",
            "distinct_accounts": int(addressable_accounts),
            "connected_now": None,
            "connected_now_status": "not_recorded",
        },
        "commercial_equivalence": {
            "status": "quotation_only",
            "promotion_count": 1,
            "eligible_destination_count": len(placements),
            "chargeable_days": chargeable_days,
            "scheduled_opportunities_per_promotion": scheduled_opportunities,
            "repost_equivalent_credits": repost_equivalent_credits,
            "quoted_amount_gbp": format(repost_equivalent_amount, '.2f'),
            "formula": (
                "promotion count x eligible destinations x scheduled opportunities"
                if bool(schedule_report.get('timed'))
                else "promotion count x eligible destinations x chargeable days"
            ),
            "financial_effect": "none",
            "peak_time_surcharge_status": (
                "policy_undecided_not_quoted"
                if bool(schedule_report.get('timed'))
                else "not_applicable"
            ),
        },
        "withdrawal_audit": _gsn_house_campaign_withdrawal_audit(
            db,
            campaign_id=campaign_id,
        ),
        "reporting_boundary": (
            "Qualified presentations are server-accepted visibility events. They are not "
            "video-play, completion, click-through, sales, or verified-human reach metrics."
        ),
        "governance_boundary": _gsn_house_governance_boundary(),
    }



def _is_marketplace_listing_officer(
    db: Session,
    *,
    clan_id: int,
    membership: Optional[ClanMembership],
    current_user: User,
) -> bool:
    if _is_admin(current_user):
        return True
    if str(getattr(membership, "role", "") or "").lower() == "admin":
        return True
    return has_clan_domain_direct_delegation_scope(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
        power_key=DELEGATION_POWER_MARKETPLACE_OPERATION,
    )


def _require_marketplace_listing_publication_allowed(
    db: Session,
    *,
    clan_id: int,
    membership: Optional[ClanMembership],
    current_user: User,
    policy: dict[str, Any],
) -> None:
    if not bool(policy.get("admin_approval_required_for_listings", False)):
        return
    if _is_marketplace_listing_officer(
        db,
        clan_id=int(clan_id),
        membership=membership,
        current_user=current_user,
    ):
        return
    raise HTTPException(
        status_code=403,
        detail={
            "code": "community_listing_admin_approval_required",
            "message": (
                "This community setup requires admin approval before member "
                "listings go live. Submit the listing for admin review, or "
                "ask a community admin to publish it."
            ),
            "community_id": int(clan_id),
            "governance_profile_key": policy.get("governance_profile_key"),
            "marketplace_governance_policy": policy,
        },
    )



def _marketplace_listing_requires_review(
    db: Session,
    *,
    clan_id: int,
    membership: Optional[ClanMembership],
    current_user: User,
    policy: dict[str, Any],
) -> bool:
    return bool(policy.get("admin_approval_required_for_listings", False)) and not _is_marketplace_listing_officer(
        db,
        clan_id=int(clan_id),
        membership=membership,
        current_user=current_user,
    )


def _marketplace_listing_review_action_url(
    *,
    clan_id: int,
    submission_event_id: int,
) -> str:
    return (
        f"/app/marketplace?clan_id={int(clan_id)}"
        f"&listing_review_submission_id={int(submission_event_id)}"
        f"#{MARKETPLACE_LISTING_REVIEW_PANEL_HASH}"
    )


def _marketplace_listing_review_recipient_ids(
    db: Session,
    *,
    clan_id: int,
    submitter_user_id: int,
) -> list[int]:
    rows = (
        db.query(ClanMembership.user_id)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.role == "admin",
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.user_id.asc())
        .all()
    )
    recipient_ids: list[int] = []
    seen: set[int] = set()
    for row in rows:
        user_id = int(row[0])
        if user_id == int(submitter_user_id) or user_id in seen:
            continue
        seen.add(user_id)
        recipient_ids.append(user_id)
    return recipient_ids


def _marketplace_listing_review_summary(meta: dict[str, Any]) -> str:
    payload = meta.get("listing_payload") if isinstance(meta.get("listing_payload"), dict) else {}
    listing_type = _safe_str(meta.get("listing_type"), "listing")
    name = _safe_str(payload.get("name"), "Member listing")
    return f"{name} ({listing_type})"


def _create_marketplace_listing_review_notifications(
    db: Session,
    *,
    clan_id: int,
    submission_event_id: int,
    submitter_user_id: int,
    summary: str,
) -> int:
    recipient_ids = _marketplace_listing_review_recipient_ids(
        db,
        clan_id=int(clan_id),
        submitter_user_id=int(submitter_user_id),
    )
    if not recipient_ids:
        return 0

    action_url = _marketplace_listing_review_action_url(
        clan_id=int(clan_id),
        submission_event_id=int(submission_event_id),
    )
    for user_id in recipient_ids:
        create_notification(
            db,
            user_id=int(user_id),
            kind=MARKETPLACE_LISTING_SUBMISSION_EVENT,
            title="Marketplace listing waiting for review",
            message=f"A member submitted {summary} for marketplace approval.",
            action_url=action_url,
            action_label="Review listing",
            commit=False,
            refresh=False,
        )
    db.commit()
    return len(recipient_ids)


def _retire_marketplace_listing_review_notifications(
    db: Session,
    *,
    clan_id: int,
    submission_event_id: int,
) -> int:
    action_url = _marketplace_listing_review_action_url(
        clan_id=int(clan_id),
        submission_event_id=int(submission_event_id),
    )
    rows = (
        db.query(Notification)
        .filter(
            Notification.kind == MARKETPLACE_LISTING_SUBMISSION_EVENT,
            Notification.action_url == action_url,
            Notification.is_read == False,  # noqa: E712
        )
        .all()
    )
    if not rows:
        return 0

    now = _now_utc()
    for row in rows:
        row.is_read = True
        row.read_at = now
        db.add(row)
    db.commit()
    return len(rows)


def _create_marketplace_listing_review_result_notification(
    db: Session,
    *,
    clan_id: int,
    submission_event_id: int,
    submitter_user_id: int,
    decision: str,
    summary: str,
) -> int:
    if int(submitter_user_id or 0) <= 0:
        return 0

    approved = decision == "approve"
    create_notification(
        db,
        user_id=int(submitter_user_id),
        kind=MARKETPLACE_LISTING_REVIEW_EVENT,
        title=(
            "Marketplace listing approved"
            if approved
            else "Marketplace listing was not posted"
        ),
        message=(
            f"Your marketplace listing {summary} was approved and posted."
            if approved
            else f"Your marketplace listing {summary} was reviewed and was not posted."
        ),
        action_url=_marketplace_listing_review_action_url(
            clan_id=int(clan_id),
            submission_event_id=int(submission_event_id),
        ),
        action_label="Open Marketplace",
        commit=False,
        refresh=False,
    )
    db.commit()
    return 1


def _marketplace_listing_review_decisions_by_submission(
    db: Session,
    *,
    clan_id: int,
) -> dict[int, dict[str, Any]]:
    rows = (
        db.query(TrustEvent)
        .filter(
            TrustEvent.clan_id == int(clan_id),
            TrustEvent.event_type == MARKETPLACE_LISTING_REVIEW_EVENT,
        )
        .order_by(TrustEvent.id.asc())
        .all()
    )
    decisions: dict[int, dict[str, Any]] = {}
    for row in rows:
        meta = _json_load(getattr(row, "meta_json", None))
        submission_id = int(meta.get("submission_event_id") or 0)
        if submission_id:
            decisions[submission_id] = {
                "event_id": int(row.id),
                "decision": _safe_str(meta.get("decision")),
                "reviewed_at": getattr(row, "created_at", None).isoformat() if getattr(row, "created_at", None) else None,
                "reviewer_user_id": int(getattr(row, "actor_user_id", 0) or 0),
                "published_shop_id": meta.get("published_shop_id"),
                "published_product_id": meta.get("published_product_id"),
                "reviewer_note": _safe_str(meta.get("reviewer_note")) or None,
            }
    return decisions


def _submission_to_marketplace_listing_review_item(event: TrustEvent) -> dict[str, Any]:
    meta = _json_load(getattr(event, "meta_json", None))
    payload = meta.get("listing_payload") if isinstance(meta.get("listing_payload"), dict) else {}
    return {
        "submission_event_id": int(event.id),
        "clan_id": int(getattr(event, "clan_id", 0) or 0),
        "listing_type": _safe_str(meta.get("listing_type"), "listing"),
        "listing_payload": payload,
        "summary": _marketplace_listing_review_summary(meta),
        "created_at": getattr(event, "created_at", None).isoformat() if getattr(event, "created_at", None) else None,
        "submitted_by_user_id": int(getattr(event, "actor_user_id", 0) or 0),
        "submitted_by_role": _safe_str(meta.get("submitted_by_role"), "member"),
        "review_status": "pending",
        "marketplace_governance_policy": meta.get("marketplace_governance_policy") if isinstance(meta.get("marketplace_governance_policy"), dict) else None,
    }


def _marketplace_listing_submission_key(
    listing_type: str,
    listing_payload: dict[str, Any],
) -> str:
    payload = listing_payload if isinstance(listing_payload, dict) else {}
    normalized_type = _safe_str(listing_type, "listing").lower()
    if normalized_type == "shop":
        return ":".join(
            [
                "shop",
                _safe_str(payload.get("name")).lower(),
                _safe_str(payload.get("description")).lower(),
                _safe_str(payload.get("whatsapp_number")).lower(),
                _safe_str(payload.get("telegram_handle")).lower(),
                _safe_str(payload.get("image_url")),
            ]
        )
    if normalized_type == "product":
        return ":".join(
            [
                "product",
                _safe_str(payload.get("shop_id")),
                _safe_str(payload.get("name")).lower(),
                _safe_str(payload.get("description")).lower(),
                _safe_str(payload.get("price")).lower(),
                _safe_str(payload.get("currency")).upper(),
                _safe_str(payload.get("image_url")),
                _safe_str(payload.get("video_url")),
                _safe_str(payload.get("visibility_mode")).lower(),
                _safe_str(payload.get("vault_slot_number")),
            ]
        )
    return f"{normalized_type}:{_safe_str(payload.get('name')).lower()}"


def _find_pending_marketplace_listing_submission(
    db: Session,
    *,
    clan_id: int,
    submitter_user_id: int,
    listing_type: str,
    listing_payload: dict[str, Any],
) -> Optional[TrustEvent]:
    decisions = _marketplace_listing_review_decisions_by_submission(
        db,
        clan_id=int(clan_id),
    )
    incoming_key = _marketplace_listing_submission_key(listing_type, listing_payload)
    rows = (
        db.query(TrustEvent)
        .filter(
            TrustEvent.clan_id == int(clan_id),
            TrustEvent.event_type == MARKETPLACE_LISTING_SUBMISSION_EVENT,
            TrustEvent.actor_user_id == int(submitter_user_id),
        )
        .order_by(TrustEvent.id.desc())
        .limit(100)
        .all()
    )
    for row in rows:
        if int(row.id) in decisions:
            continue
        meta = _json_load(getattr(row, "meta_json", None))
        existing_type = _safe_str(meta.get("listing_type"), "listing").lower()
        if existing_type != _safe_str(listing_type, "listing").lower():
            continue
        existing_payload = meta.get("listing_payload") if isinstance(meta.get("listing_payload"), dict) else {}
        existing_key = _safe_str(meta.get("submission_key")) or _marketplace_listing_submission_key(
            existing_type,
            existing_payload,
        )
        if existing_key == incoming_key:
            return row
    return None


def _pending_marketplace_listing_submission_rows(
    db: Session,
    *,
    clan_id: int,
    limit: int = 20,
) -> list[TrustEvent]:
    decisions = _marketplace_listing_review_decisions_by_submission(db, clan_id=int(clan_id))
    rows = (
        db.query(TrustEvent)
        .filter(
            TrustEvent.clan_id == int(clan_id),
            TrustEvent.event_type == MARKETPLACE_LISTING_SUBMISSION_EVENT,
        )
        .order_by(TrustEvent.id.desc())
        .limit(max(100, int(limit) * 5))
        .all()
    )
    pending: list[TrustEvent] = []
    for row in rows:
        if int(row.id) in decisions:
            continue
        pending.append(row)
        if len(pending) >= int(limit):
            break
    return pending


def _submit_marketplace_listing_for_review(
    db: Session,
    *,
    clan_id: int,
    current_user: User,
    membership: ClanMembership,
    listing_type: str,
    listing_payload: dict[str, Any],
    policy: dict[str, Any],
) -> JSONResponse:
    submission_key = _marketplace_listing_submission_key(listing_type, listing_payload)
    existing_submission = _find_pending_marketplace_listing_submission(
        db,
        clan_id=int(clan_id),
        submitter_user_id=int(current_user.id),
        listing_type=listing_type,
        listing_payload=listing_payload,
    )
    if existing_submission is not None:
        return JSONResponse(
            status_code=202,
            content={
                "ok": True,
                "submitted_for_review": True,
                "duplicate_pending_submission": True,
                "submission": _submission_to_marketplace_listing_review_item(existing_submission),
                "item": None,
                "marketplace_governance_policy": policy,
                "notification_kind": MARKETPLACE_LISTING_SUBMISSION_EVENT,
                "notifications_created": 0,
                "admin_notifications_created": 0,
                "message": "Marketplace listing is already waiting for admin review.",
                "boundary": (
                    "This member listing is not live yet. A community admin must approve it "
                    "before it appears in the marketplace or public shop."
                ),
            },
        )

    submission = log_trust_event(
        db,
        event_type=MARKETPLACE_LISTING_SUBMISSION_EVENT,
        clan_id=int(clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        meta={
            "source": "marketplace_listing_review",
            "reason": "marketplace_listing_submitted_for_review",
            "listing_type": listing_type,
            "listing_payload": listing_payload,
            "submission_key": submission_key,
            "review_status": "pending",
            "submitted_by_role": _safe_str(getattr(membership, "role", None), "member"),
            "marketplace_governance_policy": policy,
        },
    )
    meta = _json_load(getattr(submission, "meta_json", None))
    summary = _marketplace_listing_review_summary(meta)
    admin_notifications_created = _create_marketplace_listing_review_notifications(
        db,
        clan_id=int(clan_id),
        submission_event_id=int(submission.id),
        submitter_user_id=int(current_user.id),
        summary=summary,
    )
    return JSONResponse(
        status_code=202,
        content={
            "ok": True,
            "submitted_for_review": True,
            "submission": _submission_to_marketplace_listing_review_item(submission),
            "item": None,
            "marketplace_governance_policy": policy,
            "notification_kind": MARKETPLACE_LISTING_SUBMISSION_EVENT,
            "notifications_created": int(admin_notifications_created),
            "admin_notifications_created": int(admin_notifications_created),
            "message": "Marketplace listing submitted for admin review.",
            "boundary": (
                "This member listing is not live yet. A community admin must approve it "
                "before it appears in the marketplace or public shop."
            ),
        },
    )


def _publish_marketplace_shop_submission(
    db: Session,
    *,
    clan_id: int,
    reviewer_user_id: int,
    submitter_user_id: int,
    payload: dict[str, Any],
    policy: dict[str, Any],
    submission_event_id: int,
) -> tuple[MarketplaceShop, TrustEvent]:
    shop = _get_public_shop_identity_by_owner(
        db,
        owner_user_id=int(submitter_user_id),
    )
    event_type = "marketplace.shop.updated" if shop else "marketplace.shop.created"
    reason = "marketplace_shop_review_approved_update" if shop else "marketplace_shop_review_approved_create"

    if shop is None:
        shop = MarketplaceShop(
            clan_id=int(clan_id),
            owner_user_id=int(submitter_user_id),
            name=_safe_str(payload.get("name"), "GSN Shop"),
            business_name=_safe_str(payload.get("business_name")) or None,
            description=_safe_str(payload.get("description")) or None,
            whatsapp_number=_safe_str(payload.get("whatsapp_number")) or None,
            telegram_handle=_safe_str(payload.get("telegram_handle")) or None,
            is_active=True,
            created_at=_now_utc(),
        )
    else:
        shop.is_active = True
        shop.clan_id = int(clan_id)
        if _safe_str(payload.get("name")):
            shop.name = _safe_str(payload.get("name"))
        if "business_name" in payload:
            shop.business_name = _safe_str(payload.get("business_name")) or None
        if "description" in payload:
            shop.description = _safe_str(payload.get("description")) or None
        if "whatsapp_number" in payload:
            shop.whatsapp_number = _safe_str(payload.get("whatsapp_number")) or None
        if "telegram_handle" in payload:
            shop.telegram_handle = _safe_str(payload.get("telegram_handle")) or None

    if "image_url" in payload:
        _set_shop_image_value(shop, _safe_str(payload.get("image_url")) or None)

    db.add(shop)
    db.commit()
    db.refresh(shop)

    event = log_trust_event(
        db,
        event_type=event_type,
        clan_id=int(clan_id),
        actor_user_id=int(reviewer_user_id),
        subject_user_id=int(submitter_user_id),
        loan_id=None,
        guarantor_id=None,
        meta={
            "shop_id": int(shop.id),
            "shop_name": getattr(shop, "name", None),
            "canonical_shop": True,
            "reason": reason,
            "approved_submission_event_id": int(submission_event_id),
            "marketplace_governance_policy": policy,
        },
        commit=False,
        refresh=False,
    )
    db.commit()
    db.refresh(event)
    return shop, event


def _publish_marketplace_product_submission(
    db: Session,
    *,
    clan_id: int,
    reviewer_user_id: int,
    submitter_user_id: int,
    payload: dict[str, Any],
    policy: dict[str, Any],
    submission_event_id: int,
) -> tuple[MarketplaceProduct, TrustEvent, int, int, int]:
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(payload.get("shop_id") or 0))
        .first()
    )
    if not shop:
        raise HTTPException(status_code=409, detail="The submitted shop is no longer available.")
    if int(shop.owner_user_id) != int(submitter_user_id):
        raise HTTPException(status_code=409, detail="The submitted shop no longer belongs to the submitting member.")
    if not _shop_is_visible_in_clan(db, shop=shop, clan_id=int(clan_id)):
        raise HTTPException(status_code=409, detail="The submitted shop is not visible in this community.")

    if not _safe_str(payload.get("name")):
        raise HTTPException(status_code=422, detail="Product name is required")
    visibility_mode = _resolve_visibility_mode(payload.get("visibility_mode"))
    if visibility_mode != VISIBILITY_VAULT and not _safe_str(payload.get("price")):
        raise HTTPException(status_code=422, detail="Product price is required")
    normalized_image_urls = _product_image_urls(
        payload.get("image_urls"),
        payload.get("image_url"),
    )
    if visibility_mode != VISIBILITY_VAULT and not normalized_image_urls:
        raise HTTPException(status_code=422, detail="Product image is required")

    if visibility_mode == VISIBILITY_VAULT:
        require_domain_vault_enabled(
            db,
            clan_id=int(clan_id),
            actor_user_id=int(reviewer_user_id),
        )

    public_block_number = _public_product_block_number(payload.get("description"))
    replaced_public_block_products = 0
    replaced_public_block_reposts = 0

    if visibility_mode == VISIBILITY_COMMUNITY:
        public_product_slots_total = _shop_public_product_slots_total(db, shop=shop)
        replaceable_products = (
            _active_public_products_for_block(
                db,
                shop_id=int(shop.id),
                block_number=int(public_block_number),
            )
            if public_block_number is not None
            else []
        )
        active_product_count = _count_active_products_for_shop(
            db,
            shop_id=int(shop.id),
            visibility_mode=VISIBILITY_COMMUNITY,
        )
        if not _public_product_capacity_allows_write(
            active_product_count=active_product_count,
            replaceable_product_count=len(replaceable_products),
            public_product_slots_total=public_product_slots_total,
            public_block_number=public_block_number,
        ):
            raise HTTPException(
                status_code=409,
                detail=_public_product_capacity_detail(public_product_slots_total),
            )
    else:
        sync_legacy_entitlements_to_blocks(
            db,
            shop_id=int(shop.id),
            owner_user_id=int(submitter_user_id),
        )
        expire_vault_blocks(db, shop_id=int(shop.id))
        vault_blocks = ensure_vault_blocks(db, shop_id=int(shop.id))
        requested_slot = _safe_int(payload.get("vault_slot_number"), 0)
        available_empty_blocks = [
            block
            for block in vault_blocks
            if str(getattr(block, "state", "") or "") in {"active", "inactive", "expired"}
            and getattr(block, "product_id", None) is None
        ]
        if requested_slot > 0:
            requested = next(
                (block for block in vault_blocks if int(block.slot_number) == int(requested_slot)),
                None,
            )
            if requested is None or str(getattr(requested, "state", "") or "") not in {"active", "inactive", "expired"}:
                raise HTTPException(status_code=403, detail="Selected Vault video category is unavailable.")
            if getattr(requested, "product_id", None) is not None:
                raise HTTPException(
                    status_code=409,
                    detail="Selected Vault block already has private content. Edit that block or choose an empty one.",
                )
            available_empty_blocks = [requested]

        if not available_empty_blocks:
            raise HTTPException(
                status_code=403,
                detail="All six Vault video categories are already in use.",
            )

    product = MarketplaceProduct(
        clan_id=int(clan_id),
        shop_id=int(shop.id),
        seller_user_id=int(submitter_user_id),
        name=_safe_str(payload.get("name")),
        description=_safe_str(payload.get("description")) or None,
        price=_safe_str(payload.get("price")) or None,
        currency=_safe_str(payload.get("currency"), "NGN") or "NGN",
        pipeline_credit_price=_safe_str(payload.get("pipeline_credit_price")) or None,
        image_url=normalized_image_urls[0] if normalized_image_urls else None,
        image_urls_json=_product_image_urls_json(normalized_image_urls),
        original_image_url=_safe_str(payload.get("original_image_url")) or None,
        enhanced_image_url=_safe_str(payload.get("enhanced_image_url")) or None,
        media_enhancement_status=_safe_str(
            payload.get("media_enhancement_status"), "not_requested"
        ),
        media_enhancement_approved_at=(
            _now_utc()
            if _safe_str(payload.get("media_enhancement_status")) == "approved"
            else None
        ),
        visibility_mode=visibility_mode,
        is_active=True,
        created_at=_now_utc(),
    )
    if hasattr(product, "video_url"):
        setattr(product, "video_url", _safe_str(payload.get("video_url")) or None)
    if hasattr(product, "original_video_url"):
        product.original_video_url = _safe_str(payload.get("original_video_url")) or None
        product.enhanced_video_url = _safe_str(payload.get("enhanced_video_url")) or None
        product.video_enhancement_status = _safe_str(
            payload.get("video_enhancement_status"), "not_requested"
        )
        product.video_enhancement_approved_at = (
            _now_utc()
            if product.video_enhancement_status == "approved"
            else None
        )

    try:
        db.add(product)
        db.flush()
        _set_product_taxonomy(
            db,
            product_id=int(product.id),
            concept_public_ids=payload.get("taxonomy_concept_public_ids"),
            mapped_by_user_id=int(reviewer_user_id),
        )
        if visibility_mode == VISIBILITY_COMMUNITY and public_block_number is not None:
            (
                replaced_public_block_products,
                replaced_public_block_reposts,
            ) = _retire_replaced_public_block_products(
                db,
                shop_id=int(shop.id),
                block_number=int(public_block_number),
                keep_product_id=int(product.id),
            )
        if visibility_mode == VISIBILITY_VAULT:
            requested_slot = _safe_int(payload.get("vault_slot_number"), 0)
            attach_product_to_vault_block(
                db,
                shop_id=int(shop.id),
                owner_user_id=int(submitter_user_id),
                product=product,
                slot_number=requested_slot if requested_slot > 0 else None,
            )
        db.commit()
        db.refresh(product)
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    event = log_trust_event(
        db,
        event_type="marketplace.product.created",
        clan_id=int(clan_id),
        actor_user_id=int(reviewer_user_id),
        subject_user_id=int(submitter_user_id),
        loan_id=None,
        guarantor_id=None,
        meta={
            "product_id": int(product.id),
            "shop_id": int(shop.id),
            "name": getattr(product, "name", None),
            "price": product.price,
            "currency": product.currency,
            "image_url": product.image_url,
            "video_url": getattr(product, "video_url", None),
            "visibility_mode": visibility_mode,
            "distribution_slots_total": TOTAL_DISTRIBUTION_SLOTS,
            "distribution_slots_reserved_for_origin_spotlight": ORIGIN_SPOTLIGHT_RESERVED_SLOTS,
            "distribution_slots_remaining": _remaining_distribution_slots(
                db,
                product_id=int(product.id),
            ),
            "shop_product_slots_total": _shop_public_product_slots_total(db, shop=shop),
            "replaced_public_block_products": replaced_public_block_products,
            "replaced_public_block_reposts": replaced_public_block_reposts,
            "reason": "marketplace_product_review_approved",
            "approved_submission_event_id": int(submission_event_id),
            "marketplace_governance_policy": policy,
        },
        commit=False,
        refresh=False,
    )

    follower_notification_rows: list[Notification] = []
    if visibility_mode == VISIBILITY_COMMUNITY:
        shop_name = _public_identity_name(getattr(shop, "name", None), fallback="A shop you follow")
        product_name = _public_identity_name(getattr(product, "name", None), fallback="a new product")
        follower_notification_rows = _notify_shop_followers(
            db,
            shop=shop,
            kind="marketplace.shop.product_created",
            title=f"{shop_name} posted",
            message=f"{shop_name} posted {product_name}. Open it from your GSN updates.",
            action_url=_shop_public_action_url(
                db,
                shop=shop,
                clan_id=int(clan_id),
                product_id=int(product.id),
            ),
            clan_ids=[int(clan_id)],
        )
    follower_notifications_created = len(follower_notification_rows)
    db.commit()
    dispatch_web_push_for_notifications(db, follower_notification_rows)
    db.refresh(event)
    return (
        product,
        event,
        replaced_public_block_products,
        replaced_public_block_reposts,
        follower_notifications_created,
    )
def _resolve_visibility_mode(value: Any) -> str:
    raw = _safe_str(value, VISIBILITY_COMMUNITY).lower()

    if raw in {VISIBILITY_COMMUNITY, "public", "community"}:
        return VISIBILITY_COMMUNITY

    if raw in {VISIBILITY_VAULT, "vault", "private", "lockup", "lock-up"}:
        return VISIBILITY_VAULT

    raise HTTPException(
        status_code=400,
        detail="visibility_mode must be 'community_visible' or 'vault_private'",
    )


def _resolve_priority_mode(value: Any) -> str:
    raw = _safe_str(value, SPOTLIGHT_FREE).lower()

    if raw in {SPOTLIGHT_FREE, "standard"}:
        return SPOTLIGHT_FREE

    if raw in {SPOTLIGHT_PAID, "priority"}:
        return SPOTLIGHT_PAID

    raise HTTPException(
        status_code=400,
        detail="priority_mode must be 'free' or 'paid'",
    )


def _resolve_clan_id(
    *,
    current_user: User,
    db: Session,
    explicit_clan_id: Optional[int] = None,
    header_clan_id: Optional[str] = None,
) -> int:
    candidate = _safe_int(explicit_clan_id, 0)
    if candidate <= 0:
        candidate = _safe_int(header_clan_id, 0)

    if candidate <= 0:
        membership = (
            db.query(ClanMembership)
            .filter(
                ClanMembership.user_id == int(current_user.id),
                ClanMembership.left_at.is_(None),
            )
            .order_by(ClanMembership.created_at.asc(), ClanMembership.id.asc())
            .first()
        )
        if not membership or getattr(membership, "clan_id", None) is None:
            raise HTTPException(status_code=400, detail="No active community selected")
        return int(membership.clan_id)

    membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == int(current_user.id),
            ClanMembership.clan_id == int(candidate),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not membership and not _is_admin(current_user):
        raise HTTPException(
            status_code=403,
            detail="You are not an active member of this community",
        )

    return int(candidate)


def _resolve_existing_marketplace_clan_id(
    *,
    current_user: User,
    db: Session,
    stored_clan_id: int,
    explicit_clan_id: Optional[int] = None,
    header_clan_id: Optional[str] = None,
) -> int:
    if _safe_int(explicit_clan_id, 0) > 0 or _safe_int(header_clan_id, 0) > 0:
        return _resolve_clan_id(
            current_user=current_user,
            db=db,
            explicit_clan_id=explicit_clan_id,
            header_clan_id=header_clan_id,
        )

    stored_candidate = _safe_int(stored_clan_id, 0)
    if stored_candidate <= 0:
        raise HTTPException(status_code=400, detail="No active community selected")
    return int(stored_candidate)


def _require_active_membership(
    *,
    db: Session,
    user_id: int,
    clan_id: int,
) -> ClanMembership:
    membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == int(user_id),
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not membership:
        raise HTTPException(
            status_code=403,
            detail="You are not an active member of this community",
        )
    return membership


def _get_active_clan_ids_for_user(
    *,
    db: Session,
    user_id: int,
) -> list[int]:
    rows = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == int(user_id),
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.created_at.asc(), ClanMembership.id.asc())
        .all()
    )
    out: list[int] = []
    seen: set[int] = set()
    for row in rows:
        clan_id = int(row.clan_id)
        if clan_id not in seen:
            out.append(clan_id)
            seen.add(clan_id)
    return out


def _require_active_spotlight_clan(*, db: Session, clan_id: int) -> Clan:
    clan = db.query(Clan).filter(Clan.id == int(clan_id)).first()
    if clan is None:
        raise HTTPException(status_code=404, detail="Community not found")
    if _safe_str(getattr(clan, "status", None)).lower() != "active":
        raise HTTPException(
            status_code=400,
            detail={
                "code": "spotlight_community_inactive",
                "message": "Spotlight can only be published into an active community.",
            },
        )
    return clan


def _get_active_spotlight_clan_ids_for_user(
    *,
    db: Session,
    user_id: int,
) -> list[int]:
    rows = (
        db.query(ClanMembership.clan_id)
        .join(Clan, Clan.id == ClanMembership.clan_id)
        .filter(
            ClanMembership.user_id == int(user_id),
            ClanMembership.left_at.is_(None),
            func.lower(Clan.status) == "active",
        )
        .order_by(ClanMembership.created_at.asc(), ClanMembership.id.asc())
        .all()
    )
    out: list[int] = []
    seen: set[int] = set()
    for row in rows:
        clan_id = int(row[0])
        if clan_id not in seen:
            out.append(clan_id)
            seen.add(clan_id)
    return out


def _get_repost_count(db: Session, *, product_id: int) -> int:
    return (
        db.query(MarketplaceProductRepost)
        .filter(MarketplaceProductRepost.original_product_id == int(product_id))
        .count()
    )


def _remaining_distribution_slots(db: Session, *, product_id: int) -> int:
    repost_count = _get_repost_count(db, product_id=int(product_id))
    remaining = MAX_REPOST_SLOTS - repost_count
    return max(0, remaining)


def _shop_is_visible_in_clan(
    db: Session,
    *,
    shop: MarketplaceShop,
    clan_id: int,
) -> bool:
    membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == int(shop.owner_user_id),
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    return membership is not None


def _shop_follower_count(db: Session, *, shop_id: int) -> int:
    return (
        db.query(ShopFollower)
        .filter(ShopFollower.shop_id == int(shop_id))
        .count()
    )


def _shop_follower_row(
    db: Session,
    *,
    shop_id: int,
    follower_user_id: int,
) -> Optional[ShopFollower]:
    return (
        db.query(ShopFollower)
        .filter(
            ShopFollower.shop_id == int(shop_id),
            ShopFollower.follower_user_id == int(follower_user_id),
        )
        .first()
    )


def _current_user_can_see_shop(
    db: Session,
    *,
    shop: MarketplaceShop,
    user: User,
) -> bool:
    if _is_admin(user):
        return True

    if int(getattr(shop, "owner_user_id", 0) or 0) == int(user.id):
        return True

    active_clan_ids = _get_active_clan_ids_for_user(db=db, user_id=int(user.id))
    return any(
        _shop_is_visible_in_clan(db, shop=shop, clan_id=int(clan_id))
        for clan_id in active_clan_ids
    )


def _optional_user_from_token(db: Session, token: Optional[str]) -> Optional[User]:
    if not token:
        return None
    try:
        payload = decode_token(token)
        subject = str(payload.get("sub") or "").strip()
        if not subject:
            return None
        return (
            db.query(User).filter(User.email == subject).first()
            or db.query(User).filter(User.gmfn_id == subject).first()
        )
    except (JWTError, RuntimeError):
        return None
    except Exception:
        return None


def _saved_product_ids(db: Session, *, user_id: Optional[int], product_ids: list[int]) -> set[int]:
    if not user_id or not product_ids:
        return set()
    rows = (
        db.query(MarketplaceProductSave.product_id)
        .filter(MarketplaceProductSave.user_id == int(user_id))
        .filter(MarketplaceProductSave.product_id.in_(product_ids))
        .all()
    )
    return {int(row[0]) for row in rows}


def _follower_can_receive_shop_notice(
    db: Session,
    *,
    shop: MarketplaceShop,
    follower_user_id: int,
    clan_ids: Optional[list[int]] = None,
) -> bool:
    follower_user_id = int(follower_user_id)
    if follower_user_id == int(getattr(shop, "owner_user_id", 0) or 0):
        return False

    active_clan_ids = _get_active_clan_ids_for_user(db=db, user_id=follower_user_id)
    if not active_clan_ids:
        return False

    active_set = {int(clan_id) for clan_id in active_clan_ids}
    candidate_ids = (
        [int(clan_id) for clan_id in clan_ids if int(clan_id) in active_set]
        if clan_ids is not None
        else active_clan_ids
    )

    return any(
        _shop_is_visible_in_clan(db, shop=shop, clan_id=int(clan_id))
        for clan_id in candidate_ids
    )


def _shop_public_action_url(
    db: Session,
    *,
    shop: MarketplaceShop,
    clan_id: Optional[int] = None,
    product_id: Optional[int] = None,
    broadcast_id: Optional[int] = None,
    source: Optional[str] = None,
    notice_kind: Optional[str] = None,
) -> str:
    owner = db.query(User).filter(User.id == int(shop.owner_user_id)).first()
    gmfn_id = _safe_str(getattr(owner, "gmfn_id", None))
    path = f"/shop/{gmfn_id}" if gmfn_id else "/app/shop"

    params: list[str] = []
    if clan_id is not None and int(clan_id) > 0:
        params.append(f"clan_id={int(clan_id)}")
    if product_id is not None and int(product_id) > 0:
        params.append(f"product_id={int(product_id)}")
    if broadcast_id is not None and int(broadcast_id) > 0:
        params.append(f"broadcast_id={int(broadcast_id)}")
    safe_source = _safe_str(source)[:80]
    if safe_source:
        params.append(f"gsn_source={quote(safe_source, safe='')}")
    safe_notice_kind = _safe_str(notice_kind)[:120]
    if safe_notice_kind:
        params.append(f"gsn_notice={quote(safe_notice_kind, safe='')}")

    return f"{path}?{'&'.join(params)}" if params else path


def _shop_notice_action_url(action_url: str, kind: str) -> str:
    base_url = (_safe_str(action_url, "/app/shop") or "/app/shop")[:500]
    if "gsn_source=" in base_url or "gsn_notice=" in base_url:
        return base_url
    separator = "&" if "?" in base_url else "?"
    return (
        f"{base_url}{separator}"
        f"gsn_source=shop_follower_notice&gsn_notice={quote(_safe_str(kind)[:120], safe='')}"
    )


def _shop_notice_already_exists(
    db: Session,
    *,
    user_id: int,
    kind: str,
    action_url: str,
) -> bool:
    return (
        db.query(Notification.id)
        .filter(
            Notification.user_id == int(user_id),
            Notification.kind == kind,
            Notification.action_url == action_url,
        )
        .first()
        is not None
    )


def _notify_shop_followers(
    db: Session,
    *,
    shop: MarketplaceShop,
    kind: str,
    title: str,
    message: str,
    action_url: str,
    clan_ids: Optional[list[int]] = None,
) -> list[Notification]:
    follower_rows = (
        db.query(ShopFollower)
        .filter(ShopFollower.shop_id == int(shop.id))
        .order_by(ShopFollower.created_at.asc(), ShopFollower.id.asc())
        .all()
    )

    attributed_action_url = _shop_notice_action_url(action_url, kind)
    created_rows: list[Notification] = []
    seen_user_ids: set[int] = set()
    for follower in follower_rows:
        follower_user_id = int(follower.follower_user_id)
        if follower_user_id in seen_user_ids:
            continue
        seen_user_ids.add(follower_user_id)

        if not _follower_can_receive_shop_notice(
            db,
            shop=shop,
            follower_user_id=follower_user_id,
            clan_ids=clan_ids,
        ):
            continue

        if _shop_notice_already_exists(
            db,
            user_id=follower_user_id,
            kind=kind,
            action_url=attributed_action_url,
        ):
            continue

        row = create_notification(
            db,
            user_id=follower_user_id,
            kind=kind,
            title=title,
            message=message,
            action_url=attributed_action_url,
            action_label="Open post",
            commit=False,
            refresh=False,
        )
        created_rows.append(row)

    return created_rows


def _get_canonical_shop_by_owner(
    db: Session,
    *,
    owner_user_id: int,
) -> Optional[MarketplaceShop]:
    return (
        db.query(MarketplaceShop)
        .filter(
            MarketplaceShop.owner_user_id == int(owner_user_id),
            MarketplaceShop.is_active.is_(True),
        )
        .order_by(MarketplaceShop.created_at.asc(), MarketplaceShop.id.asc())
        .first()
    )


_DEFAULT_PUBLIC_SHOP_NAMES = {
    "",
    "my gsn shop",
    "my gmfn shop",
    "public gsn shop",
    "gsn public shop",
    "public shop",
}


def _is_default_public_shop_name(value: Any) -> bool:
    return _safe_str(value).lower() in _DEFAULT_PUBLIC_SHOP_NAMES


def _public_shop_product_count(
    db: Session,
    *,
    shop_id: int,
    owner_user_id: int,
) -> int:
    return (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id == int(shop_id))
        .filter(MarketplaceProduct.seller_user_id == int(owner_user_id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .filter(
            MarketplaceProduct.visibility_mode.in_(
                [VISIBILITY_COMMUNITY, "public", "community"]
            )
        )
        .count()
    )


def _get_public_shop_identity_by_owner(
    db: Session,
    *,
    owner_user_id: int,
) -> Optional[MarketplaceShop]:
    shops = (
        db.query(MarketplaceShop)
        .filter(
            MarketplaceShop.owner_user_id == int(owner_user_id),
        )
        .order_by(MarketplaceShop.created_at.asc(), MarketplaceShop.id.asc())
        .all()
    )
    if not shops:
        return None

    def rank(shop: MarketplaceShop) -> tuple[int, int, int, int, float, int]:
        is_discoverable = 1 if shop_is_discoverable(db, shop=shop) else 0
        has_real_name = 0 if _is_default_public_shop_name(getattr(shop, "name", None)) else 1
        public_count = _public_shop_product_count(
            db,
            shop_id=int(shop.id),
            owner_user_id=int(owner_user_id),
        )
        has_image = 1 if _safe_str(_get_shop_image_value(shop)) else 0
        created_at = getattr(shop, "created_at", None)
        created_ts = created_at.timestamp() if hasattr(created_at, "timestamp") else 0.0
        return (
            is_discoverable,
            has_real_name,
            public_count,
            has_image,
            created_ts,
            int(getattr(shop, "id", 0) or 0),
        )

    return max(shops, key=rank)


def _get_user_by_identity_key(
    db: Session,
    *,
    identity_key: str,
) -> Optional[User]:
    raw = _safe_str(identity_key)
    if not raw:
        return None

    identity_candidates = [raw]
    upper_raw = raw.upper()
    if upper_raw.startswith("GSN-U-"):
        identity_candidates.append(f"GMFN-U-{raw[6:]}")
    elif upper_raw.startswith("GMFN-U-"):
        identity_candidates.append(f"GSN-U-{raw[7:]}")

    seen_candidates = set()
    for candidate in identity_candidates:
        normalized_candidate = _safe_str(candidate)
        if not normalized_candidate:
            continue
        candidate_key = normalized_candidate.upper()
        if candidate_key in seen_candidates:
            continue
        seen_candidates.add(candidate_key)
        user = (
            db.query(User)
            .filter(func.upper(User.gmfn_id) == candidate_key)
            .first()
        )
        if user:
            return user

    numeric_id = _safe_int(raw, 0)
    if numeric_id > 0:
        return db.query(User).filter(User.id == int(numeric_id)).first()

    return None


def _count_active_spotlights_for_clan(
    *,
    db: Session,
    clan_id: int,
    now: Optional[datetime] = None,
) -> int:
    current_time = now or _now_utc()
    return (
        db.query(MarketplaceBroadcast)
        .filter(
            MarketplaceBroadcast.clan_id == int(clan_id),
            MarketplaceBroadcast.priority_mode != SPOTLIGHT_PAID,
            MarketplaceBroadcast.serving_status == SPOTLIGHT_SERVING,
            ((MarketplaceBroadcast.authorized_expires_at.isnot(None))
             & (MarketplaceBroadcast.authorized_expires_at > current_time))
            | ((MarketplaceBroadcast.authorized_expires_at.is_(None))
               & ((MarketplaceBroadcast.expires_at.is_(None))
                  | (MarketplaceBroadcast.expires_at > current_time))),
        )
        .count()
    )


def _free_spotlight_day_bounds(now: Optional[datetime] = None) -> tuple[datetime, datetime]:
    current_time = now or _now_utc()
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)
    else:
        current_time = current_time.astimezone(timezone.utc)
    start = current_time.replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=1)


def _count_free_spotlight_runs_for_author_today(
    *,
    db: Session,
    author_user_id: int,
    now: Optional[datetime] = None,
) -> int:
    start, end = _free_spotlight_day_bounds(now)
    rows = (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.author_user_id == int(author_user_id))
        .filter(MarketplaceBroadcast.priority_mode != SPOTLIGHT_PAID)
        .filter(MarketplaceBroadcast.created_at >= start)
        .filter(MarketplaceBroadcast.created_at < end)
        .filter(
            (
                MarketplaceBroadcast.image_url.isnot(None)
                & (MarketplaceBroadcast.image_url != "")
            )
            | (
                MarketplaceBroadcast.video_url.isnot(None)
                & (MarketplaceBroadcast.video_url != "")
            )
        )
        .with_entities(
            MarketplaceBroadcast.id,
            MarketplaceBroadcast.spotlight_campaign_id,
            MarketplaceBroadcast.publication_key,
        )
        .all()
    )
    # One publish can create a placement row in every eligible community. The
    # daily rule applies to that publication/campaign, not to each placement.
    # Legacy rows without media are intentionally excluded: current writes
    # reject them, and an older invalid row must not consume a usable free run.
    publication_runs: set[tuple[str, Any]] = set()
    for row_id, campaign_id, publication_key in rows:
        if campaign_id is not None:
            publication_runs.add(("campaign", int(campaign_id)))
        elif _safe_str(publication_key):
            publication_runs.add(("publication", _safe_str(publication_key)))
        else:
            publication_runs.add(("legacy_row", int(row_id)))
    return len(publication_runs)


def _count_active_paid_spotlights_for_shop(
    *,
    db: Session,
    shop_id: int,
    now: Optional[datetime] = None,
) -> int:
    current_time = now or _now_utc()
    return (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.shop_id == int(shop_id))
        .filter(MarketplaceBroadcast.priority_mode == SPOTLIGHT_PAID)
        .filter(MarketplaceBroadcast.visibility_scope != "marketplace_repost")
        .filter(MarketplaceBroadcast.serving_status == SPOTLIGHT_SERVING)
        .filter(
            ((MarketplaceBroadcast.authorized_expires_at.isnot(None))
             & (MarketplaceBroadcast.authorized_expires_at > current_time))
            | ((MarketplaceBroadcast.authorized_expires_at.is_(None))
               & ((MarketplaceBroadcast.expires_at.is_(None))
                  | (MarketplaceBroadcast.expires_at > current_time))),
        )
        .count()
    )


def _spotlight_campaign_delivery_exhausted(
    *,
    db: Session,
    campaign_id: int,
) -> bool:
    pacing = (
        db.query(SpotlightCampaignPacingState)
        .filter(SpotlightCampaignPacingState.campaign_id == int(campaign_id))
        .one_or_none()
    )
    return bool(
        pacing is not None
        and (
            bool(pacing.exhausted)
            or int(pacing.consumed_delivery_rounds) >= int(pacing.max_delivery_rounds)
        )
    )


def _reject_delivery_exhausted_campaign() -> None:
    raise HTTPException(
        status_code=409,
        detail={
            "code": "spotlight_delivery_rounds_exhausted",
            "message": (
                "This Spotlight has used its configured delivery opportunities. "
                "No credit was consumed. Extending time or buying another placement "
                "cannot create further delivery under the current cap."
            ),
        },
    )


def _spotlight_publication_key(value: Any) -> Optional[str]:
    key = _safe_str(value)[:96]
    return key or None


def _normalize_advertiser_contact_phone(value: Any) -> str:
    raw = _safe_str(value)
    if not raw:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "advertiser_contact_phone_required",
                "message": (
                    "Add the advertiser's public international phone number before publishing."
                ),
            },
        )
    if not re.fullmatch(r"[+0-9().\s-]+", raw):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "invalid_advertiser_contact_phone",
                "message": (
                    "Use an international phone number beginning with +, for example +234...."
                ),
            },
        )
    compact = re.sub(r"[\s().-]+", "", raw)
    if not re.fullmatch(r"\+[1-9][0-9]{7,14}", compact):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "invalid_advertiser_contact_phone",
                "message": (
                    "Use an international phone number beginning with + and its country code, "
                    "for example +234...."
                ),
            },
        )
    return compact


def _direct_publication_replay(
    *,
    db: Session,
    owner_user_id: int,
    publication_key: Optional[str],
    target_clan_ids: list[int],
    shop_id: Optional[int],
    source_product_id: Optional[int] = None,
    message: str,
    image_url: Optional[str],
    video_url: Optional[str],
    priority_mode: str,
    visibility_scope: str,
    advertiser_contact_phone: Optional[str] = None,
    expires_at: Optional[datetime] = None,
) -> Optional[Dict[str, Any]]:
    if not publication_key:
        return None
    rows = (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.author_user_id == int(owner_user_id))
        .filter(MarketplaceBroadcast.publication_key == publication_key)
        .order_by(MarketplaceBroadcast.id.asc())
        .all()
    )
    if not rows:
        return None
    expected_clans = {int(value) for value in target_clan_ids}
    actual_clans = {int(row.clan_id) for row in rows}
    campaign_product_ids = {
        int(campaign.source_product_id)
        if campaign is not None and campaign.source_product_id is not None
        else None
        for campaign in (
            db.get(SpotlightCampaign, int(row.spotlight_campaign_id))
            if row.spotlight_campaign_id is not None
            else None
            for row in rows
        )
    }
    matches = (
        actual_clans == expected_clans
        and all((int(row.shop_id) if row.shop_id is not None else None) == shop_id for row in rows)
        and campaign_product_ids == {source_product_id}
        and all(_safe_str(row.message) == _safe_str(message) for row in rows)
        and all(_safe_str(row.image_url) == _safe_str(image_url) for row in rows)
        and all(_safe_str(row.video_url) == _safe_str(video_url) for row in rows)
        and all(
            _safe_str(getattr(row, "advertiser_contact_phone", None))
            == _safe_str(advertiser_contact_phone)
            for row in rows
        )
        and all(_safe_str(row.priority_mode) == priority_mode for row in rows)
        and all(_safe_str(row.visibility_scope) == visibility_scope for row in rows)
        and (
            expires_at is None
            or all(
                _as_aware_utc(authorized_expiry(row)) == _as_aware_utc(expires_at)
                for row in rows
            )
        )
    )
    if not matches:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "spotlight_idempotency_key_reused",
                "message": "This publication key already belongs to a different Spotlight request.",
            },
        )
    primary = next(
        (row for row in rows if int(row.clan_id) == int(target_clan_ids[0])),
        rows[0],
    )
    return {
        "ok": True,
        "item": _broadcast_out(db, primary),
        "items": [_broadcast_out(db, row) for row in rows],
        "propagated_clan_ids": [int(row.clan_id) for row in rows],
        "propagated_count": len(rows),
        "skipped_capacity_clan_ids": [],
        "skipped_capacity_count": 0,
        "idempotent_replay": True,
        "credit_consumed_by_replay": False,
    }


def _as_aware_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _gsn_house_campaign_chargeable_days(
    *,
    starts_at: Optional[datetime],
    expires_at: Optional[datetime],
) -> int:
    start = _as_aware_utc(starts_at)
    expiry = _as_aware_utc(expires_at)
    if start is None or expiry is None or expiry <= start:
        return 1
    return max(1, int(ceil((expiry - start).total_seconds() / 86_400)))


def _resolve_gsn_house_campaign_expiry(
    value: Optional[datetime],
    *,
    current_time: datetime,
) -> datetime:
    default_expiry = activation_expiry(current_time, authorized_days=1).replace(
        microsecond=0
    )
    requested_expiry = _as_aware_utc(value)
    if requested_expiry is None:
        return default_expiry
    requested_expiry = requested_expiry.replace(microsecond=0)
    if requested_expiry <= current_time:
        raise HTTPException(
            status_code=400,
            detail={
                'code': 'gsn_house_campaign_expiry_must_be_future',
                'message': 'Choose a GSN campaign expiry date and time in the future.',
            },
        )
    return requested_expiry


def _resolve_gsn_house_campaign_schedule(
    value: Optional[GsnHouseCampaignScheduleIn],
    *,
    expires_at: datetime,
    current_time: datetime,
) -> Optional[dict[str, Any]]:
    if value is None:
        return None
    starts_at = _as_aware_utc(value.starts_at)
    ends_at = _as_aware_utc(value.ends_at)
    campaign_expiry = _as_aware_utc(expires_at)
    if starts_at is None or ends_at is None or ends_at <= starts_at:
        raise HTTPException(
            status_code=400,
            detail={
                'code': 'gsn_house_schedule_window_invalid',
                'message': 'The timed window must end after it starts.',
            },
        )
    if ends_at <= current_time:
        raise HTTPException(
            status_code=400,
            detail={
                'code': 'gsn_house_schedule_window_ended',
                'message': 'The timed window has already ended. Choose a future end time.',
            },
        )
    if campaign_expiry is not None and ends_at > campaign_expiry:
        raise HTTPException(
            status_code=400,
            detail={
                'code': 'gsn_house_schedule_exceeds_campaign_expiry',
                'message': 'The timed window must end on or before the advert-group expiry.',
            },
        )
    interval_minutes = int(value.interval_minutes)
    duration_seconds = (ends_at - starts_at).total_seconds()
    requested_slot_count = max(
        1,
        int(ceil(duration_seconds / max(interval_minutes * 60, 1))),
    )
    return {
        'mode': 'timed_interval',
        'starts_at': starts_at,
        'ends_at': ends_at,
        'interval_minutes': interval_minutes,
        'requested_slot_count': requested_slot_count,
        'timezone_label': _safe_str(value.timezone_label) or 'UTC offset supplied by admin',
    }


def _configure_gsn_house_campaign_schedule(
    db: Session,
    *,
    campaign: SpotlightCampaign,
    schedule: dict[str, Any],
    current_time: datetime,
) -> SpotlightCampaignPacingState:
    campaign_id = int(campaign.id)
    row = (
        db.query(SpotlightCampaignPacingState)
        .filter(SpotlightCampaignPacingState.campaign_id == campaign_id)
        .one_or_none()
    )
    if row is not None and int(row.consumed_delivery_rounds or 0) > 0:
        raise HTTPException(
            status_code=409,
            detail={
                'code': 'gsn_house_schedule_already_in_delivery',
                'message': 'A timed schedule cannot replace pacing after delivery has started.',
            },
        )
    policy = SpotlightDeliveryWindowPolicy(
        policy_name=SPOTLIGHT_PACING_FUTURE_PROFILE_PEAK,
        schedule_starts_at=schedule['starts_at'],
        schedule_ends_at=schedule['ends_at'],
        interval_minutes=int(schedule['interval_minutes']),
        timezone_label=_safe_str(schedule.get('timezone_label')) or None,
    )
    slot_count = int(schedule['requested_slot_count'])
    if row is None:
        row = SpotlightCampaignPacingState(
            campaign_id=campaign_id,
            created_at=current_time,
        )
        db.add(row)
    row.max_delivery_rounds = slot_count
    row.consumed_delivery_rounds = 0
    row.last_delivery_opportunity_at = None
    row.next_eligible_delivery_at = schedule['starts_at']
    row.pacing_profile = SPOTLIGHT_PACING_FUTURE_PROFILE_PEAK
    row.delivery_window_policy_json = json.dumps(policy.to_internal_dict(), sort_keys=True)
    row.exhausted = slot_count <= 0
    row.version = int(row.version or 0) + 1
    row.updated_at = current_time
    db.flush()
    return row


def _gsn_house_schedule_from_pacing(
    pacing: Optional[SpotlightCampaignPacingState],
    *,
    now: datetime,
    qualified_presentations: int = 0,
) -> dict[str, Any]:
    policy = _json_load(
        getattr(pacing, 'delivery_window_policy_json', None)
        if pacing is not None
        else None
    )
    starts_at = _as_aware_utc(_parse_iso_datetime(policy.get('schedule_starts_at')))
    ends_at = _as_aware_utc(_parse_iso_datetime(policy.get('schedule_ends_at')))
    interval_minutes = _safe_int(policy.get('interval_minutes'), 0)
    if starts_at is None or ends_at is None or interval_minutes <= 0:
        return {
            'mode': 'normal',
            'timed': False,
            'premium_pricing_status': 'not_applicable',
        }
    current_time = _as_aware_utc(now) or _now_utc()
    requested_slot_count = max(int(getattr(pacing, 'max_delivery_rounds', 0) or 0), 0)
    if current_time < starts_at:
        state = 'upcoming'
        due_slot_count = 0
    elif current_time >= ends_at:
        state = 'ended'
        due_slot_count = requested_slot_count
    else:
        state = 'active'
        elapsed_seconds = max((current_time - starts_at).total_seconds(), 0.0)
        due_slot_count = min(
            requested_slot_count,
            int(elapsed_seconds // (interval_minutes * 60)) + 1,
        )
    return {
        'mode': 'timed_interval',
        'timed': True,
        'state': state,
        'starts_at': _iso_or_none(starts_at),
        'ends_at': _iso_or_none(ends_at),
        'interval_minutes': interval_minutes,
        'timezone_label': _safe_str(policy.get('timezone_label')) or None,
        'requested_slot_count': requested_slot_count,
        'due_slot_count': due_slot_count,
        'qualified_slot_count': min(max(int(qualified_presentations), 0), requested_slot_count),
        'unfilled_due_slot_count': max(due_slot_count - int(qualified_presentations), 0),
        'guarantee': 'eligible_presentation_opportunity_not_clock_playback_or_reach',
        'premium_pricing_status': 'peak_time_surcharge_policy_undecided',
    }


def _parse_iso_datetime(value: Any) -> Optional[datetime]:
    if isinstance(value, datetime):
        return value
    cleaned = _safe_str(value)
    if not cleaned:
        return None
    try:
        return datetime.fromisoformat(cleaned.replace('Z', '+00:00'))
    except ValueError:
        return None


def _expire_stale_spotlight_campaigns_for_owner(
    *,
    db: Session,
    owner_user_id: int,
    now: Optional[datetime] = None,
) -> None:
    current_time = now or _now_utc()
    (
        db.query(SpotlightCampaign)
        .filter(SpotlightCampaign.owner_user_id == int(owner_user_id))
        .filter(SpotlightCampaign.status == SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE)
        .filter(SpotlightCampaign.expires_at.isnot(None))
        .filter(SpotlightCampaign.expires_at <= current_time)
        .update(
            {
                SpotlightCampaign.status: SPOTLIGHT_CAMPAIGN_STATUS_EXPIRED,
                SpotlightCampaign.ended_at: current_time,
            },
            synchronize_session=False,
        )
    )


def _combine_spotlight_campaign_value(current: Any, incoming: str) -> str:
    current_value = _safe_str(current)
    incoming_value = _safe_str(incoming)
    if not current_value:
        return incoming_value
    if not incoming_value or current_value == incoming_value:
        return current_value
    return SPOTLIGHT_CAMPAIGN_SOURCE_MIXED


def _normalize_spotlight_opportunity_choice(
    value: Any,
    *,
    allowed: set[str],
    default: str,
    field_name: str,
) -> str:
    normalized = _safe_str(value, default).lower().replace("-", "_").replace(" ", "_")
    if normalized not in allowed:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "invalid_spotlight_opportunity_metadata",
                "field": field_name,
                "allowed_values": sorted(allowed),
            },
        )
    return normalized


def _normalize_spotlight_opportunity_text(value: Any, *, max_length: int) -> Optional[str]:
    text = _safe_str(value)
    if not text:
        return None
    return text[:max_length]


def _normalize_spotlight_opportunity_keywords(value: Any) -> Optional[str]:
    if value is None:
        return None
    if not isinstance(value, list):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "invalid_spotlight_opportunity_metadata",
                "field": "opportunity_keywords",
            },
        )
    keywords: list[str] = []
    seen: set[str] = set()
    for raw_keyword in value[:12]:
        keyword = re.sub(r"\s+", " ", _safe_str(raw_keyword).lower()).strip()
        if not keyword:
            continue
        keyword = keyword[:40]
        if keyword in seen:
            continue
        seen.add(keyword)
        keywords.append(keyword)
    return json.dumps(keywords, sort_keys=True, separators=(",", ":")) if keywords else None


def _normalize_spotlight_opportunity_expiry(value: Any) -> Optional[datetime]:
    if value is None:
        return None
    if not isinstance(value, datetime):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "invalid_spotlight_opportunity_metadata",
                "field": "opportunity_expires_at",
            },
        )
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _spotlight_opportunity_metadata(
    *,
    intent: Any = None,
    category: Any = None,
    subcategory: Any = None,
    keywords: Any = None,
    geo_scope: Any = None,
    country: Any = None,
    region: Any = None,
    locality: Any = None,
    remote_available: Any = None,
    availability: Any = None,
    opportunity_expires_at: Any = None,
) -> dict[str, Any]:
    return {
        "opportunity_intent": _normalize_spotlight_opportunity_choice(
            intent,
            allowed=SPOTLIGHT_OPPORTUNITY_INTENTS,
            default="unspecified",
            field_name="opportunity_intent",
        ),
        "opportunity_category": _normalize_spotlight_opportunity_choice(
            category,
            allowed=SPOTLIGHT_OPPORTUNITY_CATEGORIES,
            default="unspecified",
            field_name="opportunity_category",
        ),
        "opportunity_subcategory": _normalize_spotlight_opportunity_text(
            subcategory,
            max_length=80,
        ),
        "opportunity_keywords_json": _normalize_spotlight_opportunity_keywords(keywords),
        "opportunity_geo_scope": _normalize_spotlight_opportunity_choice(
            geo_scope,
            allowed=SPOTLIGHT_OPPORTUNITY_GEO_SCOPES,
            default="unspecified",
            field_name="opportunity_geo_scope",
        ),
        "opportunity_country": _normalize_spotlight_opportunity_text(country, max_length=80),
        "opportunity_region": _normalize_spotlight_opportunity_text(region, max_length=120),
        "opportunity_locality": _normalize_spotlight_opportunity_text(locality, max_length=120),
        "opportunity_remote_available": (
            bool(remote_available) if remote_available is not None else None
        ),
        "opportunity_availability": _normalize_spotlight_opportunity_choice(
            availability,
            allowed=SPOTLIGHT_OPPORTUNITY_AVAILABILITY_STATES,
            default="unspecified",
            field_name="opportunity_availability",
        ),
        "opportunity_expires_at": _normalize_spotlight_opportunity_expiry(
            opportunity_expires_at
        ),
    }


def _spotlight_opportunity_metadata_from_payload(payload: Any) -> dict[str, Any]:
    return _spotlight_opportunity_metadata(
        intent=getattr(payload, "opportunity_intent", None),
        category=getattr(payload, "opportunity_category", None),
        subcategory=getattr(payload, "opportunity_subcategory", None),
        keywords=getattr(payload, "opportunity_keywords", None),
        geo_scope=getattr(payload, "opportunity_geo_scope", None),
        country=getattr(payload, "opportunity_country", None),
        region=getattr(payload, "opportunity_region", None),
        locality=getattr(payload, "opportunity_locality", None),
        remote_available=getattr(payload, "opportunity_remote_available", None),
        availability=getattr(payload, "opportunity_availability", None),
        opportunity_expires_at=getattr(payload, "opportunity_expires_at", None),
    )


def _spotlight_opportunity_metadata_for_product(product: MarketplaceProduct) -> dict[str, Any]:
    return _spotlight_opportunity_metadata(
        intent="offer",
        category="product",
        geo_scope="community",
        availability=("available" if bool(getattr(product, "is_active", True)) else "unavailable"),
    )


def _spotlight_metadata_value_is_specific(field_name: str, value: Any) -> bool:
    if value is None:
        return False
    if field_name in {
        "opportunity_intent",
        "opportunity_category",
        "opportunity_geo_scope",
        "opportunity_availability",
    }:
        return _safe_str(value) != "unspecified"
    if isinstance(value, str):
        return bool(_safe_str(value))
    return True


def _apply_spotlight_opportunity_metadata(
    campaign: SpotlightCampaign,
    metadata: Optional[dict[str, Any]],
) -> None:
    if not metadata:
        return
    for field_name, incoming_value in metadata.items():
        if not _spotlight_metadata_value_is_specific(field_name, incoming_value):
            continue
        current_value = getattr(campaign, field_name, None)
        if not _spotlight_metadata_value_is_specific(field_name, current_value):
            setattr(campaign, field_name, incoming_value)
            continue
        if isinstance(incoming_value, datetime) or isinstance(current_value, datetime):
            incoming_compare = _as_aware_utc(incoming_value)
            current_compare = _as_aware_utc(current_value)
        else:
            incoming_compare = incoming_value
            current_compare = current_value
        if current_compare != incoming_compare:
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "spotlight_opportunity_metadata_conflict",
                    "field": field_name,
                    "message": (
                        "This active Spotlight campaign already has different canonical "
                        "opportunity metadata. End it before changing its meaning."
                    ),
                },
            )

def _spotlight_content_fingerprint(
    *,
    content_kind: str,
    shop_id: Optional[int],
    origin_clan_id: Optional[int],
    message: Optional[str] = None,
    image_url: Optional[str] = None,
    video_url: Optional[str] = None,
    source_product_id: Optional[int] = None,
    advertiser_contact_phone: Optional[str] = None,
) -> str:
    if content_kind == SPOTLIGHT_CONTENT_KIND_PRODUCT:
        canonical: dict[str, Any] = {
            "content_kind": SPOTLIGHT_CONTENT_KIND_PRODUCT,
            "source_product_id": int(source_product_id or 0),
            "shop_id": int(shop_id or 0),
            "origin_clan_id": int(origin_clan_id or 0),
        }
    else:
        canonical = {
            "content_kind": SPOTLIGHT_CONTENT_KIND_BROADCAST,
            "shop_id": int(shop_id or 0),
            "origin_clan_id": int(origin_clan_id or 0),
            "message": _safe_str(message),
            "image_url": _safe_str(image_url),
            "video_url": _safe_str(video_url),
        }
        if source_product_id is not None:
            canonical["source_product_id"] = int(source_product_id)
        if _safe_str(advertiser_contact_phone):
            canonical["advertiser_contact_phone"] = _safe_str(
                advertiser_contact_phone
            )
    payload = json.dumps(canonical, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _spotlight_campaign_content_matches(
    campaign: SpotlightCampaign,
    *,
    content_kind: str,
    content_fingerprint: str,
) -> bool:
    return (
        _safe_str(getattr(campaign, "content_kind", None)) == _safe_str(content_kind)
        and _safe_str(getattr(campaign, "content_fingerprint", None))
        == _safe_str(content_fingerprint)
    )


def _raise_spotlight_campaign_content_mismatch() -> None:
    raise HTTPException(
        status_code=400,
        detail=SPOTLIGHT_CAMPAIGN_CONTENT_MISMATCH_DETAIL,
    )


def _extend_spotlight_campaign(
    campaign: SpotlightCampaign,
    *,
    source_kind: str,
    commercial_mode: str,
    distribution_scope: str,
    expires_at: Optional[datetime],
) -> None:
    campaign.source_kind = _combine_spotlight_campaign_value(
        getattr(campaign, "source_kind", None),
        source_kind,
    )
    campaign.commercial_mode = _combine_spotlight_campaign_value(
        getattr(campaign, "commercial_mode", None),
        commercial_mode,
    )
    campaign.distribution_scope = _combine_spotlight_campaign_value(
        getattr(campaign, "distribution_scope", None),
        distribution_scope,
    )

    incoming_expiry = _as_aware_utc(expires_at)
    current_expiry = _as_aware_utc(getattr(campaign, "expires_at", None))
    if current_expiry is None or (
        incoming_expiry is not None and incoming_expiry > current_expiry
    ):
        campaign.expires_at = incoming_expiry
        campaign.authorized_expires_at = incoming_expiry


def _active_spotlight_campaign_for_owner(
    *,
    db: Session,
    owner_user_id: int,
    now: Optional[datetime] = None,
) -> Optional[SpotlightCampaign]:
    current_time = now or _now_utc()
    _expire_stale_spotlight_campaigns_for_owner(
        db=db,
        owner_user_id=int(owner_user_id),
        now=current_time,
    )
    return (
        db.query(SpotlightCampaign)
        .filter(SpotlightCampaign.owner_user_id == int(owner_user_id))
        .filter(SpotlightCampaign.status == SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE)
        .order_by(SpotlightCampaign.created_at.desc(), SpotlightCampaign.id.desc())
        .first()
    )


def _ensure_active_spotlight_campaign(
    *,
    db: Session,
    owner_user_id: int,
    shop_id: Optional[int],
    origin_clan_id: Optional[int],
    source_kind: str,
    commercial_mode: str,
    distribution_scope: str,
    expires_at: Optional[datetime],
    content_kind: str,
    content_fingerprint: str,
    source_product_id: Optional[int] = None,
    opportunity_metadata: Optional[dict[str, Any]] = None,
    created_at: Optional[datetime] = None,
) -> SpotlightCampaign:
    current_time = created_at or _now_utc()
    # GSN house inventory is centrally curated and may contain many independent
    # active promotions. Member/shop campaigns retain the one-active-owner rule.
    parallel_house_inventory = source_kind == SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE
    campaign = (
        None
        if parallel_house_inventory
        else _active_spotlight_campaign_for_owner(
            db=db,
            owner_user_id=int(owner_user_id),
            now=current_time,
        )
    )
    if campaign is not None:
        if not _spotlight_campaign_content_matches(
            campaign,
            content_kind=content_kind,
            content_fingerprint=content_fingerprint,
        ):
            _raise_spotlight_campaign_content_mismatch()
        _apply_spotlight_opportunity_metadata(campaign, opportunity_metadata)
        _extend_spotlight_campaign(
            campaign,
            source_kind=source_kind,
            commercial_mode=commercial_mode,
            distribution_scope=distribution_scope,
            expires_at=expires_at,
        )
        return campaign

    campaign = SpotlightCampaign(
        owner_user_id=int(owner_user_id),
        shop_id=int(shop_id) if shop_id is not None else None,
        origin_clan_id=int(origin_clan_id) if origin_clan_id is not None else None,
        source_product_id=(
            int(source_product_id) if source_product_id is not None else None
        ),
        content_kind=content_kind,
        content_fingerprint=content_fingerprint,
        status=SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE,
        serving_status=SPOTLIGHT_SERVING,
        content_version=1,
        source_kind=source_kind,
        commercial_mode=commercial_mode,
        distribution_scope=distribution_scope,
        **(opportunity_metadata or _spotlight_opportunity_metadata()),
        created_at=current_time,
        activated_at=current_time,
        expires_at=expires_at,
        authorized_expires_at=expires_at,
        serving_status_changed_at=current_time,
    )
    db.add(campaign)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        if parallel_house_inventory:
            raise
        campaign = _active_spotlight_campaign_for_owner(
            db=db,
            owner_user_id=int(owner_user_id),
            now=current_time,
        )
        if campaign is None:
            raise HTTPException(
                status_code=409,
                detail="Another Spotlight campaign is already being created for this member. Please retry.",
            )
        if not _spotlight_campaign_content_matches(
            campaign,
            content_kind=content_kind,
            content_fingerprint=content_fingerprint,
        ):
            _raise_spotlight_campaign_content_mismatch()
        _apply_spotlight_opportunity_metadata(campaign, opportunity_metadata)
        _extend_spotlight_campaign(
            campaign,
            source_kind=source_kind,
            commercial_mode=commercial_mode,
            distribution_scope=distribution_scope,
            expires_at=expires_at,
        )
    return campaign

def _end_spotlight_campaign_if_no_active_placements(
    *,
    db: Session,
    campaign_id: int,
    ended_at: Optional[datetime] = None,
) -> None:
    current_time = ended_at or _now_utc()
    campaign = (
        db.query(SpotlightCampaign)
        .filter(SpotlightCampaign.id == int(campaign_id))
        .first()
    )
    if campaign is None or campaign.status != SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE:
        return

    active_placement_count = (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.spotlight_campaign_id == int(campaign_id))
        .filter(MarketplaceBroadcast.serving_status == SPOTLIGHT_SERVING)
        .filter(
            ((MarketplaceBroadcast.authorized_expires_at.isnot(None))
             & (MarketplaceBroadcast.authorized_expires_at > current_time))
            | ((MarketplaceBroadcast.authorized_expires_at.is_(None))
               & ((MarketplaceBroadcast.expires_at.is_(None))
                  | (MarketplaceBroadcast.expires_at > current_time)))
        )
        .count()
    )
    if active_placement_count <= 0:
        campaign.status = SPOTLIGHT_CAMPAIGN_STATUS_ENDED
        campaign.ended_at = current_time
def _active_spotlight_rows_for_clan_ids(
    *,
    db: Session,
    clan_ids: list[int],
    limit: int,
    now: Optional[datetime] = None,
) -> list[MarketplaceBroadcast]:
    current_time = now or _now_utc()
    clean_clan_ids: list[int] = []
    seen: set[int] = set()
    for clan_id in clan_ids:
        safe_clan_id = int(clan_id or 0)
        if safe_clan_id <= 0 or safe_clan_id in seen:
            continue
        clean_clan_ids.append(safe_clan_id)
        seen.add(safe_clan_id)

    if not clean_clan_ids:
        return []

    priority_rank = case(
        (MarketplaceBroadcast.priority_mode == SPOTLIGHT_PAID, 1),
        else_=0,
    )

    return (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.clan_id.in_(clean_clan_ids))
        .filter(MarketplaceBroadcast.serving_status == SPOTLIGHT_SERVING)
        .filter(
            ((MarketplaceBroadcast.authorized_expires_at.isnot(None))
             & (MarketplaceBroadcast.authorized_expires_at > current_time))
            | ((MarketplaceBroadcast.authorized_expires_at.is_(None))
               & ((MarketplaceBroadcast.expires_at.is_(None))
                  | (MarketplaceBroadcast.expires_at > current_time)))
        )
        .order_by(
            priority_rank.desc(),
            MarketplaceBroadcast.created_at.desc(),
            MarketplaceBroadcast.id.desc(),
        )
        .limit(int(limit))
        .all()
    )


def _spotlight_rotation_weight(item: MarketplaceBroadcast) -> int:
    priority_mode = _safe_str(getattr(item, "priority_mode", None), SPOTLIGHT_FREE).lower()
    if priority_mode == SPOTLIGHT_PAID:
        return SPOTLIGHT_PAID_ROTATION_WEIGHT

    return SPOTLIGHT_STANDARD_ROTATION_WEIGHT


def _member_count_for_clan(
    *,
    db: Session,
    clan_id: int,
) -> int:
    return (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .count()
    )


def _max_spotlights_for_clan(
    *,
    db: Session,
    clan_id: int,
) -> int:
    member_count = _member_count_for_clan(db=db, clan_id=int(clan_id))
    return max(1, floor(member_count * 0.4))


def _get_shop_image_value(shop: MarketplaceShop) -> Optional[str]:
    for attr in SHOP_IMAGE_ATTRS:
        if hasattr(shop, attr):
            value = _safe_str(getattr(shop, attr, None))
            if value:
                return value
    return None


def _set_shop_image_value(shop: MarketplaceShop, value: Optional[str]) -> bool:
    existing_attrs = [attr for attr in SHOP_IMAGE_ATTRS if hasattr(shop, attr)]
    if not existing_attrs:
        return False

    changed = False
    primary = existing_attrs[0]
    normalized = _safe_str(value) or None

    if getattr(shop, primary, None) != normalized:
        setattr(shop, primary, normalized)
        changed = True

    for attr in existing_attrs[1:]:
        if getattr(shop, attr, None) is not None:
            setattr(shop, attr, None)
            changed = True

    return changed


def _clear_shop_image_value(shop: MarketplaceShop) -> bool:
    changed = False
    for attr in SHOP_IMAGE_ATTRS:
        if hasattr(shop, attr) and getattr(shop, attr, None) is not None:
            setattr(shop, attr, None)
            changed = True
    return changed


def _provided_model_fields(payload: Any) -> set[str]:
    fields = getattr(payload, "model_fields_set", None)
    if fields is None:
        fields = getattr(payload, "__fields_set__", set())
    return set(fields or set())


def _shop_owner_can_manage(
    *,
    current_user: User,
    shop: MarketplaceShop,
) -> bool:
    return _is_admin(current_user) or int(shop.owner_user_id) == int(current_user.id)


def _product_owner_can_manage(
    *,
    db: Session,
    current_user: User,
    product: MarketplaceProduct,
) -> bool:
    if _is_admin(current_user):
        return True

    if int(product.seller_user_id) == int(current_user.id):
        return True

    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(product.shop_id))
        .first()
    )
    if shop and int(shop.owner_user_id) == int(current_user.id):
        return True

    return False


def _exact_product_shop_owner_or_403(
    *,
    db: Session,
    current_user: User,
    product: MarketplaceProduct,
    lock: bool = False,
) -> MarketplaceShop:
    query = db.query(MarketplaceShop).filter(
        MarketplaceShop.id == int(product.shop_id)
    )
    if lock:
        query = query.with_for_update()
    shop = query.first()
    if shop is None:
        raise HTTPException(status_code=409, detail="Product shop record is missing")
    if int(shop.owner_user_id) != int(current_user.id):
        raise HTTPException(
            status_code=403,
            detail="Only the current shop owner can permanently delete this product",
        )
    return shop


def _remove_product_reposts(
    db: Session,
    *,
    product_id: int,
) -> int:
    rows = (
        db.query(MarketplaceProductRepost)
        .filter(MarketplaceProductRepost.original_product_id == int(product_id))
        .all()
    )
    count = len(rows)
    for row in rows:
        db.delete(row)
    return count


def _retire_deleted_product_vault_payload(
    db: Session,
    *,
    product_id: int,
) -> tuple[Dict[str, int], list[str]]:
    """Permanently deleted Vault content loses payload and access, while minimal archived/link audit rows survive."""
    product_id = int(product_id)
    offers = (
        db.query(VaultPrivateOffer)
        .filter(VaultPrivateOffer.product_id == product_id)
        .with_for_update()
        .all()
    )
    media_urls: list[str] = []
    seen_media_urls: set[str] = set()
    for offer in offers:
        for value in (offer.media_url, offer.thumbnail_url):
            media_url = _safe_str(value)
            if media_url and media_url not in seen_media_urls:
                seen_media_urls.add(media_url)
                media_urls.append(media_url)
        offer.status = "archived"
        offer.media_url = None
        offer.thumbnail_url = None
        offer.caption = None
        offer.owner_note = None

    links = (
        db.query(VaultAccessLink)
        .filter(VaultAccessLink.product_id == product_id)
        .with_for_update()
        .all()
    )
    revoked_count = 0
    for link in links:
        if link.status == "revoked":
            continue
        link.status = "revoked"
        link.revoked_at = _now_utc()
        revoked_count += 1

    return {
        "vault_private_offers_archived": len(offers),
        "vault_access_links_revoked": revoked_count,
    }, media_urls


def _detach_product_history_references(db: Session, *, product_id: int) -> Dict[str, int]:
    """Keep history rows while explicitly detaching their deleted catalog key.

    This makes permanent deletion behavior identical on SQLite and Postgres
    instead of relying on database-specific foreign-key enforcement.
    """
    product_id = int(product_id)
    reference_columns = (
        ("protected_trades", ProtectedTradeRecord.product_id),
        ("shop_diary_entries", ShopDiaryEntry.product_id),
        ("spotlight_campaigns", SpotlightCampaign.source_product_id),
        ("spotlight_content_versions", SpotlightContentVersion.source_product_id),
        ("marketplace_reviews", MarketplaceReview.product_id),
        ("marketplace_attention_events", MarketplaceAttentionEvent.product_id),
        ("vault_blocks", VaultBlock.product_id),
        ("vault_private_offers", VaultPrivateOffer.product_id),
        ("vault_access_links", VaultAccessLink.product_id),
    )
    detached_counts: Dict[str, int] = {}
    for name, column in reference_columns:
        detached_counts[name] = (
            db.query(column.class_)
            .filter(column == product_id)
            .update({column: None}, synchronize_session=False)
        )
    return detached_counts


def _count_active_products_for_shop(
    db: Session,
    *,
    shop_id: int,
    visibility_mode: str,
    exclude_product_id: Optional[int] = None,
) -> int:
    visibility_modes = (
        [VISIBILITY_COMMUNITY, "public", "community"]
        if str(visibility_mode) == VISIBILITY_COMMUNITY
        else [str(visibility_mode)]
    )
    q = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id == int(shop_id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .filter(MarketplaceProduct.visibility_mode.in_(visibility_modes))
    )

    if exclude_product_id is not None:
        q = q.filter(MarketplaceProduct.id != int(exclude_product_id))

    return q.count()


def _product_newest_rank(product: MarketplaceProduct) -> tuple[datetime, int]:
    created_at = getattr(product, "created_at", None)
    if isinstance(created_at, datetime):
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
    else:
        created_at = datetime.min.replace(tzinfo=timezone.utc)

    return (created_at, int(getattr(product, "id", 0) or 0))


def _display_public_block_assignments(
    items: list[MarketplaceProduct],
) -> dict[int, MarketplaceProduct]:
    explicit: dict[int, MarketplaceProduct] = {}
    overflow: list[MarketplaceProduct] = []

    for product in items:
        block_number = _public_product_block_number(
            getattr(product, "description", None)
        )
        if block_number is not None:
            current = explicit.get(int(block_number))
            if current is None or _product_newest_rank(product) > _product_newest_rank(current):
                explicit[int(block_number)] = product
            continue

        overflow.append(product)

    assignments = dict(explicit)
    for product in sorted(overflow, key=_product_newest_rank, reverse=True):
        for block_number in range(
            1,
            FREE_COMMUNITY_PRODUCT_SLOTS + MAX_EXTRA_PUBLIC_SHOP_BLOCKS + 1,
        ):
            if block_number not in assignments:
                assignments[block_number] = product
                break

    return assignments


def _active_public_products_for_block(
    db: Session,
    *,
    shop_id: int,
    block_number: int,
    exclude_product_id: Optional[int] = None,
) -> list[MarketplaceProduct]:
    if int(block_number or 0) < 1:
        return []

    q = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id == int(shop_id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .filter(MarketplaceProduct.visibility_mode.in_([VISIBILITY_COMMUNITY, "public", "community"]))
    )

    if exclude_product_id is not None:
        q = q.filter(MarketplaceProduct.id != int(exclude_product_id))

    products = (
        q.order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
        .all()
    )
    explicit_matches = [
        product
        for product in products
        if _public_product_block_number(getattr(product, "description", None)) == int(block_number)
    ]
    assigned_product = _display_public_block_assignments(products).get(int(block_number))
    if assigned_product is None:
        return explicit_matches

    assigned_id = int(getattr(assigned_product, "id", 0) or 0)
    if any(int(getattr(product, "id", 0) or 0) == assigned_id for product in explicit_matches):
        return explicit_matches

    return [*explicit_matches, assigned_product]


def _retire_replaced_public_block_products(
    db: Session,
    *,
    shop_id: int,
    block_number: int,
    keep_product_id: int,
) -> tuple[int, int]:
    retired_products = 0
    removed_reposts = 0
    for product in _active_public_products_for_block(
        db,
        shop_id=int(shop_id),
        block_number=int(block_number),
        exclude_product_id=int(keep_product_id),
    ):
        product.is_active = False
        db.add(product)
        retired_products += 1
        removed_reposts += _remove_product_reposts(db, product_id=int(product.id))

    return retired_products, removed_reposts


def _dedupe_active_public_block_products(
    items: list[MarketplaceProduct],
) -> list[MarketplaceProduct]:
    newest_by_block: dict[tuple[int, int], MarketplaceProduct] = {}
    visible: list[MarketplaceProduct] = []

    for product in items:
        visibility_mode = _safe_str(
            getattr(product, "visibility_mode", None),
            VISIBILITY_COMMUNITY,
        )
        block_number = _public_product_block_number(
            getattr(product, "description", None)
        )
        is_public_block = (
            bool(getattr(product, "is_active", True))
            and visibility_mode in {VISIBILITY_COMMUNITY, "public", "community"}
            and block_number is not None
        )
        if is_public_block:
            key = (int(getattr(product, "shop_id", 0) or 0), int(block_number))
            current_best = newest_by_block.get(key)
            if current_best is None:
                newest_by_block[key] = product
                continue

            if _product_newest_rank(product) > _product_newest_rank(current_best):
                newest_by_block[key] = product

    for product in items:
        visibility_mode = _safe_str(
            getattr(product, "visibility_mode", None),
            VISIBILITY_COMMUNITY,
        )
        block_number = _public_product_block_number(
            getattr(product, "description", None)
        )
        is_public_block = (
            bool(getattr(product, "is_active", True))
            and visibility_mode in {VISIBILITY_COMMUNITY, "public", "community"}
            and block_number is not None
        )
        if is_public_block:
            key = (int(getattr(product, "shop_id", 0) or 0), int(block_number))
            chosen = newest_by_block.get(key)
            if chosen is None or int(getattr(chosen, "id", 0) or 0) != int(product.id):
                continue

        visible.append(product)

    return visible


def _shop_public_product_slots_total(
    db: Session,
    *,
    shop: Optional[MarketplaceShop],
) -> int:
    configured_ids = {
        value.strip()
        for value in os.getenv(SHOP_PILOT_SHOP_IDS_ENV, "").split(",")
        if value.strip().isdigit()
    }
    if shop is not None and str(int(shop.id)) in configured_ids:
        return SHOP_PILOT_RELEASED_PRODUCT_SLOTS
    return FREE_COMMUNITY_PRODUCT_SLOTS


def _shop_public_product_slots_free(
    db: Session,
    *,
    shop: Optional[MarketplaceShop],
) -> int:
    return min(FREE_COMMUNITY_PRODUCT_SLOTS, _shop_public_product_slots_total(db, shop=shop))


def _public_product_capacity_allows_write(
    *,
    active_product_count: int,
    replaceable_product_count: int,
    public_product_slots_total: int,
    public_block_number: Optional[int],
    existing_product_keeps_slot: bool = False,
) -> bool:
    if existing_product_keeps_slot:
        return True

    block_number = _safe_int(public_block_number, 0)
    if block_number > int(public_product_slots_total):
        return int(replaceable_product_count) > 0

    active_after_replacement = int(active_product_count) - int(replaceable_product_count)
    if active_after_replacement < int(public_product_slots_total):
        return True

    return (
        block_number >= 1
        and block_number <= int(public_product_slots_total)
        and int(replaceable_product_count) > 0
    )


def _public_product_capacity_detail(limit: int) -> str:
    return (
        f"Maximum of {int(limit)} community-visible products allowed per shop. "
        "Remove or replace an existing item before adding another."
    )


class MarketplaceShopCreateIn(BaseModel):
    clan_id: Optional[int] = None
    name: str = Field(min_length=2, max_length=120)
    business_name: Optional[str] = Field(default=None, max_length=160)
    description: Optional[str] = Field(default=None, max_length=2000)
    whatsapp_number: Optional[str] = Field(default=None, max_length=32)
    telegram_handle: Optional[str] = Field(default=None, max_length=64)
    image_url: Optional[str] = Field(default=None, max_length=4000)


class MarketplaceShopUpdateIn(BaseModel):
    clan_id: Optional[int] = None
    name: Optional[str] = Field(default=None, max_length=120)
    business_name: Optional[str] = Field(default=None, max_length=160)
    description: Optional[str] = Field(default=None, max_length=2000)
    whatsapp_number: Optional[str] = Field(default=None, max_length=32)
    telegram_handle: Optional[str] = Field(default=None, max_length=64)
    image_url: Optional[str] = Field(default=None, max_length=4000)
    clear_image: Optional[bool] = False
    remove_image: Optional[bool] = False
    delete_image: Optional[bool] = False


class MarketplaceProductCreateIn(BaseModel):
    clan_id: Optional[int] = None
    shop_id: int = Field(gt=0)
    name: str = Field(min_length=2, max_length=160)
    description: Optional[str] = Field(default=None, max_length=4000)
    price: Optional[str] = Field(default=None, max_length=32)
    currency: Optional[str] = Field(default="NGN", max_length=8)
    pipeline_credit_price: Optional[str] = Field(default=None, max_length=32)
    image_url: Optional[str] = Field(default=None, max_length=4000)
    image_urls: Optional[list[str]] = Field(default=None, max_length=8)
    video_url: Optional[str] = Field(default=None, max_length=4000)
    original_video_url: Optional[str] = Field(default=None, max_length=4000)
    compatible_original_video_url: Optional[str] = Field(default=None, max_length=4000)
    enhanced_video_url: Optional[str] = Field(default=None, max_length=4000)
    video_enhancement_status: Literal[
        "not_requested", "pending_approval", "approved", "reverted"
    ] = "not_requested"
    original_image_url: Optional[str] = Field(default=None, max_length=4000)
    enhanced_image_url: Optional[str] = Field(default=None, max_length=4000)
    media_enhancement_status: Literal[
        "not_requested", "pending_approval", "approved", "reverted"
    ] = "not_requested"
    visibility_mode: Optional[str] = Field(default=VISIBILITY_COMMUNITY, max_length=32)
    vault_slot_number: Optional[int] = Field(default=None, ge=1, le=6)
    taxonomy_concept_public_ids: Optional[list[str]] = Field(default=None, max_length=12)


class MarketplaceProductUpdateIn(BaseModel):
    clan_id: Optional[int] = None
    shop_id: Optional[int] = Field(default=None, gt=0)
    name: Optional[str] = Field(default=None, max_length=160)
    description: Optional[str] = Field(default=None, max_length=4000)
    price: Optional[str] = Field(default=None, max_length=32)
    currency: Optional[str] = Field(default=None, max_length=8)
    pipeline_credit_price: Optional[str] = Field(default=None, max_length=32)
    image_url: Optional[str] = Field(default=None, max_length=4000)
    image_urls: Optional[list[str]] = Field(default=None, max_length=8)
    video_url: Optional[str] = Field(default=None, max_length=4000)
    original_video_url: Optional[str] = Field(default=None, max_length=4000)
    compatible_original_video_url: Optional[str] = Field(default=None, max_length=4000)
    enhanced_video_url: Optional[str] = Field(default=None, max_length=4000)
    video_enhancement_status: Optional[
        Literal["not_requested", "pending_approval", "approved", "reverted"]
    ] = None
    original_image_url: Optional[str] = Field(default=None, max_length=4000)
    enhanced_image_url: Optional[str] = Field(default=None, max_length=4000)
    media_enhancement_status: Optional[
        Literal["not_requested", "pending_approval", "approved", "reverted"]
    ] = None
    visibility_mode: Optional[str] = Field(default=None, max_length=32)
    vault_slot_number: Optional[int] = Field(default=None, ge=1, le=6)
    clear_image: Optional[bool] = False
    remove_image: Optional[bool] = False
    delete_image: Optional[bool] = False
    archived: Optional[bool] = None
    is_active: Optional[bool] = None
    status: Optional[str] = Field(default=None, max_length=40)
    taxonomy_concept_public_ids: Optional[list[str]] = Field(default=None, max_length=12)


class MarketplaceListingReviewDecisionIn(BaseModel):
    clan_id: int = Field(..., ge=1)
    decision: Literal["approve", "reject"]
    reviewer_note: Optional[str] = Field(default=None, max_length=500)

class MarketplaceBroadcastCreateIn(BaseModel):
    clan_id: Optional[int] = None
    shop_id: Optional[int] = Field(default=None, gt=0)
    source_product_id: Optional[int] = Field(default=None, gt=0)
    message: str = Field(min_length=2, max_length=2000)
    image_url: Optional[str] = Field(default=None, max_length=4000)
    video_url: Optional[str] = Field(default=None, max_length=4000)
    expires_at: Optional[datetime] = None
    priority_mode: Optional[str] = Field(default=SPOTLIGHT_FREE, max_length=20)
    visibility_scope: Optional[str] = Field(default="direct_communities", max_length=32)
    opportunity_intent: Optional[str] = Field(default=None, max_length=16)
    opportunity_category: Optional[str] = Field(default=None, max_length=40)
    opportunity_subcategory: Optional[str] = Field(default=None, max_length=80)
    opportunity_keywords: Optional[list[str]] = Field(default=None, max_length=12)
    opportunity_geo_scope: Optional[str] = Field(default=None, max_length=24)
    opportunity_country: Optional[str] = Field(default=None, max_length=80)
    opportunity_region: Optional[str] = Field(default=None, max_length=120)
    opportunity_locality: Optional[str] = Field(default=None, max_length=120)
    opportunity_remote_available: Optional[bool] = None
    opportunity_availability: Optional[str] = Field(default=None, max_length=24)
    opportunity_expires_at: Optional[datetime] = None
    idempotency_key: Optional[str] = Field(default=None, min_length=8, max_length=96)


class GsnHouseCampaignScheduleIn(BaseModel):
    starts_at: datetime
    ends_at: datetime
    interval_minutes: int = Field(
        ge=GSN_HOUSE_SCHEDULE_MIN_INTERVAL_MINUTES,
        le=GSN_HOUSE_SCHEDULE_MAX_INTERVAL_MINUTES,
    )
    timezone_label: Optional[str] = Field(default=None, max_length=80)


class GsnHouseCampaignPreviewIn(BaseModel):
    clan_ids: list[int] = Field(min_length=1, max_length=100)
    promotion_count: int = Field(default=1, ge=1, le=10)
    expires_at: Optional[datetime] = None
    schedule: Optional[GsnHouseCampaignScheduleIn] = None


class GsnHouseCampaignCreateIn(GsnHouseCampaignPreviewIn):
    message: str = Field(min_length=2, max_length=2000)
    image_url: Optional[str] = Field(default=None, max_length=4000)
    video_url: Optional[str] = Field(default=None, max_length=4000)
    advertiser_contact_phone: Optional[str] = Field(default=None, max_length=40)
    expires_at: Optional[datetime] = None
    idempotency_key: str = Field(min_length=8, max_length=96)


class GsnHouseCampaignStopIn(BaseModel):
    reason: str = Field(min_length=5, max_length=500)
    confirm_withdrawal: bool = False


class GsnHouseCampaignDestinationStopIn(BaseModel):
    reason: str = Field(min_length=5, max_length=500)
    confirm_withdrawal: bool = False


class GsnHouseCampaignMediaDiscardIn(BaseModel):
    media_url: str = Field(min_length=1, max_length=4000)


class SpotlightSimulationProgrammeIn(BaseModel):
    plan_id: str = Field(min_length=1, max_length=96)
    advert_id: str = Field(min_length=1, max_length=160)
    media_ids: list[str] = Field(default_factory=list, max_length=12)
    community_ids: list[int] = Field(min_length=1, max_length=100)
    credits: int = Field(default=1, ge=1, le=100)
    funding_classification: Literal["paid", "sponsored", "gifted", "waived", "house"]
    service_date: str = Field(min_length=10, max_length=10)
    timezone: str = Field(default="Europe/London", min_length=3, max_length=80)
    region: str = Field(default="GB-SCT", min_length=2, max_length=80)
    draft_reference: Optional[str] = Field(default=None, max_length=160)
    permitted_windows: list[Literal["morning", "afternoon", "evening"]] = Field(
        default_factory=lambda: ["morning", "afternoon", "evening"],
        min_length=1,
        max_length=3,
    )
    expires_at: Optional[datetime] = None


class SpotlightSimulationPreviewIn(BaseModel):
    programmes: list[SpotlightSimulationProgrammeIn] = Field(min_length=1, max_length=20)
    existing_reservations: dict[str, int] = Field(default_factory=dict)


class SpotlightCommercialCapacityEvidenceIn(BaseModel):
    clan_id: int = Field(gt=0)
    region_code: str = Field(min_length=2, max_length=80)
    timezone: str = Field(min_length=3, max_length=80)
    service_date: str = Field(min_length=10, max_length=10)
    observed_morning: int = Field(ge=0, le=1000000)
    observed_afternoon: int = Field(ge=0, le=1000000)
    observed_evening: int = Field(ge=0, le=1000000)
    safety_factor_bps: int = Field(default=8000, ge=1, le=10000)
    evidence_source: str = Field(min_length=3, max_length=120)
    evidence: dict[str, Any] = Field(default_factory=dict)


class SpotlightCommercialPreviewIn(BaseModel):
    campaign_id: int = Field(gt=0)
    clan_id: int = Field(gt=0)
    quantity: int = Field(default=1, ge=1, le=100)
    funding_classification: Literal["merchant_paid", "sponsor_funded", "gifted", "waived", "house"] = "merchant_paid"
    region_code: str = Field(min_length=2, max_length=80)
    timezone: str = Field(min_length=3, max_length=80)
    service_date: str = Field(min_length=10, max_length=10)
    expires_at: Optional[datetime] = None
    booking_key: Optional[str] = Field(default=None, max_length=120)


class SpotlightCommercialLifecycleIn(BaseModel):
    reason: str = Field(min_length=5, max_length=500)


class SpotlightAdvertReportIn(BaseModel):
    reason: Literal["misleading", "spam", "unsafe", "not_relevant", "other"]
    details: Optional[str] = Field(default=None, max_length=1200)
    idempotency_key: str = Field(min_length=8, max_length=160)
    broadcast_id: int = Field(gt=0)
    content_version: int = Field(gt=0)


class SpotlightCommercialReconcileIn(BaseModel):
    at: Optional[datetime] = None


class SpotlightPresentationQualificationIn(BaseModel):
    presentation_token: str = Field(..., min_length=20, max_length=4000)
    qualification_key: Optional[str] = Field(default=None, max_length=120)
    visible_ms: int = Field(default=0, ge=0, le=600000)
    visible_ratio: float = Field(default=0.0, ge=0.0, le=1.0)
    document_visible: bool = False
    owner_preview: bool = False


class SpotlightPresentationSupplyIn(BaseModel):
    presentation_token: str = Field(..., min_length=20, max_length=4000)
    visible_ratio: float = Field(default=0.0, ge=0.0, le=1.0)
    document_visible: bool = False
    owner_preview: bool = False


class SpotlightPresentationRevalidationIn(BaseModel):
    presentation_token: str = Field(..., min_length=20, max_length=4000)


class SpotlightCorrectionReplacementIn(BaseModel):
    message: str = Field(default="", max_length=2000)
    image_url: Optional[str] = Field(default=None, max_length=4000)
    video_url: Optional[str] = Field(default=None, max_length=4000)
    source_product_id: Optional[int] = Field(default=None, gt=0)


class MarketplaceRepostCreateIn(BaseModel):

    target_clan_id: Optional[int] = Field(default=None, gt=0)
    target_community_code: Optional[str] = Field(default=None, max_length=64)
    duration_days: Optional[int] = Field(default=1, ge=1, le=365)
    idempotency_key: Optional[str] = Field(default=None, min_length=8, max_length=96)


def _shop_out(
    db: Session,
    shop: MarketplaceShop,
    *,
    privacy_scope: ShopPrivacyScope = ShopPrivacyScope.LEGACY,
    privacy_decision: Optional[ShopPrivacyDecision] = None,
) -> Dict[str, Any]:
    owner = db.query(User).filter(User.id == int(shop.owner_user_id)).first()
    clan = db.query(Clan).filter(Clan.id == int(shop.clan_id)).first()

    owner_gmfn_id = _safe_str(getattr(owner, "gmfn_id", None)) or None
    owner_display_name = _public_identity_name(
        getattr(owner, "display_name", None),
        getattr(owner, "nickname", None),
        fallback="GSN member",
    )
    shop_display_name = _public_identity_name(
        getattr(shop, "name", None),
        fallback="Public GSN Shop",
    )

    trust_score, trust_band = _public_trust_posture(owner)

    clan_name = (
        _safe_str(getattr(clan, "marketplace_name", None))
        or _safe_str(getattr(clan, "name", None))
        or None
    )
    canonical_community_name = _safe_str(getattr(clan, "name", None)) or clan_name

    image_url = _get_shop_image_value(shop)
    public_slots_total = _shop_public_product_slots_total(db, shop=shop)
    follower_count = _shop_follower_count(db, shop_id=int(shop.id))
    governance_policy = (
        _marketplace_governance_policy_for_clan(db, clan_id=int(shop.clan_id))
        if shop.clan_id is not None
        else _marketplace_governance_policy_for_clan(db, clan_id=0)
    )
    listing_review_due_at = _listing_review_due_at(
        getattr(shop, "created_at", None),
        governance_policy,
    )

    payload = {
        "id": int(shop.id),
        "clan_id": int(shop.clan_id) if shop.clan_id is not None else None,
        "owner_user_id": int(shop.owner_user_id),
        "gmfn_id": owner_gmfn_id,
        "owner_gmfn_id": owner_gmfn_id,
        "owner_name": owner_display_name,
        "owner_display_name": owner_display_name,
        "owner_nickname": _safe_str(getattr(owner, "nickname", None)) or None,
        "trust_band": trust_band,
        "trust_score": trust_score,
        "name": shop_display_name,
        "business_name": _safe_str(getattr(shop, "business_name", None)) or None,
        "shop_name": shop_display_name,
        "description": shop.description,
        "whatsapp_number": shop.whatsapp_number,
        "telegram_handle": shop.telegram_handle,
        "image_url": image_url,
        "photo_url": image_url,
        "cover_image_url": image_url,
        "banner_url": image_url,
        "logo_url": image_url,
        "shop_logo_url": image_url,
        "marketplace_name": clan_name,
        "clan_name": clan_name,
        "community_name": clan_name,
        "canonical_community_name": canonical_community_name,
        "marketplace_alias": clan_name,
        "is_active": bool(shop.is_active),
        "subscription": shop_subscription_context(db, shop=shop),
        "created_at": shop.created_at.isoformat() if shop.created_at else None,
        "listing_review_required": bool(governance_policy.get("listing_review_required")),
        "listing_review_due_at": listing_review_due_at,
        "listing_review_status": "review_scheduled" if listing_review_due_at else "not_required",
        "listing_expiry_enforced": bool(governance_policy.get("listing_expiry_enforced")),
        "shop_product_slots_free": _shop_public_product_slots_free(db, shop=shop),
        "shop_product_slots_extra": max(0, public_slots_total - FREE_COMMUNITY_PRODUCT_SLOTS),
        "shop_product_slots_total": public_slots_total,
        "follower_count": follower_count,
        "followers_count": follower_count,
        "shop_follower_count": follower_count,
        **shop_voice_payload(
            db,
            parent_kind=SHOP_VOICE_WELCOME,
            parent_id=int(shop.id),
        ),
    }
    decision = privacy_decision or resolve_shop_privacy_decision(
        db,
        owner_user_id=int(shop.owner_user_id),
        scope=privacy_scope,
        shop_active=bool(shop.is_active),
    )
    return project_shop_contact_fields(payload, decision=decision)


def _set_product_taxonomy(
    db: Session,
    *,
    product_id: int,
    concept_public_ids: Optional[list[str]],
    mapped_by_user_id: int,
) -> None:
    if concept_public_ids is None:
        return
    normalized_ids = list(dict.fromkeys(_safe_str(value) for value in concept_public_ids if _safe_str(value)))
    if len(normalized_ids) > 12:
        raise HTTPException(status_code=422, detail="A listing can have at most 12 categories.")
    release = (
        db.query(CommerceTaxonomyRelease)
        .filter(CommerceTaxonomyRelease.status == "published")
        .order_by(CommerceTaxonomyRelease.version_number.desc())
        .first()
    )
    if release is None and normalized_ids:
        raise HTTPException(status_code=409, detail="No published commerce taxonomy is available.")
    if release is not None:
        concepts = (
            db.query(CommerceTaxonomyConcept, CommerceTaxonomyConceptVersion)
            .join(
                CommerceTaxonomyConceptVersion,
                (CommerceTaxonomyConceptVersion.concept_id == CommerceTaxonomyConcept.id)
                & (CommerceTaxonomyConceptVersion.release_id == int(release.id)),
            )
            .filter(CommerceTaxonomyConcept.public_id.in_(normalized_ids))
            .filter(CommerceTaxonomyConceptVersion.lifecycle_status == "active")
            .all()
        )
        by_public_id = {
            str(concept.public_id): (concept, version) for concept, version in concepts
        }
        missing = [public_id for public_id in normalized_ids if public_id not in by_public_id]
        if missing:
            raise HTTPException(status_code=422, detail="One or more listing categories are not published.")
        db.query(MarketplaceProductCapability).filter(
            MarketplaceProductCapability.product_id == int(product_id),
            MarketplaceProductCapability.mapping_status == "owner_selected",
        ).delete(synchronize_session=False)
        existing_admin_ids = {
            int(row.concept_id)
            for row in db.query(MarketplaceProductCapability)
            .filter(MarketplaceProductCapability.product_id == int(product_id))
            .filter(MarketplaceProductCapability.mapping_status == "admin_approved")
            .all()
        }
        for public_id in normalized_ids:
            concept, version = by_public_id[public_id]
            if int(concept.id) in existing_admin_ids:
                continue
            db.add(
                MarketplaceProductCapability(
                    product_id=int(product_id),
                    concept_id=int(concept.id),
                    taxonomy_release_id=int(release.id),
                    mapping_status="owner_selected",
                    mapped_by_user_id=int(mapped_by_user_id),
                )
            )


def _product_out(
    db: Session,
    product: MarketplaceProduct,
    *,
    display_block_number: Optional[int] = None,
    is_saved: bool = False,
    include_private_sale_details: bool = False,
) -> Dict[str, Any]:
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(product.shop_id))
        .first()
    )
    seller = db.query(User).filter(User.id == int(product.seller_user_id)).first()
    repost_count = _get_repost_count(db, product_id=int(product.id))
    remaining_slots = _remaining_distribution_slots(db, product_id=int(product.id))
    public_slots_total = _shop_public_product_slots_total(db, shop=shop)
    visibility_mode = _safe_str(
        getattr(product, "visibility_mode", None),
        VISIBILITY_COMMUNITY,
    )
    image_url = _stored_media_url(getattr(product, "image_url", None))
    image_urls = [
        _stored_media_url(value)
        for value in _product_image_urls(
            getattr(product, "image_urls_json", None),
            image_url,
        )
    ]
    image_urls = [value for value in image_urls if value]
    if image_url and not image_urls:
        image_urls = [image_url]
    stored_video_url = _stored_media_url(getattr(product, "video_url", None))
    stored_original_video_url = _stored_media_url(getattr(product, "original_video_url", None))
    stored_compatible_original_video_url = _stored_media_url(
        getattr(product, "compatible_original_video_url", None)
    )
    stored_enhanced_video_url = _stored_media_url(getattr(product, "enhanced_video_url", None))
    video_url = (
        None
        if visibility_mode == VISIBILITY_VAULT
        and is_vault_private_video_reference(stored_video_url)
        else stored_video_url
    )
    taxonomy = product_taxonomy_projection(db, int(product.id))
    public_block_number = _public_product_block_number(
        getattr(product, "description", None)
    )
    display_block = (
        int(display_block_number)
        if display_block_number is not None and int(display_block_number) >= 1
        else None
    )
    output_block_number = public_block_number if public_block_number is not None else display_block
    vault_block = None
    if visibility_mode == VISIBILITY_VAULT:
        vault_block = find_vault_block_for_product(db, product_id=int(product.id))
    governance_policy = _marketplace_governance_policy_for_clan(
        db,
        clan_id=int(product.clan_id),
    )
    listing_review_due_at = _listing_review_due_at(
        getattr(product, "created_at", None),
        governance_policy,
    )

    return {
        "id": int(product.id),
        "clan_id": int(product.clan_id),
        "shop_id": int(product.shop_id),
        "seller_user_id": int(product.seller_user_id),
        "seller_gmfn_id": _safe_str(getattr(seller, "gmfn_id", None)) or None,
        "name": getattr(product, "name", None),
        "description": product.description,
        "price": product.price if visibility_mode != VISIBILITY_VAULT or include_private_sale_details else None,
        "currency": product.currency if visibility_mode != VISIBILITY_VAULT or include_private_sale_details else None,
        "image_url": image_url,
        "image_urls": image_urls,
        "video_url": video_url,
        "original_video_url": stored_original_video_url if include_private_sale_details else None,
        "compatible_original_video_url": (
            stored_compatible_original_video_url
            if include_private_sale_details
            else None
        ),
        "enhanced_video_url": stored_enhanced_video_url if include_private_sale_details else None,
        "image_url_available": _media_url_available(image_url),
        "video_url_available": _media_url_available(video_url),
        "categories": taxonomy["categories"],
        "listing_kind": taxonomy["listing_kind"],
        "taxonomy_concept_ids": taxonomy["taxonomy_concept_ids"],
        "media_enhancement": {
            "status": _safe_str(
                getattr(product, "media_enhancement_status", None),
                "not_requested",
            ),
            "original_image_url_available": bool(
                _stored_media_url(getattr(product, "original_image_url", None))
            ),
            "enhanced_image_url_available": bool(
                _stored_media_url(getattr(product, "enhanced_image_url", None))
            ),
        },
        "video_enhancement": {
            "status": _safe_str(
                getattr(product, "video_enhancement_status", None),
                "not_requested",
            ),
            "original_video_url_available": bool(stored_original_video_url),
            "compatible_original_video_url_available": bool(
                stored_compatible_original_video_url
            ),
            "enhanced_video_url_available": bool(stored_enhanced_video_url),
        },
        "visibility_mode": visibility_mode,
        "public_block_number": output_block_number,
        "slot_number": output_block_number,
        "display_block_number": output_block_number,
        "metadata_block_number": public_block_number,
        "vault_slot_number": (
            int(vault_block.slot_number)
            if vault_block is not None and getattr(vault_block, "slot_number", None) is not None
            else None
        ),
        "vault_block_id": (
            int(vault_block.id)
            if vault_block is not None and getattr(vault_block, "id", None) is not None
            else None
        ),
        "is_active": bool(product.is_active),
        "is_saved": bool(is_saved),
        "created_at": product.created_at.isoformat() if product.created_at else None,
        "listing_review_required": bool(governance_policy.get("listing_review_required")),
        "listing_review_due_at": listing_review_due_at,
        "listing_review_status": "review_scheduled" if listing_review_due_at else "not_required",
        "listing_expiry_enforced": bool(governance_policy.get("listing_expiry_enforced")),
        "origin_clan_id": int(product.clan_id),
        "origin_shop_id": int(product.shop_id),
        "origin_shop_name": (
            _public_identity_name(getattr(shop, "name", None), fallback="")
            if shop
            else None
        ),
        "distribution_slots_total": TOTAL_DISTRIBUTION_SLOTS,
        "distribution_slots_reserved_for_origin_spotlight": ORIGIN_SPOTLIGHT_RESERVED_SLOTS,
        "reposts_used": repost_count,
        "distribution_slots_remaining": remaining_slots,
        "shop_product_slots_free": _shop_public_product_slots_free(db, shop=shop),
        "shop_product_slots_extra": max(0, public_slots_total - FREE_COMMUNITY_PRODUCT_SLOTS),
        "shop_product_slots_total": public_slots_total,
        **shop_voice_payload(
            db,
            parent_kind=SHOP_VOICE_PRODUCT,
            parent_id=int(product.id),
        ),
    }


def _products_out(
    db: Session,
    products: list[MarketplaceProduct],
    *,
    assignment_products: Optional[list[MarketplaceProduct]] = None,
    saved_product_ids: Optional[set[int]] = None,
    include_private_sale_details: bool = False,
) -> list[Dict[str, Any]]:
    assignments = _display_public_block_assignments(
        [
            product
            for product in (assignment_products or products)
            if bool(getattr(product, "is_active", True))
            and _safe_str(
                getattr(product, "visibility_mode", None),
                VISIBILITY_COMMUNITY,
            )
            in {VISIBILITY_COMMUNITY, "public", "community"}
        ]
    )
    display_blocks_by_product_id = {
        int(getattr(product, "id", 0) or 0): int(block_number)
        for block_number, product in assignments.items()
    }

    return [
        _product_out(
            db,
            product,
            display_block_number=display_blocks_by_product_id.get(
                int(getattr(product, "id", 0) or 0)
            ),
            is_saved=int(getattr(product, "id", 0) or 0) in (saved_product_ids or set()),
            include_private_sale_details=include_private_sale_details,
        )
        for product in products
    ]


def _broadcast_source_product(
    db: Session,
    item: MarketplaceBroadcast,
    campaign: Optional[SpotlightCampaign],
) -> Optional[MarketplaceProduct]:
    campaign_product_id = int(getattr(campaign, "source_product_id", 0) or 0)
    if campaign_product_id > 0:
        product = db.get(MarketplaceProduct, campaign_product_id)
        source_shop = (
            db.get(MarketplaceShop, int(getattr(item, "shop_id", 0) or 0))
            if getattr(item, "shop_id", None) is not None
            else None
        )
        visibility_mode = _safe_str(
            getattr(product, "visibility_mode", None),
            VISIBILITY_COMMUNITY,
        ).lower()
        if (
            product is not None
            and source_shop is not None
            and visibility_mode in {VISIBILITY_COMMUNITY, "public", "community"}
            and int(getattr(product, "shop_id", 0) or 0)
            == int(getattr(item, "shop_id", 0) or 0)
            and int(getattr(product, "seller_user_id", 0) or 0)
            == int(getattr(item, "author_user_id", 0) or 0)
            and int(getattr(product, "seller_user_id", 0) or 0)
            == int(getattr(source_shop, "owner_user_id", 0) or 0)
        ):
            return product
        return None

    if _safe_str(getattr(item, "visibility_scope", None)) != "marketplace_repost":
        return None

    repost_query = (
        db.query(MarketplaceProductRepost)
        .filter(
            MarketplaceProductRepost.target_clan_id == int(item.clan_id),
            MarketplaceProductRepost.reposted_by_user_id == int(item.author_user_id),
        )
        .order_by(
            MarketplaceProductRepost.created_at.desc(),
            MarketplaceProductRepost.id.desc(),
        )
    )

    if getattr(item, "created_at", None) is not None:
        exact = repost_query.filter(
            MarketplaceProductRepost.created_at == item.created_at
        ).first()
        if exact:
            return (
                db.query(MarketplaceProduct)
                .filter(MarketplaceProduct.id == int(exact.original_product_id))
                .first()
            )

    for repost in repost_query.limit(12).all():
        product = (
            db.query(MarketplaceProduct)
            .filter(MarketplaceProduct.id == int(repost.original_product_id))
            .first()
        )
        if product and int(getattr(product, "shop_id", 0) or 0) == int(getattr(item, "shop_id", 0) or 0):
            return product

    return None


def _spotlight_message_parts(message: Any) -> Dict[str, Optional[str]]:
    raw = _safe_str(message)
    if not raw:
        return {
            "title": None,
            "description": None,
            "price_note": None,
            "availability": None,
        }

    parts = [part.strip() for part in raw.split(" - ") if part.strip()]
    title = parts[0] if parts else raw
    price_note = parts[1] if len(parts) >= 2 else None
    description = " - ".join(parts[2:]) if len(parts) >= 3 else (parts[1] if len(parts) == 2 else None)

    availability = None
    for part in parts[1:]:
        lowered = part.lower()
        if any(token in lowered for token in ("available", "today", "delivery", "order", "stock")):
            availability = part
            break

    return {
        "title": title or None,
        "description": description or raw,
        "price_note": price_note,
        "availability": availability,
    }


def _spotlight_availability_label(expires_at: Optional[datetime]) -> str:
    if expires_at is None:
        return "Active"

    expiry = expires_at
    now = _now_utc()
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    return "Active" if expiry > now else "Expired"


def _broadcast_out(db: Session, item: MarketplaceBroadcast) -> Dict[str, Any]:
    author = db.query(User).filter(User.id == int(item.author_user_id)).first()
    clan = db.query(Clan).filter(Clan.id == int(item.clan_id)).first()
    campaign = (
        db.get(SpotlightCampaign, int(item.spotlight_campaign_id))
        if item.spotlight_campaign_id is not None
        else None
    )
    campaign_source_kind = _safe_str(getattr(campaign, "source_kind", None)) or None
    is_gsn_house = campaign_source_kind == SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE
    canonical_shop = None

    if getattr(item, "shop_id", None):
        canonical_shop = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.id == int(item.shop_id))
            .first()
        )

    if canonical_shop is None and not is_gsn_house:
        canonical_shop = _get_canonical_shop_by_owner(
            db,
            owner_user_id=int(item.author_user_id),
        )

    author_name = None
    if is_gsn_house:
        author_name = GSN_HOUSE_PUBLISHER_NAME
    elif author:
        author_name = _public_identity_name(
            getattr(author, "display_name", None),
            getattr(author, "nickname", None),
            fallback="GSN member",
        )

    clan_display_name = None
    if clan:
        clan_display_name = (
            _safe_str(getattr(clan, "marketplace_name", None))
            or _safe_str(getattr(clan, "name", None))
            or f"Community {int(clan.id)}"
        )

    shop_display_name = None
    if canonical_shop:
        shop_display_name = _public_identity_name(
            getattr(canonical_shop, "name", None),
            author_name,
            fallback="Community seller",
        )

    trust_score, trust_band = (None, None) if is_gsn_house else _public_trust_posture(author)

    author_gmfn_id = None
    if is_gsn_house:
        author_gmfn_id = GSN_HOUSE_PUBLISHER_ID
    elif author:
        author_gmfn_id = (
            _safe_str(getattr(author, "gmfn_id", None))
            or str(author.id)
        )

    repost_product = _broadcast_source_product(db, item, campaign)
    repost_block_number = (
        _public_product_block_number(getattr(repost_product, "description", None))
        if repost_product is not None
        else None
    )
    message_parts = _spotlight_message_parts(getattr(item, "message", None))
    source_product_title = (
        _safe_str(getattr(repost_product, "name", None))
        if repost_product is not None
        else message_parts["title"]
    )
    source_product_description = (
        _public_product_display_text(getattr(repost_product, "description", None))
        if repost_product is not None
        else message_parts["description"]
    )
    source_product_price = (
        _safe_str(getattr(repost_product, "price", None))
        if repost_product is not None
        else message_parts["price_note"]
    )
    source_product_currency = (
        _safe_str(getattr(repost_product, "currency", None))
        if repost_product is not None
        else None
    )
    source_product_image_url = (
        _stored_media_url(getattr(repost_product, "image_url", None))
        if repost_product is not None
        else _stored_media_url(getattr(item, "image_url", None))
    )
    source_product_video_url = (
        _stored_media_url(getattr(repost_product, "video_url", None))
        if repost_product is not None
        else _stored_media_url(getattr(item, "video_url", None))
    )
    source_product_category = (
        "GSN announcement"
        if is_gsn_house
        else "Shop item"
        if repost_product is not None
        else "Spotlight update"
    )
    source_product_availability = (
        None
        if repost_product is not None
        else _spotlight_availability_label(getattr(item, "expires_at", None))
    )
    if repost_product is None and message_parts["availability"]:
        source_product_availability = message_parts["availability"]

    item_authorized_expiry = authorized_expiry(item)
    campaign_authorized_expiry = authorized_expiry(campaign) if campaign is not None else None
    effective_expiry = min(
        [value for value in (item_authorized_expiry, campaign_authorized_expiry) if value is not None],
        default=None,
    )
    remaining_seconds = (
        max(0, int((effective_expiry - _now_utc()).total_seconds()))
        if effective_expiry is not None
        else None
    )
    return {
        "id": int(item.id),
        "spotlight_campaign_id": (
            int(item.spotlight_campaign_id)
            if getattr(item, "spotlight_campaign_id", None) is not None
            else None
        ),
        "viewer_hidden": False,
        "campaign_source_kind": campaign_source_kind,
        "campaign_commercial_mode": (
            _safe_str(getattr(campaign, "commercial_mode", None)) or None
            if campaign is not None
            else None
        ),
        "campaign_distribution_scope": (
            _safe_str(getattr(campaign, "distribution_scope", None)) or None
            if campaign is not None
            else None
        ),
        "content_class": (
            SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE if is_gsn_house else None
        ),
        "serving_status": str(getattr(item, "serving_status", SPOTLIGHT_SERVING) or SPOTLIGHT_SERVING),
        "campaign_serving_status": (
            str(campaign.serving_status or SPOTLIGHT_SERVING) if campaign is not None else None
        ),
        "content_version": int(getattr(item, "content_version", 1) or 1),
        "activated_at": (
            campaign.activated_at.isoformat()
            if campaign is not None and campaign.activated_at
            else item.created_at.isoformat() if item.created_at else None
        ),
        "authorized_expires_at": effective_expiry.isoformat() if effective_expiry else None,
        "remaining_seconds": remaining_seconds,
        "lifecycle_writers_enabled": lifecycle_writers_enabled(),
        "serving_contract_version": SPOTLIGHT_SERVING_CONTRACT_VERSION,
        "clan_id": int(item.clan_id),
        "author_user_id": int(item.author_user_id),
        "author_gmfn_id": author_gmfn_id,
        "shop_id": int(item.shop_id) if getattr(item, "shop_id", None) is not None else None,
        "message": item.message,
        "image_url": _stored_media_url(getattr(item, "image_url", None)),
        "video_url": _stored_media_url(getattr(item, "video_url", None)),
        "advertiser_contact_phone": (
            _safe_str(getattr(item, "advertiser_contact_phone", None)) or None
        ),
        "image_url_available": _media_url_available(getattr(item, "image_url", None)),
        "video_url_available": _media_url_available(getattr(item, "video_url", None)),
        "priority_mode": _safe_str(getattr(item, "priority_mode", None), SPOTLIGHT_FREE),
        "visibility_scope": _safe_str(
            getattr(item, "visibility_scope", None),
            "direct_communities",
        ),
        "rotation_weight": _spotlight_rotation_weight(item),
        "rotation_weight_label": (
            "Paid priority rotation"
            if _spotlight_rotation_weight(item) > SPOTLIGHT_STANDARD_ROTATION_WEIGHT
            else "Standard rotation"
        ),
        "expires_at": item.expires_at.isoformat() if item.expires_at else None,
        "created_at": item.created_at.isoformat() if item.created_at else None,
        "author_name": author_name,
        "source_shop_name": shop_display_name,
        "source_shop_whatsapp_number": (
            _safe_str(getattr(canonical_shop, "whatsapp_number", None)) or None
            if canonical_shop
            else None
        ),
        "source_clan_name": clan_display_name,
        "source_product_id": (
            int(repost_product.id)
            if repost_product is not None
            else None
        ),
        "source_product_block": repost_block_number,
        "source_product_slot_number": repost_block_number,
        "source_product_title": source_product_title or None,
        "source_product_description": source_product_description or None,
        "source_product_price": source_product_price or None,
        "source_product_currency": source_product_currency or None,
        "source_product_category": source_product_category,
        "source_product_availability": source_product_availability,
        "source_product_is_active": (
            bool(getattr(repost_product, "is_active", False))
            if repost_product is not None
            else None
        ),
        "source_product_image_url": source_product_image_url or None,
        "source_product_video_url": source_product_video_url or None,
        "spotlight_title": source_product_title or shop_display_name or author_name,
        "spotlight_description": source_product_description or _safe_str(item.message) or None,
        "spotlight_owner": shop_display_name or author_name,
        "spotlight_community": clan_display_name,
        "spotlight_contact_available": bool(
            (
                canonical_shop
                and _safe_str(getattr(canonical_shop, "whatsapp_number", None))
            )
            or _safe_str(getattr(item, "advertiser_contact_phone", None))
        ),
        "spotlight_detail_available": bool(author_gmfn_id) and not is_gsn_house,
        "community_endorsement": False if is_gsn_house else None,
        "trust_signal": False if is_gsn_house else None,
        "trust_band": trust_band,
        "trust_score": trust_score,
    }


def _public_shop_verification_out(
    *,
    shop: MarketplaceShop,
    owner: User,
    effective_clan: Optional[Clan],
    effective_clan_id: int,
) -> Dict[str, Any]:
    owner_gmfn_id = _safe_str(getattr(owner, "gmfn_id", None))
    shop_path = (
        f"/shop/{owner_gmfn_id}"
        if owner_gmfn_id
        else f"/shop/{int(getattr(owner, 'id', 0) or 0)}"
    )
    community_name = (
        _safe_str(getattr(effective_clan, "marketplace_name", None))
        or _safe_str(getattr(effective_clan, "name", None))
        or None
    )
    has_community = int(effective_clan_id or 0) > 0

    return {
        "status": "community_record_ready" if has_community else "trust_evidence_on_request",
        "scan_kind": "community" if has_community else "shop",
        "primary_scan_path": (
            f"/verify/community/{int(effective_clan_id)}" if has_community else shop_path
        ),
        "community_verify_path": (
            f"/verify/community/{int(effective_clan_id)}" if has_community else None
        ),
        "public_shop_path": shop_path,
        "community_confirmation_mode": "owner_mediated",
        "trustslip_available": False,
        "trustslip_request_required": True,
        "community_id": int(effective_clan_id) if has_community else None,
        "community_name": community_name,
        "shop_owner_id": owner_gmfn_id or str(getattr(owner, "id", "")),
        "shop_name": _public_identity_name(
            getattr(shop, "name", None),
            fallback="Public GSN Shop",
        ),
        "plain_language": (
            "This shop has a public community record. Ask the owner for current TrustSlip evidence when you need a fresh check."
            if has_community
            else "This shop can be reopened by QR. Ask the owner for TrustSlip or community confirmation before trading."
        ),
    }


def _repost_out(db: Session, repost: MarketplaceProductRepost) -> Dict[str, Any]:
    product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(repost.original_product_id))
        .first()
    )
    remaining_slots = (
        _remaining_distribution_slots(db, product_id=int(product.id))
        if product
        else 0
    )

    return {
        "id": int(repost.id),
        "original_product_id": int(repost.original_product_id),
        "reposted_by_user_id": int(repost.reposted_by_user_id),
        "target_clan_id": int(repost.target_clan_id),
        "created_at": repost.created_at.isoformat() if repost.created_at else None,
        "remaining_distribution_slots": remaining_slots,
    }


def _marketplace_directory_cursor_encode(*, rank: int, name: str, shop_id: int) -> str:
    payload = json.dumps(
        {"rank": int(rank), "name": str(name or "").lower(), "id": int(shop_id)},
        separators=(",", ":"),
    ).encode("utf-8")
    return base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")


def _marketplace_directory_cursor_decode(cursor: str) -> tuple[int, str, int]:
    try:
        raw = str(cursor or "").strip()
        padding = "=" * (-len(raw) % 4)
        payload = json.loads(base64.urlsafe_b64decode(raw + padding).decode("utf-8"))
        rank = int(payload["rank"])
        name = str(payload["name"] or "").lower()
        shop_id = int(payload["id"])
        if rank < 0 or shop_id <= 0:
            raise ValueError("invalid cursor values")
        return rank, name, shop_id
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid marketplace directory cursor") from exc


def _marketplace_directory_like(value: str) -> str:
    return str(value or "").replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@router.get("/shops/directory")
def list_marketplace_shop_directory(
    clan_id: Optional[int] = Query(default=None),
    q: Optional[str] = Query(default=None, max_length=120),
    contact_ready: Optional[bool] = Query(default=None),
    offers_listed: Optional[bool] = Query(default=None),
    cursor: Optional[str] = Query(default=None, max_length=512),
    limit: int = Query(default=20, ge=1, le=50),
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    resolved_clan_id = _resolve_clan_id(
        current_user=current_user,
        db=db,
        explicit_clan_id=clan_id,
        header_clan_id=x_clan_id,
    )

    visible_offer_filters = (
        MarketplaceProduct.shop_id == MarketplaceShop.id,
        MarketplaceProduct.clan_id == int(resolved_clan_id),
        MarketplaceProduct.is_active.is_(True),
        MarketplaceProduct.visibility_mode == VISIBILITY_COMMUNITY,
    )
    offer_count_expr = (
        select(func.count(MarketplaceProduct.id))
        .where(*visible_offer_filters)
        .correlate(MarketplaceShop)
        .scalar_subquery()
    )
    offer_exists_expr = (
        db.query(MarketplaceProduct.id)
        .filter(*visible_offer_filters)
        .exists()
    )
    contact_ready_expr = or_(
        func.length(func.trim(func.coalesce(MarketplaceShop.whatsapp_number, ""))) > 0,
        func.length(func.trim(func.coalesce(MarketplaceShop.telegram_handle, ""))) > 0,
    )
    normalized_query = str(q or "").strip().lower()
    shop_name_expr = func.lower(MarketplaceShop.name)

    directory_query = (
        db.query(
            MarketplaceShop,
            User,
            offer_count_expr.label("offer_count"),
        )
        .join(
            ClanMembership,
            and_(
                ClanMembership.user_id == MarketplaceShop.owner_user_id,
                ClanMembership.clan_id == int(resolved_clan_id),
                ClanMembership.left_at.is_(None),
            ),
        )
        .join(User, User.id == MarketplaceShop.owner_user_id)
        .filter(shop_discovery_filter(db))
    )

    if normalized_query:
        escaped_query = _marketplace_directory_like(normalized_query)
        contains_pattern = f"%{escaped_query}%"
        starts_pattern = f"{escaped_query}%"
        product_match = (
            db.query(MarketplaceProduct.id)
            .filter(
                MarketplaceProduct.shop_id == MarketplaceShop.id,
                MarketplaceProduct.clan_id == int(resolved_clan_id),
                MarketplaceProduct.is_active.is_(True),
                MarketplaceProduct.visibility_mode == VISIBILITY_COMMUNITY,
                or_(
                    func.lower(MarketplaceProduct.name).like(contains_pattern, escape="\\"),
                    func.lower(func.coalesce(MarketplaceProduct.description, "")).like(
                        contains_pattern,
                        escape="\\",
                    ),
                ),
            )
            .exists()
        )
        directory_query = directory_query.filter(
            or_(
                shop_name_expr.like(contains_pattern, escape="\\"),
                func.lower(func.coalesce(MarketplaceShop.description, "")).like(
                    contains_pattern,
                    escape="\\",
                ),
                func.lower(func.coalesce(User.display_name, "")).like(
                    contains_pattern,
                    escape="\\",
                ),
                func.lower(func.coalesce(User.gmfn_id, "")).like(
                    contains_pattern,
                    escape="\\",
                ),
                product_match,
            )
        )
        rank_expr = case(
            (shop_name_expr == normalized_query, 0),
            (shop_name_expr.like(starts_pattern, escape="\\"), 1),
            (shop_name_expr.like(contains_pattern, escape="\\"), 2),
            else_=3,
        )
    else:
        rank_expr = case((MarketplaceShop.id > 0, 0), else_=0)

    if contact_ready is not None:
        directory_query = directory_query.filter(
            contact_ready_expr if contact_ready else ~contact_ready_expr
        )
    if offers_listed is not None:
        directory_query = directory_query.filter(
            offer_exists_expr if offers_listed else ~offer_exists_expr
        )

    total = None
    if not cursor:
        total = int(directory_query.order_by(None).count())

    if cursor:
        cursor_rank, cursor_name, cursor_shop_id = _marketplace_directory_cursor_decode(cursor)
        directory_query = directory_query.filter(
            or_(
                rank_expr > cursor_rank,
                and_(rank_expr == cursor_rank, shop_name_expr > cursor_name),
                and_(
                    rank_expr == cursor_rank,
                    shop_name_expr == cursor_name,
                    MarketplaceShop.id > cursor_shop_id,
                ),
            )
        )

    rows = (
        directory_query.add_columns(rank_expr.label("directory_rank"))
        .order_by(
            rank_expr.asc(),
            shop_name_expr.asc(),
            MarketplaceShop.id.asc(),
        )
        .limit(int(limit) + 1)
        .all()
    )
    has_more = len(rows) > int(limit)
    page_rows = rows[: int(limit)]

    items = []
    for shop, owner, offer_count, directory_rank in page_rows:
        owner_name = str(getattr(owner, "display_name", "") or "").strip()
        owner_gmfn_id = str(getattr(owner, "gmfn_id", "") or "").strip()
        privacy_decision = resolve_shop_privacy_decision(
            db,
            owner_user_id=int(shop.owner_user_id),
            scope=ShopPrivacyScope.AUTHORIZED_COMMUNITY,
            shop_active=bool(shop.is_active),
        )
        items.append(
            {
                "id": int(shop.id),
                "clan_id": int(resolved_clan_id),
                "owner_user_id": int(shop.owner_user_id),
                "owner_name": owner_name or owner_gmfn_id or "GSN member",
                "gmfn_id": owner_gmfn_id or None,
                "shop_name": str(shop.name or "").strip(),
                "name": str(shop.name or "").strip(),
                "description": str(shop.description or "").strip() or None,
                "service_summary": str(shop.description or "").strip() or None,
                "image_url": str(shop.image_url or "").strip() or None,
                "contact_ready": contact_ready_for_shop(
                    shop,
                    decision=privacy_decision,
                ),
                "offer_count": int(offer_count or 0),
                "is_active": True,
                "created_at": shop.created_at.isoformat() if shop.created_at else None,
            }
        )

    next_cursor = None
    if has_more and page_rows:
        last_shop, _last_owner, _last_offer_count, last_rank = page_rows[-1]
        next_cursor = _marketplace_directory_cursor_encode(
            rank=int(last_rank or 0),
            name=str(last_shop.name or ""),
            shop_id=int(last_shop.id),
        )

    return {
        "items": items,
        "total": total,
        "limit": int(limit),
        "has_more": has_more,
        "next_cursor": next_cursor,
        "clan_id": int(resolved_clan_id),
        "scope": "selected_community",
        "sort": "relevance_then_name" if normalized_query else "name_ascending",
    }

@router.get("/shops")
def list_marketplace_shops(
    clan_id: Optional[int] = Query(default=None),
    only_active: bool = Query(default=True),
    limit: int = Query(default=50, ge=1, le=200),
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    resolved_clan_id = _resolve_clan_id(
        current_user=current_user,
        db=db,
        explicit_clan_id=clan_id,
        header_clan_id=x_clan_id,
    )

    q = (
        db.query(MarketplaceShop)
        .join(
            ClanMembership,
            and_(
                ClanMembership.user_id == MarketplaceShop.owner_user_id,
                ClanMembership.clan_id == int(resolved_clan_id),
                ClanMembership.left_at.is_(None),
            ),
        )
    )
    if only_active:
        q = q.filter(shop_discovery_filter(db))

    visible = (
        q.order_by(MarketplaceShop.created_at.desc(), MarketplaceShop.id.desc())
        .limit(int(limit))
        .all()
    )
    marketplace_governance_policy = _marketplace_governance_policy_for_clan(
        db,
        clan_id=resolved_clan_id,
    )

    return {
        "items": [
            _shop_out(
                db,
                x,
                privacy_scope=ShopPrivacyScope.AUTHORIZED_COMMUNITY,
            )
            for x in visible
        ],
        "total": len(visible),
        "clan_id": resolved_clan_id,
        "marketplace_governance_policy": marketplace_governance_policy,
    }


def _owner_public_shop_payload(
    db: Session,
    *,
    owner: User,
    requested_clan_id: int,
    current_user: Optional[User] = None,
    product_limit: int = 300,
) -> Dict[str, Any]:
    owner_is_current_user = (
        current_user is not None and int(owner.id) == int(current_user.id)
    )
    shop = _get_public_shop_identity_by_owner(
        db,
        owner_user_id=int(owner.id),
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    owner_shops_query = db.query(MarketplaceShop).filter(
        MarketplaceShop.owner_user_id == int(owner.id)
    )
    if not owner_is_current_user:
        owner_shops_query = owner_shops_query.filter(shop_discovery_filter(db))
    active_owner_shops = owner_shops_query.order_by(
        MarketplaceShop.created_at.asc(), MarketplaceShop.id.asc()
    ).all()
    active_owner_shop_ids = [int(row.id) for row in active_owner_shops]
    if not active_owner_shop_ids:
        raise HTTPException(status_code=404, detail="Shop not found")

    resolved_clan_id = int(requested_clan_id)
    if not owner_is_current_user and not shop_is_discoverable(db, shop=shop):
        raise HTTPException(status_code=404, detail="Shop is not discoverable until it is renewed")
    if owner_is_current_user and not _shop_is_visible_in_clan(
        db,
        shop=shop,
        clan_id=resolved_clan_id,
    ):
        shop_clan_id = int(getattr(shop, "clan_id", 0) or 0)
        if shop_clan_id > 0:
            resolved_clan_id = shop_clan_id

    if not _shop_is_visible_in_clan(db, shop=shop, clan_id=resolved_clan_id):
        raise HTTPException(
            status_code=404,
            detail="Shop is not visible in the selected community",
        )

    product_query = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id.in_(active_owner_shop_ids))
        .filter(MarketplaceProduct.seller_user_id == int(owner.id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .filter(
            MarketplaceProduct.visibility_mode.in_(
                [VISIBILITY_COMMUNITY, "public", "community"]
            )
        )
        .order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
    )
    product_context_rows = product_query.limit(300).all()
    product_rows = _dedupe_active_public_block_products(product_context_rows)[: int(product_limit)]

    return {
        "ok": True,
        "item": _shop_out(
            db,
            shop,
            privacy_scope=(
                ShopPrivacyScope.OWNER_MANAGEMENT
                if owner_is_current_user
                else ShopPrivacyScope.AUTHORIZED_COMMUNITY
            ),
        ),
        "products": _products_out(
            db,
            product_rows,
            assignment_products=product_context_rows,
        ),
        "gmfn_id": _safe_str(getattr(owner, "gmfn_id", None)) or None,
        "clan_id": resolved_clan_id,
    }


@router.get("/shops/me")
def get_my_marketplace_shop(
    clan_id: Optional[int] = Query(default=None),
    product_limit: int = Query(default=300, ge=1, le=300),
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    requested_clan_id = _resolve_clan_id(
        current_user=current_user,
        db=db,
        explicit_clan_id=clan_id,
        header_clan_id=x_clan_id,
    )

    return _owner_public_shop_payload(
        db,
        owner=current_user,
        requested_clan_id=requested_clan_id,
        current_user=current_user,
        product_limit=product_limit,
    )


@router.get("/shops/by-gmfn/{gmfn_id}")
def get_marketplace_shop_by_gmfn_id(
    gmfn_id: str,
    clan_id: Optional[int] = Query(default=None),
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    requested_clan_id = _resolve_clan_id(
        current_user=current_user,
        db=db,
        explicit_clan_id=clan_id,
        header_clan_id=x_clan_id,
    )

    owner = _get_user_by_identity_key(db, identity_key=gmfn_id)
    if not owner:
        raise HTTPException(status_code=404, detail="Seller identity not found")

    payload = _owner_public_shop_payload(
        db,
        owner=owner,
        requested_clan_id=requested_clan_id,
        current_user=current_user,
    )
    payload["gmfn_id"] = _safe_str(getattr(owner, "gmfn_id", None)) or gmfn_id
    return payload


def _public_shop_broadcast_out(
    db: Session,
    *,
    broadcast: MarketplaceBroadcast,
) -> Dict[str, Any]:
    payload = _broadcast_out(db, broadcast)
    source_shop = None
    if getattr(broadcast, "shop_id", None) is not None:
        source_shop = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.id == int(broadcast.shop_id))
            .first()
        )
    if source_shop is None:
        source_shop = _get_canonical_shop_by_owner(
            db,
            owner_user_id=int(broadcast.author_user_id),
        )
    if source_shop is None:
        return payload

    decision = resolve_shop_privacy_decision(
        db,
        owner_user_id=int(source_shop.owner_user_id),
        scope=ShopPrivacyScope.UNAUTHENTICATED_PUBLIC,
        shop_active=bool(source_shop.is_active),
    )
    return project_spotlight_shop_contact_fields(payload, decision=decision)



@router.get("/public/shop/{gmfn_id}")
def get_public_marketplace_shop_by_gmfn_id(
    gmfn_id: str,
    clan_id: Optional[int] = Query(default=None),
    product_id: Optional[int] = Query(default=None),
    product_limit: int = Query(default=100, ge=1, le=300),
    broadcast_limit: int = Query(default=24, ge=1, le=100),
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    owner = _get_user_by_identity_key(db, identity_key=gmfn_id)
    if not owner:
        raise HTTPException(status_code=404, detail="Seller identity not found")

    shop = _get_public_shop_identity_by_owner(
        db,
        owner_user_id=int(owner.id),
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    current_user = _optional_user_from_token(db, token)
    owner_is_current_user = bool(
        current_user is not None and int(current_user.id) == int(owner.id)
    )
    if not shop_is_discoverable(db, shop=shop) and not owner_is_current_user:
        raise HTTPException(status_code=404, detail="Shop not found")
    pilot_restricted = (
        public_discovery_enabled()
        or public_discovery_pilot_restriction_enabled()
    )
    if pilot_restricted and not owner_is_current_user:
        if not public_discovery_pilot_scope_ready() or int(owner.id) not in public_discovery_pilot_merchant_ids():
            raise HTTPException(status_code=404, detail="Shop not found")
    privacy_scope = (
        ShopPrivacyScope.OWNER_MANAGEMENT
        if owner_is_current_user
        else ShopPrivacyScope.UNAUTHENTICATED_PUBLIC
    )
    privacy_decision = resolve_shop_privacy_decision(
        db,
        owner_user_id=int(owner.id),
        scope=privacy_scope,
        shop_active=bool(shop.is_active),
    )
    if not privacy_decision.shop_visible and not owner_is_current_user:
        raise HTTPException(status_code=404, detail="Shop not found")

    active_owner_query = db.query(MarketplaceShop).filter(
        MarketplaceShop.owner_user_id == int(owner.id)
    )
    if not owner_is_current_user:
        active_owner_query = active_owner_query.filter(shop_discovery_filter(db))
    active_owner_shops = active_owner_query.order_by(
        MarketplaceShop.created_at.asc(), MarketplaceShop.id.asc()
    ).all()
    active_owner_shop_ids = [int(row.id) for row in active_owner_shops]
    active_owner_clan_ids = [
        int(getattr(row, "clan_id", 0) or 0)
        for row in active_owner_shops
        if int(getattr(row, "clan_id", 0) or 0) > 0
    ]
    if not active_owner_shop_ids:
        raise HTTPException(status_code=404, detail="Shop not found")

    requested_clan_id = _safe_int(clan_id, 0)
    requested_product_id = _safe_int(product_id, 0)
    requested_product = None
    if requested_product_id > 0:
        requested_product = (
            db.query(MarketplaceProduct)
            .filter(MarketplaceProduct.id == int(requested_product_id))
            .filter(MarketplaceProduct.shop_id.in_(active_owner_shop_ids))
            .filter(MarketplaceProduct.seller_user_id == int(owner.id))
            .filter(MarketplaceProduct.is_active.is_(True))
            .filter(
                MarketplaceProduct.visibility_mode.in_(
                    [VISIBILITY_COMMUNITY, "public", "community"]
                )
            )
            .first()
        )
        if (
            pilot_restricted
            and not owner_is_current_user
            and requested_product is not None
            and not public_discovery_pilot_allows(
                merchant_id=int(owner.id),
                listing_id=int(requested_product.id),
            )
        ):
            raise HTTPException(status_code=404, detail="Product not found")
        if requested_product is not None:
            requested_shop_id = int(getattr(requested_product, "shop_id", 0) or 0)
            product_shop = next(
                (row for row in active_owner_shops if int(row.id) == requested_shop_id),
                None,
            )
            if product_shop is not None:
                shop = product_shop

    if requested_product is None and requested_clan_id > 0:
        clan_shop = next(
            (
                row
                for row in active_owner_shops
                if int(getattr(row, "clan_id", 0) or 0) == requested_clan_id
            ),
            None,
        )
        if clan_shop is not None:
            shop = clan_shop

    requested_clan = None
    if requested_clan_id > 0:
        if not _shop_is_visible_in_clan(db, shop=shop, clan_id=requested_clan_id):
            raise HTTPException(
                status_code=404,
                detail="Shop is not visible in the selected community",
            )
        requested_clan = (
            db.query(Clan)
            .filter(Clan.id == int(requested_clan_id))
            .first()
        )

    effective_clan = requested_clan
    if effective_clan is None:
        home_clan_id = requested_clan_id or _safe_int(getattr(shop, "clan_id", None), 0)
        effective_clan_id = int(home_clan_id or 0)
    else:
        effective_clan_id = int(requested_clan_id)
    if effective_clan is None and effective_clan_id > 0:
        effective_clan = (
            db.query(Clan)
            .filter(Clan.id == int(effective_clan_id))
            .first()
        )

    product_query = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id.in_(active_owner_shop_ids))
        .filter(MarketplaceProduct.seller_user_id == int(owner.id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .filter(
            MarketplaceProduct.visibility_mode.in_(
                [VISIBILITY_COMMUNITY, "public", "community"]
            )
        )
    )
    if pilot_restricted and not owner_is_current_user:
        product_query = product_query.filter(
            MarketplaceProduct.id.in_(public_discovery_pilot_listing_ids())
        )

    product_context_rows = (
        product_query.order_by(
            MarketplaceProduct.created_at.desc(),
            MarketplaceProduct.id.desc(),
        )
        .limit(300)
        .all()
    )
    product_rows = product_context_rows[: int(product_limit)]

    if requested_product is None and requested_product_id > 0 and all(
        int(getattr(row, "id", 0) or 0) != requested_product_id
        for row in product_rows
    ):
        if (
            pilot_restricted
            and not owner_is_current_user
            and requested_product_id not in public_discovery_pilot_listing_ids()
        ):
            raise HTTPException(status_code=404, detail="Product not found")
        requested_product = (
            db.query(MarketplaceProduct)
            .filter(MarketplaceProduct.id == int(requested_product_id))
            .filter(MarketplaceProduct.shop_id.in_(active_owner_shop_ids))
            .filter(MarketplaceProduct.seller_user_id == int(owner.id))
            .filter(MarketplaceProduct.is_active.is_(True))
            .filter(
                MarketplaceProduct.visibility_mode.in_(
                    [VISIBILITY_COMMUNITY, "public", "community"]
                )
            )
            .first()
        )

    if requested_product is not None and all(
        int(getattr(row, "id", 0) or 0) != requested_product_id
        for row in product_rows
    ):
        product_rows = [requested_product, *product_rows]
    product_rows = _dedupe_active_public_block_products(product_rows)[: int(product_limit)]

    saved_product_ids = _saved_product_ids(
        db,
        user_id=int(current_user.id) if current_user is not None else None,
        product_ids=[int(row.id) for row in product_rows],
    )

    spotlight_clan_ids = (
        [int(effective_clan_id)]
        if int(effective_clan_id or 0) > 0
        else active_owner_clan_ids
    )
    broadcast_rows = _active_spotlight_rows_for_clan_ids(
        db=db,
        clan_ids=spotlight_clan_ids,
        limit=int(broadcast_limit),
    )
    if pilot_restricted and not owner_is_current_user:
        approved_merchants = public_discovery_pilot_merchant_ids()
        broadcast_rows = [
            row
            for row in broadcast_rows
            if int(getattr(row, "author_user_id", 0) or 0) in approved_merchants
        ]
    hidden_campaign_ids = _hidden_spotlight_campaign_ids(
        db,
        user_id=int(current_user.id) if current_user is not None else None,
    )
    public_broadcasts = [
        _public_shop_broadcast_out(db, broadcast=row)
        for row in broadcast_rows
        if int(getattr(row, "spotlight_campaign_id", 0) or 0)
        not in hidden_campaign_ids
    ]

    return {
        "ok": True,
        "item": _shop_out(
            db,
            shop,
            privacy_scope=privacy_scope,
            privacy_decision=privacy_decision,
        ),
        "products": _products_out(
            db,
            product_rows,
            assignment_products=product_context_rows,
            saved_product_ids=saved_product_ids,
        ),
        "broadcasts": public_broadcasts,
        "primary_broadcast": public_broadcasts[0] if public_broadcasts else None,
        "spotlight_scope": "community",
        "spotlight_clan_ids": [int(clan_id) for clan_id in spotlight_clan_ids],
        "gmfn_id": _safe_str(getattr(owner, "gmfn_id", None)) or gmfn_id,
        "clan_id": int(effective_clan_id) if int(effective_clan_id or 0) > 0 else None,
        "community_name": (
            _safe_str(getattr(effective_clan, "marketplace_name", None))
            or _safe_str(getattr(effective_clan, "name", None))
            or None
        ),
        "canonical_community_name": (
            _safe_str(getattr(effective_clan, "name", None))
            or _safe_str(getattr(effective_clan, "marketplace_name", None))
            or None
        ),
        "marketplace_alias": (
            _safe_str(getattr(effective_clan, "marketplace_name", None))
            or _safe_str(getattr(effective_clan, "name", None))
            or None
        ),
        "verification": _public_shop_verification_out(
            shop=shop,
            owner=owner,
            effective_clan=effective_clan,
            effective_clan_id=int(effective_clan_id or 0),
        ),
        "is_public_shop_face": True,
    }


@router.get("/public/shop/{gmfn_id}/vault-preview")
def get_public_vault_preview_by_gmfn_id(
    gmfn_id: str,
    clan_id: Optional[int] = Query(default=None),
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Project intentionally public Vault metadata without exposing protected lessons."""
    owner = _get_user_by_identity_key(db, identity_key=gmfn_id)
    if not owner:
        raise HTTPException(status_code=404, detail="Seller identity not found")

    shop = _get_public_shop_identity_by_owner(db, owner_user_id=int(owner.id))
    if not shop or not bool(getattr(shop, "is_active", True)):
        raise HTTPException(status_code=404, detail="Shop not found")

    current_user = _optional_user_from_token(db, token)
    owner_is_current_user = bool(
        current_user is not None and int(current_user.id) == int(owner.id)
    )
    pilot_restricted = (
        public_discovery_enabled()
        or public_discovery_pilot_restriction_enabled()
    )
    if (
        pilot_restricted
        and not owner_is_current_user
        and (
            not public_discovery_pilot_scope_ready()
            or int(owner.id) not in public_discovery_pilot_merchant_ids()
        )
    ):
        raise HTTPException(status_code=404, detail="Shop not found")

    privacy_scope = (
        ShopPrivacyScope.OWNER_MANAGEMENT
        if owner_is_current_user
        else ShopPrivacyScope.UNAUTHENTICATED_PUBLIC
    )
    privacy_decision = resolve_shop_privacy_decision(
        db,
        owner_user_id=int(owner.id),
        scope=privacy_scope,
        shop_active=bool(shop.is_active),
    )
    if not privacy_decision.shop_visible and not owner_is_current_user:
        raise HTTPException(status_code=404, detail="Shop not found")

    requested_clan_id = _safe_int(clan_id, 0)
    effective_clan_id = requested_clan_id or _safe_int(getattr(shop, "clan_id", None), 0)
    if requested_clan_id > 0 and not _shop_is_visible_in_clan(
        db, shop=shop, clan_id=requested_clan_id
    ):
        raise HTTPException(
            status_code=404,
            detail="Shop is not visible in the selected community",
        )

    active_blocks = (
        db.query(VaultBlock)
        .filter(VaultBlock.shop_id == int(shop.id))
        .filter(VaultBlock.state == "active")
        .filter(
            or_(
                VaultBlock.expires_at.is_(None),
                VaultBlock.expires_at > _now_utc(),
            )
        )
        .order_by(VaultBlock.slot_number.asc(), VaultBlock.id.asc())
        .all()
    )
    block_ids = [int(block.id) for block in active_blocks]
    public_lessons: list[Dict[str, Any]] = []
    if block_ids:
        offers = (
            db.query(VaultPrivateOffer)
            .filter(VaultPrivateOffer.block_id.in_(block_ids))
            .filter(VaultPrivateOffer.shop_id == int(shop.id))
            .filter(VaultPrivateOffer.status == "published")
            .order_by(VaultPrivateOffer.updated_at.desc(), VaultPrivateOffer.id.desc())
            .all()
        )
        latest_offer_by_block: Dict[int, VaultPrivateOffer] = {}
        for offer in offers:
            latest_offer_by_block.setdefault(int(offer.block_id), offer)

        products = (
            db.query(MarketplaceProduct)
            .filter(MarketplaceProduct.shop_id == int(shop.id))
            .filter(MarketplaceProduct.seller_user_id == int(owner.id))
            .filter(MarketplaceProduct.is_active.is_(True))
            .filter(
                MarketplaceProduct.visibility_mode.in_(
                    [VISIBILITY_VAULT, VISIBILITY_COMMUNITY, "public", "community"]
                )
            )
            .all()
        )
        products_by_id = {int(product.id): product for product in products}
        for block in active_blocks:
            offer = latest_offer_by_block.get(int(block.id))
            product = products_by_id.get(int(block.product_id or 0))
            if offer is None or product is None:
                continue
            cover_url = _safe_str(getattr(product, "image_url", None)) or None
            if cover_url and is_vault_private_media_reference(cover_url):
                cover_url = None
            preview_video_url = _safe_str(getattr(product, "video_url", None)) or None
            if (
                preview_video_url
                and (
                    is_vault_private_video_reference(preview_video_url)
                    or not is_verified_marketplace_video_url(preview_video_url)
                )
            ):
                preview_video_url = None
            if not preview_video_url:
                active_preview = (
                    db.query(PipelineCreditStorageLease)
                    .filter(PipelineCreditStorageLease.service_code == VAULT_PREVIEW_SERVICE_CODE)
                    .filter(PipelineCreditStorageLease.preview_product_id == int(product.id))
                    .filter(PipelineCreditStorageLease.status == "uploaded")
                    .filter(PipelineCreditStorageLease.expires_at > _now_utc())
                    .order_by(PipelineCreditStorageLease.created_at.desc(), PipelineCreditStorageLease.id.desc())
                    .first()
                )
                if active_preview is not None:
                    try:
                        preview_video_url = create_presigned_download(
                            build_storage_reference(active_preview.object_key)
                        )
                    except StorageServiceError:
                        preview_video_url = None
            public_lessons.append(
                {
                    "id": int(product.id),
                    "block_id": int(block.id),
                    "slot_number": int(block.slot_number),
                    "title": _safe_str(getattr(product, "name", None), "Untitled lesson"),
                    "description": _safe_str(
                        getattr(product, "description", None)
                    ) or None,
                    "price": _safe_str(getattr(product, "price", None)) or None,
                    "currency": _safe_str(getattr(product, "currency", None)) or None,
                    "cover_url": cover_url,
                    "preview_video_url": preview_video_url,
                    "full_lesson_available": True,
                    "access_mode": "public_preview",
                    "created_at": (
                        product.created_at.isoformat()
                        if getattr(product, "created_at", None)
                        else None
                    ),
                }
            )

    upcoming_session = None
    if effective_clan_id > 0 and block_ids:
        meetings = list_community_meetings(
            db, clan_id=int(effective_clan_id), limit=100
        )
        now = _now_utc()
        candidates = []
        for meeting in meetings:
            if _safe_str(meeting.get("source_context")) != "vault_creator":
                continue
            if _safe_int(meeting.get("vault_shop_id"), 0) != int(shop.id):
                continue
            if _safe_int(meeting.get("vault_block_id"), 0) not in block_ids:
                continue
            if _safe_str(meeting.get("meeting_status")).lower() in {"cancelled", "ended"}:
                continue
            scheduled_at = _safe_str(meeting.get("scheduled_at"))
            try:
                parsed = datetime.fromisoformat(scheduled_at.replace("Z", "+00:00"))
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=timezone.utc)
                if parsed.astimezone(timezone.utc) <= now:
                    continue
            except (TypeError, ValueError):
                continue
            candidates.append(meeting)
        if candidates:
            meeting = sorted(
                candidates,
                key=lambda item: _safe_str(item.get("scheduled_at")),
            )[0]
            upcoming_session = {
                "meeting_id": _safe_str(meeting.get("meeting_id")) or None,
                "title": _safe_str(meeting.get("title"), "Teaching session"),
                "purpose": _safe_str(meeting.get("purpose")) or None,
                "scheduled_at": _safe_str(meeting.get("scheduled_at")) or None,
                "status": _safe_str(meeting.get("meeting_status")) or _safe_str(meeting.get("status")),
                "join_url": _safe_str(meeting.get("external_meeting_url")) or None,
                "poster_url": _safe_str(meeting.get("poster_url")) or None,
                "teaser_video_url": _safe_str(meeting.get("teaser_video_url")) or None,
            }

    return {
        "ok": True,
        "lessons": public_lessons,
        "upcoming_session": upcoming_session,
        "public_projection": "vault_metadata_only",
        "protected_media_exposed": False,
    }


def _presentation_broadcast_for_candidate(
    db: Session,
    *,
    candidate: Any,
    campaign_id: int,
) -> Optional[MarketplaceBroadcast]:
    placement_ids: list[int] = []
    eligibility = getattr(candidate, "eligibility", None)
    for route in getattr(eligibility, "routes", ()) or ():
        placement_id = _safe_int(getattr(route, "placement_broadcast_id", None), 0)
        if placement_id > 0 and placement_id not in placement_ids:
            placement_ids.append(int(placement_id))

    now = _now_utc()
    base_query = db.query(MarketplaceBroadcast).filter(
        MarketplaceBroadcast.spotlight_campaign_id == int(campaign_id),
        MarketplaceBroadcast.serving_status == SPOTLIGHT_SERVING,
        ((MarketplaceBroadcast.authorized_expires_at.isnot(None))
         & (MarketplaceBroadcast.authorized_expires_at > now))
        | ((MarketplaceBroadcast.authorized_expires_at.is_(None))
           & ((MarketplaceBroadcast.expires_at.is_(None))
              | (MarketplaceBroadcast.expires_at > now))),
    )
    if placement_ids:
        preferred = (
            base_query.filter(MarketplaceBroadcast.id.in_(placement_ids))
            .order_by(MarketplaceBroadcast.created_at.desc(), MarketplaceBroadcast.id.desc())
            .first()
        )
        if preferred is not None:
            return preferred
    return (
        base_query.order_by(MarketplaceBroadcast.created_at.desc(), MarketplaceBroadcast.id.desc())
        .first()
    )


def _spotlight_rotation_seen_campaign_ids(raw_value: Optional[str]) -> set[int]:
    seen_campaign_ids: list[int] = []
    for raw_campaign_id in str(raw_value or '').split(','):
        try:
            campaign_id = int(raw_campaign_id.strip())
        except (TypeError, ValueError):
            continue
        if campaign_id > 0 and campaign_id not in seen_campaign_ids:
            seen_campaign_ids.append(campaign_id)
        if len(seen_campaign_ids) >= 256:
            break
    return set(seen_campaign_ids)


@router.get("/public/shop/{gmfn_id}/spotlight-opportunity")
def get_public_shop_spotlight_opportunity(
    gmfn_id: str,
    x_spotlight_request_id: Optional[str] = Header(default=None, alias='X-Spotlight-Presentation-Request-Id'),
    x_spotlight_visibility_window: Optional[int] = Header(
        default=None,
        alias='X-Spotlight-Visibility-Window',
    ),
    x_spotlight_rotation_seen_campaign_ids: Optional[str] = Header(
        default=None,
        alias='X-Spotlight-Rotation-Seen-Campaign-Ids',
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    owner = _get_user_by_identity_key(db, identity_key=gmfn_id)
    policy = presentation_policy().to_public_dict()
    serving_contract = {
        "serving_contract_version": SPOTLIGHT_SERVING_CONTRACT_VERSION,
        "max_stale_display_seconds": SPOTLIGHT_PRESENTATION_REPLAY_TTL_SECONDS,
        "max_items_per_window": SPOTLIGHT_PRESENTATION_MAX_ITEMS_PER_WINDOW,
        "fallback_allowed": False,
        'non_counting_visibility_allowed': True,
    }
    if not owner:
        raise HTTPException(status_code=404, detail="Seller identity not found")
    hidden_campaign_ids = _hidden_spotlight_campaign_ids(
        db,
        user_id=int(current_user.id),
    )
    rotation_seen_campaign_ids = _spotlight_rotation_seen_campaign_ids(
        x_spotlight_rotation_seen_campaign_ids
    )
    visibility_window = list_spotlight_presentation_visibility(
        db,
        viewer_user_id=int(current_user.id),
        limit=SPOTLIGHT_PRESENTATION_MAX_ITEMS_PER_WINDOW,
        exclude_campaign_ids=hidden_campaign_ids,
        rotation_seen_campaign_ids=rotation_seen_campaign_ids,
        window_sequence=(
            max(int(x_spotlight_visibility_window), 0)
            if x_spotlight_visibility_window is not None
            else None
        ),
    )
    visibility = list(visibility_window.items)
    window_campaign_ids = [
        int(visible.candidate.campaign_id)
        for visible in visibility
    ]
    selection = select_spotlight_presentation(
        db,
        viewer_user_id=int(current_user.id),
        candidate_campaign_ids=window_campaign_ids,
        requested_delivery_slots=1,
        surface=SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP,
        issuance_key=x_spotlight_request_id,
    )
    db.commit()

    items: list[Dict[str, Any]] = []
    presentation: Optional[Dict[str, Any]] = None
    selected_campaign_ids: set[int] = set()
    rejection_code = selection.rejection_code
    if selection.selected and selection.candidate is not None:
        campaign_id = int(selection.candidate.campaign_id)
        selected_campaign_ids.add(campaign_id)
        broadcast = (
            db.get(MarketplaceBroadcast, int(selection.placement_broadcast_id))
            if selection.placement_broadcast_id is not None
            else None
        )
        if broadcast is not None:
            item = _broadcast_out(db, broadcast)
            item["is_canonical_opportunity"] = True
            item["is_canonical_replay"] = False
            item["opportunity_campaign_id"] = campaign_id
            item["opportunity_presentation_id"] = selection.presentation_id
            item["opportunity_presentation_token"] = selection.presentation_token
            item["opportunity_presentation_expires_at"] = (
                selection.token_expires_at.isoformat()
                if selection.token_expires_at
                else None
            )
            item["opportunity_presentation_surface"] = (
                SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP
            )
            item["opportunity_counts_as_delivery"] = False
            item["opportunity_counts_as_exposure"] = False
            items.append(item)
            presentation = {
                "presentation_id": selection.presentation_id,
                "presentation_token": selection.presentation_token,
                "presentation_expires_at": item[
                    "opportunity_presentation_expires_at"
                ],
                "campaign_id": campaign_id,
                "placement_broadcast_id": selection.placement_broadcast_id,
                "content_version": selection.content_version,
                "surface": SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP,
                "delivery_round_consumed": bool(selection.delivery_round_consumed),
                "delivery_round_reserved": True,
            }
            rejection_code = None
        else:
            rejection_code = "canonical_broadcast_snapshot_missing"

    visible_campaign_ids = {
        int(item.get('opportunity_campaign_id') or 0)
        for item in items
        if int(item.get('opportunity_campaign_id') or 0) > 0
    }
    replay_candidates = list_spotlight_presentation_replays(
        db,
        viewer_user_id=int(current_user.id),
        surface=SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP,
        limit=SPOTLIGHT_PRESENTATION_MAX_ITEMS_PER_WINDOW,
        exclude_campaign_ids=(visible_campaign_ids | hidden_campaign_ids),
        allow_due_campaign_ids=(
            set(selection.frequency_suppressed_campaign_ids)
            if not selection.selected
            else set()
        ),
    )
    replay_by_campaign_id = {
        int(replay.candidate.campaign_id): replay
        for replay in replay_candidates
    }
    rendered_visibility_count = 0
    rendered_replays: list[Any] = []
    for visible in visibility:
        campaign_id = int(visible.candidate.campaign_id)
        if campaign_id in visible_campaign_ids:
            continue
        replay = replay_by_campaign_id.get(campaign_id)
        if replay is not None:
            broadcast = db.get(
                MarketplaceBroadcast,
                int(replay.placement_broadcast_id),
            )
            if broadcast is None:
                continue
            replay_item = _broadcast_out(db, broadcast)
            replay_item['is_canonical_opportunity'] = True
            replay_item['is_canonical_replay'] = True
            replay_item['opportunity_campaign_id'] = campaign_id
            replay_item['opportunity_presentation_id'] = replay.presentation_id
            replay_item['opportunity_presentation_token'] = None
            replay_item['opportunity_presentation_expires_at'] = None
            replay_item['opportunity_replay_expires_at'] = (
                replay.replay_expires_at.isoformat()
            )
            replay_item['opportunity_presentation_surface'] = (
                SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP
            )
            replay_item['opportunity_counts_as_delivery'] = False
            replay_item['opportunity_counts_as_exposure'] = False
            items.append(replay_item)
            rendered_replays.append(replay)
            continue
        broadcast = db.get(
            MarketplaceBroadcast,
            int(visible.placement_broadcast_id),
        )
        if broadcast is None:
            continue
        visible_item = _broadcast_out(db, broadcast)
        visible_item['is_canonical_opportunity'] = True
        visible_item['is_canonical_replay'] = False
        visible_item['is_canonical_visibility'] = True
        visible_item['opportunity_campaign_id'] = int(visible.candidate.campaign_id)
        visible_item['opportunity_presentation_id'] = None
        visible_item['opportunity_presentation_token'] = None
        visible_item['opportunity_presentation_expires_at'] = None
        visible_item['opportunity_replay_expires_at'] = None
        visible_item['opportunity_visibility_expires_at'] = (
            visible.visibility_expires_at.isoformat()
        )
        visible_item['opportunity_presentation_surface'] = (
            SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP
        )
        visible_item['opportunity_counts_as_delivery'] = False
        visible_item['opportunity_counts_as_exposure'] = False
        items.append(visible_item)
        rendered_visibility_count += 1

    # Recent qualified replays are continuity-only fallbacks. A replay that is
    # still eligible is rendered when its campaign reaches the stable window
    # above; it must not be pulled into every earlier residual slot while
    # unseen campaigns are waiting.
    response_campaign_ids = {
        int(item.get('opportunity_campaign_id') or 0)
        for item in items
        if int(item.get('opportunity_campaign_id') or 0) > 0
    }
    replays = (
        []
        if visibility
        else [
            replay
            for replay in replay_candidates
            if int(replay.candidate.campaign_id) not in response_campaign_ids
        ][:max(SPOTLIGHT_PRESENTATION_MAX_ITEMS_PER_WINDOW - len(items), 0)]
    )
    for replay in replays:
        broadcast = db.get(
            MarketplaceBroadcast,
            int(replay.placement_broadcast_id),
        )
        if broadcast is None:
            continue
        replay_item = _broadcast_out(db, broadcast)
        replay_item["is_canonical_opportunity"] = True
        replay_item["is_canonical_replay"] = True
        replay_item["opportunity_campaign_id"] = int(replay.candidate.campaign_id)
        replay_item["opportunity_presentation_id"] = replay.presentation_id
        replay_item["opportunity_presentation_token"] = None
        replay_item["opportunity_presentation_expires_at"] = None
        replay_item["opportunity_replay_expires_at"] = (
            replay.replay_expires_at.isoformat()
        )
        replay_item["opportunity_presentation_surface"] = (
            SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP
        )
        replay_item["opportunity_counts_as_delivery"] = False
        replay_item["opportunity_counts_as_exposure"] = False
        items.append(replay_item)
        rendered_replays.append(replay)

    return {
        'canonical_visibility': {
            'count': rendered_visibility_count,
            'counts_as_delivery': False,
            'counts_as_exposure': False,
            'rotation_seen_campaign_count': len(rotation_seen_campaign_ids),
            'rotation_cycle_complete': bool(
                visibility_window.rotation_cycle_complete
            ),
            'window_sequence': (
                max(int(x_spotlight_visibility_window), 0)
                if x_spotlight_visibility_window is not None
                else None
            ),
        },
        **serving_contract,
        "ok": True,
        "item": items[0] if items else None,
        "items": items,
        "presentation": presentation,
        "canonical_replays": {
            "count": len(rendered_replays),
            "counts_as_delivery": False,
            "counts_as_exposure": False,
        },
        "policy": policy,
        "fallback": None,
        "rejection_code": rejection_code,
    }


@router.post("/spotlight-presentations/revalidate")
def revalidate_spotlight_presentation_route(
    payload: SpotlightPresentationRevalidationIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    result = revalidate_spotlight_presentation(
        db,
        viewer_user_id=int(current_user.id),
        presentation_token=payload.presentation_token,
        surface=SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP,
    )
    db.commit()
    return result


@router.post("/spotlight-presentations/qualify")
def qualify_spotlight_presentation(
    payload: SpotlightPresentationQualificationIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    policy = presentation_policy()
    if payload.owner_preview:
        return {
            "ok": False,
            "recorded": False,
            "deduped": False,
            "rejection_code": PRESENTATION_REJECTION_OWNER_PREVIEW,
            "policy": policy.to_public_dict(),
            "boundary_note": "Owner preview does not create canonical Opportunity Engine exposure.",
        }
    if not payload.document_visible:
        return {
            "ok": False,
            "recorded": False,
            "deduped": False,
            "rejection_code": "document_hidden",
            "policy": policy.to_public_dict(),
            "boundary_note": "Hidden-tab time is not counted as a qualifying Spotlight impression.",
        }
    if int(payload.visible_ms or 0) < int(policy.qualifying_visible_ms):
        return {
            "ok": False,
            "recorded": False,
            "deduped": False,
            "rejection_code": "visible_duration_below_threshold",
            "policy": policy.to_public_dict(),
            "boundary_note": "The Spotlight must remain visibly present long enough to qualify.",
        }
    if float(payload.visible_ratio or 0.0) < float(policy.minimum_visible_ratio):
        return {
            "ok": False,
            "recorded": False,
            "deduped": False,
            "rejection_code": "viewport_ratio_below_threshold",
            "policy": policy.to_public_dict(),
            "boundary_note": "A substantially off-screen Spotlight is not a qualifying impression.",
        }

    result = record_spotlight_presentation_qualification(
        db,
        viewer_user_id=int(current_user.id),
        presentation_token=payload.presentation_token,
        qualification_key=payload.qualification_key,
        visible_ms=int(payload.visible_ms or 0),
        visible_ratio=float(payload.visible_ratio or 0.0),
        document_visible=bool(payload.document_visible),
        owner_preview=False,
        surface=SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP,
    )
    return result.to_public_dict()


@router.post("/spotlight-presentations/supplied")
def supplied_spotlight_presentation(
    payload: SpotlightPresentationSupplyIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    return record_spotlight_presentation_supply(
        db,
        viewer_user_id=int(current_user.id),
        presentation_token=payload.presentation_token,
        visible_ratio=float(payload.visible_ratio or 0.0),
        document_visible=bool(payload.document_visible),
        owner_preview=bool(payload.owner_preview),
        surface=SPOTLIGHT_PRESENTATION_SURFACE_PUBLIC_SHOP,
    )

@router.post("/shops")
def create_marketplace_shop(
    payload: MarketplaceShopCreateIn,
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    resolved_clan_id = _resolve_clan_id(
        current_user=current_user,
        db=db,
        explicit_clan_id=payload.clan_id,
        header_clan_id=x_clan_id,
    )

    membership = _require_active_membership(
        db=db,
        user_id=int(current_user.id),
        clan_id=resolved_clan_id,
    )
    require_domain_marketplace_shops_enabled(db, clan_id=resolved_clan_id)
    marketplace_governance_policy = _require_member_service_listings_enabled(
        db,
        clan_id=resolved_clan_id,
    )
    if _marketplace_listing_requires_review(
        db,
        clan_id=resolved_clan_id,
        membership=membership,
        current_user=current_user,
        policy=marketplace_governance_policy,
    ):
        return _submit_marketplace_listing_for_review(
            db,
            clan_id=resolved_clan_id,
            current_user=current_user,
            membership=membership,
            listing_type="shop",
            listing_payload={
                "name": _safe_str(payload.name),
                "business_name": _safe_str(payload.business_name) or None,
                "description": _safe_str(payload.description) or None,
                "whatsapp_number": _safe_str(payload.whatsapp_number) or None,
                "telegram_handle": _safe_str(payload.telegram_handle) or None,
                "image_url": _safe_str(payload.image_url) or None,
            },
            policy=marketplace_governance_policy,
        )

    _require_marketplace_listing_publication_allowed(
        db,
        clan_id=resolved_clan_id,
        membership=membership,
        current_user=current_user,
        policy=marketplace_governance_policy,
    )

    existing_shop = _get_public_shop_identity_by_owner(
        db,
        owner_user_id=int(current_user.id),
    )
    if existing_shop is not None and not bool(getattr(existing_shop, "is_active", False)):
        existing_shop = None

    if existing_shop:
        changed = False

        incoming_name = _safe_str(payload.name)
        if incoming_name and existing_shop.name != incoming_name:
            if not (
                _is_default_public_shop_name(incoming_name)
                and not _is_default_public_shop_name(existing_shop.name)
            ):
                existing_shop.name = incoming_name
                changed = True

        if payload.description is not None:
            new_description = _safe_str(payload.description) or None
            if existing_shop.description != new_description:
                existing_shop.description = new_description
                changed = True

        if payload.business_name is not None:
            new_business_name = _safe_str(payload.business_name) or None
            if existing_shop.business_name != new_business_name:
                existing_shop.business_name = new_business_name
                changed = True

        if payload.whatsapp_number is not None:
            new_whatsapp = _safe_str(payload.whatsapp_number) or None
            if existing_shop.whatsapp_number != new_whatsapp:
                existing_shop.whatsapp_number = new_whatsapp
                changed = True

        if payload.telegram_handle is not None:
            new_telegram = _safe_str(payload.telegram_handle) or None
            if existing_shop.telegram_handle != new_telegram:
                existing_shop.telegram_handle = new_telegram
                changed = True

        if payload.image_url is not None:
            changed = _set_shop_image_value(
                existing_shop,
                _safe_str(payload.image_url) or None,
            ) or changed

        if existing_shop.clan_id is None:
            existing_shop.clan_id = int(resolved_clan_id)
            changed = True

        if changed:
            db.add(existing_shop)
            db.commit()
            db.refresh(existing_shop)

            log_trust_event(
                db,
                event_type="marketplace.shop.updated",
                clan_id=resolved_clan_id,
                actor_user_id=int(current_user.id),
                subject_user_id=int(current_user.id),
                loan_id=None,
                guarantor_id=None,
                meta={
                    "shop_id": int(existing_shop.id),
                    "shop_name": getattr(existing_shop, "name", None),
                    "reason": "marketplace_shop_updated_via_upsert",
                    "marketplace_governance_policy": marketplace_governance_policy,
                },
                commit=False,
                refresh=False,
            )
            db.commit()

        return {
            "ok": True,
            "item": _shop_out(
                db,
                existing_shop,
                privacy_scope=ShopPrivacyScope.OWNER_MANAGEMENT,
            ),
            "detail": "Existing canonical shop returned.",
            "marketplace_governance_policy": marketplace_governance_policy,
        }

    dormant_shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.owner_user_id == int(current_user.id))
        .order_by(MarketplaceShop.created_at.asc(), MarketplaceShop.id.asc())
        .first()
    )
    if dormant_shop:
        dormant_shop.is_active = not shop_subscription_required()
        dormant_shop.clan_id = int(resolved_clan_id)

        if _safe_str(payload.name):
            dormant_shop.name = _safe_str(payload.name)

        if payload.description is not None:
            dormant_shop.description = _safe_str(payload.description) or None

        if payload.business_name is not None:
            dormant_shop.business_name = _safe_str(payload.business_name) or None

        if payload.whatsapp_number is not None:
            dormant_shop.whatsapp_number = _safe_str(payload.whatsapp_number) or None

        if payload.telegram_handle is not None:
            dormant_shop.telegram_handle = _safe_str(payload.telegram_handle) or None

        if payload.image_url is not None:
            _set_shop_image_value(
                dormant_shop,
                _safe_str(payload.image_url) or None,
            )

        db.add(dormant_shop)
        db.commit()
        db.refresh(dormant_shop)

        log_trust_event(
            db,
            event_type="marketplace.shop.updated",
            clan_id=resolved_clan_id,
            actor_user_id=int(current_user.id),
            subject_user_id=int(current_user.id),
            loan_id=None,
            guarantor_id=None,
            meta={
                "shop_id": int(dormant_shop.id),
                "shop_name": getattr(dormant_shop, "name", None),
                "reason": "marketplace_shop_reactivated_via_public_link_refresh",
                "marketplace_governance_policy": marketplace_governance_policy,
            },
            commit=False,
            refresh=False,
        )
        db.commit()

        return {
            "ok": True,
            "item": _shop_out(
                db,
                dormant_shop,
                privacy_scope=ShopPrivacyScope.OWNER_MANAGEMENT,
            ),
            "detail": (
                "Existing canonical shop reactivated."
                if bool(dormant_shop.is_active)
                else "Existing canonical shop saved. Activate its 30-day subscription with Pipeline Credit before customers can discover it."
            ),
            "subscription_required": not bool(dormant_shop.is_active),
            "marketplace_governance_policy": marketplace_governance_policy,
        }

    shop = MarketplaceShop(
        clan_id=int(resolved_clan_id),
        owner_user_id=int(current_user.id),
        name=_safe_str(payload.name),
        business_name=_safe_str(payload.business_name) or None,
        description=_safe_str(payload.description) or None,
        whatsapp_number=_safe_str(payload.whatsapp_number) or None,
        telegram_handle=_safe_str(payload.telegram_handle) or None,
        is_active=not shop_subscription_required(),
        created_at=_now_utc(),
    )

    _set_shop_image_value(shop, _safe_str(payload.image_url) or None)

    db.add(shop)
    db.commit()
    db.refresh(shop)

    log_trust_event(
        db,
        event_type="marketplace.shop.created",
        clan_id=resolved_clan_id,
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        loan_id=None,
        guarantor_id=None,
        meta={
            "shop_id": int(shop.id),
            "shop_name": getattr(shop, "name", None),
            "canonical_shop": True,
            "reason": "marketplace_shop_created",
            "marketplace_governance_policy": marketplace_governance_policy,
        },
        commit=False,
        refresh=False,
    )
    db.commit()

    return {
        "ok": True,
        "item": _shop_out(
            db,
            shop,
            privacy_scope=ShopPrivacyScope.OWNER_MANAGEMENT,
        ),
        "subscription_required": not bool(shop.is_active),
        "marketplace_governance_policy": marketplace_governance_policy,
    }


@router.put("/shops/{shop_id}")
@router.patch("/shops/{shop_id}")
def update_marketplace_shop(
    shop_id: int,
    payload: MarketplaceShopUpdateIn,
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(shop_id))
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    if not _shop_owner_can_manage(current_user=current_user, shop=shop):
        raise HTTPException(status_code=403, detail="Only the shop owner can update this shop")

    resolved_clan_id = _resolve_existing_marketplace_clan_id(
        current_user=current_user,
        db=db,
        stored_clan_id=int(shop.clan_id or 0),
        explicit_clan_id=payload.clan_id,
        header_clan_id=x_clan_id,
    )

    _require_active_membership(
        db=db,
        user_id=int(current_user.id),
        clan_id=resolved_clan_id,
    )
    if int(resolved_clan_id) != int(shop.clan_id):
        raise HTTPException(status_code=409, detail="Selected community does not own this shop")
    require_domain_marketplace_shops_enabled(db, clan_id=resolved_clan_id)

    provided = _provided_model_fields(payload)
    changed = False

    if "name" in provided and payload.name is not None:
        new_name = _safe_str(payload.name)
        if not new_name:
            raise HTTPException(status_code=400, detail="Shop name cannot be empty")
        if shop.name != new_name:
            if not (
                _is_default_public_shop_name(new_name)
                and not _is_default_public_shop_name(shop.name)
            ):
                shop.name = new_name
                changed = True

    if "description" in provided:
        new_description = _safe_str(payload.description) or None
        if shop.description != new_description:
            shop.description = new_description
            changed = True

    if "business_name" in provided:
        new_business_name = _safe_str(payload.business_name) or None
        if shop.business_name != new_business_name:
            shop.business_name = new_business_name
            changed = True

    if "whatsapp_number" in provided:
        new_whatsapp = _safe_str(payload.whatsapp_number) or None
        if shop.whatsapp_number != new_whatsapp:
            shop.whatsapp_number = new_whatsapp
            changed = True

    if "telegram_handle" in provided:
        new_telegram = _safe_str(payload.telegram_handle) or None
        if shop.telegram_handle != new_telegram:
            shop.telegram_handle = new_telegram
            changed = True

    clear_image_requested = bool(
        payload.clear_image or payload.remove_image or payload.delete_image
    )

    if clear_image_requested:
        changed = _clear_shop_image_value(shop) or changed
    elif "image_url" in provided:
        changed = _set_shop_image_value(
            shop,
            _safe_str(payload.image_url) or None,
        ) or changed

    if changed:
        db.add(shop)
        db.commit()
        db.refresh(shop)

        log_trust_event(
            db,
            event_type="marketplace.shop.updated",
            clan_id=resolved_clan_id,
            actor_user_id=int(current_user.id),
            subject_user_id=int(current_user.id),
            loan_id=None,
            guarantor_id=None,
            meta={
                "shop_id": int(shop.id),
                "shop_name": getattr(shop, "name", None),
                "reason": "marketplace_shop_updated",
            },
            commit=False,
            refresh=False,
        )
        db.commit()

    return {
        "ok": True,
        "item": _shop_out(
            db,
            shop,
            privacy_scope=ShopPrivacyScope.OWNER_MANAGEMENT,
        ),
        "detail": "Shop updated.",
    }


@router.post("/shops/{shop_id}/follow")
def follow_marketplace_shop(
    shop_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    shop = (
        db.query(MarketplaceShop)
        .filter(
            MarketplaceShop.id == int(shop_id),
            MarketplaceShop.is_active.is_(True),
        )
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    if int(getattr(shop, "owner_user_id", 0) or 0) == int(current_user.id):
        raise HTTPException(status_code=400, detail="Shop owners cannot follow their own shop")

    if not _current_user_can_see_shop(db=db, shop=shop, user=current_user):
        raise HTTPException(status_code=403, detail="This shop is not visible to this account")

    existing = _shop_follower_row(
        db,
        shop_id=int(shop.id),
        follower_user_id=int(current_user.id),
    )
    if existing:
        follower_count = _shop_follower_count(db, shop_id=int(shop.id))
        return {
            "ok": True,
            "shop_id": int(shop.id),
            "is_following": True,
            "already_following": True,
            "follower_count": follower_count,
            "followers_count": follower_count,
        }

    follower = ShopFollower(
        shop_id=int(shop.id),
        follower_user_id=int(current_user.id),
        created_at=_now_utc(),
    )
    db.add(follower)
    db.flush()
    log_trust_event(
        db,
        event_type="marketplace.shop.followed",
        clan_id=getattr(shop, "clan_id", None),
        actor_user_id=int(current_user.id),
        subject_user_id=int(getattr(shop, "owner_user_id", None) or current_user.id),
        loan_id=None,
        guarantor_id=None,
        meta={
            "reason": "shop_followed",
            "trust_delta": "0.00",
            "shop_id": int(shop.id),
            "shop_name": getattr(shop, "name", None),
            "follower_user_id": int(current_user.id),
            "shop_owner_user_id": getattr(shop, "owner_user_id", None),
            "signal_strength": "weak_social_attention",
            "not_endorsement": True,
            "not_verification": True,
            "not_payment_evidence": True,
        },
        commit=False,
        refresh=False,
    )
    db.commit()

    follower_count = _shop_follower_count(db, shop_id=int(shop.id))
    return {
        "ok": True,
        "shop_id": int(shop.id),
        "is_following": True,
        "already_following": False,
        "follower_count": follower_count,
        "followers_count": follower_count,
    }


@router.delete("/shops/{shop_id}/follow")
def unfollow_marketplace_shop(
    shop_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(shop_id))
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    existing = _shop_follower_row(
        db,
        shop_id=int(shop.id),
        follower_user_id=int(current_user.id),
    )
    if existing:
        db.delete(existing)
        log_trust_event(
            db,
            event_type="marketplace.shop.unfollowed",
            clan_id=getattr(shop, "clan_id", None),
            actor_user_id=int(current_user.id),
            subject_user_id=int(getattr(shop, "owner_user_id", None) or current_user.id),
            loan_id=None,
            guarantor_id=None,
            meta={
                "reason": "shop_unfollowed",
                "trust_delta": "0.00",
                "shop_id": int(shop.id),
                "shop_name": getattr(shop, "name", None),
                "follower_user_id": int(current_user.id),
                "shop_owner_user_id": getattr(shop, "owner_user_id", None),
                "signal_strength": "weak_social_attention",
                "not_endorsement": True,
                "not_verification": True,
                "not_payment_evidence": True,
            },
            commit=False,
            refresh=False,
        )
        db.commit()

    follower_count = _shop_follower_count(db, shop_id=int(shop.id))
    return {
        "ok": True,
        "shop_id": int(shop.id),
        "is_following": False,
        "follower_count": follower_count,
        "followers_count": follower_count,
    }


@router.get("/shops/{shop_id}/followers/count")
def get_marketplace_shop_follower_count(
    shop_id: int,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    shop = (
        db.query(MarketplaceShop)
        .filter(
            MarketplaceShop.id == int(shop_id),
            MarketplaceShop.is_active.is_(True),
        )
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    follower_count = _shop_follower_count(db, shop_id=int(shop.id))
    return {
        "ok": True,
        "shop_id": int(shop.id),
        "follower_count": follower_count,
        "followers_count": follower_count,
    }


@router.get("/shops/{shop_id}/follow-status")
def get_marketplace_shop_follow_status(
    shop_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    shop = (
        db.query(MarketplaceShop)
        .filter(
            MarketplaceShop.id == int(shop_id),
            MarketplaceShop.is_active.is_(True),
        )
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    is_owner = int(getattr(shop, "owner_user_id", 0) or 0) == int(current_user.id)
    can_see_shop = _current_user_can_see_shop(db=db, shop=shop, user=current_user)
    is_following = (
        _shop_follower_row(
            db,
            shop_id=int(shop.id),
            follower_user_id=int(current_user.id),
        )
        is not None
    )
    follower_count = _shop_follower_count(db, shop_id=int(shop.id))

    return {
        "ok": True,
        "shop_id": int(shop.id),
        "is_following": is_following,
        "can_follow": bool(can_see_shop and not is_owner),
        "can_see_shop": can_see_shop,
        "is_owner": is_owner,
        "follower_count": follower_count,
        "followers_count": follower_count,
    }


@router.get("/products")
def list_marketplace_products(
    clan_id: Optional[int] = Query(default=None),
    shop_id: Optional[int] = Query(default=None),
    only_active: bool = Query(default=True),
    include_reposted: bool = Query(default=True),
    include_private_manage: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=300),
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    resolved_clan_id = _resolve_clan_id(
        current_user=current_user,
        db=db,
        explicit_clan_id=clan_id,
        header_clan_id=x_clan_id,
    )
    marketplace_governance_policy = _marketplace_governance_policy_for_clan(
        db,
        clan_id=resolved_clan_id,
    )

    if include_private_manage and shop_id and int(shop_id) > 0:
        shop = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.id == int(shop_id))
            .first()
        )
        if not shop:
            raise HTTPException(status_code=404, detail="Shop not found")

        if not _shop_owner_can_manage(current_user=current_user, shop=shop):
            raise HTTPException(
                status_code=403,
                detail="Only the shop owner can open private shop management items",
            )

        owner_shop_ids = [
            int(row.id)
            for row in (
                db.query(MarketplaceShop.id)
                .filter(
                    MarketplaceShop.owner_user_id == int(shop.owner_user_id),
                    MarketplaceShop.is_active.is_(True),
                )
                .all()
            )
        ]
        if not owner_shop_ids:
            owner_shop_ids = [int(shop_id)]

        q = db.query(MarketplaceProduct).filter(
            MarketplaceProduct.shop_id.in_(owner_shop_ids),
            MarketplaceProduct.clan_id == int(resolved_clan_id),
        )

        if only_active:
            q = q.filter(MarketplaceProduct.is_active.is_(True))

        context_items = (
            q.order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
            .limit(300)
            .all()
        )
        items = _dedupe_active_public_block_products(context_items)[: int(limit)]

        return {
            "items": _products_out(
                db,
                items,
                assignment_products=context_items,
                include_private_sale_details=True,
            ),
            "total": len(items),
            "clan_id": resolved_clan_id,
            "shop_id": int(shop_id),
            "include_private_manage": True,
            "marketplace_governance_policy": marketplace_governance_policy,
        }

    q = db.query(MarketplaceProduct).filter(
        MarketplaceProduct.visibility_mode == VISIBILITY_COMMUNITY
    )

    if only_active:
        q = q.filter(MarketplaceProduct.is_active.is_(True))

    if shop_id and int(shop_id) > 0:
        q = q.filter(MarketplaceProduct.shop_id == int(shop_id))

    items = q.all()

    visible_items: list[MarketplaceProduct] = []
    for item in items:
        if _safe_str(getattr(item, "visibility_mode", None), VISIBILITY_COMMUNITY) != VISIBILITY_COMMUNITY:
            continue

        shop = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.id == int(item.shop_id))
            .first()
        )
        if not shop:
            continue
        if not _shop_is_visible_in_clan(db, shop=shop, clan_id=resolved_clan_id):
            continue
        visible_items.append(item)

    visible_items.sort(
        key=lambda x: (
            x.created_at or _now_utc(),
            x.id or 0,
        ),
        reverse=True,
    )
    visible_context_items = _dedupe_active_public_block_products(visible_items)
    visible_items = visible_context_items[: int(limit)]

    return {
        "items": _products_out(
            db,
            visible_items,
            assignment_products=visible_context_items,
        ),
        "total": len(visible_items),
        "clan_id": resolved_clan_id,
        "marketplace_governance_policy": marketplace_governance_policy,
    }


@router.post("/products")
def create_marketplace_product(
    payload: MarketplaceProductCreateIn,
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    resolved_clan_id = _resolve_clan_id(
        current_user=current_user,
        db=db,
        explicit_clan_id=payload.clan_id,
        header_clan_id=x_clan_id,
    )

    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(payload.shop_id))
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    if int(shop.owner_user_id) != int(current_user.id) and not _is_admin(current_user):
        raise HTTPException(
            status_code=403,
            detail="Only the shop owner can add products",
        )
    membership = _require_active_membership(
        db=db,
        user_id=int(current_user.id),
        clan_id=resolved_clan_id,
    )
    if not _shop_is_visible_in_clan(db, shop=shop, clan_id=int(resolved_clan_id)):
        raise HTTPException(status_code=409, detail="Selected shop is not visible in this community")

    require_domain_marketplace_shops_enabled(db, clan_id=resolved_clan_id)
    marketplace_governance_policy = _require_member_service_listings_enabled(
        db,
        clan_id=resolved_clan_id,
    )
    if not _safe_str(payload.name):
        raise HTTPException(status_code=400, detail="Product name is required")

    visibility_mode = _resolve_visibility_mode(payload.visibility_mode)
    if visibility_mode != VISIBILITY_VAULT and not _safe_str(payload.price):
        raise HTTPException(status_code=400, detail="Product price is required")

    normalized_image_urls = _product_image_urls(payload.image_urls, payload.image_url)
    if visibility_mode != VISIBILITY_VAULT and not normalized_image_urls:
        raise HTTPException(status_code=400, detail="Product image is required")

    if payload.media_enhancement_status == "approved" and not _safe_str(
        payload.enhanced_image_url or payload.image_url or (normalized_image_urls[0] if normalized_image_urls else None)
    ):
        raise HTTPException(
            status_code=422,
            detail="An approved media enhancement must include the enhanced image.",
        )

    verified_video_url = _require_verified_marketplace_video(
        payload.video_url,
        allow_private_vault_video=visibility_mode == VISIBILITY_VAULT,
    )
    verified_original_video_url = _require_verified_marketplace_video_lineage(
        payload.original_video_url
    )
    verified_compatible_original_video_url = _require_verified_compatible_original_video(
        payload.compatible_original_video_url
    )
    verified_enhanced_video_url = _require_verified_prepared_marketplace_video(
        payload.enhanced_video_url
    )
    if payload.video_enhancement_status == "approved":
        if not verified_enhanced_video_url:
            raise HTTPException(
                status_code=422,
                detail="An approved video enhancement must include the enhanced video.",
            )
        if verified_video_url != verified_enhanced_video_url:
            raise HTTPException(
                status_code=422,
                detail="The approved product video must be the enhanced video.",
            )
    if visibility_mode == VISIBILITY_VAULT:
        require_domain_vault_enabled(
            db,
            clan_id=resolved_clan_id,
            actor_user_id=int(current_user.id),
        )
    if visibility_mode == VISIBILITY_VAULT and normalized_image_urls and not is_vault_private_media_reference(normalized_image_urls[0]):
        raise HTTPException(
            status_code=400,
            detail="Vault lesson covers must use protected Vault storage.",
        )


    if _marketplace_listing_requires_review(
        db,
        clan_id=resolved_clan_id,
        membership=membership,
        current_user=current_user,
        policy=marketplace_governance_policy,
    ):
        return _submit_marketplace_listing_for_review(
            db,
            clan_id=resolved_clan_id,
            current_user=current_user,
            membership=membership,
            listing_type="product",
            listing_payload={
                "shop_id": int(shop.id),
                "name": _safe_str(payload.name),
                "description": _safe_str(payload.description) or None,
                "price": _safe_str(payload.price) or None,
                "currency": _safe_str(payload.currency, "NGN") or "NGN",
                "pipeline_credit_price": _safe_str(payload.pipeline_credit_price) or None,
                "image_url": normalized_image_urls[0] if normalized_image_urls else None,
                "image_urls": normalized_image_urls,
                "original_image_url": _safe_str(payload.original_image_url) or None,
                "enhanced_image_url": _safe_str(payload.enhanced_image_url) or None,
                "media_enhancement_status": payload.media_enhancement_status,
                "video_url": verified_video_url,
                "original_video_url": verified_original_video_url,
                "compatible_original_video_url": verified_compatible_original_video_url,
                "enhanced_video_url": verified_enhanced_video_url,
                "video_enhancement_status": payload.video_enhancement_status,
                "visibility_mode": visibility_mode,
                "vault_slot_number": int(payload.vault_slot_number) if payload.vault_slot_number is not None else None,
                "taxonomy_concept_public_ids": payload.taxonomy_concept_public_ids,
            },
            policy=marketplace_governance_policy,
        )

    _require_marketplace_listing_publication_allowed(
        db,
        clan_id=resolved_clan_id,
        membership=membership,
        current_user=current_user,
        policy=marketplace_governance_policy,
    )

    public_block_number = _public_product_block_number(payload.description)

    if visibility_mode == VISIBILITY_COMMUNITY:
        public_product_slots_total = _shop_public_product_slots_total(db, shop=shop)
        replaceable_products = (
            _active_public_products_for_block(
                db,
                shop_id=int(shop.id),
                block_number=int(public_block_number),
            )
            if public_block_number is not None
            else []
        )
        active_product_count = _count_active_products_for_shop(
            db,
            shop_id=int(shop.id),
            visibility_mode=VISIBILITY_COMMUNITY,
        )
        if not _public_product_capacity_allows_write(
            active_product_count=active_product_count,
            replaceable_product_count=len(replaceable_products),
            public_product_slots_total=public_product_slots_total,
            public_block_number=public_block_number,
        ):
            raise HTTPException(
                status_code=400,
                detail=_public_product_capacity_detail(public_product_slots_total),
            )
    else:
        sync_legacy_entitlements_to_blocks(
            db,
            shop_id=int(shop.id),
            owner_user_id=int(current_user.id),
        )
        expire_vault_blocks(db, shop_id=int(shop.id))
        vault_blocks = ensure_vault_blocks(db, shop_id=int(shop.id))
        available_empty_blocks = [
            block
            for block in vault_blocks
            if str(getattr(block, "state", "") or "") in {"active", "inactive", "expired"}
            and getattr(block, "product_id", None) is None
        ]
        if payload.vault_slot_number is not None:
            requested = next(
                (block for block in vault_blocks if int(block.slot_number) == int(payload.vault_slot_number)),
                None,
            )
            if requested is None or str(getattr(requested, "state", "") or "") not in {"active", "inactive", "expired"}:
                raise HTTPException(status_code=403, detail="Selected Vault video category is unavailable.")
            if getattr(requested, "product_id", None) is not None:
                raise HTTPException(
                    status_code=400,
                    detail="Selected Vault block already has private content. Edit that block or choose an empty one.",
                )
            available_empty_blocks = [requested]

        if not available_empty_blocks:
            raise HTTPException(
                status_code=403,
                detail="All six Vault video categories are already in use.",
            )

    product = MarketplaceProduct(
        clan_id=resolved_clan_id,
        shop_id=int(shop.id),
        seller_user_id=int(current_user.id),
        name=_safe_str(payload.name),
        description=_safe_str(payload.description) or None,
        price=_safe_str(payload.price) or None,
        currency=_safe_str(payload.currency, "NGN") or "NGN",
        pipeline_credit_price=_safe_str(payload.pipeline_credit_price) or None,
        image_url=normalized_image_urls[0] if normalized_image_urls else None,
        image_urls_json=_product_image_urls_json(normalized_image_urls),
        original_image_url=_safe_str(payload.original_image_url) or None,
        enhanced_image_url=_safe_str(payload.enhanced_image_url) or None,
        media_enhancement_status=payload.media_enhancement_status,
        media_enhancement_approved_at=(
            _now_utc() if payload.media_enhancement_status == "approved" else None
        ),
        visibility_mode=visibility_mode,
        is_active=True,
        created_at=_now_utc(),
    )

    if hasattr(product, "video_url"):
        setattr(product, "video_url", verified_video_url)
    if hasattr(product, "original_video_url"):
        product.original_video_url = verified_original_video_url
        product.compatible_original_video_url = verified_compatible_original_video_url
        product.enhanced_video_url = verified_enhanced_video_url
        product.video_enhancement_status = payload.video_enhancement_status
        product.video_enhancement_approved_at = (
            _now_utc() if payload.video_enhancement_status == "approved" else None
        )

    try:
        db.add(product)
        db.flush()
        _set_product_taxonomy(
            db,
            product_id=int(product.id),
            concept_public_ids=payload.taxonomy_concept_public_ids,
            mapped_by_user_id=int(current_user.id),
        )
        replaced_public_block_products = 0
        replaced_public_block_reposts = 0
        if visibility_mode == VISIBILITY_COMMUNITY and public_block_number is not None:
            (
                replaced_public_block_products,
                replaced_public_block_reposts,
            ) = _retire_replaced_public_block_products(
                db,
                shop_id=int(shop.id),
                block_number=int(public_block_number),
                keep_product_id=int(product.id),
            )
        if visibility_mode == VISIBILITY_VAULT:
            attach_product_to_vault_block(
                db,
                shop_id=int(shop.id),
                owner_user_id=int(current_user.id),
                product=product,
                slot_number=payload.vault_slot_number,
            )
        db.commit()
        db.refresh(product)
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    log_trust_event(
        db,
        event_type="marketplace.product.created",
        clan_id=resolved_clan_id,
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        loan_id=None,
        guarantor_id=None,
        meta={
            "product_id": int(product.id),
            "shop_id": int(shop.id),
            "name": getattr(product, "name", None),
            "price": product.price,
            "currency": product.currency,
            "image_url": product.image_url,
            "video_url": getattr(product, "video_url", None),
            "visibility_mode": visibility_mode,
            "distribution_slots_total": TOTAL_DISTRIBUTION_SLOTS,
            "distribution_slots_reserved_for_origin_spotlight": ORIGIN_SPOTLIGHT_RESERVED_SLOTS,
            "distribution_slots_remaining": _remaining_distribution_slots(
                db,
                product_id=int(product.id),
            ),
            "shop_product_slots_total": _shop_public_product_slots_total(db, shop=shop),
            "replaced_public_block_products": replaced_public_block_products,
            "replaced_public_block_reposts": replaced_public_block_reposts,
            "reason": "marketplace_product_created",
            "marketplace_governance_policy": marketplace_governance_policy,
        },
        commit=False,
        refresh=False,
    )
    follower_notification_rows: list[Notification] = []
    if visibility_mode == VISIBILITY_COMMUNITY:
        shop_name = _public_identity_name(getattr(shop, "name", None), fallback="A shop you follow")
        product_name = _public_identity_name(getattr(product, "name", None), fallback="a new product")
        follower_notification_rows = _notify_shop_followers(
            db,
            shop=shop,
            kind="marketplace.shop.product_created",
            title=f"{shop_name} posted",
            message=f"{shop_name} posted {product_name}. Open it from your GSN updates.",
            action_url=_shop_public_action_url(
                db,
                shop=shop,
                clan_id=resolved_clan_id,
                product_id=int(product.id),
            ),
            clan_ids=[resolved_clan_id],
        )
    db.commit()
    dispatch_web_push_for_notifications(db, follower_notification_rows)

    return {
        "ok": True,
        "item": _product_out(db, product, include_private_sale_details=True),
        "replaced_public_block_products": replaced_public_block_products,
        "replaced_public_block_reposts": replaced_public_block_reposts,
        "marketplace_governance_policy": marketplace_governance_policy,
    }



@router.get("/listing-review-queue")
def list_marketplace_listing_review_queue(
    clan_id: int = Query(..., ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    membership = _require_active_membership(
        db=db,
        user_id=int(current_user.id),
        clan_id=int(clan_id),
    )
    if not _is_marketplace_listing_officer(
        db,
        clan_id=int(clan_id),
        membership=membership,
        current_user=current_user,
    ):
        raise HTTPException(
            status_code=403,
            detail="Only a community admin can review marketplace listings",
        )

    policy = _require_member_service_listings_enabled(db, clan_id=int(clan_id))
    rows = _pending_marketplace_listing_submission_rows(
        db,
        clan_id=int(clan_id),
        limit=int(limit),
    )
    return {
        "ok": True,
        "engine_ready": True,
        "clan_id": int(clan_id),
        "marketplace_governance_policy": policy,
        "pending_review_count": len(rows),
        "submissions": [
            _submission_to_marketplace_listing_review_item(row) for row in rows
        ],
        "boundary": (
            "This queue contains member-submitted marketplace listings waiting "
            "for a community admin. Approval publishes the shop or product; "
            "rejection records the decision without making it live."
        ),
    }


@router.post("/listing-review-queue/{submission_event_id}/decision")
def decide_marketplace_listing_review_submission(
    submission_event_id: int,
    payload: MarketplaceListingReviewDecisionIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    membership = _require_active_membership(
        db=db,
        user_id=int(current_user.id),
        clan_id=int(payload.clan_id),
    )
    if not _is_marketplace_listing_officer(
        db,
        clan_id=int(payload.clan_id),
        membership=membership,
        current_user=current_user,
    ):
        raise HTTPException(
            status_code=403,
            detail="Only a community admin can review marketplace listings",
        )

    submission = (
        db.query(TrustEvent)
        .filter(
            TrustEvent.id == int(submission_event_id),
            TrustEvent.clan_id == int(payload.clan_id),
            TrustEvent.event_type == MARKETPLACE_LISTING_SUBMISSION_EVENT,
        )
        .first()
    )
    if not submission:
        raise HTTPException(status_code=404, detail="Marketplace listing submission not found")

    decisions = _marketplace_listing_review_decisions_by_submission(
        db,
        clan_id=int(payload.clan_id),
    )
    if int(submission_event_id) in decisions:
        raise HTTPException(status_code=409, detail="This marketplace listing submission has already been reviewed")

    policy = _require_member_service_listings_enabled(db, clan_id=int(payload.clan_id))
    meta = _json_load(getattr(submission, "meta_json", None))
    listing_type = _safe_str(meta.get("listing_type"), "listing")
    listing_payload = meta.get("listing_payload") if isinstance(meta.get("listing_payload"), dict) else {}
    submitter_user_id = int(getattr(submission, "actor_user_id", 0) or 0)
    summary = _marketplace_listing_review_summary(meta)

    published_shop = None
    published_product = None
    publish_event = None
    replaced_public_block_products = 0
    replaced_public_block_reposts = 0
    follower_notifications_created = 0

    if payload.decision == "approve":
        if listing_type == "shop":
            require_domain_marketplace_shops_enabled(db, clan_id=int(payload.clan_id))
            published_shop, publish_event = _publish_marketplace_shop_submission(
                db,
                clan_id=int(payload.clan_id),
                reviewer_user_id=int(current_user.id),
                submitter_user_id=submitter_user_id,
                payload=listing_payload,
                policy=policy,
                submission_event_id=int(submission_event_id),
            )
        elif listing_type == "product":
            require_domain_marketplace_shops_enabled(db, clan_id=int(payload.clan_id))
            (
                published_product,
                publish_event,
                replaced_public_block_products,
                replaced_public_block_reposts,
                follower_notifications_created,
            ) = _publish_marketplace_product_submission(
                db,
                clan_id=int(payload.clan_id),
                reviewer_user_id=int(current_user.id),
                submitter_user_id=submitter_user_id,
                payload=listing_payload,
                policy=policy,
                submission_event_id=int(submission_event_id),
            )
        else:
            raise HTTPException(status_code=422, detail="Unsupported marketplace listing submission type")

    decision_event = log_trust_event(
        db,
        event_type=MARKETPLACE_LISTING_REVIEW_EVENT,
        clan_id=int(payload.clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=submitter_user_id or int(current_user.id),
        meta={
            "source": "marketplace_listing_review",
            "reason": "marketplace_listing_review_decided",
            "submission_event_id": int(submission_event_id),
            "listing_type": listing_type,
            "decision": payload.decision,
            "published_shop_id": int(published_shop.id) if published_shop else None,
            "published_product_id": int(published_product.id) if published_product else None,
            "publish_event_id": int(publish_event.id) if publish_event else None,
            "reviewer_note": _safe_str(payload.reviewer_note) or None,
            "marketplace_governance_policy": policy,
        },
    )
    review_notifications_retired = _retire_marketplace_listing_review_notifications(
        db,
        clan_id=int(payload.clan_id),
        submission_event_id=int(submission_event_id),
    )
    submitter_notification_created = _create_marketplace_listing_review_result_notification(
        db,
        clan_id=int(payload.clan_id),
        submission_event_id=int(submission_event_id),
        submitter_user_id=submitter_user_id,
        decision=payload.decision,
        summary=summary,
    )

    return {
        "ok": True,
        "engine_ready": True,
        "submission_event_id": int(submission_event_id),
        "decision_event_id": int(decision_event.id),
        "decision": payload.decision,
        "listing_type": listing_type,
        "shop": (
            _shop_out(
                db,
                published_shop,
                privacy_scope=ShopPrivacyScope.OWNER_MANAGEMENT,
            )
            if published_shop
            else None
        ),
        "product": _product_out(db, published_product) if published_product else None,
        "notifications_created": int(follower_notifications_created),
        "review_notifications_retired": int(review_notifications_retired),
        "submitter_notification_created": int(submitter_notification_created),
        "replaced_public_block_products": int(replaced_public_block_products),
        "replaced_public_block_reposts": int(replaced_public_block_reposts),
        "marketplace_governance_policy": policy,
        "message": (
            "Marketplace listing approved and published."
            if payload.decision == "approve"
            else "Marketplace listing rejected. The decision was recorded without publishing it."
        ),
    }
@router.put("/products/{product_id}")
@router.patch("/products/{product_id}")
def update_marketplace_product(
    product_id: int,
    payload: MarketplaceProductUpdateIn,
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(product_id))
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    if not _product_owner_can_manage(db=db, current_user=current_user, product=product):
        raise HTTPException(status_code=403, detail="Only the shop owner can update this product")

    resolved_clan_id = _resolve_existing_marketplace_clan_id(
        current_user=current_user,
        db=db,
        stored_clan_id=int(product.clan_id or 0),
        explicit_clan_id=payload.clan_id,
        header_clan_id=x_clan_id,
    )

    _require_active_membership(
        db=db,
        user_id=int(current_user.id),
        clan_id=int(product.clan_id),
    )
    if int(resolved_clan_id) != int(product.clan_id):
        raise HTTPException(status_code=409, detail="Selected community does not own this product")
    require_domain_marketplace_shops_enabled(db, clan_id=resolved_clan_id)

    provided = _provided_model_fields(payload)
    changed = False
    removed_reposts = 0
    previous_shop_id = int(product.shop_id)
    previous_price = _safe_str(getattr(product, "price", None))
    previous_currency = _safe_str(getattr(product, "currency", None))
    previous_visibility = _safe_str(
        getattr(product, "visibility_mode", None),
        VISIBILITY_COMMUNITY,
    )
    previous_active = bool(getattr(product, "is_active", True))
    previous_public_block_number = _public_product_block_number(
        getattr(product, "description", None)
    )
    replaced_vault_video_url: Optional[str] = None
    current_visibility = _safe_str(
        getattr(product, "visibility_mode", None),
        VISIBILITY_COMMUNITY,
    )
    target_visibility = current_visibility
    if "visibility_mode" in provided and payload.visibility_mode is not None:
        target_visibility = _resolve_visibility_mode(payload.visibility_mode)

    target_shop_id = int(product.shop_id)
    if "shop_id" in provided and payload.shop_id is not None and int(payload.shop_id) != int(product.shop_id):
        shop = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.id == int(payload.shop_id))
            .first()
        )
        if not shop:
            raise HTTPException(status_code=404, detail="Target shop not found")
        if not _shop_owner_can_manage(current_user=current_user, shop=shop):
            raise HTTPException(status_code=403, detail="You cannot move this product to that shop")
        if not _shop_is_visible_in_clan(db, shop=shop, clan_id=int(product.clan_id)):
            raise HTTPException(status_code=409, detail="Target shop is not visible in this product's community")
        product.shop_id = int(payload.shop_id)
        target_shop_id = int(payload.shop_id)
        changed = True

    if "name" in provided and payload.name is not None:
        new_name = _safe_str(payload.name)
        if not new_name:
            raise HTTPException(status_code=400, detail="Product name cannot be empty")
        if product.name != new_name:
            product.name = new_name
            changed = True

    if "description" in provided:
        new_description = _safe_str(payload.description) or None
        if product.description != new_description:
            product.description = new_description
            changed = True

    if "price" in provided:
        new_price = _safe_str(payload.price) or None
        if product.price != new_price:
            product.price = new_price
            changed = True

    if "currency" in provided and payload.currency is not None:
        new_currency = _safe_str(payload.currency) or "NGN"
        if product.currency != new_currency:
            product.currency = new_currency
            changed = True

    if "pipeline_credit_price" in provided:
        new_pipeline_credit_price = _safe_str(payload.pipeline_credit_price) or None
        if getattr(product, "pipeline_credit_price", None) != new_pipeline_credit_price:
            product.pipeline_credit_price = new_pipeline_credit_price
            changed = True

    clear_image_requested = bool(
        payload.clear_image or payload.remove_image or payload.delete_image
    )
    if clear_image_requested:
        if getattr(product, "image_url", None) is not None:
            product.image_url = None
            changed = True
        if getattr(product, "image_urls_json", None) is not None:
            product.image_urls_json = None
            changed = True
    elif "image_urls" in provided:
        next_image_urls = _product_image_urls(payload.image_urls, payload.image_url)
        if not next_image_urls:
            raise HTTPException(status_code=400, detail="Product image is required")
        next_image_url = next_image_urls[0]
        next_image_urls_json = _product_image_urls_json(next_image_urls)
        if getattr(product, "image_url", None) != next_image_url:
            product.image_url = next_image_url
            changed = True
        if getattr(product, "image_urls_json", None) != next_image_urls_json:
            product.image_urls_json = next_image_urls_json
            changed = True
    elif "image_url" in provided:
        new_image = _safe_str(payload.image_url) or None
        if getattr(product, "image_url", None) != new_image:
            product.image_url = new_image
            changed = True
        existing_image_urls = _product_image_urls(
            getattr(product, "image_urls_json", None),
            getattr(product, "image_url", None),
        )
        next_image_urls = ([new_image] + existing_image_urls[1:]) if new_image else []
        next_image_urls_json = _product_image_urls_json(next_image_urls)
        if getattr(product, "image_urls_json", None) != next_image_urls_json:
            product.image_urls_json = next_image_urls_json
            changed = True

    if "original_image_url" in provided:
        new_original = _safe_str(payload.original_image_url) or None
        if getattr(product, "original_image_url", None) != new_original:
            product.original_image_url = new_original
            changed = True

    if "enhanced_image_url" in provided:
        new_enhanced = _safe_str(payload.enhanced_image_url) or None
        if getattr(product, "enhanced_image_url", None) != new_enhanced:
            product.enhanced_image_url = new_enhanced
            changed = True

    if "media_enhancement_status" in provided and payload.media_enhancement_status:
        next_media_status = payload.media_enhancement_status
        if next_media_status == "approved":
            approved_image = _safe_str(
                payload.enhanced_image_url or getattr(product, "enhanced_image_url", None)
            )
            if not approved_image:
                raise HTTPException(
                    status_code=422,
                    detail="An approved media enhancement must include the enhanced image.",
                )
            if getattr(product, "image_url", None) != approved_image:
                product.image_url = approved_image
                changed = True
            existing_image_urls = _product_image_urls(
                getattr(product, "image_urls_json", None),
                getattr(product, "image_url", None),
            )
            next_image_urls = [approved_image, *existing_image_urls[1:]]
            next_image_urls_json = _product_image_urls_json(next_image_urls)
            if getattr(product, "image_urls_json", None) != next_image_urls_json:
                product.image_urls_json = next_image_urls_json
                changed = True
            product.media_enhancement_approved_at = _now_utc()
        elif next_media_status == "reverted":
            original_image = _safe_str(getattr(product, "original_image_url", None))
            if not original_image:
                raise HTTPException(
                    status_code=409,
                    detail="This listing has no retained original media to restore.",
                )
            if getattr(product, "image_url", None) != original_image:
                product.image_url = original_image
                changed = True
            existing_image_urls = _product_image_urls(
                getattr(product, "image_urls_json", None),
                getattr(product, "image_url", None),
            )
            next_image_urls = [original_image, *existing_image_urls[1:]]
            next_image_urls_json = _product_image_urls_json(next_image_urls)
            if getattr(product, "image_urls_json", None) != next_image_urls_json:
                product.image_urls_json = next_image_urls_json
                changed = True
            product.media_enhancement_reverted_at = _now_utc()
        if getattr(product, "media_enhancement_status", None) != next_media_status:
            product.media_enhancement_status = next_media_status
            changed = True

    if "original_video_url" in provided:
        new_original_video = _require_verified_marketplace_video_lineage(
            payload.original_video_url
        )
        if getattr(product, "original_video_url", None) != new_original_video:
            product.original_video_url = new_original_video
            changed = True

    if "compatible_original_video_url" in provided:
        new_compatible_original_video = _require_verified_compatible_original_video(
            payload.compatible_original_video_url
        )
        if (
            getattr(product, "compatible_original_video_url", None)
            != new_compatible_original_video
        ):
            product.compatible_original_video_url = new_compatible_original_video
            changed = True

    if "enhanced_video_url" in provided:
        new_enhanced_video = _require_verified_prepared_marketplace_video(
            payload.enhanced_video_url
        )
        if getattr(product, "enhanced_video_url", None) != new_enhanced_video:
            product.enhanced_video_url = new_enhanced_video
            changed = True

    if "taxonomy_concept_public_ids" in provided:
        changed = True

    if hasattr(product, "video_url") and "video_url" in provided:
        previous_video_url = _safe_str(getattr(product, "video_url", None)) or None
        new_video = _safe_str(payload.video_url) or None
        if getattr(product, "video_url", None) != new_video:
            new_video = _require_verified_marketplace_video(
                new_video,
                allow_private_vault_video=target_visibility == VISIBILITY_VAULT,
            )
            if current_visibility == VISIBILITY_VAULT and target_visibility == VISIBILITY_VAULT:
                obligations = vault_media_replacement_obligations(
                    db,
                    product_id=int(product.id),
                )
                if obligations:
                    raise HTTPException(
                        status_code=409,
                        detail={
                            "code": "vault_media_replacement_protected",
                            "message": (
                                "This Vault video has active customer access or an unresolved protected trade. "
                                "Wait for the obligation to expire or use an approved rights-preserving replacement."
                            ),
                            "obligations": obligations,
                        },
                    )
            setattr(product, "video_url", new_video)
            if is_vault_private_video_reference(previous_video_url):
                replaced_vault_video_url = previous_video_url
            changed = True

    if "video_enhancement_status" in provided and payload.video_enhancement_status:
        next_video_status = payload.video_enhancement_status
        if next_video_status == "approved":
            approved_video = _require_verified_prepared_marketplace_video(
                payload.enhanced_video_url or getattr(product, "enhanced_video_url", None)
            )
            if not approved_video:
                raise HTTPException(
                    status_code=422,
                    detail="An approved video enhancement must include the enhanced video.",
                )
            if getattr(product, "video_url", None) != approved_video:
                product.video_url = approved_video
                changed = True
            product.video_enhancement_approved_at = _now_utc()
        elif next_video_status == "reverted":
            original_video = _require_verified_marketplace_video_lineage(
                getattr(product, "original_video_url", None)
            )
            if not original_video:
                raise HTTPException(
                    status_code=409,
                    detail="This listing has no retained original video to restore.",
                )
            compatible_original_video = _safe_str(
                getattr(product, "compatible_original_video_url", None)
            )
            if compatible_original_video:
                compatible_original_video = _require_verified_compatible_original_video(
                    compatible_original_video
                )
            else:
                compatible_original_video = (
                    original_video
                    if (
                        original_video.lower().endswith(".mp4")
                        and is_verified_marketplace_video_lineage_url(original_video)
                    )
                    else None
                )
            if not compatible_original_video:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "This listing has no browser-compatible retained original video. "
                        "Upload the original again to create one."
                    ),
                )
            if getattr(product, "video_url", None) != compatible_original_video:
                product.video_url = compatible_original_video
                changed = True
            product.video_enhancement_reverted_at = _now_utc()
        if getattr(product, "video_enhancement_status", None) != next_video_status:
            product.video_enhancement_status = next_video_status
            changed = True

    current_active = bool(getattr(product, "is_active", True))
    soft_remove_requested = (
        payload.archived is True
        or payload.is_active is False
        or _safe_str(payload.status).lower() in {"removed", "archived", "deleted", "inactive"}
    )
    restore_requested = (
        not soft_remove_requested
        and (
            payload.is_active is True
            or _safe_str(payload.status).lower() in {"active", "restore", "restored", "live"}
        )
    )
    target_active = False if soft_remove_requested else True if restore_requested else current_active
    target_public_block_number = (
        _public_product_block_number(getattr(product, "description", None))
        if target_visibility == VISIBILITY_COMMUNITY
        else None
    )
    replaced_public_block_products = 0
    replaced_public_block_reposts = 0

    if target_active and target_visibility == VISIBILITY_COMMUNITY:
        target_shop = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.id == int(target_shop_id))
            .first()
        )
        public_product_slots_total = _shop_public_product_slots_total(db, shop=target_shop)
        replaceable_products = (
            _active_public_products_for_block(
                db,
                shop_id=int(target_shop_id),
                block_number=int(target_public_block_number),
                exclude_product_id=int(product.id),
            )
            if target_public_block_number is not None
            else []
        )
        active_product_count = _count_active_products_for_shop(
            db,
            shop_id=int(target_shop_id),
            visibility_mode=VISIBILITY_COMMUNITY,
            exclude_product_id=int(product.id),
        )
        if not _public_product_capacity_allows_write(
            active_product_count=active_product_count,
            replaceable_product_count=len(replaceable_products),
            public_product_slots_total=public_product_slots_total,
            public_block_number=target_public_block_number,
            existing_product_keeps_slot=(
                previous_active
                and previous_visibility in {VISIBILITY_COMMUNITY, "public", "community"}
                and int(previous_shop_id) == int(target_shop_id)
                and previous_public_block_number is not None
                and int(previous_public_block_number) == int(target_public_block_number or 0)
            ),
        ):
            raise HTTPException(
                status_code=400,
                detail=_public_product_capacity_detail(public_product_slots_total),
            )
    elif target_active:
        require_domain_vault_enabled(
            db,
            clan_id=resolved_clan_id,
            actor_user_id=int(current_user.id),
        )
        sync_legacy_entitlements_to_blocks(
            db,
            shop_id=int(target_shop_id),
            owner_user_id=int(current_user.id),
        )
        expire_vault_blocks(db, shop_id=int(target_shop_id))
        vault_blocks = ensure_vault_blocks(db, shop_id=int(target_shop_id))
        current_block = next(
            (
                block
                for block in vault_blocks
                if getattr(block, "product_id", None) is not None
                and int(block.product_id) == int(product.id)
            ),
            None,
        )
        if payload.vault_slot_number is not None:
            requested = next(
                (block for block in vault_blocks if int(block.slot_number) == int(payload.vault_slot_number)),
                None,
            )
            if requested is None or str(getattr(requested, "state", "") or "") not in {"active", "inactive", "expired"}:
                raise HTTPException(status_code=403, detail="Selected Vault video category is unavailable.")
            if (
                getattr(requested, "product_id", None) is not None
                and int(requested.product_id) != int(product.id)
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Selected Vault block already has private content. Edit that block or choose an empty one.",
                )
        active_empty_exists = any(
            str(getattr(block, "state", "") or "") in {"active", "inactive", "expired"}
            and getattr(block, "product_id", None) is None
            for block in vault_blocks
        )
        if current_block is None and not active_empty_exists and payload.vault_slot_number is None:
            raise HTTPException(
                status_code=403,
                detail="All six Vault video categories are already in use.",
            )
        if (
            payload.vault_slot_number is not None
            and current_block is not None
            and int(current_block.slot_number) != int(payload.vault_slot_number)
        ):
            changed = True

    if target_visibility != current_visibility:
        if target_visibility == VISIBILITY_VAULT:
            removed_reposts += _remove_product_reposts(db, product_id=int(product.id))
        product.visibility_mode = target_visibility
        changed = True

    if (
        target_visibility == VISIBILITY_VAULT
        and ("image_url" in provided or "image_urls" in provided)
        and not is_vault_private_media_reference(getattr(product, "image_url", None))
    ):
        raise HTTPException(
            status_code=400,
            detail="Vault lesson covers must use protected Vault storage.",
        )

    if soft_remove_requested and bool(getattr(product, "is_active", True)):
        product.is_active = False
        removed_reposts += _remove_product_reposts(db, product_id=int(product.id))
        changed = True
    elif restore_requested and not bool(getattr(product, "is_active", True)):
        product.is_active = True
        changed = True

    if changed:
        follower_notification_rows: list[Notification] = []
        try:
            db.add(product)
            db.flush()
            _set_product_taxonomy(
                db,
                product_id=int(product.id),
                concept_public_ids=payload.taxonomy_concept_public_ids,
                mapped_by_user_id=int(current_user.id),
            )

            if target_visibility == VISIBILITY_VAULT and bool(getattr(product, "is_active", True)):
                attach_product_to_vault_block(
                    db,
                    shop_id=int(target_shop_id),
                    owner_user_id=int(current_user.id),
                    product=product,
                    slot_number=payload.vault_slot_number,
                )
            elif current_visibility == VISIBILITY_VAULT or target_visibility == VISIBILITY_VAULT:
                archive_vault_offer_for_product(db, product_id=int(product.id))
            if replaced_vault_video_url:
                queue_marketplace_media_deletions(
                    db,
                    media_urls=[replaced_vault_video_url],
                    source="vault_video_replaced",
                )
            if (
                target_visibility == VISIBILITY_COMMUNITY
                and target_public_block_number is not None
                and bool(getattr(product, "is_active", True))
            ):
                (
                    replaced_public_block_products,
                    replaced_public_block_reposts,
                ) = _retire_replaced_public_block_products(
                    db,
                    shop_id=int(target_shop_id),
                    block_number=int(target_public_block_number),
                    keep_product_id=int(product.id),
                )
                removed_reposts += replaced_public_block_reposts

            event_type = "marketplace.product.updated"
            reason = "marketplace_product_updated"
            if soft_remove_requested:
                event_type = "marketplace.product.removed"
                reason = "marketplace_product_removed"
            elif restore_requested:
                event_type = "marketplace.product.restored"
                reason = "marketplace_product_restored"

            log_trust_event(
                db,
                event_type=event_type,
                clan_id=resolved_clan_id,
                actor_user_id=int(current_user.id),
                subject_user_id=int(current_user.id),
                loan_id=None,
                guarantor_id=None,
                meta={
                    "product_id": int(product.id),
                    "shop_id": int(product.shop_id),
                    "visibility_mode": _safe_str(getattr(product, "visibility_mode", None), VISIBILITY_COMMUNITY),
                    "removed_reposts": removed_reposts,
                    "replaced_public_block_products": replaced_public_block_products,
                    "replaced_public_block_reposts": replaced_public_block_reposts,
                    "image_url": getattr(product, "image_url", None),
                    "reason": reason,
                },
                commit=False,
                refresh=False,
            )
            major_public_offer_update = (
                target_active
                and target_visibility == VISIBILITY_COMMUNITY
                and not soft_remove_requested
                and (
                    previous_price != _safe_str(getattr(product, "price", None))
                    or previous_currency != _safe_str(getattr(product, "currency", None))
                    or previous_visibility != target_visibility
                    or previous_shop_id != int(product.shop_id)
                    or (not previous_active and bool(getattr(product, "is_active", True)))
                )
            )
            if major_public_offer_update:
                notify_shop = (
                    db.query(MarketplaceShop)
                    .filter(MarketplaceShop.id == int(product.shop_id))
                    .first()
                )
                if notify_shop:
                    shop_name = _public_identity_name(
                        getattr(notify_shop, "name", None),
                        fallback="A shop you follow",
                    )
                    product_name = _public_identity_name(
                        getattr(product, "name", None),
                        fallback="a shop offer",
                    )
                    follower_notification_rows = _notify_shop_followers(
                        db,
                        shop=notify_shop,
                        kind="marketplace.shop.product_updated",
                        title=f"{shop_name} updated a post",
                        message=f"{shop_name} updated {product_name}. Open it from your GSN updates.",
                        action_url=_shop_public_action_url(
                            db,
                            shop=notify_shop,
                            clan_id=resolved_clan_id,
                            product_id=int(product.id),
                        ),
                        clan_ids=[resolved_clan_id],
                    )
            db.commit()
            dispatch_web_push_for_notifications(db, follower_notification_rows)
            db.refresh(product)
        except ValueError as exc:
            db.rollback()
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "ok": True,
        "item": _product_out(db, product, include_private_sale_details=True),
        "removed_reposts": removed_reposts,
        "replaced_public_block_products": replaced_public_block_products,
        "replaced_public_block_reposts": replaced_public_block_reposts,
        "detail": (
            "Product restored to visible blocks."
            if restore_requested
            else "Product updated."
            if not soft_remove_requested
            else "Product removed from visible blocks."
        ),
    }


@router.post("/products/{product_id}/archive")
def reject_legacy_product_archive(
    product_id: int,
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(product_id))
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    _exact_product_shop_owner_or_403(
        db=db,
        current_user=current_user,
        product=product,
    )
    requested_clan_id = _safe_int(x_clan_id, 0)
    if x_clan_id is not None and requested_clan_id <= 0:
        raise HTTPException(status_code=400, detail="X-Clan-Id must be a positive integer")
    if requested_clan_id > 0 and requested_clan_id != int(product.clan_id):
        raise HTTPException(status_code=409, detail="Selected community does not own this product")
    raise HTTPException(
        status_code=409,
        detail=(
            "Reversible archive is no longer supported. Use the owner-confirmed "
            "permanent delete action."
        ),
    )


@router.delete("/products/{product_id}")
@router.post("/products/{product_id}/delete")
def delete_marketplace_product(
    product_id: int,
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(product_id))
        .with_for_update()
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    _exact_product_shop_owner_or_403(
        db=db,
        current_user=current_user,
        product=product,
        lock=True,
    )
    resolved_clan_id = int(product.clan_id)
    requested_clan_id = _safe_int(x_clan_id, 0)
    if x_clan_id is not None and requested_clan_id <= 0:
        raise HTTPException(status_code=400, detail="X-Clan-Id must be a positive integer")
    if requested_clan_id > 0 and requested_clan_id != resolved_clan_id:
        raise HTTPException(status_code=409, detail="Selected community does not own this product")

    removed_reposts = _remove_product_reposts(db, product_id=int(product.id))
    retired_vault_payload, vault_media_urls = _retire_deleted_product_vault_payload(
        db,
        product_id=int(product.id),
    )
    retired_spotlight_payload, spotlight_task_ids = (
        compact_spotlight_payloads_for_deleted_product(
            db,
            product_id=int(product.id),
        )
    )
    detached_history_references = _detach_product_history_references(
        db,
        product_id=int(product.id),
    )
    snapshot = _product_out(db, product)
    product_voice = (
        db.query(ShopVoiceAttachment)
        .filter(
            ShopVoiceAttachment.parent_kind == SHOP_VOICE_PRODUCT,
            ShopVoiceAttachment.parent_id == int(product.id),
        )
        .first()
    )
    product_voice_url = (
        f"/uploads/{PRIVATE_SHOP_VOICE_DIRECTORY}/{product_voice.storage_key}"
        if product_voice is not None and product_voice.deleted_at is None
        else ""
    )
    media_urls = list(
        dict.fromkeys(
            value
            for value in (
                _safe_str(getattr(product, "image_url", None)),
                *_product_image_urls(getattr(product, "image_urls_json", None)),
                _safe_str(getattr(product, "original_image_url", None)),
                _safe_str(getattr(product, "enhanced_image_url", None)),
                _safe_str(getattr(product, "video_url", None)),
                _safe_str(getattr(product, "original_video_url", None)),
                _safe_str(getattr(product, "compatible_original_video_url", None)),
                _safe_str(getattr(product, "enhanced_video_url", None)),
                product_voice_url,
                *vault_media_urls,
            )
            if value
        )
    )
    if product_voice is not None:
        db.delete(product_voice)
    queued_media = queue_marketplace_media_deletions(
        db,
        media_urls=media_urls,
        source="deleted_marketplace_product",
    )
    media_task_ids = list(
        dict.fromkeys([*spotlight_task_ids, *queued_media["task_ids"]])
    )
    spotlight_retirement_audit = {
        key: value
        for key, value in retired_spotlight_payload.items()
        if key != "media_cleanup"
    }
    db.delete(product)
    log_trust_event(
        db,
        event_type="marketplace.product.removed",
        clan_id=resolved_clan_id,
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        loan_id=None,
        guarantor_id=None,
        meta={
            "product_id": int(snapshot["id"]),
            "shop_id": int(snapshot["shop_id"]),
            "visibility_mode": snapshot.get("visibility_mode"),
            "removed_reposts": removed_reposts,
            "retired_vault_payload": retired_vault_payload,
            "retired_spotlight_payload": spotlight_retirement_audit,
            "detached_history_references": detached_history_references,
            "voice_attachment_removed": product_voice is not None,
            "reason": "marketplace_product_deleted_hard",
        },
        commit=False,
        refresh=False,
    )
    db.commit()

    media_cleanup = [
        *retired_spotlight_payload.get("media_cleanup", []),
        *queued_media["immediate"],
    ]
    try:
        media_cleanup.extend(
            process_marketplace_media_deletion_tasks(
                db,
                task_ids=media_task_ids,
                limit=max(len(media_task_ids), 1),
            )
        )
    except Exception:
        db.rollback()
        media_cleanup.append(
            {
                "media_url": None,
                "status": "queued_for_retry",
                "provider": None,
                "queued_tasks": len(media_task_ids),
            }
        )

    return {
        "ok": True,
        "item": snapshot,
        "removed_reposts": removed_reposts,
        "retired_vault_payload": retired_vault_payload,
        "retired_spotlight_payload": retired_spotlight_payload,
        "detached_history_references": detached_history_references,
        "permanent_delete": True,
        "media_cleanup": media_cleanup,
        "detail": "Product permanently deleted.",
    }


def _get_saveable_product(db: Session, *, product_id: int, current_user: User) -> tuple[MarketplaceProduct, MarketplaceShop]:
    product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(product_id), MarketplaceProduct.is_active.is_(True))
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(product.shop_id), MarketplaceShop.is_active.is_(True))
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")
    if int(shop.owner_user_id) == int(current_user.id):
        raise HTTPException(status_code=403, detail="Shop owners cannot save their own products")
    if _resolve_visibility_mode(getattr(product, "visibility_mode", None)) != VISIBILITY_COMMUNITY:
        raise HTTPException(status_code=404, detail="Product not found")
    privacy_decision = resolve_shop_privacy_decision(
        db,
        owner_user_id=int(shop.owner_user_id),
        scope=ShopPrivacyScope.UNAUTHENTICATED_PUBLIC,
        shop_active=bool(shop.is_active),
    )
    if not privacy_decision.shop_visible:
        raise HTTPException(status_code=404, detail="Product not found")
    return product, shop


@router.get("/products/saved")
def list_saved_marketplace_products(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    rows = (
        db.query(MarketplaceProduct)
        .join(MarketplaceProductSave, MarketplaceProductSave.product_id == MarketplaceProduct.id)
        .filter(MarketplaceProductSave.user_id == int(current_user.id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .order_by(MarketplaceProductSave.created_at.desc(), MarketplaceProductSave.id.desc())
        .all()
    )
    return {"ok": True, "products": _products_out(db, rows, saved_product_ids={int(row.id) for row in rows})}


@router.post("/products/{product_id}/save")
def save_marketplace_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    product, shop = _get_saveable_product(db, product_id=product_id, current_user=current_user)
    existing = (
        db.query(MarketplaceProductSave)
        .filter(
            MarketplaceProductSave.product_id == int(product.id),
            MarketplaceProductSave.user_id == int(current_user.id),
        )
        .first()
    )
    if existing:
        return {"ok": True, "saved": True, "already_saved": True, "product_id": int(product.id)}
    db.add(MarketplaceProductSave(product_id=int(product.id), user_id=int(current_user.id)))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return {"ok": True, "saved": True, "already_saved": True, "product_id": int(product.id)}
    return {"ok": True, "saved": True, "product_id": int(product.id), "shop_id": int(shop.id)}


@router.delete("/products/{product_id}/save")
def unsave_marketplace_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    row = (
        db.query(MarketplaceProductSave)
        .filter(
            MarketplaceProductSave.product_id == int(product_id),
            MarketplaceProductSave.user_id == int(current_user.id),
        )
        .first()
    )
    if row:
        db.delete(row)
        db.commit()
    return {"ok": True, "saved": False, "product_id": int(product_id)}
@router.get("/products/liked")
def list_liked_marketplace_products(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    rows = (
        db.query(MarketplaceProduct)
        .join(MarketplaceProductLike, MarketplaceProductLike.product_id == MarketplaceProduct.id)
        .filter(MarketplaceProductLike.user_id == int(current_user.id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .order_by(MarketplaceProductLike.created_at.desc(), MarketplaceProductLike.id.desc())
        .all()
    )
    return {"ok": True, "products": _products_out(db, rows)}


@router.put("/products/{product_id}/like")
def like_marketplace_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    product, shop = _get_saveable_product(db, product_id=product_id, current_user=current_user)
    existing = (
        db.query(MarketplaceProductLike)
        .filter(
            MarketplaceProductLike.product_id == int(product.id),
            MarketplaceProductLike.user_id == int(current_user.id),
        )
        .first()
    )
    if existing:
        return {"ok": True, "liked": True, "already_liked": True, "product_id": int(product.id)}
    db.add(MarketplaceProductLike(product_id=int(product.id), user_id=int(current_user.id)))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return {"ok": True, "liked": True, "already_liked": True, "product_id": int(product.id)}
    return {"ok": True, "liked": True, "product_id": int(product.id), "shop_id": int(shop.id)}


@router.delete("/products/{product_id}/like")
def unlike_marketplace_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    row = (
        db.query(MarketplaceProductLike)
        .filter(
            MarketplaceProductLike.product_id == int(product_id),
            MarketplaceProductLike.user_id == int(current_user.id),
        )
        .first()
    )
    if row:
        db.delete(row)
        db.commit()
    return {"ok": True, "liked": False, "product_id": int(product_id)}


def _get_engageable_spotlight_campaign(
    db: Session,
    *,
    campaign_id: int,
    current_user: User,
) -> SpotlightCampaign:
    campaign = db.get(SpotlightCampaign, int(campaign_id))
    if not campaign:
        raise HTTPException(status_code=404, detail="Spotlight advert not found")
    if int(campaign.owner_user_id) == int(current_user.id):
        raise HTTPException(
            status_code=403,
            detail="Advertisers cannot use viewer actions on their own Spotlight adverts",
        )
    if (
        _safe_str(getattr(campaign, "status", None)) != SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE
        or _safe_str(getattr(campaign, "serving_status", None), SPOTLIGHT_SERVING)
        != SPOTLIGHT_SERVING
    ):
        raise HTTPException(status_code=404, detail="Spotlight advert not found")
    return campaign


def _spotlight_campaign_preference(
    db: Session,
    *,
    campaign_id: int,
    user_id: int,
) -> Optional[SpotlightCampaignPreference]:
    return (
        db.query(SpotlightCampaignPreference)
        .filter(
            SpotlightCampaignPreference.campaign_id == int(campaign_id),
            SpotlightCampaignPreference.user_id == int(user_id),
        )
        .first()
    )


def _write_spotlight_campaign_preference(
    db: Session,
    *,
    campaign_id: int,
    user_id: int,
    field: Literal["saved", "liked", "hidden"],
    enabled: bool,
) -> SpotlightCampaignPreference | None:
    row = _spotlight_campaign_preference(
        db,
        campaign_id=campaign_id,
        user_id=user_id,
    )
    if row is None and enabled:
        row = SpotlightCampaignPreference(
            campaign_id=int(campaign_id),
            user_id=int(user_id),
        )
        db.add(row)
    if row is None:
        return None
    setattr(row, field, bool(enabled))
    row.updated_at = _now_utc()
    if not bool(row.saved) and not bool(row.liked) and not bool(row.hidden):
        db.delete(row)
        return None
    return row


def _commit_spotlight_campaign_preference(
    db: Session,
    *,
    campaign_id: int,
    user_id: int,
    field: Literal["saved", "liked", "hidden"],
    enabled: bool,
) -> None:
    _write_spotlight_campaign_preference(
        db,
        campaign_id=campaign_id,
        user_id=user_id,
        field=field,
        enabled=enabled,
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        _write_spotlight_campaign_preference(
            db,
            campaign_id=campaign_id,
            user_id=user_id,
            field=field,
            enabled=enabled,
        )
        db.commit()


@router.get("/spotlight-adverts/preferences")
def list_spotlight_advert_preferences(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    rows = (
        db.query(SpotlightCampaignPreference)
        .filter(SpotlightCampaignPreference.user_id == int(current_user.id))
        .filter(
            or_(
                SpotlightCampaignPreference.saved.is_(True),
                SpotlightCampaignPreference.liked.is_(True),
                SpotlightCampaignPreference.hidden.is_(True),
            )
        )
        .order_by(
            SpotlightCampaignPreference.updated_at.desc(),
            SpotlightCampaignPreference.id.desc(),
        )
        .limit(200)
        .all()
    )
    saved_campaign_ids = [int(row.campaign_id) for row in rows if bool(row.saved)]
    liked_campaign_ids = [int(row.campaign_id) for row in rows if bool(row.liked)]
    hidden_campaign_ids = [int(row.campaign_id) for row in rows if bool(row.hidden)]
    saved_adverts: list[Dict[str, Any]] = []
    for row in rows:
        if not bool(row.saved):
            continue
        broadcast = (
            db.query(MarketplaceBroadcast)
            .filter(MarketplaceBroadcast.spotlight_campaign_id == int(row.campaign_id))
            .order_by(
                MarketplaceBroadcast.content_version.desc(),
                MarketplaceBroadcast.created_at.desc(),
                MarketplaceBroadcast.id.desc(),
            )
            .first()
        )
        if broadcast is None:
            continue
        advert = _broadcast_out(db, broadcast)
        advert["saved_at"] = row.updated_at.isoformat() if row.updated_at else None
        saved_adverts.append(advert)
    return {
        "ok": True,
        "saved_campaign_ids": saved_campaign_ids,
        "liked_campaign_ids": liked_campaign_ids,
        "hidden_campaign_ids": hidden_campaign_ids,
        "saved_adverts": saved_adverts,
    }


def _hidden_spotlight_campaign_ids(db: Session, *, user_id: Optional[int]) -> set[int]:
    if user_id is None or int(user_id) <= 0:
        return set()
    return {
        int(row[0])
        for row in (
            db.query(SpotlightCampaignPreference.campaign_id)
            .filter(SpotlightCampaignPreference.user_id == int(user_id))
            .filter(SpotlightCampaignPreference.hidden.is_(True))
            .all()
        )
        if int(row[0] or 0) > 0
    }


def _get_paid_spotlight_advert(
    db: Session,
    *,
    campaign_id: int,
    current_user: User,
    broadcast_id: Optional[int] = None,
) -> tuple[SpotlightCampaign, MarketplaceBroadcast]:
    campaign = _get_engageable_spotlight_campaign(
        db,
        campaign_id=campaign_id,
        current_user=current_user,
    )
    broadcast = (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.spotlight_campaign_id == int(campaign.id))
        .filter(
            MarketplaceBroadcast.id == int(broadcast_id)
            if broadcast_id is not None
            else MarketplaceBroadcast.serving_status == SPOTLIGHT_SERVING
        )
        .order_by(
            MarketplaceBroadcast.content_version.desc(),
            MarketplaceBroadcast.created_at.desc(),
            MarketplaceBroadcast.id.desc(),
        )
        .first()
    )
    if broadcast is None:
        raise HTTPException(status_code=404, detail="Spotlight advert not found")
    if _safe_str(getattr(broadcast, "priority_mode", None), SPOTLIGHT_FREE).lower() != SPOTLIGHT_PAID:
        raise HTTPException(
            status_code=409,
            detail="Viewer moderation controls are available for paid Spotlight adverts only",
        )
    return campaign, broadcast


@router.post("/spotlight-adverts/{campaign_id}/save")
def save_spotlight_advert(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    campaign = _get_engageable_spotlight_campaign(
        db,
        campaign_id=campaign_id,
        current_user=current_user,
    )
    existing = _spotlight_campaign_preference(
        db,
        campaign_id=int(campaign.id),
        user_id=int(current_user.id),
    )
    already_saved = bool(existing and existing.saved)
    _commit_spotlight_campaign_preference(
        db,
        campaign_id=int(campaign.id),
        user_id=int(current_user.id),
        field="saved",
        enabled=True,
    )
    return {
        "ok": True,
        "saved": True,
        "already_saved": already_saved,
        "campaign_id": int(campaign.id),
    }


@router.delete("/spotlight-adverts/{campaign_id}/save")
def unsave_spotlight_advert(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _commit_spotlight_campaign_preference(
        db,
        campaign_id=campaign_id,
        user_id=int(current_user.id),
        field="saved",
        enabled=False,
    )
    return {"ok": True, "saved": False, "campaign_id": int(campaign_id)}


@router.post("/spotlight-adverts/{campaign_id}/hide")
def hide_spotlight_advert(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    campaign, _broadcast = _get_paid_spotlight_advert(
        db,
        campaign_id=campaign_id,
        current_user=current_user,
    )
    existing = _spotlight_campaign_preference(
        db,
        campaign_id=int(campaign.id),
        user_id=int(current_user.id),
    )
    already_hidden = bool(existing and existing.hidden)
    _commit_spotlight_campaign_preference(
        db,
        campaign_id=int(campaign.id),
        user_id=int(current_user.id),
        field="hidden",
        enabled=True,
    )
    return {
        "ok": True,
        "hidden": True,
        "already_hidden": already_hidden,
        "campaign_id": int(campaign.id),
        "viewer_only": True,
    }


@router.delete("/spotlight-adverts/{campaign_id}/hide")
def unhide_spotlight_advert(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _get_paid_spotlight_advert(
        db,
        campaign_id=campaign_id,
        current_user=current_user,
    )
    _commit_spotlight_campaign_preference(
        db,
        campaign_id=campaign_id,
        user_id=int(current_user.id),
        field="hidden",
        enabled=False,
    )
    return {"ok": True, "hidden": False, "campaign_id": int(campaign_id), "viewer_only": True}


def _assert_spotlight_report_binding(
    existing: SupportCase,
    *,
    campaign_id: int,
    broadcast_id: int,
    content_version: int,
) -> None:
    try:
        existing_context = json.loads(existing.context_json or "{}")
    except (TypeError, ValueError):
        existing_context = {}
    if not isinstance(existing_context, dict):
        existing_context = {}
    existing_binding = (
        int(existing_context.get("campaign_id", 0) or 0),
        int(existing_context.get("broadcast_id", 0) or 0),
        int(existing_context.get("content_version", 0) or 0),
    )
    requested_binding = (int(campaign_id), int(broadcast_id), int(content_version))
    if existing_binding != requested_binding:
        raise HTTPException(
            status_code=409,
            detail="This idempotency key is already bound to a different viewed advert",
        )


@router.post("/spotlight-adverts/{campaign_id}/report", status_code=201)
def report_spotlight_advert(
    campaign_id: int,
    payload: SpotlightAdvertReportIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    campaign, broadcast = _get_paid_spotlight_advert(
        db,
        campaign_id=campaign_id,
        current_user=current_user,
        broadcast_id=payload.broadcast_id,
    )
    viewed_content_version = int(payload.content_version)
    if viewed_content_version != int(getattr(broadcast, "content_version", 1) or 1):
        historical_version = (
            db.query(SpotlightContentVersion)
            .filter(SpotlightContentVersion.campaign_id == int(campaign.id))
            .filter(SpotlightContentVersion.version == viewed_content_version)
            .one_or_none()
        )
        if historical_version is None:
            raise HTTPException(
                status_code=409,
                detail="The viewed Spotlight content version is not part of this campaign",
            )
    existing = (
        db.query(SupportCase)
        .filter(SupportCase.requester_user_id == int(current_user.id))
        .filter(SupportCase.idempotency_key == _safe_str(payload.idempotency_key))
        .first()
    )
    if existing is not None:
        _assert_spotlight_report_binding(
            existing,
            campaign_id=int(campaign.id),
            broadcast_id=int(broadcast.id),
            content_version=viewed_content_version,
        )
        return {
            "ok": True,
            "idempotent_replay": True,
            "support_case": _case_payload(db, existing, include_thread=True),
        }
    context = {
        "kind": "spotlight_advert_report",
        "campaign_id": int(campaign.id),
        "broadcast_id": int(broadcast.id),
        "content_version": viewed_content_version,
        "advertiser_user_id": int(campaign.owner_user_id),
        "advertiser_shop_id": int(broadcast.shop_id) if broadcast.shop_id is not None else None,
        "serving_clan_id": int(broadcast.clan_id),
        "share_path": f"/share/shop/{_safe_str(getattr(db.get(User, int(campaign.owner_user_id)), 'gmfn_id', None))}/open",
        "reason": payload.reason,
    }
    details = _safe_str(payload.details)
    message = f"Reason: {payload.reason.replace('_', ' ')}."
    if details:
        message = f"{message} {details}"
    try:
        row, idempotent_replay, notifications_created = create_support_case_record(
            db,
            requester_user_id=int(current_user.id),
            issue_type="shop",
            subject=f"Spotlight advert report: campaign {int(campaign.id)}",
            message=message,
            clan_id=int(broadcast.clan_id) if broadcast.clan_id is not None else None,
            source_path="/app/shop#spotlight",
            context=context,
            idempotency_key=_safe_str(payload.idempotency_key),
        )
        _assert_spotlight_report_binding(
            row,
            campaign_id=int(campaign.id),
            broadcast_id=int(broadcast.id),
            content_version=viewed_content_version,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        row = (
            db.query(SupportCase)
            .filter(SupportCase.requester_user_id == int(current_user.id))
            .filter(SupportCase.idempotency_key == _safe_str(payload.idempotency_key))
            .first()
        )
        if row is None:
            raise HTTPException(status_code=409, detail="Report could not be safely deduplicated")
        _assert_spotlight_report_binding(
            row,
            campaign_id=int(campaign.id),
            broadcast_id=int(broadcast.id),
            content_version=viewed_content_version,
        )
        idempotent_replay = True
        notifications_created = 0
    db.refresh(row)
    return {
        "ok": True,
        "idempotent_replay": bool(idempotent_replay),
        "notifications_created": int(notifications_created),
        "support_case": _case_payload(db, row, include_thread=True),
    }


@router.put("/spotlight-adverts/{campaign_id}/like")
def like_spotlight_advert(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    campaign = _get_engageable_spotlight_campaign(
        db,
        campaign_id=campaign_id,
        current_user=current_user,
    )
    existing = _spotlight_campaign_preference(
        db,
        campaign_id=int(campaign.id),
        user_id=int(current_user.id),
    )
    already_liked = bool(existing and existing.liked)
    _commit_spotlight_campaign_preference(
        db,
        campaign_id=int(campaign.id),
        user_id=int(current_user.id),
        field="liked",
        enabled=True,
    )
    return {
        "ok": True,
        "liked": True,
        "already_liked": already_liked,
        "campaign_id": int(campaign.id),
    }


@router.delete("/spotlight-adverts/{campaign_id}/like")
def unlike_spotlight_advert(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _commit_spotlight_campaign_preference(
        db,
        campaign_id=campaign_id,
        user_id=int(current_user.id),
        field="liked",
        enabled=False,
    )
    return {"ok": True, "liked": False, "campaign_id": int(campaign_id)}

@router.get("/products/{product_id}/repost-targets")
def recommend_marketplace_repost_targets(
    product_id: int,
    limit: int = Query(default=6, ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(product_id))
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(product.shop_id))
        .first()
    )
    if not shop:
        raise HTTPException(status_code=400, detail="Product shop is not ready.")

    if not _shop_owner_can_manage(current_user=current_user, shop=shop):
        raise HTTPException(
            status_code=403,
            detail="Only the shop owner can ask GSN for Network Spotlight target suggestions.",
        )

    if not bool(getattr(product, "is_active", True)):
        raise HTTPException(
            status_code=400,
            detail="Only active public shop blocks can be suggested for Network Spotlight placement.",
        )

    if _resolve_visibility_mode(getattr(product, "visibility_mode", None)) != VISIBILITY_COMMUNITY:
        raise HTTPException(
            status_code=400,
            detail="Only public shop blocks can be suggested for Network Spotlight placement.",
        )

    origin_clan_id = int(product.clan_id)
    product_tokens = _repost_target_tokens(
        getattr(product, "name", None),
        getattr(product, "description", None),
        getattr(shop, "name", None),
        getattr(shop, "description", None),
    )
    current_time = _now_utc()

    clans = (
        db.query(Clan)
        .filter(Clan.id != origin_clan_id)
        .filter(Clan.status.in_(["active", "open", "approved"]))
        .order_by(Clan.created_at.desc(), Clan.id.desc())
        .limit(50)
        .all()
    )

    suggestions: list[Dict[str, Any]] = []
    for clan in clans:
        clan_id = int(clan.id)
        community_code = _clan_public_code(clan)
        if not community_code:
            continue

        public_name = (
            _safe_str(getattr(clan, "marketplace_name", None))
            or _safe_str(getattr(clan, "name", None))
            or f"Community {clan_id}"
        )
        public_description = (
            _safe_str(getattr(clan, "marketplace_description", None))
            or _safe_str(getattr(clan, "description", None))
        )
        active_products_query = (
            db.query(MarketplaceProduct)
            .filter(MarketplaceProduct.clan_id == clan_id)
            .filter(MarketplaceProduct.is_active.is_(True))
            .filter(MarketplaceProduct.visibility_mode.in_([VISIBILITY_COMMUNITY, "public", "community"]))
        )
        active_product_count = active_products_query.count()
        active_products = (
            active_products_query
            .order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
            .limit(8)
            .all()
        )
        active_spotlight_count = _count_active_spotlights_for_clan(
            db=db,
            clan_id=clan_id,
            now=current_time,
        )
        max_spotlights = _max_spotlights_for_clan(db=db, clan_id=clan_id)

        product_text = " ".join(
            f"{_safe_str(getattr(item, 'name', None))} {_safe_str(getattr(item, 'description', None))}"
            for item in active_products
        )
        matched_terms = sorted(
            set(
                _match_repost_tokens(product_tokens, public_name, public_description)
                + _match_repost_tokens(product_tokens, product_text)
            )
        )
        score = 20
        score += min(30, len(matched_terms) * 12)
        score += min(20, active_product_count * 4)
        if active_spotlight_count >= max_spotlights:
            score -= 8
        score = max(1, min(100, score))

        reasons: list[str] = []
        if matched_terms:
            reasons.append("Matches: " + ", ".join(matched_terms[:4]))
        if active_product_count:
            reasons.append(f"{active_product_count} public shop block{'' if active_product_count == 1 else 's'} live")
        if active_spotlight_count < max_spotlights:
            reasons.append("Spotlight lane has room")
        else:
            reasons.append("Spotlight capacity reached for community")
        if not reasons:
            reasons.append("Open community route")

        if score >= 70:
            confidence = "strong"
        elif score >= 45:
            confidence = "good"
        else:
            confidence = "explore"

        suggestions.append(
            {
                "community_id": clan_id,
                "community_code": community_code,
                "marketplace_name": public_name,
                "public_name": public_name,
                "matched_terms": matched_terms[:6],
                "score": score,
                "confidence": confidence,
                "reasons": reasons[:4],
                "active_public_blocks": active_product_count,
                "community_signal": "public-shop-active" if active_product_count else "open-route",
                "active_spotlights": active_spotlight_count,
                "max_spotlights": max_spotlights,
            }
        )

    suggestions.sort(
        key=lambda item: (
            int(item.get("score") or 0),
            int(item.get("active_public_blocks") or 0),
        ),
        reverse=True,
    )

    return {
        "ok": True,
        "product": _product_out(db, product),
        "origin_community_id": origin_clan_id,
        "origin_community_code": _clan_public_code(
            db.query(Clan).filter(Clan.id == origin_clan_id).first()
        ),
        "recommendation_basis": {
            "product_terms": product_tokens,
            "private_member_data_exposed": False,
            "note": "Suggestions use public community identity, public marketplace activity, and the selected product wording.",
        },
        "items": suggestions[: int(limit)],
    }


@router.post("/products/{product_id}/repost")
def repost_marketplace_product(
    product_id: int,
    payload: MarketplaceRepostCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(product_id))
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    product_active = getattr(product, "is_active", True)
    if product_active is False or product_active == 0:
        raise HTTPException(
            status_code=400,
            detail="Only active public shop blocks can enter Network Spotlight.",
        )

    if _safe_str(getattr(product, "visibility_mode", None), VISIBILITY_COMMUNITY) != VISIBILITY_COMMUNITY:
        raise HTTPException(
            status_code=400,
            detail="Vault products cannot be reposted into ordinary community distribution.",
        )

    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(product.shop_id))
        .first()
    )
    if not shop:
        raise HTTPException(
            status_code=400,
            detail="Repost requires the product's shop to be active.",
        )
    if not bool(getattr(shop, "is_active", True)):
        raise HTTPException(
            status_code=400,
            detail="Repost requires the product's shop to be active.",
        )

    if int(getattr(shop, "owner_user_id", 0) or 0) != int(current_user.id):
        raise HTTPException(
            status_code=403,
            detail="Only the shop owner can repost this product through Subscription Spotlight.",
        )

    target_clan = _resolve_repost_target_clan(db, payload)
    target_clan_id = int(target_clan.id)
    target_community_code = _clan_public_code(target_clan)
    origin_clan_id = int(product.clan_id)
    require_domain_spotlight_enabled(db, clan_id=target_clan_id)

    if target_clan_id == origin_clan_id:
        raise HTTPException(
            status_code=400,
            detail="Network Spotlight placement must target a different community.",
        )

    current_time = _now_utc()
    duration_days = max(1, min(_safe_int(getattr(payload, "duration_days", 1), 1), 365))
    publication_key = _spotlight_publication_key(payload.idempotency_key)
    if publication_key:
        existing_repost = (
            db.query(MarketplaceProductRepost)
            .filter(MarketplaceProductRepost.reposted_by_user_id == int(current_user.id))
            .filter(MarketplaceProductRepost.publication_key == publication_key)
            .one_or_none()
        )
        if existing_repost is not None:
            if (
                int(existing_repost.original_product_id) != int(product.id)
                or int(existing_repost.target_clan_id) != target_clan_id
            ):
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "spotlight_idempotency_key_reused",
                        "message": "This publication key already belongs to a different Network Spotlight request.",
                    },
                )
            existing_broadcast = (
                db.query(MarketplaceBroadcast)
                .filter(MarketplaceBroadcast.author_user_id == int(current_user.id))
                .filter(MarketplaceBroadcast.publication_key == publication_key)
                .filter(MarketplaceBroadcast.clan_id == target_clan_id)
                .one_or_none()
            )
            if existing_broadcast is None:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "spotlight_publication_incomplete",
                        "message": "The earlier publication is incomplete. No further credit was consumed; review before retrying.",
                    },
                )
            return {
                "ok": True,
                "item": _repost_out(db, existing_repost),
                "broadcast": _broadcast_out(db, existing_broadcast),
                "product": _product_out(db, product),
                "target_community": {
                    "id": target_clan_id,
                    "community_code": target_community_code,
                    "name": (
                        _safe_str(getattr(target_clan, "marketplace_name", None))
                        or _safe_str(getattr(target_clan, "name", None))
                        or f"Community {target_clan_id}"
                    ),
                },
                "duration_days": duration_days,
                "expires_at": (
                    authorized_expiry(existing_broadcast).isoformat()
                    if authorized_expiry(existing_broadcast)
                    else None
                ),
                "idempotent_replay": True,
                "credit_consumed_by_replay": False,
            }
    required_spotlight_units = duration_days
    available_spotlight_units = get_active_feature_quantity(
        db,
        owner_user_id=int(current_user.id),
        feature_code=FEATURE_SPOTLIGHT_PRIORITY,
        shop_id=int(shop.id),
    )
    if available_spotlight_units < required_spotlight_units:
        raise HTTPException(
            status_code=403,
            detail=(
                "Live marketplace repost requires "
                f"{required_spotlight_units} unused Subscription Spotlight "
                f"credit{'' if required_spotlight_units == 1 else 's'} for this shop. "
                f"{available_spotlight_units} available."
            ),
        )

    spotlight_title = _safe_str(getattr(product, "name", None)) or "Marketplace repost"
    spotlight_detail = _public_product_display_text(getattr(product, "description", None))
    spotlight_message = (
        f"{spotlight_title} - {spotlight_detail}"
        if spotlight_detail and spotlight_detail != spotlight_title
        else spotlight_title
    )[:2000]
    current_time = current_time.replace(microsecond=0)
    spotlight_expires_at = activation_expiry(current_time, authorized_days=duration_days)
    content_fingerprint = _spotlight_content_fingerprint(
        content_kind=SPOTLIGHT_CONTENT_KIND_PRODUCT,
        shop_id=int(shop.id),
        origin_clan_id=origin_clan_id,
        source_product_id=int(product.id),
    )
    active_campaign = _active_spotlight_campaign_for_owner(
        db=db,
        owner_user_id=int(current_user.id),
        now=current_time,
    )
    if (
        active_campaign is not None
        and _spotlight_campaign_delivery_exhausted(
            db=db,
            campaign_id=int(active_campaign.id),
        )
    ):
        _reject_delivery_exhausted_campaign()
    if active_campaign is not None and not _spotlight_campaign_content_matches(
        active_campaign,
        content_kind=SPOTLIGHT_CONTENT_KIND_PRODUCT,
        content_fingerprint=content_fingerprint,
    ):
        _raise_spotlight_campaign_content_mismatch()
    campaign: Optional[SpotlightCampaign] = None
    if active_campaign is None or _spotlight_campaign_content_matches(
        active_campaign,
        content_kind=SPOTLIGHT_CONTENT_KIND_PRODUCT,
        content_fingerprint=content_fingerprint,
    ):
        campaign = _ensure_active_spotlight_campaign(
            db=db,
            owner_user_id=int(current_user.id),
            shop_id=int(shop.id),
            origin_clan_id=origin_clan_id,
            source_kind=SPOTLIGHT_CAMPAIGN_SOURCE_REPOST,
            commercial_mode=SPOTLIGHT_PAID,
            distribution_scope="marketplace_repost",
            expires_at=spotlight_expires_at,
            content_kind=SPOTLIGHT_CONTENT_KIND_PRODUCT,
            content_fingerprint=content_fingerprint,
            source_product_id=int(product.id),
            opportunity_metadata=_spotlight_opportunity_metadata_for_product(product),
            created_at=current_time,
        )

    repost = MarketplaceProductRepost(
        publication_key=publication_key,
        original_product_id=int(product.id),
        reposted_by_user_id=int(current_user.id),
        target_clan_id=target_clan_id,
        created_at=current_time,
    )
    broadcast = MarketplaceBroadcast(
        publication_key=publication_key,
        spotlight_campaign_id=(int(campaign.id) if campaign is not None else None),
        serving_status=SPOTLIGHT_SERVING,
        content_version=int(campaign.content_version or 1) if campaign is not None else 1,
        clan_id=target_clan_id,
        author_user_id=int(current_user.id),
        shop_id=int(product.shop_id),
        message=spotlight_message,
        image_url=_safe_str(getattr(product, "image_url", None)) or None,
        video_url=_safe_str(getattr(product, "video_url", None)) or None,
        priority_mode=SPOTLIGHT_PAID,
        visibility_scope="marketplace_repost",
        expires_at=spotlight_expires_at,
        authorized_expires_at=spotlight_expires_at,
        serving_status_changed_at=current_time,
        created_at=current_time,
    )
    db.add(repost)
    db.add(broadcast)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "code": "spotlight_publication_conflict",
                "message": (
                    "Another matching Network Spotlight publication is completing. "
                    "Retry with the same publication key; no credit was consumed by this attempt."
                ),
            },
        )
    if campaign is not None:
        ensure_initial_content_version(db, campaign=campaign, placement=broadcast)

    usage = consume_feature_units(
        db,
        owner_user_id=int(current_user.id),
        feature_code=FEATURE_SPOTLIGHT_PRIORITY,
        units=required_spotlight_units,
        shop_id=int(shop.id),
        reference_key=(
            f"marketplace.repost.request:{publication_key}"
            if publication_key
            else f"marketplace.repost:{int(broadcast.id)}"
        ),
        note="Network Spotlight placement",
        commit=False,
    )
    if not usage.get("ok"):
        raise HTTPException(
            status_code=403,
            detail=(
                "Not enough unused Subscription Spotlight credits are available "
                "for this Network Spotlight duration."
            ),
        )

    remaining_after = _remaining_distribution_slots(db, product_id=int(product.id))

    log_trust_event(
        db,
        event_type="marketplace.product.reposted",
        clan_id=target_clan_id,
        actor_user_id=int(current_user.id),
        subject_user_id=int(product.seller_user_id),
        loan_id=None,
        guarantor_id=None,
        meta={
            "product_id": int(product.id),
            "origin_clan_id": origin_clan_id,
            "target_clan_id": target_clan_id,
            "target_community_code": target_community_code,
            "repost_id": int(repost.id),
            "broadcast_id": int(broadcast.id),
            "spotlight_campaign_id": (int(campaign.id) if campaign is not None else None),
            "canonical_campaign_linked": campaign is not None,
            "canonical_campaign_link_reason": (
                "same_canonical_spotlight"
                if campaign is not None
                else "content_mismatch_legacy_repost"
            ),
            "duration_days": duration_days,
            "expires_at": spotlight_expires_at.isoformat(),
            "visibility_mode": _safe_str(getattr(product, "visibility_mode", None), VISIBILITY_COMMUNITY),
            "priority_mode": SPOTLIGHT_PAID,
            "feature_code": FEATURE_SPOTLIGHT_PRIORITY,
            "paid_feature_consumed": bool(usage.get("ok")),
            "paid_feature_units_required": required_spotlight_units,
            "paid_feature_units_consumed": int(usage.get("consumed") or 0),
            "distribution_slots_total": TOTAL_DISTRIBUTION_SLOTS,
            "distribution_slots_reserved_for_origin_spotlight": ORIGIN_SPOTLIGHT_RESERVED_SLOTS,
            "distribution_slots_remaining": remaining_after,
            "reason": "marketplace_product_network_spotlight",
        },
        commit=False,
        refresh=False,
    )
    shop_name = _public_identity_name(getattr(shop, "name", None), fallback="A shop you follow")
    product_name = _public_identity_name(getattr(product, "name", None), fallback="a shop item")
    follower_notification_rows = _notify_shop_followers(
        db,
        shop=shop,
        kind="marketplace.shop.spotlight_created",
        title=f"{shop_name} posted a spotlight",
        message=f"{shop_name} placed {product_name} in Spotlight. Open it from your GSN updates.",
        action_url=_shop_public_action_url(
            db,
            shop=shop,
            clan_id=target_clan_id,
            product_id=int(product.id),
            broadcast_id=int(broadcast.id),
        ),
        clan_ids=[target_clan_id],
    )
    db.commit()
    dispatch_web_push_for_notifications(db, follower_notification_rows)
    db.refresh(repost)
    db.refresh(broadcast)

    return {
        "ok": True,
        "item": _repost_out(db, repost),
        "broadcast": _broadcast_out(db, broadcast),
        "product": _product_out(db, product),
        "target_community": {
            "id": target_clan_id,
            "community_code": target_community_code,
            "name": (
                _safe_str(getattr(target_clan, "marketplace_name", None))
                or _safe_str(getattr(target_clan, "name", None))
                or f"Community {target_clan_id}"
            ),
        },
        "duration_days": duration_days,
        "expires_at": spotlight_expires_at.isoformat(),
        "idempotent_replay": False,
    }


@router.get("/products/{product_id}/reposts")
def list_marketplace_product_reposts(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.id == int(product_id))
        .first()
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    _require_active_membership(
        db=db,
        user_id=int(current_user.id),
        clan_id=int(product.clan_id),
    )

    rows = (
        db.query(MarketplaceProductRepost)
        .filter(MarketplaceProductRepost.original_product_id == int(product.id))
        .order_by(
            MarketplaceProductRepost.created_at.desc(),
            MarketplaceProductRepost.id.desc(),
        )
        .all()
    )

    return {
        "items": [_repost_out(db, x) for x in rows],
        "total": len(rows),
        "product": _product_out(db, product),
    }


@router.get("/shops/{shop_id}/spotlight-status")
def get_shop_spotlight_status(
    shop_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(shop_id))
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")
    if not _shop_owner_can_manage(current_user=current_user, shop=shop):
        raise HTTPException(
            status_code=403,
            detail="Only the shop owner can view Spotlight status",
        )

    now = _now_utc()
    available_paid_credits = get_active_feature_quantity(
        db,
        owner_user_id=int(current_user.id),
        feature_code=FEATURE_SPOTLIGHT_PRIORITY,
        shop_id=int(shop.id),
    )
    active_paid_spotlights = _count_active_paid_spotlights_for_shop(
        db=db,
        shop_id=int(shop.id),
        now=now,
    )

    # This authenticated owner read is also the durable Public Shop inspection
    # source. It must not depend on the viewer delivery queue: that queue
    # deliberately excludes the campaign owner and is capped for allocation.
    owner_campaign = (
        db.query(SpotlightCampaign)
        .filter(SpotlightCampaign.owner_user_id == int(shop.owner_user_id))
        .filter(SpotlightCampaign.shop_id == int(shop.id))
        .order_by(SpotlightCampaign.created_at.desc(), SpotlightCampaign.id.desc())
        .first()
    )
    owner_spotlight_item = None
    owner_spotlight_state = "none"
    owner_campaign_status = None
    owner_delivery_exhausted = False
    if owner_campaign is not None:
        owner_campaign_status = _spotlight_campaign_status_out(
            db,
            campaign=owner_campaign,
        )
        campaign_expiry = authorized_expiry(owner_campaign)
        campaign_serving_status = str(
            getattr(owner_campaign, "serving_status", SPOTLIGHT_SERVING)
            or SPOTLIGHT_SERVING
        )
        campaign_status = str(getattr(owner_campaign, "status", "") or "")
        if campaign_serving_status == "withdrawn" or campaign_status == "ended":
            owner_spotlight_state = "withdrawn"
        elif campaign_expiry is not None and now >= campaign_expiry:
            owner_spotlight_state = "expired"
        elif campaign_serving_status == SPOTLIGHT_CORRECTION_HOLD:
            owner_spotlight_state = "correction_hold"
        elif campaign_status != "active" or campaign_serving_status != SPOTLIGHT_SERVING:
            owner_spotlight_state = campaign_status or campaign_serving_status or "unavailable"
        else:
            owner_delivery_exhausted = _spotlight_campaign_delivery_exhausted(
                db=db,
                campaign_id=int(owner_campaign.id),
            )
            owner_spotlight_row = (
                db.query(MarketplaceBroadcast)
                .filter(
                    MarketplaceBroadcast.spotlight_campaign_id == int(owner_campaign.id),
                    MarketplaceBroadcast.shop_id == int(shop.id),
                    MarketplaceBroadcast.author_user_id == int(shop.owner_user_id),
                    MarketplaceBroadcast.serving_status == SPOTLIGHT_SERVING,
                    (
                        (
                            MarketplaceBroadcast.authorized_expires_at.isnot(None)
                            & (MarketplaceBroadcast.authorized_expires_at > now)
                        )
                        | (
                            MarketplaceBroadcast.authorized_expires_at.is_(None)
                            & (
                                MarketplaceBroadcast.expires_at.is_(None)
                                | (MarketplaceBroadcast.expires_at > now)
                            )
                        )
                    ),
                )
                .order_by(
                    MarketplaceBroadcast.created_at.desc(),
                    MarketplaceBroadcast.id.desc(),
                )
                .first()
            )
            if owner_spotlight_row is not None:
                owner_spotlight_item = _broadcast_out(db, owner_spotlight_row)
                owner_spotlight_state = (
                    "delivery_exhausted" if owner_delivery_exhausted else "live"
                )
            else:
                owner_spotlight_state = "not_serving"

    return {
        "ok": True,
        "shop_id": int(shop.id),
        "feature_code": FEATURE_SPOTLIGHT_PRIORITY,
        "available_paid_credits": int(available_paid_credits),
        "active_paid_spotlights": int(active_paid_spotlights),
        "can_publish_paid_spotlight": bool(
            available_paid_credits > 0 and active_paid_spotlights <= 0
        ),
        "payment_context": "spotlight_subscription",
        "priority_mode": SPOTLIGHT_PAID,
        "owner_spotlight_inspection": {
            "state": owner_spotlight_state,
            "campaign": owner_campaign_status,
            "item": owner_spotlight_item,
            "counts_as_delivery": False,
            "counts_as_exposure": False,
            "delivery_exhausted": owner_delivery_exhausted,
        },
    }


@router.get("/admin/gsn-house-campaigns")
def list_gsn_house_campaigns(
    limit: int = Query(default=20, ge=1, le=100),
    active_offset: int = Query(default=0, ge=0),
    history_offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    now = _now_utc()
    active_filters = (
        SpotlightCampaign.source_kind == SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE,
        SpotlightCampaign.status == SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE,
        or_(SpotlightCampaign.expires_at.is_(None), SpotlightCampaign.expires_at > now),
    )
    history_filters = (
        SpotlightCampaign.source_kind == SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE,
        or_(
            SpotlightCampaign.status != SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE,
            and_(
                SpotlightCampaign.status == SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE,
                SpotlightCampaign.expires_at.is_not(None),
                SpotlightCampaign.expires_at <= now,
            ),
        ),
    )
    active_query = db.query(SpotlightCampaign).filter(*active_filters)
    history_query = db.query(SpotlightCampaign).filter(*history_filters)
    active_count = int(active_query.with_entities(func.count(SpotlightCampaign.id)).scalar() or 0)
    history_count = int(history_query.with_entities(func.count(SpotlightCampaign.id)).scalar() or 0)
    active_campaigns = (
        active_query
        .order_by(SpotlightCampaign.created_at.desc(), SpotlightCampaign.id.desc())
        .offset(int(active_offset))
        .limit(int(limit))
        .all()
    )
    history_campaigns = (
        history_query
        .order_by(SpotlightCampaign.created_at.desc(), SpotlightCampaign.id.desc())
        .offset(int(history_offset))
        .limit(int(limit))
        .all()
    )
    current_campaign = (
        active_query
        .order_by(SpotlightCampaign.created_at.desc(), SpotlightCampaign.id.desc())
        .first()
    )
    active = [
        _gsn_house_campaign_report(db, campaign=campaign, now=now)
        for campaign in active_campaigns
    ]
    history = [
        _gsn_house_campaign_report(db, campaign=campaign, now=now)
        for campaign in history_campaigns
    ]
    current = next(
        (
            item
            for item in active
            if current_campaign is not None
            and int(item["campaign_id"]) == int(current_campaign.id)
        ),
        None,
    )
    if current is None and current_campaign is not None:
        current = _gsn_house_campaign_report(db, campaign=current_campaign, now=now)
    active_next_offset = int(active_offset) + len(active)
    history_next_offset = int(history_offset) + len(history)
    items = [*active, *history]
    return {
        "ok": True,
        "current": current,
        "active": active,
        "active_count": active_count,
        "active_offset": int(active_offset),
        "active_limit": int(limit),
        "active_has_more": active_next_offset < active_count,
        "active_next_offset": active_next_offset if active_next_offset < active_count else None,
        "active_previous_offset": max(0, int(active_offset) - int(limit)) if active_offset else None,
        "active_inventory_limit": GSN_HOUSE_PILOT_ACTIVE_INVENTORY_LIMIT,
        "active_inventory_remaining": max(
            0,
            GSN_HOUSE_PILOT_ACTIVE_INVENTORY_LIMIT - active_count,
        ),
        "history": history,
        "history_count": history_count,
        "history_offset": int(history_offset),
        "history_limit": int(limit),
        "history_has_more": history_next_offset < history_count,
        "history_next_offset": history_next_offset if history_next_offset < history_count else None,
        "history_previous_offset": max(0, int(history_offset) - int(limit)) if history_offset else None,
        "items": items,
        "returned_count": len(items),
        "reporting_boundary": (
            "Reports use delivery rounds and qualified visibility events already recorded "
            "by GSN. No playback, completion, sales, or verified-human reach is inferred."
        ),
    }


def _require_spotlight_slice2_simulation() -> None:
    if not spotlight_slice2_simulation_enabled():
        raise HTTPException(
            status_code=503,
            detail={
                "code": "spotlight_slice2_simulation_disabled",
                "message": (
                    "The Spotlight Slice 2 programme board is an isolated simulation "
                    "and is not enabled in this environment."
                ),
            },
        )


@router.get("/admin/gsn-house-campaigns/programme-board")
def get_spotlight_simulation_programme_board(
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    _require_spotlight_slice2_simulation()
    return simulation_programme_board()


@router.post("/admin/gsn-house-campaigns/programme-board/preview")
def preview_spotlight_simulation_programme_board(
    payload: SpotlightSimulationPreviewIn,
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    _require_spotlight_slice2_simulation()
    try:
        return preview_spotlight_simulation_programmes(
            [item.model_dump() for item in payload.programmes],
            existing_reservations=payload.existing_reservations,
        )
    except SpotlightSlice2SimulationError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": exc.code, "message": exc.message},
        ) from exc


def _raise_spotlight_commercial_error(exc: SpotlightCommercialError) -> None:
    status_code = 503 if exc.code == "paid_spotlight_disabled" else 409
    if exc.code.endswith("_not_found"):
        status_code = 404
    raise HTTPException(status_code=status_code, detail={"code": exc.code, "message": str(exc)}) from exc


@router.get("/admin/gsn-house-campaigns/programme-board/commercial")
def get_spotlight_commercial_board(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    return spotlight_commercial_programme_board(db)


@router.post("/admin/gsn-house-campaigns/programme-board/commercial/capacity-evidence")
def put_spotlight_commercial_capacity_evidence(
    payload: SpotlightCommercialCapacityEvidenceIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    try:
        rows = record_spotlight_capacity_evidence(
            db,
            clan_id=payload.clan_id,
            region_code=payload.region_code,
            timezone_name=payload.timezone,
            service_date=payload.service_date,
            observed_supplied_opportunities={
                "morning": payload.observed_morning,
                "afternoon": payload.observed_afternoon,
                "evening": payload.observed_evening,
            },
            safety_factor_bps=payload.safety_factor_bps,
            evidence_source=payload.evidence_source,
            evidence=payload.evidence,
            actor_user_id=int(current_user.id),
        )
    except SpotlightCommercialError as exc:
        db.rollback()
        _raise_spotlight_commercial_error(exc)
    return {"ok": True, "capacity_window_ids": [int(row.id) for row in rows]}


@router.post("/admin/gsn-house-campaigns/programme-board/commercial/preview")
def preview_spotlight_commercial_programme(
    payload: SpotlightCommercialPreviewIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    try:
        context = validate_spotlight_quote_context(
            db,
            actor_user_id=int(current_user.id),
            quantity=int(payload.quantity),
            context={
                "campaign_id": payload.campaign_id,
                "clan_id": payload.clan_id,
                "funding_classification": payload.funding_classification,
                "region_code": payload.region_code,
                "timezone": payload.timezone,
                "service_date": payload.service_date,
                "expires_at": payload.expires_at.isoformat() if payload.expires_at else None,
                "booking_key": payload.booking_key,
            },
        )
        return {"ok": True, "context": context, "capacity": spotlight_commercial_capacity_preview(db, quantity=payload.quantity, context=context)}
    except SpotlightCommercialError as exc:
        db.rollback()
        _raise_spotlight_commercial_error(exc)


@router.post("/admin/gsn-house-campaigns/programme-board/commercial/{booking_id}/lifecycle/{action}")
def change_spotlight_commercial_booking_lifecycle(
    booking_id: int,
    action: Literal["hold", "resume", "withdraw"],
    payload: SpotlightCommercialLifecycleIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    try:
        booking = set_spotlight_commercial_booking_lifecycle(
            db,
            booking_id=booking_id,
            action=action,
            reason=payload.reason,
            actor_user_id=int(current_user.id),
        )
        return {"ok": True, "booking": spotlight_commercial_booking_report(db, booking_id=int(booking.id))}
    except SpotlightCommercialError as exc:
        db.rollback()
        _raise_spotlight_commercial_error(exc)


@router.post("/admin/gsn-house-campaigns/programme-board/commercial/{booking_id}/reconcile")
def reconcile_spotlight_commercial_programme(
    booking_id: int,
    payload: SpotlightCommercialReconcileIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    booking = reconcile_spotlight_commercial_booking(db, booking_id=booking_id, now=payload.at)
    return {"ok": True, "booking": spotlight_commercial_booking_report(db, booking_id=int(booking.id))}


@router.post("/admin/gsn-house-campaigns/programme-board/commercial/remedies/{remedy_id}/apply")
def apply_spotlight_commercial_programme_remedy(
    remedy_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    remedy = apply_spotlight_commercial_remedy(db, remedy_id=remedy_id, actor_user_id=int(current_user.id))
    return {"ok": True, "remedy_id": int(remedy.id), "status": remedy.status, "ledger_entry_id": remedy.ledger_entry_id}


@router.post("/admin/gsn-house-campaigns/media/discard")
def discard_gsn_house_campaign_review_media(
    payload: GsnHouseCampaignMediaDiscardIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    target = canonical_marketplace_media_target(payload.media_url)
    if target is None:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "managed_marketplace_media_required",
                "message": "Only GSN-managed Marketplace review media can be discarded here.",
            },
        )
    result = delete_unreferenced_marketplace_media(db, media_url=payload.media_url)
    event_dedupe = hashlib.sha256(
        (
            f"gsn-house-media-discard:{int(current_user.id)}:"
            f"{target['canonical_key']}:{result.get('status')}"
        ).encode("utf-8")
    ).hexdigest()
    log_trust_event(
        db,
        event_type="marketplace.gsn_house_campaign.review_media_discarded",
        clan_id=None,
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        meta={
            "source": "gsn_house_campaign_review",
            "provider": target.get("provider"),
            "canonical_key_hash": hashlib.sha256(
                str(target["canonical_key"]).encode("utf-8")
            ).hexdigest(),
            "result": result.get("status"),
            "reason": "unpublished_gsn_house_campaign_review_discarded",
        },
        dedupe_key=event_dedupe,
        commit=True,
        refresh=False,
    )
    return {
        "ok": result.get("status") in {"deleted", "already_absent"},
        **result,
        "boundary": (
            "Referenced media is retained. Only an unreferenced managed upload can be deleted."
        ),
    }


@router.post("/admin/gsn-house-campaigns/{campaign_id}/stop")
def stop_gsn_house_campaign(
    campaign_id: int,
    payload: GsnHouseCampaignStopIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    reason = _safe_str(payload.reason)
    if len(reason) < 5:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "withdrawal_reason_required",
                "message": "Write a clear reason of at least 5 characters before stopping the campaign.",
            },
        )
    if payload.confirm_withdrawal is not True:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "withdrawal_confirmation_required",
                "message": "Confirm that this action immediately and permanently stops delivery.",
            },
        )

    campaign = (
        db.query(SpotlightCampaign)
        .filter(SpotlightCampaign.id == int(campaign_id))
        .filter(SpotlightCampaign.source_kind == SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE)
        .one_or_none()
    )
    if campaign is None:
        raise HTTPException(status_code=404, detail="GSN house campaign not found.")

    state_before = _gsn_house_campaign_operational_state(campaign)
    if state_before == "stopped":
        return {
            "ok": True,
            "idempotent_replay": True,
            "campaign": _gsn_house_campaign_report(db, campaign=campaign),
        }
    if state_before not in {"live", "on_hold"}:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "gsn_house_campaign_not_stoppable",
                "message": f"This campaign is already {state_before} and is not serving.",
            },
        )

    invalidated_count = (
        db.query(func.count(SpotlightPresentationLease.id))
        .filter(SpotlightPresentationLease.campaign_id == int(campaign.id))
        .filter(SpotlightPresentationLease.status == "issued")
        .scalar()
        or 0
    )
    target_clan_ids = [
        int(row[0])
        for row in (
            db.query(MarketplaceBroadcast.clan_id)
            .filter(MarketplaceBroadcast.spotlight_campaign_id == int(campaign.id))
            .order_by(MarketplaceBroadcast.clan_id.asc())
            .all()
        )
    ]
    permanently_withdraw(
        db,
        campaign=campaign,
        existing_owner_takedown=True,
    )
    event_dedupe = hashlib.sha256(
        f"gsn-house-withdrawal:{int(campaign.id)}".encode("utf-8")
    ).hexdigest()
    log_trust_event(
        db,
        event_type="marketplace.gsn_house_campaign.withdrawn",
        clan_id=None,
        actor_user_id=int(current_user.id),
        subject_user_id=int(campaign.owner_user_id),
        meta={
            "spotlight_campaign_id": int(campaign.id),
            "target_clan_ids": target_clan_ids,
            "invalidated_presentation_count": int(invalidated_count),
            "reason": reason,
            "state_before": state_before,
            "state_after": "stopped",
            "publisher": GSN_HOUSE_PUBLISHER_NAME,
        },
        dedupe_key=event_dedupe,
        commit=False,
        refresh=False,
    )
    db.commit()
    db.refresh(campaign)
    return {
        "ok": True,
        "idempotent_replay": False,
        "campaign": _gsn_house_campaign_report(db, campaign=campaign),
    }


@router.post(
    "/admin/gsn-house-campaigns/{campaign_id}/destinations/{clan_id}/stop"
)
def stop_gsn_house_campaign_destination(
    campaign_id: int,
    clan_id: int,
    payload: GsnHouseCampaignDestinationStopIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    reason = _safe_str(payload.reason)
    if len(reason) < 5:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "destination_withdrawal_reason_required",
                "message": (
                    "Write a clear reason of at least 5 characters before removing "
                    "this destination."
                ),
            },
        )
    if payload.confirm_withdrawal is not True:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "destination_withdrawal_confirmation_required",
                "message": (
                    "Confirm that future delivery must stop in this community while "
                    "the campaign remains available in its other permitted destinations."
                ),
            },
        )

    campaign = (
        db.query(SpotlightCampaign)
        .filter(SpotlightCampaign.id == int(campaign_id))
        .filter(
            SpotlightCampaign.source_kind
            == SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE
        )
        .with_for_update()
        .one_or_none()
    )
    if campaign is None:
        raise HTTPException(status_code=404, detail="GSN house campaign not found.")

    placements = (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.spotlight_campaign_id == int(campaign.id))
        .order_by(MarketplaceBroadcast.id.asc())
        .with_for_update()
        .all()
    )
    placement = next(
        (row for row in placements if int(row.clan_id) == int(clan_id)),
        None,
    )
    if placement is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "gsn_house_campaign_destination_not_found",
                "message": "That community is not a destination of this campaign.",
            },
        )

    if _safe_str(getattr(placement, "serving_status", None)).lower() == "withdrawn":
        return {
            "ok": True,
            "idempotent_replay": True,
            "destination_withdrawal_audit": (
                _gsn_house_destination_withdrawal_audit(
                    db,
                    campaign_id=int(campaign.id),
                    clan_id=int(clan_id),
                    placement=placement,
                )
            ),
            "campaign": _gsn_house_campaign_report(db, campaign=campaign),
        }

    state_before = _gsn_house_campaign_operational_state(campaign)
    if state_before != "live":
        raise HTTPException(
            status_code=409,
            detail={
                "code": "gsn_house_campaign_destination_not_stoppable",
                "message": (
                    f"This campaign is already {state_before}; an individual "
                    "destination can be removed only while the campaign is live."
                ),
            },
        )

    current_time = _now_utc()
    serving_placements = [
        row for row in placements if row_is_serving(row, now=current_time)
    ]
    if not row_is_serving(placement, now=current_time):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "gsn_house_campaign_destination_not_serving",
                "message": "This destination is already unavailable for delivery.",
            },
        )
    if len(serving_placements) <= 1:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "gsn_house_campaign_last_destination_requires_campaign_stop",
                "message": (
                    "This is the campaign's last serving destination. Use the "
                    "campaign stop action so the campaign lifecycle closes explicitly."
                ),
            },
        )

    placement_state_before = _safe_str(
        getattr(placement, "serving_status", None),
        SPOTLIGHT_SERVING,
    )
    invalidated_count = (
        db.query(SpotlightPresentationLease)
        .filter(
            SpotlightPresentationLease.placement_broadcast_id
            == int(placement.id)
        )
        .filter(SpotlightPresentationLease.status == "issued")
        .update(
            {
                SpotlightPresentationLease.status: "invalidated",
                SpotlightPresentationLease.invalidated_at: current_time,
                SpotlightPresentationLease.invalidation_reason: (
                    "destination_withdrawn"
                ),
            },
            synchronize_session=False,
        )
    )
    placement.serving_status = "withdrawn"
    placement.serving_status_changed_at = current_time
    remaining_count = len(serving_placements) - 1
    event_dedupe = _gsn_house_destination_withdrawal_dedupe_key(
        campaign_id=int(campaign.id),
        placement_broadcast_id=int(placement.id),
    )
    log_trust_event(
        db,
        event_type="marketplace.gsn_house_campaign.destination_withdrawn",
        clan_id=int(clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(campaign.owner_user_id),
        meta={
            "spotlight_campaign_id": int(campaign.id),
            "placement_broadcast_id": int(placement.id),
            "reason": reason,
            "state_before": placement_state_before,
            "state_after": "withdrawn",
            "authorized_expires_at": _iso_or_none(
                authorized_expiry(placement)
            ),
            "invalidated_presentation_count": int(invalidated_count),
            "remaining_serving_destination_count": int(remaining_count),
            "publisher": GSN_HOUSE_PUBLISHER_NAME,
        },
        dedupe_key=event_dedupe,
        commit=False,
        refresh=False,
    )
    db.commit()
    db.refresh(campaign)
    return {
        "ok": True,
        "idempotent_replay": False,
        "destination_withdrawal_audit": (
            _gsn_house_destination_withdrawal_audit(
                db,
                campaign_id=int(campaign.id),
                clan_id=int(clan_id),
                placement=placement,
            )
        ),
        "campaign": _gsn_house_campaign_report(db, campaign=campaign),
    }


@router.get("/admin/gsn-house-campaigns/destinations")
def list_gsn_house_campaign_destinations(
    q: Optional[str] = Query(default=None, max_length=120),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    return _gsn_house_destination_catalogue(
        db,
        query=q,
        limit=int(limit),
        offset=int(offset),
    )


@router.post("/admin/gsn-house-campaigns/preview")
def preview_gsn_house_campaign(
    payload: GsnHouseCampaignPreviewIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    current_time = _now_utc().replace(microsecond=0)
    expires_at = _resolve_gsn_house_campaign_expiry(
        payload.expires_at,
        current_time=current_time,
    )
    schedule = _resolve_gsn_house_campaign_schedule(
        payload.schedule,
        expires_at=expires_at,
        current_time=current_time,
    )
    return _gsn_house_destination_preview(
        db,
        clan_ids=payload.clan_ids,
        promotion_count=payload.promotion_count,
        schedule=schedule,
        expires_at=expires_at,
        current_time=current_time,
    )


@router.post("/admin/gsn-house-campaigns")
def create_gsn_house_campaign(
    payload: GsnHouseCampaignCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    _require_platform_admin(current_user)
    advertiser_contact_phone = _normalize_advertiser_contact_phone(
        payload.advertiser_contact_phone
    )
    current_time = _now_utc().replace(microsecond=0)
    expires_at = _resolve_gsn_house_campaign_expiry(
        payload.expires_at,
        current_time=current_time,
    )
    schedule = _resolve_gsn_house_campaign_schedule(
        payload.schedule,
        expires_at=expires_at,
        current_time=current_time,
    )
    preview = _gsn_house_destination_preview(
        db,
        clan_ids=payload.clan_ids,
        schedule=schedule,
        expires_at=expires_at,
        current_time=current_time,
    )
    target_clan_ids = list(preview["eligible_clan_ids"])
    if not target_clan_ids:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "no_gsn_house_campaign_destinations",
                "message": (
                    "No selected community is eligible. The community must be active, "
                    "Spotlight must remain available, and no governing Community Domain "
                    "advertising exclusion may apply."
                ),
                "excluded_destinations": preview["excluded_destinations"],
            },
        )

    image_url, video_url = _require_usable_spotlight_media(
        image_url=payload.image_url,
        video_url=payload.video_url,
    )
    publication_key = _spotlight_publication_key(payload.idempotency_key)
    if publication_key is None:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "gsn_house_campaign_idempotency_key_required",
                "message": "Provide a non-empty idempotency key before publishing.",
            },
        )
    publisher = _get_or_create_gsn_house_publisher(db)

    replay = _direct_publication_replay(
        db=db,
        owner_user_id=int(publisher.id),
        publication_key=publication_key,
        target_clan_ids=target_clan_ids,
        shop_id=None,
        message=payload.message,
        image_url=image_url,
        video_url=video_url,
        priority_mode=SPOTLIGHT_FREE,
        visibility_scope=SPOTLIGHT_DISTRIBUTION_SCOPE_SELECTED_COMMUNITIES,
        advertiser_contact_phone=advertiser_contact_phone,
        expires_at=expires_at if payload.expires_at is not None else None,
    )
    if replay is not None:
        replay_campaign_id = _safe_int(
            (replay.get('item') or {}).get('spotlight_campaign_id'),
            0,
        )
        replay_pacing = (
            db.query(SpotlightCampaignPacingState)
            .filter(SpotlightCampaignPacingState.campaign_id == replay_campaign_id)
            .one_or_none()
            if replay_campaign_id > 0
            else None
        )
        replay_schedule = _gsn_house_schedule_from_pacing(
            replay_pacing,
            now=current_time,
        )
        if bool(schedule is not None) != bool(replay_schedule.get('timed')):
            raise HTTPException(
                status_code=409,
                detail={
                    'code': 'spotlight_idempotency_key_reused',
                    'message': 'This publication key already belongs to a different Spotlight schedule.',
                },
            )
        if schedule is not None and (
            _iso_or_none(schedule.get('starts_at')) != replay_schedule.get('starts_at')
            or _iso_or_none(schedule.get('ends_at')) != replay_schedule.get('ends_at')
            or int(schedule.get('interval_minutes') or 0)
            != int(replay_schedule.get('interval_minutes') or 0)
        ):
            raise HTTPException(
                status_code=409,
                detail={
                    'code': 'spotlight_idempotency_key_reused',
                    'message': 'This publication key already belongs to a different Spotlight schedule.',
                },
            )
        replay.update(
            {
                "eligible_destinations": preview["eligible_destinations"],
                "excluded_destinations": preview["excluded_destinations"],
                "excluded_count": preview["excluded_count"],
                "governance_boundary": preview["governance_boundary"],
            }
        )
        return replay

    _expire_stale_spotlight_campaigns_for_owner(
        db=db,
        owner_user_id=int(publisher.id),
    )
    active_inventory_count = (
        db.query(func.count(SpotlightCampaign.id))
        .filter(SpotlightCampaign.owner_user_id == int(publisher.id))
        .filter(SpotlightCampaign.source_kind == SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE)
        .filter(SpotlightCampaign.status == SPOTLIGHT_CAMPAIGN_STATUS_ACTIVE)
        .scalar()
        or 0
    )
    if int(active_inventory_count) >= GSN_HOUSE_PILOT_ACTIVE_INVENTORY_LIMIT:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "gsn_house_pilot_inventory_limit_reached",
                "message": (
                    f"The pilot inventory already has {GSN_HOUSE_PILOT_ACTIVE_INVENTORY_LIMIT} "
                    "active GSN promotions. "
                    "Stop or allow one to expire before adding another. Raise this "
                    "safety limit only after the capacity gate is passed."
                ),
            },
        )

    content_fingerprint = _spotlight_content_fingerprint(
        content_kind=SPOTLIGHT_CONTENT_KIND_BROADCAST,
        shop_id=None,
        origin_clan_id=None,
        message=payload.message,
        image_url=image_url,
        video_url=video_url,
        advertiser_contact_phone=advertiser_contact_phone,
    )
    campaign = _ensure_active_spotlight_campaign(
        db=db,
        owner_user_id=int(publisher.id),
        shop_id=None,
        origin_clan_id=None,
        source_kind=SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE,
        commercial_mode=SPOTLIGHT_COMMERCIAL_MODE_HOUSE,
        distribution_scope=SPOTLIGHT_DISTRIBUTION_SCOPE_SELECTED_COMMUNITIES,
        expires_at=expires_at,
        content_kind=SPOTLIGHT_CONTENT_KIND_BROADCAST,
        content_fingerprint=content_fingerprint,
        created_at=current_time,
    )
    if schedule is not None:
        _configure_gsn_house_campaign_schedule(
            db,
            campaign=campaign,
            schedule=schedule,
            current_time=current_time,
        )
    created_items: list[MarketplaceBroadcast] = []
    for clan_id in target_clan_ids:
        item = MarketplaceBroadcast(
            publication_key=publication_key,
            spotlight_campaign_id=int(campaign.id),
            serving_status=SPOTLIGHT_SERVING,
            content_version=int(campaign.content_version or 1),
            clan_id=int(clan_id),
            author_user_id=int(publisher.id),
            shop_id=None,
            message=_safe_str(payload.message),
            image_url=image_url,
            video_url=video_url,
            advertiser_contact_phone=advertiser_contact_phone,
            priority_mode=SPOTLIGHT_FREE,
            visibility_scope=SPOTLIGHT_DISTRIBUTION_SCOPE_SELECTED_COMMUNITIES,
            expires_at=expires_at,
            authorized_expires_at=expires_at,
            serving_status_changed_at=current_time,
            created_at=current_time,
        )
        db.add(item)
        created_items.append(item)

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        replay_publisher = (
            db.query(User)
            .filter(User.gmfn_id == GSN_HOUSE_PUBLISHER_ID)
            .first()
        )
        replay = (
            _direct_publication_replay(
                db=db,
                owner_user_id=int(replay_publisher.id),
                publication_key=publication_key,
                target_clan_ids=target_clan_ids,
                shop_id=None,
                message=payload.message,
                image_url=image_url,
                video_url=video_url,
                priority_mode=SPOTLIGHT_FREE,
                visibility_scope=SPOTLIGHT_DISTRIBUTION_SCOPE_SELECTED_COMMUNITIES,
                advertiser_contact_phone=advertiser_contact_phone,
                expires_at=expires_at if payload.expires_at is not None else None,
            )
            if replay_publisher is not None
            else None
        )
        if replay is not None:
            replay.update(
                {
                    "eligible_destinations": preview["eligible_destinations"],
                    "excluded_destinations": preview["excluded_destinations"],
                    "excluded_count": preview["excluded_count"],
                    "governance_boundary": preview["governance_boundary"],
                }
            )
            return replay
        raise HTTPException(
            status_code=409,
            detail={
                "code": "gsn_house_campaign_publication_conflict",
                "message": (
                    "Another matching GSN house campaign publication is completing. "
                    "Retry with the same idempotency key."
                ),
            },
        )

    ensure_initial_content_version(db, campaign=campaign, placement=created_items[0])
    activation_snapshot_dedupe = hashlib.sha256(
        f"gsn-house-activation-snapshot:{int(campaign.id)}".encode("utf-8")
    ).hexdigest()
    log_trust_event(
        db,
        event_type="marketplace.gsn_house_campaign.activation_snapshot",
        clan_id=None,
        actor_user_id=int(current_user.id),
        subject_user_id=int(publisher.id),
        meta={
            "spotlight_campaign_id": int(campaign.id),
            "publisher": GSN_HOUSE_PUBLISHER_NAME,
            "source_kind": SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE,
            "commercial_mode": SPOTLIGHT_COMMERCIAL_MODE_HOUSE,
            "distribution_scope": (
                SPOTLIGHT_DISTRIBUTION_SCOPE_SELECTED_COMMUNITIES
            ),
            "requested_clan_ids": list(preview["requested_clan_ids"]),
            "eligible_clan_ids": list(preview["eligible_clan_ids"]),
            "excluded_destinations": [
                {
                    "clan_id": int(row["clan_id"]),
                    "reason_code": _safe_str(row.get("reason_code")),
                }
                for row in preview["excluded_destinations"]
            ],
            "activated_at": _iso_or_none(
                getattr(campaign, "activated_at", None)
            ),
            "authorized_expires_at": _iso_or_none(expires_at),
            "delivery_schedule": (
                {
                    "mode": "timed_interval",
                    "starts_at": _iso_or_none(schedule.get('starts_at')),
                    "ends_at": _iso_or_none(schedule.get('ends_at')),
                    "interval_minutes": int(schedule.get('interval_minutes') or 0),
                    "requested_slot_count": int(schedule.get('requested_slot_count') or 0),
                    "timezone_label": _safe_str(schedule.get('timezone_label')) or None,
                }
                if schedule is not None
                else {"mode": "normal"}
            ),
            "member_advertising_credit_consumed": False,
            "advertiser_contact_method": "phone",
            "advertiser_contact_phone_last4": advertiser_contact_phone[-4:],
            "publication_key_hash": hashlib.sha256(
                publication_key.encode("utf-8")
            ).hexdigest(),
            "reason": "gsn_house_campaign_activation_snapshot",
        },
        dedupe_key=activation_snapshot_dedupe,
        commit=False,
        refresh=False,
    )
    for item in created_items:
        event_dedupe = hashlib.sha256(
            f"gsn-house:{publication_key}:{int(item.clan_id)}".encode("utf-8")
        ).hexdigest()
        log_trust_event(
            db,
            event_type="marketplace.gsn_house_campaign.published",
            clan_id=int(item.clan_id),
            actor_user_id=int(current_user.id),
            subject_user_id=int(publisher.id),
            meta={
                "broadcast_id": int(item.id),
                "spotlight_campaign_id": int(campaign.id),
                "publisher": GSN_HOUSE_PUBLISHER_NAME,
                "source_kind": SPOTLIGHT_CAMPAIGN_SOURCE_GSN_HOUSE,
                "commercial_mode": SPOTLIGHT_COMMERCIAL_MODE_HOUSE,
                "distribution_scope": SPOTLIGHT_DISTRIBUTION_SCOPE_SELECTED_COMMUNITIES,
                "community_endorsement": False,
                "trust_signal": False,
                "member_advertising_credit_consumed": False,
                "advertiser_contact_method": "phone",
                "advertiser_contact_phone_last4": advertiser_contact_phone[-4:],
                "authorized_expires_at": _iso_or_none(expires_at),
                "delivery_schedule_mode": (
                    "timed_interval" if schedule is not None else "normal"
                ),
                "reason": "gsn_house_campaign_published",
            },
            dedupe_key=event_dedupe,
            commit=False,
            refresh=False,
        )
    db.commit()
    for item in created_items:
        db.refresh(item)

    return {
        "ok": True,
        "item": _broadcast_out(db, created_items[0]),
        "items": [_broadcast_out(db, item) for item in created_items],
        "propagated_clan_ids": target_clan_ids,
        "propagated_count": len(created_items),
        "eligible_destinations": preview["eligible_destinations"],
        "excluded_destinations": preview["excluded_destinations"],
        "excluded_count": preview["excluded_count"],
        "governance_boundary": preview["governance_boundary"],
        "idempotent_replay": False,
        "member_advertising_credit_consumed": False,
        "schedule": (
            {
                "mode": "timed_interval",
                "timed": True,
                "starts_at": _iso_or_none(schedule.get('starts_at')),
                "ends_at": _iso_or_none(schedule.get('ends_at')),
                "interval_minutes": int(schedule.get('interval_minutes') or 0),
                "requested_slot_count": int(schedule.get('requested_slot_count') or 0),
                "timezone_label": _safe_str(schedule.get('timezone_label')) or None,
                "guarantee": "eligible_presentation_opportunity_not_clock_playback_or_reach",
                "premium_pricing_status": "peak_time_surcharge_policy_undecided",
            }
            if schedule is not None
            else {"mode": "normal", "timed": False}
        ),
    }


@router.get("/broadcasts")
def list_marketplace_broadcasts(
    clan_id: Optional[int] = Query(default=None),
    active_only: bool = Query(default=True),
    limit: int = Query(default=100, ge=1, le=300),
    offset: int = Query(default=0, ge=0, le=100000),
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    explicit_candidate = _safe_int(clan_id, 0)
    header_candidate = _safe_int(x_clan_id, 0)

    selected_clan_id: Optional[int] = None
    if explicit_candidate > 0:
        selected_clan_id = int(explicit_candidate)
    elif header_candidate > 0:
        selected_clan_id = int(header_candidate)

    if selected_clan_id is not None:
        _require_active_membership(
            db=db,
            user_id=int(current_user.id),
            clan_id=int(selected_clan_id),
        )
        clan_ids = [int(selected_clan_id)]
    else:
        clan_ids = _get_active_clan_ids_for_user(
            db=db,
            user_id=int(current_user.id),
        )
        if not clan_ids:
            return {
                "items": [],
                "total": 0,
                "clan_id": None,
            }

    q = db.query(MarketplaceBroadcast).filter(
        MarketplaceBroadcast.clan_id.in_(clan_ids)
    )
    hidden_campaign_ids = _hidden_spotlight_campaign_ids(
        db,
        user_id=int(current_user.id),
    )
    if hidden_campaign_ids:
        q = q.filter(
            or_(
                MarketplaceBroadcast.spotlight_campaign_id.is_(None),
                ~MarketplaceBroadcast.spotlight_campaign_id.in_(sorted(hidden_campaign_ids)),
            )
        )

    if active_only:
        now = _now_utc()
        q = q.filter(MarketplaceBroadcast.serving_status == SPOTLIGHT_SERVING)
        q = q.filter(
            ((MarketplaceBroadcast.authorized_expires_at.isnot(None))
             & (MarketplaceBroadcast.authorized_expires_at > now))
            | ((MarketplaceBroadcast.authorized_expires_at.is_(None))
               & ((MarketplaceBroadcast.expires_at.is_(None))
                  | (MarketplaceBroadcast.expires_at > now)))
        )

    matching_total = q.count()
    video_total = q.filter(
        MarketplaceBroadcast.video_url.isnot(None),
        MarketplaceBroadcast.video_url != "",
    ).count()
    image_total = q.filter(
        MarketplaceBroadcast.image_url.isnot(None),
        MarketplaceBroadcast.image_url != "",
    ).count()

    priority_rank = case(
        (MarketplaceBroadcast.priority_mode == SPOTLIGHT_PAID, 1),
        else_=0,
    )

    items = (
        q.order_by(
            priority_rank.desc(),
            MarketplaceBroadcast.created_at.desc(),
            MarketplaceBroadcast.id.desc(),
        )
        .offset(int(offset))
        .limit(int(limit))
        .all()
    )

    return {
        "items": [_broadcast_out(db, x) for x in items],
        "total": len(items),
        "matching_total": matching_total,
        "active_total": matching_total if active_only else None,
        "offset": int(offset),
        "next_offset": (
            0
            if matching_total <= 0 or int(offset) + len(items) >= matching_total
            else int(offset) + len(items)
        ),
        "video_total": video_total,
        "image_total": image_total,
        "clan_id": selected_clan_id,
        "spotlight_capacity_pilot_override_active": _spotlight_capacity_pilot_override_active(),
    }


@router.post("/broadcasts")
def create_marketplace_broadcast(
    payload: MarketplaceBroadcastCreateIn,
    x_clan_id: Optional[str] = Header(default=None, alias="X-Clan-Id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    priority_mode = _resolve_priority_mode(payload.priority_mode)
    visibility_scope = _safe_str(payload.visibility_scope, "direct_communities").lower()
    if visibility_scope != "direct_communities":
        raise HTTPException(
            status_code=400,
            detail={
                "code": "unsupported_spotlight_visibility_scope",
                "message": (
                    "Direct Spotlight publication supports direct communities only. "
                    "Use Network Repost for marketplace repost placement."
                ),
            },
        )
    image_url, video_url = _require_usable_spotlight_media(
        image_url=payload.image_url,
        video_url=payload.video_url,
    )

    shop = None
    if payload.shop_id:
        shop = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.id == int(payload.shop_id))
            .first()
        )
        if not shop:
            raise HTTPException(status_code=404, detail="Shop not found")
        if not bool(getattr(shop, "is_active", True)):
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "spotlight_shop_inactive",
                    "message": "Spotlight can only be published from an active shop.",
                },
            )

        if not _shop_owner_can_manage(current_user=current_user, shop=shop):
            raise HTTPException(
                status_code=403,
                detail="Only the shop owner can create a spotlight for this shop",
            )

        shop_clan_id = int(getattr(shop, "clan_id", 0) or 0)
        if shop_clan_id <= 0:
            raise HTTPException(
                status_code=400,
                detail="Shop is not attached to a community.",
            )
        resolved_clan_id = shop_clan_id
    else:
        requested_clan_id = _resolve_clan_id(
            current_user=current_user,
            db=db,
            explicit_clan_id=payload.clan_id,
            header_clan_id=x_clan_id,
        )
        resolved_clan_id = int(requested_clan_id)

    source_product = None
    if payload.source_product_id is not None:
        if shop is None:
            raise HTTPException(
                status_code=400,
                detail="A Spotlight product must belong to the publishing shop.",
            )
        source_product = db.get(MarketplaceProduct, int(payload.source_product_id))
        if source_product is None:
            raise HTTPException(status_code=404, detail="Spotlight product not found")
        visibility_mode = _safe_str(
            getattr(source_product, "visibility_mode", None),
            VISIBILITY_COMMUNITY,
        ).lower()
        if (
            not bool(getattr(source_product, "is_active", False))
            or visibility_mode not in {VISIBILITY_COMMUNITY, "public", "community"}
            or int(getattr(source_product, "shop_id", 0) or 0) != int(shop.id)
            or int(getattr(source_product, "seller_user_id", 0) or 0)
            != int(getattr(shop, "owner_user_id", 0) or 0)
            or int(getattr(source_product, "clan_id", 0) or 0)
            != int(getattr(shop, "clan_id", 0) or 0)
        ):
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "spotlight_source_product_invalid",
                    "message": (
                        "Choose an active community-visible product owned by this Shop."
                    ),
                },
            )

    _require_active_spotlight_clan(db=db, clan_id=resolved_clan_id)
    _require_active_membership(
        db=db,
        user_id=int(current_user.id),
        clan_id=resolved_clan_id,
    )

    # A direct publish always receives one server-authorised 24-hour unit.
    # Caller-supplied expiry remains accepted for wire compatibility but cannot
    # shorten, lengthen, or otherwise control the paid/free entitlement.

    if shop is not None:
        if priority_mode != SPOTLIGHT_PAID and visibility_scope == "direct_communities":
            target_clan_ids = [
                int(clan_id)
                for clan_id in _get_active_spotlight_clan_ids_for_user(
                    db=db,
                    user_id=int(current_user.id),
                )
                if _shop_is_visible_in_clan(db, shop=shop, clan_id=int(clan_id))
            ]
        else:
            target_clan_ids = [int(resolved_clan_id)]
    else:
        target_clan_ids = _get_active_spotlight_clan_ids_for_user(
            db=db,
            user_id=int(current_user.id),
        )
    if not target_clan_ids:
        raise HTTPException(status_code=400, detail="No active community memberships found")

    publication_key = _spotlight_publication_key(payload.idempotency_key)
    replay = _direct_publication_replay(
        db=db,
        owner_user_id=int(current_user.id),
        publication_key=publication_key,
        target_clan_ids=target_clan_ids,
        shop_id=(int(shop.id) if shop is not None else None),
        source_product_id=(int(source_product.id) if source_product is not None else None),
        message=payload.message,
        image_url=image_url,
        video_url=video_url,
        priority_mode=priority_mode,
        visibility_scope=visibility_scope,
    )
    if replay is not None:
        return replay

    for target_clan_id in target_clan_ids:
        require_domain_spotlight_enabled(db, clan_id=int(target_clan_id))

    current_time = _now_utc().replace(microsecond=0)
    expires_at = activation_expiry(current_time, authorized_days=1)
    skipped_capacity_clan_ids: list[int] = []
    daily_free_spotlight_count = 0

    if priority_mode == SPOTLIGHT_PAID:
        if not shop:
            raise HTTPException(
                status_code=400,
                detail="Paid spotlight requires a shop_id.",
            )

        if not has_active_feature(
            db,
            owner_user_id=int(current_user.id),
            feature_code=FEATURE_SPOTLIGHT_PRIORITY,
            shop_id=int(shop.id),
        ):
            raise HTTPException(
                status_code=403,
                detail="No active paid spotlight entitlement found for this shop.",
            )

        active_campaign = _active_spotlight_campaign_for_owner(
            db=db,
            owner_user_id=int(current_user.id),
            now=current_time,
        )
        if (
            active_campaign is not None
            and _spotlight_campaign_delivery_exhausted(
                db=db,
                campaign_id=int(active_campaign.id),
            )
        ):
            _reject_delivery_exhausted_campaign()

        active_paid_count = _count_active_paid_spotlights_for_shop(
            db=db,
            shop_id=int(shop.id),
            now=current_time,
        )
        if active_paid_count > 0:
            replay = _direct_publication_replay(
                db=db,
                owner_user_id=int(current_user.id),
                publication_key=publication_key,
                target_clan_ids=target_clan_ids,
                shop_id=int(shop.id),
                source_product_id=(
                    int(source_product.id) if source_product is not None else None
                ),
                message=payload.message,
                image_url=image_url,
                video_url=video_url,
                priority_mode=priority_mode,
                visibility_scope=visibility_scope,
            )
            if replay is not None:
                return replay
            raise HTTPException(
                status_code=400,
                detail="A paid spotlight is already active for this shop. Wait for it to end before starting another one.",
            )
    else:
        daily_free_spotlight_count = _count_free_spotlight_runs_for_author_today(
            db=db,
            author_user_id=int(current_user.id),
            now=current_time,
        )
        if daily_free_spotlight_count >= FREE_SPOTLIGHT_DAILY_LIMIT_PER_AUTHOR:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Your free Spotlight for today has already been used. "
                    "Wait until the next UTC day or use paid Spotlight."
                ),
            )

    if not target_clan_ids:
        raise HTTPException(status_code=400, detail="No eligible community spotlight placements found")

    created_at = current_time
    content_fingerprint = _spotlight_content_fingerprint(
        content_kind=SPOTLIGHT_CONTENT_KIND_BROADCAST,
        shop_id=int(shop.id) if shop is not None else None,
        origin_clan_id=resolved_clan_id,
        message=payload.message,
        image_url=image_url,
        video_url=video_url,
        source_product_id=(int(source_product.id) if source_product is not None else None),
    )
    campaign = _ensure_active_spotlight_campaign(
        db=db,
        owner_user_id=int(current_user.id),
        shop_id=int(shop.id) if shop is not None else None,
        origin_clan_id=resolved_clan_id,
        source_kind=SPOTLIGHT_CAMPAIGN_SOURCE_DIRECT,
        commercial_mode=priority_mode,
        distribution_scope=visibility_scope,
        expires_at=expires_at,
        content_kind=SPOTLIGHT_CONTENT_KIND_BROADCAST,
        content_fingerprint=content_fingerprint,
        source_product_id=(int(source_product.id) if source_product is not None else None),
        opportunity_metadata=(
            _spotlight_opportunity_metadata_for_product(source_product)
            if source_product is not None
            else _spotlight_opportunity_metadata_from_payload(payload)
        ),
        created_at=created_at,
    )
    created_items: list[MarketplaceBroadcast] = []

    for clan_id in target_clan_ids:
        item = MarketplaceBroadcast(
            publication_key=publication_key,
            spotlight_campaign_id=int(campaign.id),
            serving_status=SPOTLIGHT_SERVING,
            content_version=int(campaign.content_version or 1),
            clan_id=int(clan_id),
            author_user_id=int(current_user.id),
            shop_id=int(shop.id) if shop is not None else None,
            message=_safe_str(payload.message),
            image_url=image_url,
            video_url=video_url,
            priority_mode=priority_mode,
            visibility_scope=visibility_scope,
            expires_at=expires_at,
            authorized_expires_at=expires_at,
            serving_status_changed_at=created_at,
            created_at=created_at,
        )
        db.add(item)
        created_items.append(item)

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        replay = _direct_publication_replay(
            db=db,
            owner_user_id=int(current_user.id),
            publication_key=publication_key,
            target_clan_ids=target_clan_ids,
            shop_id=(int(shop.id) if shop is not None else None),
            source_product_id=(int(source_product.id) if source_product is not None else None),
            message=payload.message,
            image_url=image_url,
            video_url=video_url,
            priority_mode=priority_mode,
            visibility_scope=visibility_scope,
        )
        if replay is not None:
            return replay
        raise HTTPException(
            status_code=409,
            detail={
                "code": "spotlight_publication_conflict",
                "message": (
                    "Another matching Spotlight publication is completing. "
                    "Retry with the same publication key; no credit was consumed by this attempt."
                ),
            },
        )
    ensure_initial_content_version(db, campaign=campaign, placement=created_items[0])

    if priority_mode == SPOTLIGHT_PAID:
        primary_for_usage = next(
            (x for x in created_items if int(x.clan_id) == int(resolved_clan_id)),
            created_items[0],
        )
        usage = consume_feature_units(
            db,
            owner_user_id=int(current_user.id),
            feature_code=FEATURE_SPOTLIGHT_PRIORITY,
            units=1,
            shop_id=int(shop.id),
            reference_key=(
                f"marketplace.broadcast.request:{publication_key}"
                if publication_key
                else f"marketplace.broadcast:{int(primary_for_usage.id)}"
            ),
            note="Subscription Spotlight publish",
            commit=False,
        )
        if not bool(usage.get("ok")):
            db.rollback()
            raise HTTPException(
                status_code=403,
                detail="No unused paid spotlight credit is available for this shop.",
            )

    db.commit()

    for item in created_items:
        db.refresh(item)

    canonical_shop = shop
    if canonical_shop is None:
        canonical_shop = _get_canonical_shop_by_owner(
            db,
            owner_user_id=int(current_user.id),
        )

    for item in created_items:
        log_trust_event(
            db,
            event_type="marketplace.broadcast.created",
            clan_id=int(item.clan_id),
            actor_user_id=int(current_user.id),
            subject_user_id=int(current_user.id),
            loan_id=None,
            guarantor_id=None,
            meta={
                "broadcast_id": int(item.id),
                "spotlight_campaign_id": int(campaign.id),
                "shop_id": int(canonical_shop.id) if canonical_shop else None,
                "message_preview": _safe_str(item.message)[:120],
                "image_url": item.image_url,
                "video_url": getattr(item, "video_url", None),
                "priority_mode": priority_mode,
                "visibility_scope": visibility_scope,
                "expires_at": item.expires_at.isoformat() if item.expires_at else None,
                "propagated_to_all_active_clans": True,
                "propagated_clan_count": len(target_clan_ids),
                "skipped_capacity_clan_ids": skipped_capacity_clan_ids,
                "free_spotlight_daily_limit_per_author": (
                    FREE_SPOTLIGHT_DAILY_LIMIT_PER_AUTHOR
                ),
                "reason": "marketplace_broadcast_created",
            },
            commit=False,
            refresh=False,
        )
    primary_item = next(
        (x for x in created_items if int(x.clan_id) == int(resolved_clan_id)),
        created_items[0],
    )
    follower_notification_rows: list[Notification] = []
    if canonical_shop is not None:
        shop_name = _public_identity_name(
            getattr(canonical_shop, "name", None),
            fallback="A shop you follow",
        )
        spotlight_publish = priority_mode == SPOTLIGHT_PAID
        follower_notification_rows = _notify_shop_followers(
            db,
            shop=canonical_shop,
            kind=(
                "marketplace.shop.spotlight_created"
                if spotlight_publish
                else "marketplace.shop.broadcast_created"
            ),
            title=(
                f"{shop_name} posted a spotlight"
                if spotlight_publish
                else f"{shop_name} posted an update"
            ),
            message=(
                f"{shop_name} posted a new shop spotlight. Open it from your GSN updates."
                if spotlight_publish
                else f"{shop_name} posted a new shop update. Open it from your GSN updates."
            ),
            action_url=_shop_public_action_url(
                db,
                shop=canonical_shop,
                clan_id=int(primary_item.clan_id),
                broadcast_id=int(primary_item.id),
            ),
            clan_ids=target_clan_ids,
        )
    db.commit()
    dispatch_web_push_for_notifications(db, follower_notification_rows)

    return {
        "ok": True,
        "item": _broadcast_out(db, primary_item),
        "items": [_broadcast_out(db, x) for x in created_items],
        "propagated_clan_ids": target_clan_ids,
        "propagated_count": len(created_items),
        "skipped_capacity_clan_ids": skipped_capacity_clan_ids,
        "skipped_capacity_count": len(skipped_capacity_clan_ids),
        "free_spotlight_daily_limit_per_author": FREE_SPOTLIGHT_DAILY_LIMIT_PER_AUTHOR,
        "free_spotlight_used_today_before_publish": daily_free_spotlight_count,
        "spotlight_capacity_pilot_override_active": _spotlight_capacity_pilot_override_active(),
        "idempotent_replay": False,
    }


def _owned_spotlight_campaign(
    db: Session,
    *,
    campaign_id: int,
    current_user: User,
) -> SpotlightCampaign:
    campaign = db.get(SpotlightCampaign, int(campaign_id))
    if campaign is None:
        raise HTTPException(status_code=404, detail="Spotlight campaign not found")
    if int(campaign.owner_user_id) != int(current_user.id) and not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Only the Spotlight owner can change this campaign")
    return campaign


def _spotlight_lifecycle_error(exc: SpotlightLifecycleError) -> HTTPException:
    status_code = 503 if exc.code == "spotlight_lifecycle_writers_disabled" else 409
    return HTTPException(
        status_code=status_code,
        detail={"code": exc.code, "message": exc.message},
    )


def _spotlight_campaign_status_out(
    db: Session,
    *,
    campaign: SpotlightCampaign,
) -> Dict[str, Any]:
    placements = (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.spotlight_campaign_id == int(campaign.id))
        .order_by(MarketplaceBroadcast.id.asc())
        .all()
    )
    return {
        "campaign_id": int(campaign.id),
        "status": campaign.status,
        "serving_status": campaign.serving_status,
        "content_version": int(campaign.content_version or 1),
        "activated_at": campaign.activated_at.isoformat() if campaign.activated_at else None,
        "authorized_expires_at": (
            authorized_expiry(campaign).isoformat() if authorized_expiry(campaign) else None
        ),
        "expiry_unchanged_by_lifecycle_action": True,
        "placements": [
            {
                "broadcast_id": int(row.id),
                "clan_id": int(row.clan_id),
                "serving_status": row.serving_status,
                "content_version": int(row.content_version or 1),
                "authorized_expires_at": (
                    authorized_expiry(row).isoformat() if authorized_expiry(row) else None
                ),
            }
            for row in placements
        ],
        "lifecycle_writers_enabled": lifecycle_writers_enabled(),
        "serving_contract_version": SPOTLIGHT_SERVING_CONTRACT_VERSION,
    }


@router.post("/spotlight-campaigns/{campaign_id}/correction-hold")
def hold_spotlight_for_correction(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    campaign = _owned_spotlight_campaign(db, campaign_id=campaign_id, current_user=current_user)
    try:
        place_correction_hold(db, campaign=campaign)
        db.commit()
    except SpotlightLifecycleError as exc:
        db.rollback()
        raise _spotlight_lifecycle_error(exc) from exc
    return {"ok": True, "campaign": _spotlight_campaign_status_out(db, campaign=campaign)}


@router.post("/spotlight-campaigns/{campaign_id}/replace")
def replace_spotlight_correction(
    campaign_id: int,
    payload: SpotlightCorrectionReplacementIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    campaign = _owned_spotlight_campaign(db, campaign_id=campaign_id, current_user=current_user)
    existing_campaign_video_urls = tuple(
        row[0]
        for row in (
            db.query(MarketplaceBroadcast.video_url)
            .filter(MarketplaceBroadcast.spotlight_campaign_id == int(campaign.id))
            .filter(MarketplaceBroadcast.video_url.isnot(None))
            .all()
        )
    )
    image_url, video_url = _require_usable_spotlight_media(
        image_url=payload.image_url,
        video_url=payload.video_url,
        allowed_legacy_video_values=existing_campaign_video_urls,
    )
    content_kind = (
        SPOTLIGHT_CONTENT_KIND_PRODUCT
        if payload.source_product_id is not None
        else SPOTLIGHT_CONTENT_KIND_BROADCAST
    )
    fingerprint = _spotlight_content_fingerprint(
        content_kind=content_kind,
        shop_id=campaign.shop_id,
        origin_clan_id=campaign.origin_clan_id,
        message=payload.message,
        image_url=image_url,
        video_url=video_url,
        source_product_id=payload.source_product_id,
    )
    try:
        version = replace_content(
            db,
            campaign=campaign,
            content_kind=content_kind,
            content_fingerprint=fingerprint,
            message=payload.message,
            image_url=image_url,
            video_url=video_url,
            source_product_id=payload.source_product_id,
        )
        db.commit()
    except SpotlightLifecycleError as exc:
        db.rollback()
        raise _spotlight_lifecycle_error(exc) from exc
    return {
        "ok": True,
        "content_version": int(version.version),
        "campaign": _spotlight_campaign_status_out(db, campaign=campaign),
    }


@router.post("/spotlight-campaigns/{campaign_id}/withdraw")
def withdraw_spotlight_permanently(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    campaign = _owned_spotlight_campaign(db, campaign_id=campaign_id, current_user=current_user)
    try:
        permanently_withdraw(db, campaign=campaign)
        db.commit()
    except SpotlightLifecycleError as exc:
        db.rollback()
        raise _spotlight_lifecycle_error(exc) from exc
    return {
        "ok": True,
        "credit_restored": False,
        "unused_time_restored": False,
        "cci_changed": False,
        "campaign": _spotlight_campaign_status_out(db, campaign=campaign),
    }


@router.delete("/broadcasts/{broadcast_id}")
def delete_marketplace_broadcast(
    broadcast_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    item = (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.id == int(broadcast_id))
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Spotlight post not found")

    if int(item.author_user_id) != int(current_user.id) and not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="You can only delete your own spotlight post")

    if item.spotlight_campaign_id is not None:
        campaign = _owned_spotlight_campaign(
            db,
            campaign_id=int(item.spotlight_campaign_id),
            current_user=current_user,
        )
        try:
            permanently_withdraw(
                db,
                campaign=campaign,
                existing_owner_takedown=True,
            )
            db.commit()
        except SpotlightLifecycleError as exc:
            db.rollback()
            raise _spotlight_lifecycle_error(exc) from exc
        return {
            "ok": True,
            "deleted_items": [],
            "withdrawn_items": [
                _broadcast_out(db, row)
                for row in db.query(MarketplaceBroadcast)
                .filter(MarketplaceBroadcast.spotlight_campaign_id == int(campaign.id))
                .order_by(MarketplaceBroadcast.id.asc())
                .all()
            ],
            "permanent_withdrawal": True,
            "credit_restored": False,
            "unused_time_restored": False,
            "campaign": _spotlight_campaign_status_out(db, campaign=campaign),
        }

    sibling_rows = (
        db.query(MarketplaceBroadcast)
        .filter(
            MarketplaceBroadcast.author_user_id == int(item.author_user_id),
            MarketplaceBroadcast.created_at == item.created_at,
            MarketplaceBroadcast.message == item.message,
            MarketplaceBroadcast.image_url == item.image_url,
            MarketplaceBroadcast.video_url == getattr(item, "video_url", None),
            MarketplaceBroadcast.expires_at == item.expires_at,
            MarketplaceBroadcast.priority_mode == item.priority_mode,
            MarketplaceBroadcast.shop_id == item.shop_id,
            MarketplaceBroadcast.visibility_scope == item.visibility_scope,
        )
        .order_by(MarketplaceBroadcast.id.asc())
        .all()
    )
    if all(int(row.id) != int(item.id) for row in sibling_rows):
        sibling_rows.insert(0, item)

    deleted_snapshots = [_broadcast_out(db, row) for row in sibling_rows]
    campaign_ids = sorted(
        {
            int(row.spotlight_campaign_id)
            for row in sibling_rows
            if getattr(row, "spotlight_campaign_id", None) is not None
        }
    )

    for row in sibling_rows:
        db.delete(row)
    db.flush()
    for campaign_id in campaign_ids:
        _end_spotlight_campaign_if_no_active_placements(
            db=db,
            campaign_id=int(campaign_id),
        )
    db.commit()

    for deleted_snapshot in deleted_snapshots:
        log_trust_event(
            db,
            event_type="marketplace.broadcast.deleted",
            clan_id=int(deleted_snapshot["clan_id"]),
            actor_user_id=int(current_user.id),
            subject_user_id=int(current_user.id),
            loan_id=None,
            guarantor_id=None,
            meta={
                "broadcast_id": int(deleted_snapshot["id"]),
                "spotlight_campaign_id": deleted_snapshot.get("spotlight_campaign_id"),
                "shop_id": deleted_snapshot.get("shop_id"),
                "priority_mode": deleted_snapshot.get("priority_mode"),
                "visibility_scope": deleted_snapshot.get("visibility_scope"),
                "message_preview": _safe_str(deleted_snapshot.get("message"))[:120],
                "image_url": deleted_snapshot.get("image_url"),
                "video_url": deleted_snapshot.get("video_url"),
                "propagated_delete": True,
                "reason": "marketplace_broadcast_deleted",
            },
            commit=False,
            refresh=False,
        )
    db.commit()

    return {
        "ok": True,
        "deleted": deleted_snapshots[0] if deleted_snapshots else None,
        "deleted_items": deleted_snapshots,
        "deleted_count": len(deleted_snapshots),
    }
