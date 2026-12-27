from __future__ import annotations

import json
from urllib.parse import quote
from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response
from sqlalchemy import and_, or_
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import (
    Clan,
    ClanMembership,
    DemandAudioAttachment,
    DemandMediaAttachment,
    MarketplaceProduct,
    MarketplaceBroadcast,
    MarketplaceRequest,
    MarketplaceRequestActivity,
    MarketplaceRequestResponse,
    MarketplaceShop,
    ProtectedTradeRecord,
    SpotlightCampaign,
    User,
    UserSettings,
)
from app.services.community_integrity_service import _user_settings_table_exists
from app.services.community_domain_feature_policy import require_domain_demand_box_enabled
from app.services.demand_supply_intelligence_service import (
    PRODUCT_VISIBLE_MODES,
    PRODUCT_VISIBILITY_COMMUNITY,
    find_demands_for_supply,
    route_capability_match_notifications,
    demand_response_origin,
    find_supply_for_demand,
    find_supply_for_surface_query,
    resolve_demand_supply_trade_handoff,
    summarize_capability_match_outcome,
)
from app.services.demand_box_access_service import (
    VISIBILITY_SCOPE_COMMUNITY,
    VISIBILITY_SCOPE_PUBLIC,
    VISIBILITY_SCOPE_PROTECTED_TARGET,
    is_protected_target_request as _is_protected_target_request,
    mentioned_handles as _mentioned_handles,
    mentioned_member_ids as _mentioned_member_ids,
    normalize_visibility_scope as _normalize_visibility_scope,
    public_description as _public_description,
    request_visibility_query_clause,
    request_visibility_scope as _request_visibility_scope,
    request_visible_to_user as _row_visible_to_user,
    stored_description as _stored_description,
)
from app.services.marketplace_relay_governance_service import (
    latest_relay_consent,
    record_relay_consent,
)
from app.services.marketplace_shop_privacy_service import (
    ShopPrivacyScope,
    project_shop_contact_fields,
    resolve_shop_privacy_decision,
)
from app.services.vault_access_service import resolve_vault_purchase_access
from app.services.private_conversation_service import ensure_private_conversation
from app.schemas.marketplace_requests import (
    DemandSupplyMatchesOut,
    DemandSupplyMatchOut,
    DemandSupplyPurchaseIntentionCreate,
    DemandSupplySellerContactOut,
    DemandSupplyTradeHandoffOut,
    MarketplaceCommercialIntentOut,
    MarketplaceRequestAttachmentOut,
    MarketplaceProductContextOut,
    MarketplaceProductEnquiryCreate,
    MarketplacePurchaseIntentionCreate,
    MarketplacePurchaseContinuationOut,
    MarketplaceRequestBuyerOutcomeCreate,
    MarketplaceRequestCreate,
    MarketplaceRequestOut,
    MarketplaceRequestUpdateStatus,
    MarketplaceSpotlightShopNowCreate,
    SupplyDemandMatchesOut,
    SurfaceSupplyMatchesOut,
)

router = APIRouter(prefix="/marketplace/requests", tags=["marketplace-requests"])

MAX_REQUESTS_PER_USER_24H = 20
REQUEST_QUOTA_WINDOW_HOURS = 24
DEFAULT_EXPIRY_HOURS = 48


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_urgency(value: str | None) -> str:
    raw = str(value or "medium").strip().lower()
    if raw not in {"low", "medium", "high"}:
        return "medium"
    return raw


def _cleanup_expired_requests(db: Session) -> None:
    now = _now_utc()
    rows = (
        db.query(MarketplaceRequest)
        .filter(
            MarketplaceRequest.status == "open",
            MarketplaceRequest.expires_at.isnot(None),
            MarketplaceRequest.expires_at < now,
        )
        .all()
    )
    changed = False
    for row in rows:
        row.status = "expired"
        db.add(
            MarketplaceRequestActivity(
                marketplace_request_id=int(row.id),
                actor_user_id=None,
                event_type="expired",
                detail="Request expired automatically.",
            )
        )
        changed = True
    if changed:
        db.commit()


def _recent_open_request_count(db: Session, user_id: int) -> int:
    now = _now_utc()
    window_start = now - timedelta(hours=REQUEST_QUOTA_WINDOW_HOURS)
    return (
        db.query(MarketplaceRequest)
        .filter(
            MarketplaceRequest.user_id == user_id,
            MarketplaceRequest.status == "open",
            MarketplaceRequest.created_at >= window_start,
            (
                (MarketplaceRequest.expires_at.is_(None))
                | (MarketplaceRequest.expires_at >= now)
            ),
        )
        .count()
    )


def _community_code(clan: Clan | None) -> str | None:
    if not clan:
        return None
    saved = str(getattr(clan, "community_code", "") or "").strip()
    if saved:
        return saved
    return f"GMFN-C-{int(clan.id):06d}"


def _approved_whatsapp_contact(db: Session, user: User | None) -> str | None:
    if not user:
        return None
    phone = str(getattr(user, "phone_e164", "") or "").strip()
    if not phone or not getattr(user, "phone_verified_at", None):
        return None
    if not _user_settings_table_exists(db):
        return phone
    try:
        settings = (
            db.query(UserSettings)
            .filter(UserSettings.user_id == int(user.id))
            .first()
        )
    except OperationalError:
        db.rollback()
        return phone
    if settings is not None and not bool(getattr(settings, "show_whatsapp_public", False)):
        return None
    return phone


def _active_clan_ids_for_user(db: Session, user_id: int) -> list[int]:
    rows = (
        db.query(ClanMembership.clan_id)
        .filter(
            ClanMembership.user_id == int(user_id),
            ClanMembership.left_at.is_(None),
        )
        .distinct()
        .all()
    )
    return [int(row[0]) for row in rows]


def _require_request_clan(
    db: Session,
    *,
    current_user_id: int,
    requested_clan_id: int | None,
) -> int:
    active_clan_ids = _active_clan_ids_for_user(db, int(current_user_id))

    if requested_clan_id is None:
        if len(active_clan_ids) == 1:
            return int(active_clan_ids[0])
        if len(active_clan_ids) > 1:
            raise HTTPException(
                status_code=400,
                detail="Choose the community this demand should come from.",
            )
        raise HTTPException(
            status_code=400,
            detail="Join or create a community before posting a demand.",
        )

    clan = db.get(Clan, int(requested_clan_id))
    if not clan:
        raise HTTPException(status_code=404, detail="Community not found")

    if int(requested_clan_id) not in active_clan_ids:
        raise HTTPException(
            status_code=403,
            detail="You must belong to this community before posting a demand from it.",
        )

    return int(requested_clan_id)


def _visible_user_ids_for_marketplace_requests(
    db: Session,
    current_user_id: int,
    clan_id: int | None = None,
) -> list[int]:
    """
    System-level visibility rule for DemandBox:

    - Request ownership is user-level (one member creates the request)
    - Visibility is membership-driven
    - If clan_id is provided, show requests from users visible in that community only
    - If clan_id is not provided, show requests from users who share any community
      with the current user
    """
    if clan_id is not None:
        membership_in_target = (
            db.query(ClanMembership)
            .filter(
                ClanMembership.user_id == current_user_id,
                ClanMembership.clan_id == clan_id,
                ClanMembership.left_at.is_(None),
            )
            .first()
        )
        if not membership_in_target:
            return []

        rows = (
            db.query(ClanMembership.user_id)
            .filter(
                ClanMembership.clan_id == clan_id,
                ClanMembership.left_at.is_(None),
            )
            .distinct()
            .all()
        )
        return [row[0] for row in rows]

    my_clan_rows = (
        db.query(ClanMembership.clan_id)
        .filter(
            ClanMembership.user_id == current_user_id,
            ClanMembership.left_at.is_(None),
        )
        .distinct()
        .all()
    )
    my_clan_ids = [row[0] for row in my_clan_rows]
    if not my_clan_ids:
        return [current_user_id]

    rows = (
        db.query(ClanMembership.user_id)
        .filter(
            ClanMembership.clan_id.in_(my_clan_ids),
            ClanMembership.left_at.is_(None),
        )
        .distinct()
        .all()
    )
    visible_ids = [row[0] for row in rows]
    if current_user_id not in visible_ids:
        visible_ids.append(current_user_id)
    return visible_ids


def _safe_text(value: object) -> str:
    return str(value or "").strip()


def _public_requester_display_name(user: User | None) -> str:
    if not user:
        return "GSN member"

    display_name = _safe_text(getattr(user, "display_name", None))
    if display_name:
        return display_name

    gmfn_id = _safe_text(getattr(user, "gmfn_id", None))
    if gmfn_id:
        return gmfn_id

    user_id = getattr(user, "id", None)
    if user_id is not None:
        return f"GSN member {int(user_id)}"

    return "GSN member"



def _public_trust_posture(user: User | None) -> tuple[float | None, str | None]:
    if not user or not getattr(user, "trust_score_updated_at", None):
        return None, None

    score = getattr(user, "trust_score", None)
    band = _safe_text(getattr(user, "trust_band", None)) or None
    return (float(score) if score is not None else None), band

def _is_ask_community_request(row: MarketplaceRequest) -> bool:
    category = _safe_text(getattr(row, "category", None)).lower()
    description = _safe_text(getattr(row, "description", None)).lower()
    return (
        category in {"community ask", "ask community"}
        or "community ask posted through demandbox" in description
    )


def _request_source(row: MarketplaceRequest) -> str:
    if _is_protected_target_request(row):
        return "ask_person"
    return "ask_community" if _is_ask_community_request(row) else "demand_box"


def _request_source_label(row: MarketplaceRequest) -> str:
    source = _request_source(row)
    if source == "ask_person":
        return "Ask Person"
    return "Ask Community" if source == "ask_community" else "DemandBox"


def _request_need_type(row: MarketplaceRequest) -> str:
    return (
        _safe_text(getattr(row, "category", None))
        or _safe_text(getattr(row, "area", None))
        or "General"
    )


def _request_queue_keys(
    row: MarketplaceRequest,
    *,
    current_user_id: int | None,
    mentioned_member_ids: set[int] | None = None,
) -> list[str]:
    keys: list[str] = []
    tagged_member_ids = mentioned_member_ids or set()
    is_mine = current_user_id is not None and int(row.user_id) == int(current_user_id)
    if is_mine:
        keys.append("mine")
    else:
        keys.append("for_me")
    if current_user_id is not None and int(current_user_id) in tagged_member_ids:
        keys.append("tagged_for_me")
    if tagged_member_ids:
        keys.append("direct_tag")
    if _is_protected_target_request(row):
        keys.append("protected_target")
    if _is_ask_community_request(row):
        keys.append("ask_community")
    if _normalize_urgency(getattr(row, "urgency", None)) == "high":
        keys.append("urgent")
    need_key = _request_need_type(row).strip().lower().replace(" ", "_")
    if need_key:
        keys.append(f"need_type:{need_key}")
    return keys


def _request_routing_status(
    row: MarketplaceRequest,
    *,
    mentioned_member_ids: set[int] | None = None,
) -> str:
    if mentioned_member_ids:
        if _is_protected_target_request(row):
            return "protected_member_targeted"
        return "member_tagged"
    return "handle_text_detected" if _mentioned_handles(row) else "community_queue"


def _request_routing_hint(
    row: MarketplaceRequest,
    *,
    mentioned_member_ids: set[int] | None = None,
) -> str:
    if mentioned_member_ids:
        if _is_protected_target_request(row):
            return "Protected request: visible only to the requester and matched target member."
        return "Matched GSN member handles were routed to the tagged queue."
    if _mentioned_handles(row):
        return "Handle text was detected, but no same-community GSN member was matched."
    if _is_ask_community_request(row):
        return "Visible in the Ask Community lane and the wider community queue."
    return "Visible through the community queue."


def _request_action_url(
    row: MarketplaceRequest,
    queue: str | None = None,
    *,
    focus_conversation: bool = False,
) -> str:
    clan_id = getattr(row, "clan_id", None)
    request_id = int(getattr(row, "id", 0) or 0)
    queue_key = queue or (
        "tagged"
        if _is_protected_target_request(row)
        else "ask_community"
        if _is_ask_community_request(row)
        else "open"
    )
    query_parts: list[str] = []
    if clan_id:
        query_parts.append(f"clan_id={int(clan_id)}")
    query_parts.append(f"queue={queue_key}")
    if request_id > 0:
        query_parts.append(f"demand_id={request_id}")
    if focus_conversation:
        query_parts.append("focus=conversation")
    return f"/app/demand-box?{'&'.join(query_parts)}"


def _product_enquiry_context(
    db: Session,
    row: MarketplaceRequest,
) -> MarketplaceProductContextOut | None:
    activity = (
        db.query(MarketplaceRequestActivity)
        .filter(
            MarketplaceRequestActivity.marketplace_request_id == int(row.id),
            MarketplaceRequestActivity.event_type.in_(
                ["product_enquiry_created", "purchase_intention_created"]
            ),
        )
        .order_by(
            MarketplaceRequestActivity.created_at.desc(),
            MarketplaceRequestActivity.id.desc(),
        )
        .first()
    )
    detail = _safe_text(getattr(activity, "detail", None)) if activity else ""
    prefixes = (
        ("demand_purchase:v1:", "demand_box_match_purchase"),
        ("purchase_intention:v1:", "spotlight_purchase_intention"),
        ("product_enquiry:v1:", "demand_box_product_enquiry"),
    )
    matched = next(
        ((prefix, source) for prefix, source in prefixes if detail.startswith(prefix)),
        None,
    )
    if not matched:
        return None
    prefix, shop_source = matched
    try:
        payload = json.loads(detail[len(prefix):])
        product_id = int(payload.get("product_id") or 0)
        shop_id = int(payload.get("shop_id") or 0)
    except (TypeError, ValueError, json.JSONDecodeError):
        return None
    product = db.get(MarketplaceProduct, product_id)
    shop = db.get(MarketplaceShop, shop_id)
    if not product or not shop or int(getattr(product, "shop_id", 0) or 0) != shop_id:
        return None
    owner = db.get(User, int(getattr(shop, "owner_user_id", 0) or 0))
    owner_gmfn_id = _safe_text(getattr(owner, "gmfn_id", None))
    shop_path = None
    if owner_gmfn_id:
        shop_path = (
            f"/shop/{quote(owner_gmfn_id)}?product_id={product_id}"
            f"&clan_id={int(getattr(product, 'clan_id', 0) or 0)}"
            f"&gsn_source={shop_source}"
        )
    price = getattr(product, "price", None)
    return MarketplaceProductContextOut(
        product_id=product_id,
        shop_id=shop_id,
        product_title=(
            _safe_text(getattr(product, "title", None) or getattr(product, "name", None))
            or "Marketplace item"
        ),
        shop_name=_safe_text(getattr(shop, "name", None)) or "Marketplace shop",
        listed_price=str(price) if price is not None else None,
        currency=_safe_text(getattr(product, "currency", None)) or None,
        shop_path=shop_path,
    )


def _commercial_intent_context(
    db: Session,
    row: MarketplaceRequest,
) -> MarketplaceCommercialIntentOut | None:
    activity = (
        db.query(MarketplaceRequestActivity)
        .filter(
            MarketplaceRequestActivity.marketplace_request_id == int(row.id),
            MarketplaceRequestActivity.event_type == "purchase_intention_created",
        )
        .order_by(
            MarketplaceRequestActivity.created_at.desc(),
            MarketplaceRequestActivity.id.desc(),
        )
        .first()
    )
    detail = _safe_text(getattr(activity, "detail", None)) if activity else ""
    prefixes = ("demand_purchase:v1:", "purchase_intention:v1:")
    prefix = next((value for value in prefixes if detail.startswith(value)), "")
    if not prefix:
        return None
    try:
        payload = json.loads(detail[len(prefix):])
        quantity = int(payload.get("quantity") or 0)
    except (TypeError, ValueError, json.JSONDecodeError):
        return None
    if quantity < 1 or quantity > 99:
        return None
    return MarketplaceCommercialIntentOut(
        intent_type=_safe_text(payload.get("intent_type")) or "buy_now",
        quantity=quantity,
        fulfilment_method=_safe_text(payload.get("fulfilment_method")) or "on_request",
        origin_source=_safe_text(payload.get("origin_source")) or "shop",
        status=_safe_text(payload.get("status")) or "purchase_requested",
        unit_price=_safe_text(payload.get("unit_price")) or None,
        currency=_safe_text(payload.get("currency")) or None,
    )


def _purchase_continuation_context(
    db: Session,
    row: MarketplaceRequest,
    *,
    reused_existing: bool,
) -> MarketplacePurchaseContinuationOut:
    current_stage = "purchase_requested"
    trade_rows = (
        db.query(ProtectedTradeRecord)
        .filter(ProtectedTradeRecord.buyer_user_id == int(row.user_id))
        .order_by(
            ProtectedTradeRecord.updated_at.desc(),
            ProtectedTradeRecord.id.desc(),
        )
        .all()
    )
    for trade in trade_rows:
        meta = trade.meta if isinstance(trade.meta, dict) else {}
        if int(meta.get("source_demand_id") or 0) != int(row.id):
            continue
        current_stage = _safe_text(getattr(trade, "status", None)) or current_stage
        break
    return MarketplacePurchaseContinuationOut(
        reused_existing=reused_existing,
        current_stage=current_stage,
    )


def _to_out(
    db: Session,
    row: MarketplaceRequest,
    user: User | None = None,
    current_user_id: int | None = None,
    purchase_reused_existing: bool | None = None,
) -> MarketplaceRequestOut:
    owner = row.user or db.get(User, int(row.user_id)) or user
    is_mine = current_user_id is not None and int(row.user_id) == int(current_user_id)
    clan = db.get(Clan, int(row.clan_id)) if getattr(row, "clan_id", None) else None
    mentioned_member_ids = _mentioned_member_ids(db, row)
    is_tagged_for_me = (
        current_user_id is not None and int(current_user_id) in mentioned_member_ids
    )
    requester_trust_score, requester_trust_band = _public_trust_posture(owner)
    audio = (
        db.query(DemandAudioAttachment)
        .filter(DemandAudioAttachment.marketplace_request_id == int(row.id))
        .first()
    )
    active_audio = audio if audio and audio.deleted_at is None else None
    media_rows = (
        db.query(DemandMediaAttachment)
        .filter(
            DemandMediaAttachment.marketplace_request_id == int(row.id),
            DemandMediaAttachment.deleted_at.is_(None),
        )
        .order_by(DemandMediaAttachment.created_at.asc(), DemandMediaAttachment.id.asc())
        .all()
    )
    return MarketplaceRequestOut(
        id=row.id,
        clan_id=getattr(row, "clan_id", None),
        user_id=row.user_id,
        community_code=_community_code(clan),
        clan_name=getattr(clan, "name", None) if clan else None,
        marketplace_name=getattr(clan, "marketplace_name", None) if clan else None,
        title=row.title,
        description=_public_description(row),
        category=row.category,
        urgency=row.urgency,
        area=row.area,
        whatsapp_number=row.whatsapp_number or _approved_whatsapp_contact(db, owner),
        payment_mode=row.payment_mode,
        allow_trust_credit=bool(row.allow_trust_credit),
        external_publication_authorized=bool(
            getattr(row, "external_publication_authorized", False)
        ),
        relay_consent_granted=bool(
            (relay_consent := latest_relay_consent(db, request_id=int(row.id)))
            and relay_consent.granted
        ),
        relay_consent_version=int(relay_consent.version) if relay_consent else 0,
        relay_consent_scope=str(relay_consent.scope) if relay_consent else "one_hop",
        status=row.status,
        created_at=row.created_at,
        expires_at=row.expires_at,
        requester_display_name=_public_requester_display_name(owner),
        requester_name=_public_requester_display_name(owner),
        requester_nickname=None,
        requester_gmfn_id=getattr(owner, "gmfn_id", None),
        requester_email=None,
        requester_profile_image_url=(
            getattr(owner, "profile_image_url", None)
            if bool(getattr(row, "show_sender_photo", False))
            else None
        ),
        requester_trust_score=requester_trust_score,
        requester_trust_band=requester_trust_band,
        is_mine=is_mine,
        mine=is_mine,
        source=_request_source(row),
        source_label=_request_source_label(row),
        need_type=_request_need_type(row),
        queue_keys=_request_queue_keys(
            row,
            current_user_id=current_user_id,
            mentioned_member_ids=mentioned_member_ids,
        ),
        mentioned_handles=_mentioned_handles(row),
        mentioned_member_count=len(mentioned_member_ids),
        is_tagged_for_me=is_tagged_for_me,
        routing_status=_request_routing_status(
            row,
            mentioned_member_ids=mentioned_member_ids,
        ),
        routing_hint=_request_routing_hint(
            row,
            mentioned_member_ids=mentioned_member_ids,
        ),
        visibility_scope=_request_visibility_scope(row),
        reposted_from_request_id=getattr(row, "reposted_from_request_id", None),
        client_request_id=getattr(row, "client_request_id", None) if is_mine else None,
        audio_attachment_id=int(active_audio.id) if active_audio else None,
        audio_duration_seconds=(
            float(active_audio.duration_seconds) if active_audio else None
        ),
        audio_deleted_at=audio.deleted_at if audio else None,
        product_context=_product_enquiry_context(db, row),
        commercial_intent=_commercial_intent_context(db, row),
        purchase_continuation=(
            _purchase_continuation_context(
                db,
                row,
                reused_existing=purchase_reused_existing,
            )
            if purchase_reused_existing is not None
            else None
        ),
        media_attachments=[
            MarketplaceRequestAttachmentOut(
                id=int(media.id),
                kind=str(media.kind),
                url=(
                    f"/demand-box/media/{int(media.id)}"
                    if media.storage_key
                    else str(media.external_url)
                ),
                original_filename=media.original_filename,
                mime_type=media.mime_type,
                byte_size=media.byte_size,
                duration_seconds=(
                    float(media.duration_seconds)
                    if media.duration_seconds is not None
                    else None
                ),
                created_by_user_id=int(media.created_by_user_id),
                created_at=media.created_at,
            )
            for media in media_rows
        ],
    )

def _as_aware_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _require_visible_live_request_for_intelligence(
    db: Session,
    *,
    request_id: int,
    current_user_id: int,
) -> MarketplaceRequest:
    row = db.get(MarketplaceRequest, int(request_id))
    if not row:
        raise HTTPException(status_code=404, detail="Request not found")

    clan_id = getattr(row, "clan_id", None)
    if not clan_id or int(clan_id) not in _active_clan_ids_for_user(db, int(current_user_id)):
        raise HTTPException(status_code=404, detail="Request not found")

    if not _row_visible_to_user(db, row, current_user_id=int(current_user_id)):
        raise HTTPException(status_code=404, detail="Request not found")

    if _safe_text(getattr(row, "status", None)).lower() != "open":
        raise HTTPException(status_code=404, detail="Request not found")

    expires_at = getattr(row, "expires_at", None)
    if expires_at is not None and _as_aware_utc(expires_at) < _now_utc():
        raise HTTPException(status_code=404, detail="Request not found")

    return row


def _require_visible_supply_for_intelligence(
    db: Session,
    *,
    product_id: int,
    current_user_id: int,
) -> MarketplaceProduct:
    product = db.get(MarketplaceProduct, int(product_id))
    if not product or not bool(getattr(product, "is_active", False)):
        raise HTTPException(status_code=404, detail="Supply not found")

    clan_id = getattr(product, "clan_id", None)
    if not clan_id or int(clan_id) not in _active_clan_ids_for_user(db, int(current_user_id)):
        raise HTTPException(status_code=404, detail="Supply not found")

    visibility_mode = _safe_text(
        getattr(product, "visibility_mode", None) or PRODUCT_VISIBILITY_COMMUNITY
    ).lower()
    if visibility_mode not in PRODUCT_VISIBLE_MODES:
        raise HTTPException(status_code=404, detail="Supply not found")

    shop = db.get(MarketplaceShop, int(getattr(product, "shop_id", 0) or 0))
    if not shop or not bool(getattr(shop, "is_active", False)):
        raise HTTPException(status_code=404, detail="Supply not found")

    return product


def _public_shop_path_for_match(db: Session, match: dict) -> str | None:
    product_id = int(match.get("product_id") or 0)
    shop_id = int(match.get("shop_id") or 0)
    clan_id = int(match.get("clan_id") or 0)
    if product_id <= 0 or shop_id <= 0:
        return None

    shop = db.get(MarketplaceShop, shop_id)
    if not shop:
        return None
    owner = db.get(User, int(getattr(shop, "owner_user_id", 0) or 0))
    owner_gsn_id = _safe_text(getattr(owner, "gmfn_id", None))
    if not owner_gsn_id:
        return None

    query_parts = [f"product_id={product_id}"]
    if clan_id > 0:
        query_parts.append(f"clan_id={clan_id}")
    query_parts.append("gsn_source=demand_box_match")
    return f"/shop/{quote(owner_gsn_id)}?{'&'.join(query_parts)}"


def _demand_supply_match_out(db: Session, match: dict) -> DemandSupplyMatchOut:
    return DemandSupplyMatchOut(
        demand_id=int(match.get("demand_id") or 0),
        product_id=int(match.get("product_id") or 0),
        shop_id=int(match.get("shop_id") or 0),
        clan_id=int(match.get("clan_id") or 0),
        demand_category=_safe_text(match.get("demand_category")) or None,
        demand_area=_safe_text(match.get("demand_area")) or None,
        product_title=_safe_text(match.get("product_title")) or "Marketplace item",
        shop_name=_safe_text(match.get("shop_name")) or "Marketplace shop",
        listed_price=_safe_text(match.get("listed_price")) or None,
        currency=_safe_text(match.get("currency")) or None,
        availability_status=_safe_text(match.get("availability_status")) or None,
        reason_codes=[_safe_text(code) for code in match.get("reason_codes", []) if _safe_text(code)],
        relationship_kind=_safe_text(match.get("relationship_kind")) or "exact",
        public_shop_path=_public_shop_path_for_match(db, match),
        image_url=_safe_text(match.get("image_url")) or None,
        image_urls=[_safe_text(value) for value in match.get("image_urls", []) if _safe_text(value)],
        availability_area=[
            _safe_text(value)
            for value in match.get("availability_area", [])
            if _safe_text(value)
        ],
    )


def _relationship_buckets(items: list[DemandSupplyMatchOut]) -> dict[str, list[DemandSupplyMatchOut]]:
    return {
        "exact_matches": [item for item in items if item.relationship_kind == "exact"],
        "substitute_matches": [item for item in items if item.relationship_kind == "substitute"],
        "complement_matches": [item for item in items if item.relationship_kind == "complement"],
    }

def _seller_contact_message(
    *,
    demand_title: str,
    demand_description: str,
    demand_area: str,
    product_title: str,
    shop_name: str,
) -> str:
    lines = [
        f"Hello {shop_name}.",
        f"I found {product_title} as a possible match for my GSN request:",
        f'"{demand_title}"',
    ]
    if demand_description and demand_description.casefold() != demand_title.casefold():
        lines.append(f"Request details: {demand_description}")
    if demand_area:
        lines.append(f"Area: {demand_area}")
    lines.extend(
        [
            "Is it available? Please confirm the price and how we can arrange collection, delivery, or the service.",
            "This message starts a conversation; no agreement has been made yet.",
        ]
    )
    return "\n".join(lines)


def _ensure_product_transaction_private_thread(
    db: Session,
    *,
    demand: MarketplaceRequest,
    buyer: User,
    seller: User,
    initial_text: str,
    activity_detail: str,
    notification_title: str,
    notification_message: str,
    notification_action_label: str,
    notify_seller: bool = True,
    client_response_id: str | None = None,
    notification_action_url: str | None = None,
) -> MarketplaceRequestResponse:
    from app.services.notification_service import create_notification

    response_key = client_response_id or f"shop-enquiry-open-{int(demand.id)}"
    existing = (
        db.query(MarketplaceRequestResponse)
        .filter(
            MarketplaceRequestResponse.author_user_id == int(buyer.id),
            MarketplaceRequestResponse.client_response_id == response_key,
        )
        .first()
    )
    if existing:
        conversation = ensure_private_conversation(db, request=demand)
        if conversation is not None and existing.private_conversation_id is None:
            existing.private_conversation_id = int(conversation.id)
        if (
            int(existing.marketplace_request_id) != int(demand.id)
            or int(existing.recipient_user_id) != int(seller.id)
        ):
            raise HTTPException(
                status_code=409,
                detail="This product transaction conversation key is already in use",
            )
        return existing

    conversation = ensure_private_conversation(db, request=demand)

    row = MarketplaceRequestResponse(
        marketplace_request_id=int(demand.id),
        author_user_id=int(buyer.id),
        recipient_user_id=int(seller.id),
        client_response_id=response_key,
        text=initial_text[:1500],
        show_sender_photo=False,
        delivered_at=datetime.now(timezone.utc),
        private_conversation_id=(int(conversation.id) if conversation else None),
    )
    db.add(row)
    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(demand.id),
            actor_user_id=int(buyer.id),
            event_type="response_added",
            detail=activity_detail,
        )
    )
    if notify_seller:
        create_notification(
            db,
            user_id=int(seller.id),
            kind="demand_response",
            title=notification_title,
            message=notification_message,
            action_url=(
                notification_action_url
                or _request_action_url(demand, queue="tagged")
            ),
            action_label=notification_action_label,
        )
    db.flush()
    db.refresh(row)
    return row


def _validate_purchase_origin_attribution(
    db: Session,
    *,
    payload: MarketplacePurchaseIntentionCreate,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
    seller: User,
) -> None:
    campaign_id = int(payload.origin_campaign_id or 0)
    broadcast_id = int(payload.origin_broadcast_id or 0)
    if payload.origin_source != "spotlight":
        if campaign_id or broadcast_id:
            raise HTTPException(
                status_code=400,
                detail="Spotlight attribution cannot be attached to another transaction source",
            )
        return

    campaign = db.get(SpotlightCampaign, campaign_id) if campaign_id else None
    if campaign_id and (
        campaign is None
        or int(getattr(campaign, "source_product_id", 0) or 0) != int(product.id)
        or int(getattr(campaign, "shop_id", 0) or 0) != int(shop.id)
        or int(getattr(campaign, "owner_user_id", 0) or 0) != int(seller.id)
    ):
        raise HTTPException(status_code=400, detail="Spotlight campaign does not match this product")

    broadcast = db.get(MarketplaceBroadcast, broadcast_id) if broadcast_id else None
    if broadcast_id and (
        broadcast is None
        or int(getattr(broadcast, "shop_id", 0) or 0) != int(shop.id)
        or int(getattr(broadcast, "author_user_id", 0) or 0) != int(seller.id)
        or (
            campaign_id
            and int(getattr(broadcast, "spotlight_campaign_id", 0) or 0) != campaign_id
        )
    ):
        raise HTTPException(status_code=400, detail="Spotlight placement does not match this product")

    if broadcast is not None and campaign is None:
        linked_campaign_id = int(getattr(broadcast, "spotlight_campaign_id", 0) or 0)
        linked_campaign = db.get(SpotlightCampaign, linked_campaign_id) if linked_campaign_id else None
        if (
            linked_campaign is None
            or int(getattr(linked_campaign, "source_product_id", 0) or 0) != int(product.id)
            or int(getattr(linked_campaign, "shop_id", 0) or 0) != int(shop.id)
            or int(getattr(linked_campaign, "owner_user_id", 0) or 0) != int(seller.id)
        ):
            raise HTTPException(status_code=400, detail="Spotlight placement product is invalid")


def _purchase_transaction_message(
    *,
    product_title: str,
    quantity: int,
    fulfilment_method: str,
    note: str,
) -> str:
    fulfilment_labels = {
        "collection": "Collection",
        "delivery": "Delivery",
        "on_request": "To be agreed",
    }
    lines = [
        f"Purchase request confirmed for {product_title}.",
        f"Quantity: {int(quantity)}.",
        f"Fulfilment: {fulfilment_labels[fulfilment_method]}.",
        "Please confirm availability, final price and terms. No agreement or payment has been made yet.",
    ]
    if note:
        lines.append(f"Buyer note: {note}")
    return "\n".join(lines)

@router.post("/product-enquiries", response_model=MarketplaceRequestOut)
def create_marketplace_product_enquiry(
    payload: MarketplaceProductEnquiryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    product = _require_visible_supply_for_intelligence(
        db,
        product_id=int(payload.product_id),
        current_user_id=int(current_user.id),
    )
    shop = db.get(MarketplaceShop, int(payload.shop_id))
    if (
        not shop
        or not bool(getattr(shop, "is_active", False))
        or int(getattr(product, "shop_id", 0) or 0) != int(shop.id)
        or int(getattr(product, "clan_id", 0) or 0) != int(getattr(shop, "clan_id", 0) or 0)
        or int(getattr(product, "seller_user_id", 0) or 0) != int(getattr(shop, "owner_user_id", 0) or 0)
    ):
        raise HTTPException(status_code=404, detail="Product shop context not found")

    seller = db.get(User, int(getattr(shop, "owner_user_id", 0) or 0))
    seller_gmfn_id = _safe_text(getattr(seller, "gmfn_id", None))
    if not seller or not seller_gmfn_id:
        raise HTTPException(status_code=404, detail="Seller is not available for a protected enquiry")
    if int(seller.id) == int(current_user.id):
        raise HTTPException(status_code=400, detail="You cannot enquire about your own product")

    product_clan_id = int(getattr(product, "clan_id", 0) or 0)
    if payload.clan_id is not None and int(payload.clan_id) != product_clan_id:
        raise HTTPException(status_code=400, detail="Product and enquiry community do not match")

    _cleanup_expired_requests(db)
    active_enquiries = (
        db.query(MarketplaceRequest)
        .join(
            MarketplaceRequestActivity,
            MarketplaceRequestActivity.marketplace_request_id == MarketplaceRequest.id,
        )
        .filter(
            MarketplaceRequest.user_id == int(current_user.id),
            MarketplaceRequest.status == "open",
            MarketplaceRequest.category == "buying",
            MarketplaceRequestActivity.event_type == "product_enquiry_created",
        )
        .order_by(MarketplaceRequest.created_at.desc(), MarketplaceRequest.id.desc())
        .all()
    )
    for active in active_enquiries:
        context = _product_enquiry_context(db, active)
        if (
            context
            and context.product_id == int(payload.product_id)
            and context.shop_id == int(payload.shop_id)
        ):
            _ensure_product_transaction_private_thread(
                db,
                demand=active,
                buyer=current_user,
                seller=seller,
                initial_text=_safe_text(payload.note) or "Is this product still available?",
                activity_detail="Buyer opened the private product enquiry conversation.",
                notification_title="New product enquiry",
                notification_message=(
                    f"{_public_requester_display_name(current_user)} asked about "
                    f"'{str(active.title or 'a Shop product').strip()}'."
                ),
                notification_action_label="Open enquiry",
            )
            db.commit()
            return _to_out(db, active, current_user, current_user_id=int(current_user.id))
    client_request_id = payload.client_request_id.strip()
    existing = (
        db.query(MarketplaceRequest)
        .filter(
            MarketplaceRequest.user_id == int(current_user.id),
            MarketplaceRequest.client_request_id == client_request_id,
        )
        .first()
    )
    if existing:
        context = _product_enquiry_context(db, existing)
        if (
            not context
            or context.product_id != int(payload.product_id)
            or context.shop_id != int(payload.shop_id)
        ):
            raise HTTPException(status_code=409, detail="This enquiry key is already in use")
        _ensure_product_transaction_private_thread(
            db,
            demand=existing,
            buyer=current_user,
            seller=seller,
            initial_text=_safe_text(payload.note) or "Is this product still available?",
            activity_detail="Buyer opened the private product enquiry conversation.",
            notification_title="New product enquiry",
            notification_message=(
                f"{_public_requester_display_name(current_user)} asked about "
                f"'{str(existing.title or 'a Shop product').strip()}'."
            ),
            notification_action_label="Open enquiry",
        )
        db.commit()
        return _to_out(db, existing, current_user, current_user_id=int(current_user.id))

    product_title = (
        _safe_text(getattr(product, "title", None) or getattr(product, "name", None))
        or "Marketplace item"
    )
    shop_name = _safe_text(getattr(shop, "name", None)) or "Marketplace shop"
    price = getattr(product, "price", None)
    currency = _safe_text(getattr(product, "currency", None))
    listed_price = f"{currency} {price}".strip() if price is not None else "Please confirm the current price"
    note = _safe_text(payload.note)
    description_lines = [
        f"Product: {product_title}",
        f"Shop: {shop_name}",
        f"Listed price: {listed_price}",
        f"@{seller_gmfn_id}",
        "Please confirm availability, final price and collection or delivery arrangements.",
    ]
    if note:
        description_lines.append(f"Buyer note: {note}")

    created = create_marketplace_request(
        MarketplaceRequestCreate(
            clan_id=product_clan_id,
            title=f"Buying: {product_title}"[:180],
            description="\n".join(description_lines)[:1500],
            category="buying",
            urgency="medium",
            expires_in_hours=48,
            visibility_scope=VISIBILITY_SCOPE_PROTECTED_TARGET,
            client_request_id=client_request_id,
            show_sender_photo=False,
        ),
        db=db,
        current_user=current_user,
    )
    row = db.get(MarketplaceRequest, int(created.id))
    if not row:
        raise HTTPException(status_code=500, detail="Product enquiry could not be reopened")
    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(row.id),
            actor_user_id=int(current_user.id),
            event_type="product_enquiry_created",
            detail=(
                "product_enquiry:v1:"
                + json.dumps(
                    {"product_id": int(product.id), "shop_id": int(shop.id)},
                    separators=(",", ":"),
                )
            ),
        )
    )
    _ensure_product_transaction_private_thread(
        db,
        demand=row,
        buyer=current_user,
        seller=seller,
        initial_text=note or "Is this product still available?",
        activity_detail="Buyer opened the private product enquiry conversation.",
        notification_title="New product enquiry",
        notification_message=(
            f"{_public_requester_display_name(current_user)} asked about "
            f"'{str(row.title or 'a Shop product').strip()}'."
        ),
        notification_action_label="Open enquiry",
    )
    db.commit()
    db.refresh(row)
    return _to_out(db, row, current_user, current_user_id=int(current_user.id))


@router.post("/spotlight-shop-now", response_model=MarketplaceRequestOut)
def create_marketplace_spotlight_shop_now(
    payload: MarketplaceSpotlightShopNowCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    broadcast = db.get(MarketplaceBroadcast, int(payload.broadcast_id))
    if not broadcast:
        raise HTTPException(status_code=404, detail="The displayed Spotlight is no longer available")

    campaign_id = int(getattr(broadcast, "spotlight_campaign_id", 0) or 0)
    if payload.campaign_id is not None and int(payload.campaign_id) != campaign_id:
        raise HTTPException(status_code=409, detail="The displayed Spotlight has changed")
    if getattr(broadcast, "expires_at", None) and broadcast.expires_at <= _now_utc():
        raise HTTPException(status_code=410, detail="This Spotlight has ended")

    owner = db.get(User, int(getattr(broadcast, "author_user_id", 0) or 0))
    if not owner or not _safe_text(getattr(owner, "gmfn_id", None)):
        raise HTTPException(status_code=404, detail="The Spotlight owner is not available")
    if int(owner.id) == int(current_user.id):
        raise HTTPException(status_code=400, detail="You cannot open a Shop now conversation with yourself")

    request_clan_id = _require_request_clan(
        db,
        current_user_id=int(current_user.id),
        requested_clan_id=int(getattr(broadcast, "clan_id", 0) or 0),
    )
    require_domain_demand_box_enabled(db, clan_id=request_clan_id)

    client_request_id = payload.client_request_id.strip()
    existing = (
        db.query(MarketplaceRequest)
        .filter(
            MarketplaceRequest.user_id == int(current_user.id),
            MarketplaceRequest.client_request_id == client_request_id,
        )
        .first()
    )
    if existing:
        if int(getattr(existing, "direct_recipient_user_id", 0) or 0) != int(owner.id):
            raise HTTPException(status_code=409, detail="This Shop now request key is already in use")
        return _to_out(db, existing, current_user, current_user_id=int(current_user.id))

    _cleanup_expired_requests(db)
    if _recent_open_request_count(db, current_user.id) >= MAX_REQUESTS_PER_USER_24H:
        raise HTTPException(
            status_code=400,
            detail=(
                f"You already have {MAX_REQUESTS_PER_USER_24H} active DemandBox requests in 24 hours. "
                "Close one or wait before opening another conversation."
            ),
        )

    media_title = (
        _safe_text(getattr(broadcast, "message", None)) or "the Spotlight media"
    )[:160]
    owner_handle = _safe_text(getattr(owner, "gmfn_id", None))
    demand = MarketplaceRequest(
        clan_id=request_clan_id,
        user_id=int(current_user.id),
        client_request_id=client_request_id,
        conversation_kind="demand",
        direct_recipient_user_id=int(owner.id),
        show_sender_photo=False,
        title=f"Shop now: {media_title}"[:180],
        description=_stored_description(
            "I want to discuss the Spotlight media currently shown. "
            "Please confirm availability, price and next steps. "
            f"Spotlight owner: @{owner_handle}. "
            "This starts a protected conversation; no agreement or payment has been made.",
            VISIBILITY_SCOPE_PROTECTED_TARGET,
        ),
        visibility_scope=VISIBILITY_SCOPE_PROTECTED_TARGET,
        category="spotlight",
        urgency="medium",
        status="open",
        created_at=_now_utc(),
        expires_at=_now_utc() + timedelta(hours=48),
    )
    db.add(demand)
    db.flush()
    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(demand.id),
            actor_user_id=int(current_user.id),
            event_type="spotlight_shop_now_created",
            detail=(
                "spotlight_shop_now:v1:"
                + json.dumps(
                    {
                        "broadcast_id": int(broadcast.id),
                        "campaign_id": campaign_id or None,
                        "owner_user_id": int(owner.id),
                    },
                    separators=(",", ":"),
                )
            ),
        )
    )
    _ensure_product_transaction_private_thread(
        db,
        demand=demand,
        buyer=current_user,
        seller=owner,
        initial_text=(
            "I selected Shop now from the Spotlight currently showing. "
            "Please confirm availability, price and next steps. "
            "No agreement or payment has been made yet."
        ),
        activity_detail="Buyer opened a protected conversation from the currently displayed Spotlight.",
        notification_title="New Spotlight Shop now request",
        notification_message=(
            f"{_public_requester_display_name(current_user)} opened a protected conversation "
            f"from your Spotlight: '{media_title}'."
        ),
        notification_action_label="Open Shop now request",
        notification_action_url=_request_action_url(
            demand,
            queue="tagged",
            focus_conversation=True,
        ),
        client_response_id=f"spotlight-shop-now-open-{int(broadcast.id)}",
    )
    db.commit()
    db.refresh(demand)
    return _to_out(db, demand, current_user, current_user_id=int(current_user.id))


@router.post("/product-purchase-intentions", response_model=MarketplaceRequestOut)
def create_marketplace_purchase_intention(
    payload: MarketplacePurchaseIntentionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.origin_source == "vault":
        try:
            product = resolve_vault_purchase_access(
                db,
                purchase_access_token=_safe_text(
                    payload.vault_purchase_access_token
                ),
                buyer_user_id=int(current_user.id),
                product_id=int(payload.product_id),
                shop_id=int(payload.shop_id),
            )
        except ValueError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
    else:
        if payload.vault_purchase_access_token:
            raise HTTPException(
                status_code=400,
                detail="Vault transaction access can only be used for a Vault request",
            )
        product = _require_visible_supply_for_intelligence(
            db,
            product_id=int(payload.product_id),
            current_user_id=int(current_user.id),
        )
    shop = db.get(MarketplaceShop, int(payload.shop_id))
    if (
        not shop
        or not bool(getattr(shop, "is_active", False))
        or int(getattr(product, "shop_id", 0) or 0) != int(shop.id)
        or int(getattr(product, "clan_id", 0) or 0)
        != int(getattr(shop, "clan_id", 0) or 0)
        or int(getattr(product, "seller_user_id", 0) or 0)
        != int(getattr(shop, "owner_user_id", 0) or 0)
    ):
        raise HTTPException(status_code=404, detail="Product shop context not found")

    seller = db.get(User, int(getattr(shop, "owner_user_id", 0) or 0))
    seller_gmfn_id = _safe_text(getattr(seller, "gmfn_id", None))
    if not seller or not seller_gmfn_id:
        raise HTTPException(status_code=404, detail="Seller is not available")
    if int(seller.id) == int(current_user.id):
        raise HTTPException(
            status_code=400,
            detail="You cannot submit a purchase intention to your own shop",
        )

    product_clan_id = int(getattr(product, "clan_id", 0) or 0)
    if payload.clan_id is not None and int(payload.clan_id) != product_clan_id:
        raise HTTPException(
            status_code=400,
            detail="Product and purchase community do not match",
        )

    _validate_purchase_origin_attribution(
        db,
        payload=payload,
        product=product,
        shop=shop,
        seller=seller,
    )

    product_title = (
        _safe_text(getattr(product, "title", None) or getattr(product, "name", None))
        or "Marketplace item"
    )
    transaction_message = _purchase_transaction_message(
        product_title=product_title,
        quantity=int(payload.quantity),
        fulfilment_method=payload.fulfilment_method,
        note=_safe_text(payload.note),
    )
    seller_notification_message = (
        f"{_public_requester_display_name(current_user)} submitted a purchase request "
        f"for '{product_title}'."
    )

    client_request_id = payload.client_request_id.strip()
    existing = (
        db.query(MarketplaceRequest)
        .filter(
            MarketplaceRequest.user_id == int(current_user.id),
            MarketplaceRequest.client_request_id == client_request_id,
        )
        .first()
    )
    if existing:
        context = _product_enquiry_context(db, existing)
        intent = _commercial_intent_context(db, existing)
        if (
            not context
            or not intent
            or context.product_id != int(payload.product_id)
            or context.shop_id != int(payload.shop_id)
            or intent.intent_type != payload.intent_type
            or intent.quantity != int(payload.quantity)
            or intent.fulfilment_method != payload.fulfilment_method
        ):
            raise HTTPException(
                status_code=409,
                detail="This purchase request key is already in use",
            )
        _ensure_product_transaction_private_thread(
            db,
            demand=existing,
            buyer=current_user,
            seller=seller,
            initial_text=transaction_message,
            activity_detail="Buyer opened the private purchase-request conversation.",
            notification_title="New purchase request",
            notification_message=seller_notification_message,
            notification_action_label="Review request",
            notify_seller=False,
        )
        db.commit()
        return _to_out(
            db,
            existing,
            current_user,
            current_user_id=int(current_user.id),
            purchase_reused_existing=True,
        )

    if not payload.start_new_transaction:
        active_intentions = (
            db.query(MarketplaceRequest)
            .join(
                MarketplaceRequestActivity,
                MarketplaceRequestActivity.marketplace_request_id == MarketplaceRequest.id,
            )
            .filter(
                MarketplaceRequest.user_id == int(current_user.id),
                MarketplaceRequest.status == "open",
                MarketplaceRequestActivity.event_type == "purchase_intention_created",
            )
            .order_by(MarketplaceRequest.created_at.desc(), MarketplaceRequest.id.desc())
            .all()
        )
        for active in active_intentions:
            context = _product_enquiry_context(db, active)
            intent = _commercial_intent_context(db, active)
            if (
                context
                and intent
                and context.product_id == int(payload.product_id)
                and context.shop_id == int(payload.shop_id)
                and intent.intent_type == payload.intent_type
            ):
                _ensure_product_transaction_private_thread(
                    db,
                    demand=active,
                    buyer=current_user,
                    seller=seller,
                    initial_text=transaction_message,
                    activity_detail="Buyer opened the private purchase-request conversation.",
                    notification_title="New purchase request",
                    notification_message=seller_notification_message,
                    notification_action_label="Review request",
                    notify_seller=False,
                )
                db.commit()
                return _to_out(
                    db,
                    active,
                    current_user,
                    current_user_id=int(current_user.id),
                    purchase_reused_existing=True,
                )

    shop_name = _safe_text(getattr(shop, "name", None)) or "Marketplace shop"
    unit_price = _safe_text(getattr(product, "price", None)) or None
    currency = _safe_text(getattr(product, "currency", None)) or None
    intent_labels = {
        "buy_now": "Purchase request",
        "book_now": "Booking request",
        "request_quote": "Quote request",
        "notify_me": "Availability notification request",
    }
    fulfilment_labels = {
        "collection": "Collection",
        "delivery": "Delivery",
        "on_request": "To be agreed",
    }
    description_lines = [
        f"{intent_labels[payload.intent_type]}: {product_title}",
        f"Shop: {shop_name}",
        f"Quantity: {int(payload.quantity)}",
        f"Fulfilment: {fulfilment_labels[payload.fulfilment_method]}",
        (
            f"Listed price: {currency or ''} {unit_price}".strip()
            if unit_price
            else "Price: To be agreed"
        ),
        f"@{seller_gmfn_id}",
        "This records purchase intention only. It is not payment, a binding order, or confirmed availability.",
    ]
    note = _safe_text(payload.note)
    if note:
        description_lines.append(f"Buyer note: {note}")

    created = _create_marketplace_request(
        MarketplaceRequestCreate(
            clan_id=product_clan_id,
            title=f"{intent_labels[payload.intent_type]}: {product_title}"[:180],
            description="\n".join(description_lines)[:1500],
            category="buying",
            urgency="medium",
            expires_in_hours=48,
            visibility_scope=VISIBILITY_SCOPE_PROTECTED_TARGET,
            client_request_id=client_request_id,
            show_sender_photo=False,
        ),
        db=db,
        current_user=current_user,
        notification_focus_conversation=True,
    )
    row = db.get(MarketplaceRequest, int(created.id))
    if not row:
        raise HTTPException(
            status_code=500,
            detail="Purchase intention could not be reopened",
        )

    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(row.id),
            actor_user_id=int(current_user.id),
            event_type="purchase_intention_created",
            detail=(
                "purchase_intention:v1:"
                + json.dumps(
                    {
                        "product_id": int(product.id),
                        "shop_id": int(shop.id),
                        "intent_type": payload.intent_type,
                        "quantity": int(payload.quantity),
                        "fulfilment_method": payload.fulfilment_method,
                        "origin_source": payload.origin_source,
                        "origin_campaign_id": payload.origin_campaign_id,
                        "origin_broadcast_id": payload.origin_broadcast_id,
                        "status": "purchase_requested",
                        "unit_price": unit_price,
                        "currency": currency,
                    },
                    separators=(",", ":"),
                )
            ),
        )
    )
    _ensure_product_transaction_private_thread(
        db,
        demand=row,
        buyer=current_user,
        seller=seller,
        initial_text=transaction_message,
        activity_detail="Buyer opened the private purchase-request conversation.",
        notification_title="New purchase request",
        notification_message=seller_notification_message,
        notification_action_label="Review request",
        notify_seller=False,
    )
    db.commit()
    db.refresh(row)
    return _to_out(
        db,
        row,
        current_user,
        current_user_id=int(current_user.id),
        purchase_reused_existing=False,
    )


@router.post("", response_model=MarketplaceRequestOut)
def create_marketplace_request(
    payload: MarketplaceRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _create_marketplace_request(payload, db, current_user)


def _create_marketplace_request(
    payload: MarketplaceRequestCreate,
    db: Session,
    current_user: User,
    *,
    notification_focus_conversation: bool = False,
):
    from app.services.notification_service import create_notification

    _cleanup_expired_requests(db)

    client_request_id = _safe_text(payload.client_request_id) or None
    if client_request_id:
        existing = (
            db.query(MarketplaceRequest)
            .filter(
                MarketplaceRequest.user_id == int(current_user.id),
                MarketplaceRequest.client_request_id == client_request_id,
            )
            .first()
        )
        if existing:
            return _to_out(
                db,
                existing,
                current_user,
                current_user_id=int(current_user.id),
            )

    recent_open_count = _recent_open_request_count(db, current_user.id)
    if recent_open_count >= MAX_REQUESTS_PER_USER_24H:
        raise HTTPException(
            status_code=400,
            detail=(
                f"You already have {MAX_REQUESTS_PER_USER_24H} active DemandBox requests in 24 hours. "
                "Close one or wait before posting another."
            ),
        )

    expires_in_hours = payload.expires_in_hours or DEFAULT_EXPIRY_HOURS
    urgency = _normalize_urgency(payload.urgency)
    request_clan_id = _require_request_clan(
        db,
        current_user_id=int(current_user.id),
        requested_clan_id=payload.clan_id,
    )
    require_domain_demand_box_enabled(db, clan_id=request_clan_id)
    visibility_scope = _normalize_visibility_scope(payload.visibility_scope)

    row = MarketplaceRequest(
        clan_id=request_clan_id,
        user_id=current_user.id,
        client_request_id=client_request_id,
        show_sender_photo=bool(payload.show_sender_photo),
        title=payload.title.strip(),
        description=_stored_description(payload.description, visibility_scope),
        visibility_scope=visibility_scope,
        category=(payload.category or "").strip() or None,
        urgency=urgency,
        area=(payload.area or "").strip() or None,
        whatsapp_number=(payload.whatsapp_number or "").strip() or None,
        payment_mode=(payload.payment_mode or "").strip() or None,
        allow_trust_credit=bool(payload.allow_trust_credit),
        external_publication_authorized=bool(
            payload.external_publication_authorized
            and visibility_scope == VISIBILITY_SCOPE_PUBLIC
        ),
        status="open",
        created_at=_now_utc(),
        expires_at=_now_utc() + timedelta(hours=expires_in_hours),
    )
    mentioned_member_ids = _mentioned_member_ids(db, row)
    if visibility_scope == VISIBILITY_SCOPE_PROTECTED_TARGET and len(mentioned_member_ids) != 1:
        raise HTTPException(
            status_code=400,
            detail=(
                "Private Ask Person requests need exactly one matched GSN handle "
                "from this community before they can be posted."
            ),
        )
    if visibility_scope == VISIBILITY_SCOPE_PROTECTED_TARGET:
        row.direct_recipient_user_id = next(iter(mentioned_member_ids))
    db.add(row)
    db.flush()
    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(row.id),
            actor_user_id=int(current_user.id),
            event_type="created",
            detail="Request posted.",
        )
    )
    if payload.allow_one_hop_relay:
        record_relay_consent(
            db,
            demand=row,
            requester_user_id=int(current_user.id),
            granted=True,
        )
    db.commit()
    db.refresh(row)

    visible_user_ids = _visible_user_ids_for_marketplace_requests(
        db=db,
        current_user_id=current_user.id,
        clan_id=request_clan_id,
    )
    mentioned_member_ids = _mentioned_member_ids(db, row)
    target_user_ids = [
        uid
        for uid in visible_user_ids
        if uid != current_user.id
        and mentioned_member_ids
        and uid in mentioned_member_ids
    ]

    for uid in target_user_ids:
        tagged_for_recipient = uid in mentioned_member_ids
        create_notification(
            db,
            user_id=uid,
            kind="demand_tagged" if tagged_for_recipient else "demand_new",
            title=(
                "Private request for you"
                if visibility_scope == VISIBILITY_SCOPE_PROTECTED_TARGET
                else "Demand tagged for you"
                if tagged_for_recipient
                else "New request near you"
            ),
            message=f"{_public_requester_display_name(current_user)} needs: {payload.title}",
            action_url=_request_action_url(
                row,
                "tagged" if tagged_for_recipient else None,
                focus_conversation=(
                    notification_focus_conversation and tagged_for_recipient
                ),
            ),
            action_label="View request",
        )

    if not mentioned_member_ids and visibility_scope != VISIBILITY_SCOPE_PROTECTED_TARGET:
        route_capability_match_notifications(
            db,
            demand=row,
            requester=current_user,
            action_url=_request_action_url(row),
        )

    create_notification(
        db,
        user_id=current_user.id,
        kind="demand_posted",
        title="Your request is live",
        message=(
            f"Your private request '{payload.title}' is now routed."
            if visibility_scope == VISIBILITY_SCOPE_PROTECTED_TARGET
            else f"Your request '{payload.title}' is now visible."
        ),
        action_url=_request_action_url(row),
        action_label="View your post",
    )

    return _to_out(db, row, current_user, current_user_id=int(current_user.id))


@router.get("", response_model=List[MarketplaceRequestOut])
def list_marketplace_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    status: str = Query(default="open"),
    category: str | None = Query(default=None),
    urgency: str | None = Query(default=None),
    area: str | None = Query(default=None),
    mine_only: bool = Query(default=False),
    clan_id: int | None = Query(default=None, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    _cleanup_expired_requests(db)

    q = db.query(MarketplaceRequest).join(User, User.id == MarketplaceRequest.user_id)

    if mine_only:
        q = q.filter(MarketplaceRequest.user_id == current_user.id)
        if clan_id is not None:
            q = q.filter(MarketplaceRequest.clan_id == int(clan_id))
    else:
        if clan_id is not None:
            visible_user_ids = _visible_user_ids_for_marketplace_requests(
                db=db,
                current_user_id=current_user.id,
                clan_id=clan_id,
            )
            visible_request_filters = [
                MarketplaceRequest.direct_recipient_user_id == current_user.id,
            ]
            if visible_user_ids:
                visible_request_filters.append(
                    MarketplaceRequest.user_id.in_(visible_user_ids)
                )
            q = q.filter(
                MarketplaceRequest.clan_id == int(clan_id),
                or_(*visible_request_filters),
            )
        else:
            visible_clan_ids = _active_clan_ids_for_user(db, int(current_user.id))
            visible_user_ids = _visible_user_ids_for_marketplace_requests(
                db=db,
                current_user_id=current_user.id,
                clan_id=None,
            )
            visibility_filters = [
                MarketplaceRequest.user_id == current_user.id,
                MarketplaceRequest.direct_recipient_user_id == current_user.id,
            ]
            if visible_clan_ids:
                visibility_filters.append(
                    MarketplaceRequest.clan_id.in_(visible_clan_ids)
                )
            if visible_user_ids:
                visibility_filters.append(
                    and_(
                        MarketplaceRequest.clan_id.is_(None),
                        MarketplaceRequest.user_id.in_(visible_user_ids),
                    )
                )
            q = q.filter(or_(*visibility_filters))

    status_raw = str(status or "open").strip().lower()
    if status_raw == "open":
        q = q.filter(MarketplaceRequest.status == "open")
    elif status_raw == "closed":
        q = q.filter(
            MarketplaceRequest.status.in_(["fulfilled", "cancelled", "expired"])
        )
    elif status_raw != "all":
        q = q.filter(MarketplaceRequest.status == status_raw)

    if category:
        q = q.filter(MarketplaceRequest.category.ilike(f"%{category.strip()}%"))

    if urgency:
        q = q.filter(MarketplaceRequest.urgency == _normalize_urgency(urgency))

    if area:
        q = q.filter(MarketplaceRequest.area.ilike(f"%{area.strip()}%"))

    q = q.filter(request_visibility_query_clause(current_user=current_user))

    offset_value = offset if isinstance(offset, int) else 0

    raw_rows = (
        q.order_by(MarketplaceRequest.created_at.desc())
        .offset(offset_value)
        .limit(limit)
        .all()
    )
    rows = [
        row
        for row in raw_rows
        if _row_visible_to_user(db, row, current_user_id=int(current_user.id))
    ]

    return [_to_out(db, row, current_user_id=int(current_user.id)) for row in rows]



@router.get("/supply/{product_id}/demand-matches", response_model=SupplyDemandMatchesOut)
def get_supply_demand_matches(
    product_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = Query(default=25, ge=1, le=50),
):
    _cleanup_expired_requests(db)
    product = _require_visible_supply_for_intelligence(
        db,
        product_id=int(product_id),
        current_user_id=int(current_user.id),
    )
    matches = find_demands_for_supply(
        db,
        product_id=int(product.id),
        current_user_id=int(current_user.id),
        limit=int(limit),
    )
    items = [_demand_supply_match_out(db, match) for match in matches]
    buckets = _relationship_buckets(items)
    return SupplyDemandMatchesOut(
        product_id=int(product.id),
        count=len(items),
        matches=items,
        **buckets,
    )


@router.get("/surface-supply-matches", response_model=SurfaceSupplyMatchesOut)
def get_surface_supply_matches(
    query: str = Query(..., min_length=2, max_length=240),
    surface: str = Query(..., pattern="^(shop|spotlight|direct|vault)$"),
    clan_id: int | None = Query(default=None, ge=1),
    context_id: int | None = Query(default=None, ge=1),
    vault_access_token: str | None = Query(default=None, min_length=20, max_length=4096),
    area: str | None = Query(default=None, max_length=120),
    relationship_kind: str | None = Query(
        default=None,
        pattern="^(exact|substitute|complement)$",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = Query(default=25, ge=1, le=50),
):
    source_surface = str(surface).strip().lower()
    source_context_id = int(context_id) if context_id is not None else None
    selected_clan_id = int(clan_id) if clan_id is not None else None
    allowed_product_ids: list[int] = []
    allow_vault_private = False

    if source_surface == "vault":
        if not vault_access_token:
            raise HTTPException(status_code=403, detail="Authorised Vault access is required")
        from app.services.vault_access_service import resolve_vault_access_view

        access = resolve_vault_access_view(
            db,
            token=str(vault_access_token),
            increment_view=False,
        )
        if not bool(access.get("ok")) or str(access.get("status")) != "active":
            raise HTTPException(status_code=403, detail="Vault access is not active")
        product_id = int(access.get("product_id") or 0)
        shop_id = int((access.get("shop") or {}).get("id") or 0)
        product = db.get(MarketplaceProduct, product_id)
        shop = db.get(MarketplaceShop, shop_id)
        if (
            not product
            or not shop
            or int(getattr(product, "shop_id", 0) or 0) != shop_id
            or int(getattr(product, "clan_id", 0) or 0) <= 0
            or int(getattr(shop, "clan_id", 0) or 0) != int(getattr(product, "clan_id", 0) or 0)
        ):
            raise HTTPException(status_code=404, detail="Authorised Vault product not found")
        selected_clan_id = int(getattr(product, "clan_id"))
        allowed_product_ids = [product_id]
        allow_vault_private = True
    elif selected_clan_id is None:
        raise HTTPException(status_code=400, detail="A community is required for this surface")

    if source_surface == "shop" and source_context_id is not None:
        product = db.get(MarketplaceProduct, source_context_id)
        if (
            not product
            or int(getattr(product, "clan_id", 0) or 0) != int(selected_clan_id)
            or not bool(getattr(product, "is_active", False))
        ):
            raise HTTPException(status_code=404, detail="Shop product context not found")
    elif source_surface == "spotlight":
        campaign = db.get(SpotlightCampaign, source_context_id or 0)
        if (
            not campaign
            or _safe_text(getattr(campaign, "status", None)).lower() != "active"
            or _safe_text(getattr(campaign, "serving_status", None)).lower() == "withdrawn"
            or int(getattr(campaign, "origin_clan_id", 0) or 0) != int(selected_clan_id)
            or (
                getattr(campaign, "expires_at", None) is not None
                and _as_aware_utc(campaign.expires_at) <= _now_utc()
            )
        ):
            raise HTTPException(status_code=404, detail="Spotlight context is not active")
    elif source_surface == "direct":
        chat = db.get(MarketplaceRequest, source_context_id or 0)
        if (
            not chat
            or _safe_text(getattr(chat, "conversation_kind", None)) != "general_chat"
            or int(getattr(chat, "clan_id", 0) or 0) != int(selected_clan_id)
            or int(getattr(chat, "user_id", 0) or 0) != int(current_user.id)
            and int(getattr(chat, "direct_recipient_user_id", 0) or 0) != int(current_user.id)
        ):
            raise HTTPException(status_code=404, detail="Direct conversation context not found")

    matches = find_supply_for_surface_query(
        db,
        query=query,
        clan_id=int(selected_clan_id),
        current_user_id=int(current_user.id),
        limit=int(limit),
        allowed_product_ids=allowed_product_ids,
        allow_vault_private=allow_vault_private,
        area=_safe_text(area) or None,
        relationship_kind=_safe_text(relationship_kind).lower() or None,
    )
    items = [_demand_supply_match_out(db, match) for match in matches]
    buckets = _relationship_buckets(items)
    return SurfaceSupplyMatchesOut(
        request_id=0,
        count=len(items),
        source_surface=source_surface,
        source_context_id=source_context_id,
        matches=items,
        **buckets,
    )


@router.get("/{request_id}/supply-matches", response_model=DemandSupplyMatchesOut)
def get_marketplace_request_supply_matches(
    request_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = Query(default=25, ge=1, le=50),
):
    _cleanup_expired_requests(db)
    row = _require_visible_live_request_for_intelligence(
        db,
        request_id=int(request_id),
        current_user_id=int(current_user.id),
    )
    matches = find_supply_for_demand(
        db,
        demand_id=int(row.id),
        current_user_id=int(current_user.id),
        limit=int(limit),
    )
    items = [_demand_supply_match_out(db, match) for match in matches]
    buckets = _relationship_buckets(items)
    return DemandSupplyMatchesOut(
        request_id=int(row.id),
        count=len(items),
        matches=items,
        **buckets,
    )


@router.get("/{request_id}/capability-match-outcome", response_model=dict)
def get_marketplace_request_capability_match_outcome(
    request_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.get(MarketplaceRequest, int(request_id))
    if not row or int(getattr(row, "user_id", 0) or 0) != int(current_user.id):
        raise HTTPException(status_code=404, detail="Request not found")
    return summarize_capability_match_outcome(db, demand_id=int(row.id))


@router.post("/{request_id}/capability-match-outcome", response_model=dict)
def record_marketplace_request_capability_match_outcome(
    payload: MarketplaceRequestBuyerOutcomeCreate,
    request_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.get(MarketplaceRequest, int(request_id))
    if not row or int(getattr(row, "user_id", 0) or 0) != int(current_user.id):
        raise HTTPException(status_code=404, detail="Request not found")
    response_query = (
        db.query(MarketplaceRequestResponse)
        .filter(
            MarketplaceRequestResponse.marketplace_request_id == int(row.id),
            MarketplaceRequestResponse.recipient_user_id == int(current_user.id),
            MarketplaceRequestResponse.author_user_id != int(current_user.id),
        )
        .order_by(
            MarketplaceRequestResponse.created_at.desc(),
            MarketplaceRequestResponse.id.desc(),
        )
    )
    if payload.response_id:
        response_query = response_query.filter(
            MarketplaceRequestResponse.id == int(payload.response_id)
        )
    response = response_query.first()
    if not response:
        raise HTTPException(
            status_code=409,
            detail="Record the outcome after a member has replied to this request.",
        )
    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(row.id),
            actor_user_id=int(current_user.id),
            event_type="buyer_outcome_recorded",
            detail=json.dumps(
                {
                    "outcome": payload.outcome,
                    "response_id": int(response.id),
                    "response_origin": demand_response_origin(
                        db,
                        demand_id=int(row.id),
                        responder_user_id=int(response.author_user_id),
                    ),
                },
                separators=(",", ":"),
            ),
        )
    )
    db.commit()
    return summarize_capability_match_outcome(db, demand_id=int(row.id))


@router.post(
    "/{request_id}/supply-matches/{product_id}/purchase-intention",
    response_model=MarketplaceRequestOut,
)
def create_demand_supply_purchase_intention(
    payload: DemandSupplyPurchaseIntentionCreate,
    request_id: int = Path(..., ge=1),
    product_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    handoff = resolve_demand_supply_trade_handoff(
        db,
        demand_id=int(request_id),
        product_id=int(product_id),
        shop_id=int(payload.shop_id),
        current_user_id=int(current_user.id),
    )
    if not handoff or int(handoff.get("requester_user_id") or 0) != int(current_user.id):
        raise HTTPException(status_code=404, detail="DemandBox match purchase context not found")

    demand = db.get(MarketplaceRequest, int(request_id))
    product = db.get(MarketplaceProduct, int(product_id))
    shop = db.get(MarketplaceShop, int(payload.shop_id))
    seller = db.get(User, int(handoff.get("seller_user_id") or 0))
    if (
        not demand
        or str(getattr(demand, "status", "")).lower() != "open"
        or not product
        or not bool(getattr(product, "is_active", False))
        or not shop
        or not bool(getattr(shop, "is_active", False))
        or not seller
        or int(getattr(product, "shop_id", 0) or 0) != int(shop.id)
        or int(getattr(shop, "owner_user_id", 0) or 0) != int(seller.id)
    ):
        raise HTTPException(status_code=404, detail="DemandBox match purchase context not found")
    if int(seller.id) == int(current_user.id):
        raise HTTPException(status_code=400, detail="You cannot request your own Shop product")

    listed_price = getattr(product, "price", None)
    expected_intent = "buy_now" if listed_price is not None else "request_quote"
    if payload.intent_type != expected_intent:
        raise HTTPException(
            status_code=409,
            detail="This Shop product changed. Reopen the match and check it again.",
        )

    existing_context = _product_enquiry_context(db, demand)
    existing_intent = _commercial_intent_context(db, demand)
    if existing_context or existing_intent:
        if (
            existing_context
            and existing_intent
            and existing_context.product_id == int(product.id)
            and existing_context.shop_id == int(shop.id)
            and existing_intent.intent_type == payload.intent_type
            and existing_intent.quantity == int(payload.quantity)
            and existing_intent.fulfilment_method == payload.fulfilment_method
        ):
            return _to_out(
                db,
                demand,
                current_user,
                current_user_id=int(current_user.id),
                purchase_reused_existing=True,
            )
        raise HTTPException(
            status_code=409,
            detail=(
                "This community request already has saved purchase terms. "
                "Open its conversation to continue or create a new community request."
            ),
        )

    response_key = payload.client_request_id.strip()
    existing_response = (
        db.query(MarketplaceRequestResponse)
        .filter(
            MarketplaceRequestResponse.author_user_id == int(current_user.id),
            MarketplaceRequestResponse.client_response_id == response_key,
        )
        .first()
    )
    if existing_response:
        raise HTTPException(status_code=409, detail="This purchase request key is already in use")

    product_title = (
        _safe_text(getattr(product, "title", None) or getattr(product, "name", None))
        or "Marketplace item"
    )
    unit_price = _safe_text(listed_price) or None
    currency = _safe_text(getattr(product, "currency", None)) or None
    activity_detail = "demand_purchase:v1:" + json.dumps(
        {
            "product_id": int(product.id),
            "shop_id": int(shop.id),
            "intent_type": payload.intent_type,
            "quantity": int(payload.quantity),
            "fulfilment_method": payload.fulfilment_method,
            "origin_source": "demand_box",
            "status": "purchase_requested",
            "unit_price": unit_price,
            "currency": currency,
        },
        separators=(",", ":"),
    )
    if len(activity_detail) > 240:
        raise HTTPException(status_code=500, detail="Purchase context could not be recorded safely")

    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(demand.id),
            actor_user_id=int(current_user.id),
            event_type="purchase_intention_created",
            detail=activity_detail,
        )
    )
    _ensure_product_transaction_private_thread(
        db,
        demand=demand,
        buyer=current_user,
        seller=seller,
        initial_text=_purchase_transaction_message(
            product_title=product_title,
            quantity=int(payload.quantity),
            fulfilment_method=payload.fulfilment_method,
            note="",
        ),
        activity_detail="Buyer confirmed the matched Shop product purchase request.",
        notification_title="New purchase request",
        notification_message=(
            f"{_public_requester_display_name(current_user)} submitted a purchase request "
            f"for '{product_title}'."
        ),
        notification_action_label="Review request",
        client_response_id=response_key,
        notification_action_url=_request_action_url(
            demand,
            queue="tagged",
            focus_conversation=True,
        ),
    )
    db.commit()
    db.refresh(demand)
    return _to_out(
        db,
        demand,
        current_user,
        current_user_id=int(current_user.id),
        purchase_reused_existing=False,
    )

@router.get(
    "/{request_id}/supply-matches/{product_id}/trade-handoff",
    response_model=DemandSupplyTradeHandoffOut,
)
def get_marketplace_request_trade_handoff(
    request_id: int = Path(..., ge=1),
    product_id: int = Path(..., ge=1),
    shop_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _cleanup_expired_requests(db)
    handoff = resolve_demand_supply_trade_handoff(
        db,
        demand_id=int(request_id),
        product_id=int(product_id),
        shop_id=int(shop_id),
        current_user_id=int(current_user.id),
        allow_matched_seller=True,
    )
    if not handoff:
        raise HTTPException(status_code=404, detail="DemandBox match handoff not found")
    participant_ids = {
        int(handoff.get("requester_user_id") or 0),
        int(handoff.get("seller_user_id") or 0),
    }
    if int(current_user.id) not in participant_ids:
        raise HTTPException(status_code=403, detail="Only this buyer or matched seller can open the trade handoff")

    return DemandSupplyTradeHandoffOut(
        demand_id=int(handoff.get("demand_id") or 0),
        product_id=int(handoff.get("product_id") or 0),
        shop_id=int(handoff.get("shop_id") or 0),
        clan_id=int(handoff.get("clan_id") or 0),
        demand_title=_safe_text(handoff.get("demand_title")) or "DemandBox request",
        product_title=_safe_text(handoff.get("product_title")) or "Marketplace item",
        shop_name=_safe_text(handoff.get("shop_name")) or "Marketplace shop",
        reason_codes=[_safe_text(code) for code in handoff.get("reason_codes", []) if _safe_text(code)],
        item_title=_safe_text(handoff.get("product_title")) or "Marketplace item",
    )


@router.get(
    "/{request_id}/supply-matches/{product_id}/seller-contact",
    response_model=DemandSupplySellerContactOut,
)
def get_marketplace_request_seller_contact(
    response: Response,
    request_id: int = Path(..., ge=1),
    product_id: int = Path(..., ge=1),
    shop_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _cleanup_expired_requests(db)
    handoff = resolve_demand_supply_trade_handoff(
        db,
        demand_id=int(request_id),
        product_id=int(product_id),
        shop_id=int(shop_id),
        current_user_id=int(current_user.id),
    )
    if not handoff:
        raise HTTPException(status_code=404, detail="DemandBox match contact not found")
    if int(handoff.get("requester_user_id") or 0) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Only the requester can contact this matched seller")

    demand = db.get(MarketplaceRequest, int(request_id))
    shop = db.get(MarketplaceShop, int(shop_id))
    if not demand or not shop or not bool(getattr(shop, "is_active", False)):
        raise HTTPException(status_code=404, detail="DemandBox match contact not found")

    target_clan_id = int(handoff.get("clan_id") or 0)
    same_community = int(getattr(demand, "clan_id", 0) or 0) == target_clan_id
    requester_clan_ids = set(_active_clan_ids_for_user(db, int(current_user.id)))
    contact_scope = (
        ShopPrivacyScope.AUTHORIZED_COMMUNITY
        if same_community and target_clan_id in requester_clan_ids
        else ShopPrivacyScope.UNAUTHENTICATED_PUBLIC
    )
    privacy_decision = resolve_shop_privacy_decision(
        db,
        owner_user_id=int(getattr(shop, "owner_user_id", 0) or 0),
        scope=contact_scope,
        shop_active=bool(getattr(shop, "is_active", False)),
    )
    contact = project_shop_contact_fields(
        {"whatsapp_number": getattr(shop, "whatsapp_number", None)},
        decision=privacy_decision,
    )
    whatsapp_number = _safe_text(contact.get("whatsapp_number")) or None
    demand_title = _safe_text(handoff.get("demand_title")) or "DemandBox request"
    demand_description = _safe_text(_public_description(demand))
    demand_area = _safe_text(getattr(demand, "area", None))
    product_title = _safe_text(handoff.get("product_title")) or "Marketplace item"
    shop_name = _safe_text(handoff.get("shop_name")) or "Marketplace shop"

    response.headers["Cache-Control"] = "private, no-store"
    return DemandSupplySellerContactOut(
        demand_id=int(handoff.get("demand_id") or 0),
        product_id=int(handoff.get("product_id") or 0),
        shop_id=int(handoff.get("shop_id") or 0),
        clan_id=target_clan_id,
        demand_title=demand_title,
        demand_description=demand_description or None,
        demand_area=demand_area or None,
        product_title=product_title,
        shop_name=shop_name,
        seller_user_id=int(getattr(shop, "owner_user_id", 0) or 0),
        seller_is_gsn_member=True,
        whatsapp_number=whatsapp_number,
        contact_available=bool(whatsapp_number),
        public_shop_path=_public_shop_path_for_match(db, handoff),
        back_to_request_path=f"/app/demand-box?demand_id={int(request_id)}",
        prepared_message=_seller_contact_message(
            demand_title=demand_title,
            demand_description=demand_description,
            demand_area=demand_area,
            product_title=product_title,
            shop_name=shop_name,
        ),
    )

@router.get("/{request_id}", response_model=MarketplaceRequestOut)
def get_marketplace_request(
    request_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    clan_id: int | None = Query(default=None, ge=1),
):
    _cleanup_expired_requests(db)

    q = db.query(MarketplaceRequest).join(User, User.id == MarketplaceRequest.user_id)

    if clan_id is not None:
        visible_user_ids = _visible_user_ids_for_marketplace_requests(
            db=db,
            current_user_id=current_user.id,
            clan_id=clan_id,
        )
        visible_request_filters = [
            MarketplaceRequest.direct_recipient_user_id == current_user.id,
        ]
        if visible_user_ids:
            visible_request_filters.append(
                MarketplaceRequest.user_id.in_(visible_user_ids)
            )
        q = q.filter(
            MarketplaceRequest.clan_id == int(clan_id),
            or_(*visible_request_filters),
        )
    else:
        visible_clan_ids = _active_clan_ids_for_user(db, int(current_user.id))
        visible_user_ids = _visible_user_ids_for_marketplace_requests(
            db=db,
            current_user_id=current_user.id,
            clan_id=None,
        )
        visibility_filters = [
            MarketplaceRequest.user_id == current_user.id,
            MarketplaceRequest.direct_recipient_user_id == current_user.id,
        ]
        if visible_clan_ids:
            visibility_filters.append(MarketplaceRequest.clan_id.in_(visible_clan_ids))
        if visible_user_ids:
            visibility_filters.append(
                and_(
                    MarketplaceRequest.clan_id.is_(None),
                    MarketplaceRequest.user_id.in_(visible_user_ids),
                )
            )
        q = q.filter(or_(*visibility_filters))

    row = q.filter(MarketplaceRequest.id == request_id).first()
    if not row or not _row_visible_to_user(
        db, row, current_user_id=int(current_user.id)
    ):
        raise HTTPException(status_code=404, detail="Request not found")

    return _to_out(db, row, current_user_id=int(current_user.id))


@router.post("/{request_id}/status", response_model=MarketplaceRequestOut)
def update_marketplace_request_status(
    payload: MarketplaceRequestUpdateStatus,
    request_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _cleanup_expired_requests(db)

    row = (
        db.query(MarketplaceRequest)
        .filter(MarketplaceRequest.id == request_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Request not found")

    if row.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You can only update your own request",
        )

    new_status = str(payload.status).strip().lower()
    if new_status not in {"fulfilled", "cancelled"}:
        raise HTTPException(status_code=400, detail="Invalid status")

    row.status = new_status
    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(row.id),
            actor_user_id=int(current_user.id),
            event_type=new_status,
            detail=f"Request marked {new_status}.",
        )
    )
    db.commit()
    db.refresh(row)
    return _to_out(db, row, current_user, current_user_id=int(current_user.id))
