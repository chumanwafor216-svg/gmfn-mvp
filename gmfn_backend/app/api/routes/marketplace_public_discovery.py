from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import re
import secrets
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.rate_limit import client_ip
from app.db.database import get_db
from app.db.models import (
    MarketplaceProduct,
    MarketplacePublicDiscoveryEnquiry,
    MarketplacePublicDiscoveryGuestMessage,
    MarketplacePublicDiscoveryPublication,
    MarketplacePublicDiscoverySearchEvent,
    MarketplaceRequest,
    MarketplaceRequestActivity,
    MarketplaceRequestResponse,
    MarketplaceShop,
    User,
    utcnow,
)
from app.services.marketplace_public_discovery_service import (
    PUBLIC_DISCOVERY_AUTHORITY_VERSION,
    PUBLIC_DISCOVERY_NOTICE_VERSION,
    PUBLIC_DISCOVERY_SCAN_LIMIT,
    item_search_text,
    normalized_text,
    project_publication,
    public_discovery_enabled,
    public_discovery_pilot_allows,
    public_discovery_ready,
    search_query_hash,
)
from app.services.marketplace_shop_privacy_service import (
    ShopPrivacyScope,
    marketplace_shop_privacy_authority_enabled,
    resolve_shop_privacy_decision,
)
from app.services.public_guest_continuity_service import (
    guest_access_path,
    issue_guest_access,
    issue_idempotent_guest_access,
    require_guest_enquiry,
    rotate_guest_access,
    token_digest,
    user_contact_matches_guest_enquiry,
)
from app.services.notification_service import create_notification
from app.services.web_push_service import (
    deactivate_public_guest_web_push_subscription,
    dispatch_web_push_for_guest_enquiry,
    dispatch_web_push_for_notification,
    revoke_public_guest_web_push_subscriptions,
    upsert_public_guest_web_push_subscription,
)
from app.services.whatsapp_notification_service import enqueue_whatsapp_fallback_for_notification
from app.services.public_rate_limit_service import RateLimitRule, check_rate_limit


router = APIRouter(
    prefix="/marketplace/public-discovery",
    tags=["marketplace-public-discovery"],
)


class PublicationUpdateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    state: Literal["published", "hidden", "paused", "withdrawn"]
    confirm_publication: bool = False
    authority_version: str = Field(default=PUBLIC_DISCOVERY_AUTHORITY_VERSION, max_length=40)
    notice_version: str = Field(default=PUBLIC_DISCOVERY_NOTICE_VERSION, max_length=40)
    expires_at: Optional[datetime] = None


class PublicDiscoveryGuestEnquiryInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    publication_id: str = Field(min_length=1, max_length=64)
    buyer_name: str = Field(min_length=1, max_length=120)
    buyer_contact: str = Field(min_length=3, max_length=120)
    quantity: str = Field(min_length=1, max_length=80)
    buyer_area: str = Field(min_length=1, max_length=120)
    message: Optional[str] = Field(default=None, max_length=500)


class PublicDiscoveryGuestDemandInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: Optional[str] = Field(default=None, max_length=160)
    category: Optional[str] = Field(default=None, max_length=120)
    shop_id: Optional[int] = Field(default=None, ge=1)
    buyer_name: str = Field(min_length=1, max_length=120)
    buyer_contact: str = Field(min_length=3, max_length=120)
    quantity: str = Field(min_length=1, max_length=80)
    buyer_area: str = Field(min_length=1, max_length=120)
    message: Optional[str] = Field(default=None, max_length=500)
    client_request_id: Optional[str] = Field(default=None, min_length=8, max_length=80)


class PublicGuestMessageInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client_message_id: str = Field(min_length=8, max_length=80)
    text: str = Field(min_length=1, max_length=1500)


class PublicGuestWebPushInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    endpoint: str = Field(min_length=8, max_length=2000)
    p256dh: str = Field(min_length=8, max_length=500)
    auth: str = Field(min_length=4, max_length=500)
    permission_state: Optional[str] = Field(default=None, max_length=24)


class PublicGuestWebPushUnsubscribeInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    endpoint: str = Field(min_length=8, max_length=2000)


def _guest_message_out(message: MarketplacePublicDiscoveryGuestMessage) -> dict:
    return {
        "id": int(message.id),
        "direction": str(message.direction),
        "text": str(message.text),
        "created_at": message.created_at.isoformat() if message.created_at else None,
    }


def _clean_enquiry_text(value: Optional[str]) -> str:
    return ' '.join(str(value or '').strip().split())


def _public_demand_retry_fingerprint(
    *,
    query: str,
    category: str,
    shop_id: Optional[int],
    buyer_name: str,
    buyer_contact: str,
    quantity: str,
    buyer_area: str,
    message: str,
    client_request_id: Optional[str],
) -> str:
    canonical = json.dumps(
        {
            "query": query.casefold(),
            "category": category.casefold(),
            "shop_id": int(shop_id) if shop_id is not None else None,
            "buyer_name": buyer_name.casefold(),
            "buyer_contact": buyer_contact.casefold(),
            "quantity": quantity.casefold(),
            "buyer_area": buyer_area.casefold(),
            "message": message.casefold(),
            "client_request_id": (client_request_id or "").casefold(),
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _public_demand_retry_key(fingerprint: str, publication_public_id: str) -> str:
    return f"{fingerprint}:{publication_public_id}"


def _guest_expiry_iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def _public_demand_response(
    enquiries: list[MarketplacePublicDiscoveryEnquiry],
    *,
    query: str,
    buyer_area: str,
    retry_key_prefix: str,
    db: Session | None = None,
) -> dict:
    ordered = sorted(enquiries, key=lambda item: (int(item.id or 0), item.public_id))
    guest_access = []
    claimed_count = 0
    closed_count = 0
    now_value = datetime.now(timezone.utc)
    for enquiry in ordered:
        retry_key = str(enquiry.idempotency_key or "")
        if not retry_key.startswith(f"{retry_key_prefix}:"):
            raise RuntimeError("Public demand retry key is inconsistent with its enquiry.")
        if enquiry.claimed_user_id is not None or enquiry.conversation_request_id is not None:
            claimed_count += 1
            continue
        expires_at = enquiry.guest_token_expires_at
        if expires_at is not None and expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if enquiry.guest_token_revoked_at is not None or (
            expires_at is not None and expires_at <= now_value
        ):
            closed_count += 1
            continue
        token = issue_idempotent_guest_access(enquiry, retry_key=retry_key)
        guest_access.append(
            {
                "enquiry_id": enquiry.public_id,
                "guest_access_url": guest_access_path(enquiry.public_id, token),
                "guest_access_expires_at": _guest_expiry_iso(enquiry.guest_token_expires_at),
            }
        )
    if db is not None:
        db.commit()
    return {
        "status": (
            "claimed"
            if claimed_count and not guest_access and not closed_count
            else "closed"
            if closed_count and not guest_access
            else "new"
        ),
        "enquiry_ids": [enquiry.public_id for enquiry in ordered],
        "recipient_count": len(ordered),
        "claimed_count": claimed_count,
        "closed_count": closed_count,
        "recipient_shops": [enquiry.shop_name_snapshot for enquiry in ordered],
        "query": query,
        "buyer_area": buyer_area,
        "guest_access": guest_access,
    }


def _serialize_enquiry(enquiry: MarketplacePublicDiscoveryEnquiry) -> dict:
    return {
        'enquiry_id': enquiry.public_id,
        'publication_id': enquiry.publication_public_id,
        'product_id': enquiry.product_id,
        'shop_id': enquiry.shop_id,
        'shop_name': enquiry.shop_name_snapshot,
        'offer_name': enquiry.offer_name_snapshot,
        'buyer_name': enquiry.buyer_name,
        'buyer_contact': enquiry.buyer_contact,
        'quantity': enquiry.quantity,
        'buyer_area': enquiry.buyer_area,
        'message': enquiry.message,
        'status': enquiry.status,
        'conversation_request_id': enquiry.conversation_request_id,
        'created_at': enquiry.created_at.isoformat() if enquiry.created_at else None,
        'updated_at': enquiry.updated_at.isoformat() if enquiry.updated_at else None,
    }


def _eligible_publication_rows(db: Session) -> tuple[list[dict], int, bool, int, int]:
    publication_scan = (
        db.query(MarketplacePublicDiscoveryPublication)
        .filter(MarketplacePublicDiscoveryPublication.state == "published")
        .order_by(
            MarketplacePublicDiscoveryPublication.published_at.desc(),
            MarketplacePublicDiscoveryPublication.id.desc(),
        )
        .limit(PUBLIC_DISCOVERY_SCAN_LIMIT + 1)
        .all()
    )
    scan_limit_reached = len(publication_scan) > PUBLIC_DISCOVERY_SCAN_LIMIT
    publications = publication_scan[:PUBLIC_DISCOVERY_SCAN_LIMIT]
    rows: list[dict] = []
    excluded_unavailable_count = 0
    for publication in publications:
        if not public_discovery_pilot_allows(
            merchant_id=int(publication.owner_user_id),
            listing_id=int(publication.product_id),
        ):
            continue
        projection = project_publication(db, publication=publication)
        if projection.item is None:
            if projection.unavailable:
                excluded_unavailable_count += 1
            continue
        rows.append({"publication": publication, "item": projection.item})
    return (
        rows,
        excluded_unavailable_count,
        not scan_limit_reached,
        len(publication_scan),
        len(publications),
    )


def _token_overlap(left: str, right: str) -> bool:
    left_tokens = {
        token
        for token in re.findall(r"[a-z0-9]+", normalized_text(left))
        if len(token) >= 3
    }
    right_tokens = {
        token
        for token in re.findall(r"[a-z0-9]+", normalized_text(right))
        if len(token) >= 3
    }
    return bool(left_tokens & right_tokens)


def _area_components(value: str) -> list[frozenset[str]]:
    components: list[frozenset[str]] = []
    for component in str(value or '').split(','):
        tokens = frozenset(
            token
            for token in re.findall(r'[a-z0-9]+', normalized_text(component))
            if len(token) >= 3
        )
        if tokens:
            components.append(tokens)
    return components


def _area_matches(requested: str, service_area: str) -> bool:
    requested_text = normalized_text(requested)
    service_area_text = normalized_text(service_area)
    if not requested_text or not service_area_text:
        return False
    if requested_text == service_area_text:
        return True

    requested_components = _area_components(requested_text)
    service_components = _area_components(service_area_text)
    if not requested_components or not service_components:
        return False

    # A compound request must match a service area's meaningful regional
    # component. Do not treat the first locality component on both sides as
    # sufficient: "New Haven, Enugu" must not match "New Haven, Connecticut".
    if len(requested_components) > 1 and len(service_components) > 1:
        if requested_components[-1] == service_components[0]:
            return True
        return any(
            requested_component == service_component
            for requested_index, requested_component in enumerate(requested_components)
            for service_index, service_component in enumerate(service_components)
            if not (requested_index == 0 and service_index == 0)
        )

    if len(requested_components) > 1:
        return requested_components[-1] == service_components[0]
    if len(service_components) > 1:
        return requested_components[0] == service_components[0]
    return requested_components[0] == service_components[0]


def _public_demand_candidates(
    rows: list[dict],
    *,
    query: str,
    category: str,
    area: str,
    limit: int = 5,
) -> list[dict]:
    query_text = normalized_text(query)
    category_text = normalized_text(category)
    area_text = normalized_text(area)
    candidates: list[tuple[int, dict]] = []
    seen_sellers: set[int] = set()
    for row in rows:
        item = row["item"]
        category_haystack = normalized_text(
            " ".join([*(item.get("categories") or []), *(item.get("capability_terms") or [])])
        )
        service_areas = item.get("service_areas") or []
        if category_text and category_text not in category_haystack:
            continue
        area_match = any(_area_matches(area, service_area) for service_area in service_areas)
        if item.get("remote_available"):
            area_match = area_match or _area_matches(area, "remote")
        if area_text and not area_match:
            continue
        search_haystack = item_search_text(item)
        query_match = bool(query_text and query_text in search_haystack)
        query_overlap = _token_overlap(query_text, search_haystack)
        score = (8 if query_match else 0) + (3 if query_overlap else 0)
        score += 2 if category_text else 0
        score += 2 if area_text else 0
        if not query_match and not query_overlap and not category_text:
            continue
        seller_id = int(row["publication"].owner_user_id)
        if seller_id in seen_sellers:
            continue
        seen_sellers.add(seller_id)
        candidates.append((score, row))
    candidates.sort(key=lambda pair: (-pair[0], str(pair[1]["item"].get("offer_name") or "").lower()))
    return [row for _, row in candidates[:limit]]


def _no_store(payload: dict, *, status_code: int = 200) -> JSONResponse:
    return JSONResponse(
        payload,
        status_code=status_code,
        headers={
            "Cache-Control": "private, no-store, max-age=0",
            "Pragma": "no-cache",
        },
    )


def _utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _effective_state(
    publication: Optional[MarketplacePublicDiscoveryPublication],
    *,
    now: Optional[datetime] = None,
) -> str:
    if publication is None:
        return "legacy_unpublished"
    current = now or datetime.now(timezone.utc)
    expires_at = _utc(publication.expires_at)
    if publication.state == "published" and expires_at is not None and expires_at <= current:
        return "expired"
    return str(publication.state)


def _serialize_publication(
    publication: Optional[MarketplacePublicDiscoveryPublication],
) -> Optional[dict]:
    if publication is None:
        return None
    return {
        "publication_id": publication.public_id,
        "state": publication.state,
        "effective_state": _effective_state(publication),
        "authority_version": publication.authority_version,
        "notice_version": publication.notice_version,
        "published_at": publication.published_at.isoformat() if publication.published_at else None,
        "expires_at": publication.expires_at.isoformat() if publication.expires_at else None,
        "state_changed_at": publication.state_changed_at.isoformat(),
    }


@router.get("")
def search_public_merchants(
    q: str = Query(default="", max_length=160),
    category: str = Query(default="", max_length=120),
    area: str = Query(default="", max_length=120),
    cursor: int = Query(default=0, ge=0, le=100000),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    if not public_discovery_ready():
        return _no_store(
            {
                "detail": "Public merchant discovery is not available.",
                "code": "PUBLIC_DISCOVERY_NOT_READY",
            },
            status_code=503,
        )

    rows, excluded_unavailable_count, coverage_complete, scanned_count, evaluated_count = _eligible_publication_rows(db)
    scan_limit_reached = not coverage_complete
    query_text = normalized_text(q)
    category_text = normalized_text(category)
    area_text = normalized_text(area)
    eligible: list[dict] = []
    for row in rows:
        item = row["item"]
        if query_text and query_text not in item_search_text(item):
            continue
        category_haystack = normalized_text(
            " ".join([*(item.get("categories") or []), *(item.get("capability_terms") or [])])
        )
        if category_text and category_text not in category_haystack:
            continue
        area_haystack = normalized_text(
            " ".join(
                [
                    *(item.get("service_areas") or []),
                    "remote" if item.get("remote_available") else "",
                ]
            )
        )
        if area_text and area_text not in area_haystack:
            continue
        eligible.append(item)

    total = len(eligible)
    page_items = eligible[cursor : cursor + limit]
    next_cursor = cursor + len(page_items)
    if next_cursor >= total:
        next_cursor = None

    suggestion_values: list[str] = []
    seen_suggestions: set[str] = set()
    for item in eligible:
        for value in [
            item.get("offer_name"),
            item.get("shop_name"),
            *(item.get("categories") or []),
        ]:
            label = str(value or "").strip()
            key = normalized_text(label)
            if label and key not in seen_suggestions:
                seen_suggestions.add(key)
                suggestion_values.append(label)
            if len(suggestion_values) >= 8:
                break
        if len(suggestion_values) >= 8:
            break

    try:
        db.add(
            MarketplacePublicDiscoverySearchEvent(
                query_hash=search_query_hash(q, category, area),
                result_count=total,
                excluded_unavailable_count=excluded_unavailable_count,
                zero_result=total == 0,
                has_category_filter=bool(category_text),
                has_area_filter=bool(area_text),
                coverage_complete=coverage_complete,
                scan_limit_reached=scan_limit_reached,
                scanned_publication_count=scanned_count,
                evaluated_publication_count=evaluated_count,
                coverage_known=True,
            )
        )
        db.commit()
    except Exception:
        db.rollback()

    return _no_store(
        {
            "items": page_items,
            "count": len(page_items),
            "total": total,
            "next_cursor": next_cursor,
            "suggestions": suggestion_values,
            "scan_limit_reached": scan_limit_reached,
            "coverage_complete": coverage_complete,
            "total_is_complete": coverage_complete,
            "scanned_publication_count": scanned_count,
            "evaluated_publication_count": evaluated_count,
            "scan_limit": PUBLIC_DISCOVERY_SCAN_LIMIT,
        }
    )


@router.get("/owner/preview")
def owner_publication_preview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.owner_user_id == int(current_user.id))
        .first()
    )
    if shop is None:
        raise HTTPException(status_code=404, detail="Create your shop before managing public discovery.")

    products = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id == int(shop.id))
        .order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
        .all()
    )
    publications = (
        db.query(MarketplacePublicDiscoveryPublication)
        .filter(MarketplacePublicDiscoveryPublication.shop_id == int(shop.id))
        .all()
    )
    publication_by_product = {
        int(publication.product_id): publication for publication in publications
    }
    privacy = resolve_shop_privacy_decision(
        db,
        owner_user_id=int(current_user.id),
        scope=ShopPrivacyScope.UNAUTHENTICATED_PUBLIC,
        shop_active=bool(shop.is_active),
        authorized=True,
    )

    items = []
    for product in products:
        publication = publication_by_product.get(int(product.id))
        items.append(
            {
                "product_id": int(product.id),
                "name": product.name,
                "description": product.description,
                "image_url": product.image_url,
                "video_url": product.video_url,
                "is_active": bool(product.is_active),
                "visibility_mode": product.visibility_mode,
                "effective_state": _effective_state(publication),
                "publication": _serialize_publication(publication),
                "eligible_to_publish": bool(
                    product.is_active
                    and shop.is_active
                    and product.visibility_mode != "vault_private"
                    and privacy.shop_visible
                    and public_discovery_ready()
                    and public_discovery_pilot_allows(
                        merchant_id=int(current_user.id),
                        listing_id=int(product.id),
                    )
                ),
            }
        )

    return _no_store(
        {
            "feature_enabled": public_discovery_enabled(),
            "privacy_authority_enabled": marketplace_shop_privacy_authority_enabled(),
            "ready": public_discovery_ready(),
            "shop": {
                "id": int(shop.id),
                "name": shop.name,
                "is_active": bool(shop.is_active),
                "public_shop_enabled": bool(privacy.shop_visible),
            },
            "authority_version": PUBLIC_DISCOVERY_AUTHORITY_VERSION,
            "notice_version": PUBLIC_DISCOVERY_NOTICE_VERSION,
            "legacy_notice": (
                "Existing products are not added to public discovery automatically. "
                "Choose Publish for each product you want people outside your communities to find."
            ),
            "direct_shop_rule": (
                "Hiding, pausing or withdrawing public discovery does not disable an existing direct shop link."
            ),
            "items": items,
        }
    )


@router.put("/owner/products/{product_id}")
def update_owner_publication(
    product_id: int,
    payload: PublicationUpdateInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    product = (
        db.query(MarketplaceProduct)
        .filter(
            MarketplaceProduct.id == int(product_id),
            MarketplaceProduct.seller_user_id == int(current_user.id),
        )
        .first()
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Shop product not found.")
    shop = (
        db.query(MarketplaceShop)
        .filter(
            MarketplaceShop.id == int(product.shop_id),
            MarketplaceShop.owner_user_id == int(current_user.id),
        )
        .first()
    )
    if shop is None:
        raise HTTPException(status_code=404, detail="Owner shop not found.")

    now = datetime.now(timezone.utc)
    expires_at = _utc(payload.expires_at)
    if payload.state == "published":
        if payload.authority_version != PUBLIC_DISCOVERY_AUTHORITY_VERSION:
            raise HTTPException(status_code=409, detail="Publication authority version is not current.")
        if payload.notice_version != PUBLIC_DISCOVERY_NOTICE_VERSION:
            raise HTTPException(status_code=409, detail="Publication notice version is not current.")
        if not payload.confirm_publication:
            raise HTTPException(status_code=409, detail="Confirm this product for public discovery.")
        if not public_discovery_ready():
            raise HTTPException(
                status_code=409,
                detail="Public discovery and shop privacy authorities must both be enabled.",
            )
        if not public_discovery_pilot_allows(
            merchant_id=int(current_user.id),
            listing_id=int(product.id),
        ):
            raise HTTPException(
                status_code=409,
                detail="This merchant or listing is not included in the active public pilot.",
            )
        if expires_at is not None and expires_at <= now:
            raise HTTPException(status_code=409, detail="Publication expiry must be in the future.")
        if (
            not bool(product.is_active)
            or not bool(shop.is_active)
            or str(product.visibility_mode or "").strip().lower() == "vault_private"
        ):
            raise HTTPException(status_code=409, detail="This product is not eligible for public discovery.")
        privacy = resolve_shop_privacy_decision(
            db,
            owner_user_id=int(current_user.id),
            scope=ShopPrivacyScope.UNAUTHENTICATED_PUBLIC,
            shop_active=bool(shop.is_active),
            authorized=True,
        )
        if not privacy.enforcement_enabled or not privacy.shop_visible:
            raise HTTPException(
                status_code=409,
                detail="Enable your public shop privacy setting before publishing.",
            )

    publication = (
        db.query(MarketplacePublicDiscoveryPublication)
        .filter(MarketplacePublicDiscoveryPublication.product_id == int(product.id))
        .first()
    )
    if publication is None:
        publication = MarketplacePublicDiscoveryPublication(
            public_id=f"pd_{secrets.token_urlsafe(18)}",
            shop_id=int(shop.id),
            product_id=int(product.id),
            owner_user_id=int(current_user.id),
            state=payload.state,
            authority_version=payload.authority_version,
            authority_source="owner_confirmed",
            notice_version=payload.notice_version,
            published_at=now if payload.state == "published" else None,
            expires_at=expires_at,
            state_changed_at=now,
        )
        db.add(publication)
    else:
        publication.state = payload.state
        publication.authority_version = payload.authority_version
        publication.notice_version = payload.notice_version
        publication.expires_at = expires_at
        publication.state_changed_at = now
        if payload.state == "published":
            publication.published_at = now

    db.commit()
    db.refresh(publication)
    return _no_store(
        {
            "product_id": int(product.id),
            "name": product.name,
            "publication": _serialize_publication(publication),
            "direct_shop_link_changed": False,
            "payment_changed": False,
            "spotlight_changed": False,
        }
    )


@router.post("/enquiries", status_code=201)
def create_public_discovery_enquiry(
    payload: PublicDiscoveryGuestEnquiryInput,
    request: Request,
    db: Session = Depends(get_db),
):
    """Create a seller-routed enquiry without requiring a buyer account."""

    if not public_discovery_ready():
        return _no_store(
            {
                "detail": "Public merchant discovery is not available.",
                "code": "PUBLIC_DISCOVERY_NOT_READY",
            },
            status_code=503,
        )

    ip = client_ip(dict(request.headers), request.client.host if request.client else "unknown")
    if not check_rate_limit(
        bucket="public_discovery_enquiry",
        key=ip,
        rule=RateLimitRule(window_seconds=600, max_requests=10),
    ):
        raise HTTPException(status_code=429, detail="Too many enquiries. Please try again later.")

    publication = (
        db.query(MarketplacePublicDiscoveryPublication)
        .filter(
            MarketplacePublicDiscoveryPublication.public_id == _clean_enquiry_text(payload.publication_id),
            MarketplacePublicDiscoveryPublication.state == "published",
        )
        .first()
    )
    if publication is None:
        raise HTTPException(status_code=404, detail="This public offer is no longer available.")

    projection = project_publication(db, publication=publication)
    if projection.item is None:
        raise HTTPException(status_code=409, detail="This public offer is no longer available.")
    if not public_discovery_pilot_allows(
        merchant_id=int(publication.owner_user_id),
        listing_id=int(publication.product_id),
    ):
        raise HTTPException(status_code=404, detail="This public offer is no longer available.")

    buyer_name = _clean_enquiry_text(payload.buyer_name)
    buyer_contact = _clean_enquiry_text(payload.buyer_contact)
    quantity = _clean_enquiry_text(payload.quantity)
    buyer_area = _clean_enquiry_text(payload.buyer_area)
    message = _clean_enquiry_text(payload.message) or None
    if not buyer_name or not buyer_contact or not quantity or not buyer_area:
        raise HTTPException(
            status_code=422,
            detail="Name, contact, quantity and area are required.",
        )

    enquiry = MarketplacePublicDiscoveryEnquiry(
        public_id=f"pde_{secrets.token_urlsafe(18)}",
        publication_public_id=publication.public_id,
        product_id=int(publication.product_id),
        shop_id=int(publication.shop_id),
        seller_user_id=int(publication.owner_user_id),
        shop_name_snapshot=str(projection.item.get("shop_name") or "GSN shop"),
        offer_name_snapshot=str(projection.item.get("offer_name") or "Published offer"),
        buyer_name=buyer_name,
        buyer_contact=buyer_contact,
        quantity=quantity,
        buyer_area=buyer_area,
        message=message,
        status="new",
    )
    guest_token = issue_guest_access(enquiry)
    db.add(enquiry)
    notification = create_notification(
        db,
        user_id=int(publication.owner_user_id),
        kind="public_discovery_guest_enquiry",
        title="New public enquiry",
        message=(
            f"{buyer_name} asked about {enquiry.offer_name_snapshot}: "
            f"{quantity} for {buyer_area}."
        ),
        action_url=f"/app/shop-control/public-discovery?enquiry_id={enquiry.public_id}",
        action_label="Open enquiry",
        commit=False,
    )
    try:
        db.commit()
        db.refresh(enquiry)
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="GSN could not save this enquiry.")

    try:
        dispatch_web_push_for_notification(db, notification)
    except Exception:
        # The saved enquiry and in-app notification remain the source of truth.
        pass

    try:
        enqueue_whatsapp_fallback_for_notification(db, notification)
    except Exception:
        # WhatsApp is only a delayed fallback; it must not block a saved enquiry.
        pass

    return _no_store(
        {
            "enquiry_id": enquiry.public_id,
            "status": enquiry.status,
            "shop_name": enquiry.shop_name_snapshot,
            "offer_name": enquiry.offer_name_snapshot,
            "quantity": enquiry.quantity,
            "buyer_area": enquiry.buyer_area,
            "guest_access_url": guest_access_path(enquiry.public_id, guest_token),
            "guest_access_expires_at": enquiry.guest_token_expires_at.isoformat(),
        },
        status_code=201,
    )


@router.post("/demands", status_code=201)
def create_public_discovery_demand(
    payload: PublicDiscoveryGuestDemandInput,
    request: Request,
    db: Session = Depends(get_db),
):
    """Route an unmatched public need to grounded, published merchant candidates."""

    if not public_discovery_ready():
        return _no_store(
            {
                "detail": "Public merchant discovery is not available.",
                "code": "PUBLIC_DISCOVERY_NOT_READY",
            },
            status_code=503,
        )

    ip = client_ip(dict(request.headers), request.client.host if request.client else "unknown")
    if not check_rate_limit(
        bucket="public_discovery_enquiry",
        key=ip,
        rule=RateLimitRule(window_seconds=600, max_requests=10),
    ):
        raise HTTPException(status_code=429, detail="Too many enquiries. Please try again later.")

    query = _clean_enquiry_text(payload.query)
    category = _clean_enquiry_text(payload.category)
    buyer_name = _clean_enquiry_text(payload.buyer_name)
    buyer_contact = _clean_enquiry_text(payload.buyer_contact)
    quantity = _clean_enquiry_text(payload.quantity)
    buyer_area = _clean_enquiry_text(payload.buyer_area)
    message = _clean_enquiry_text(payload.message)
    client_request_id = _clean_enquiry_text(payload.client_request_id) or None
    if not (query or category) or not buyer_name or not buyer_contact or not quantity or not buyer_area:
        raise HTTPException(
            status_code=422,
            detail="Need, name, contact, quantity and area are required.",
        )

    retry_fingerprint = _public_demand_retry_fingerprint(
        query=query,
        category=category,
        shop_id=payload.shop_id,
        buyer_name=buyer_name,
        buyer_contact=buyer_contact,
        quantity=quantity,
        buyer_area=buyer_area,
        message=message,
        client_request_id=client_request_id,
    )
    retry_prefix = f"{retry_fingerprint}:"
    existing_enquiries = (
        db.query(MarketplacePublicDiscoveryEnquiry)
        .filter(MarketplacePublicDiscoveryEnquiry.idempotency_key.like(f"{retry_prefix}%"))
        .order_by(
            MarketplacePublicDiscoveryEnquiry.id.asc(),
        )
        .all()
    )
    if existing_enquiries:
        return _no_store(
            _public_demand_response(
                existing_enquiries,
                query=query,
                buyer_area=buyer_area,
                retry_key_prefix=retry_fingerprint,
                db=db,
            ),
        )

    rows, _, _, _, _ = _eligible_publication_rows(db)
    requested_shop_id = int(payload.shop_id) if payload.shop_id is not None else None
    candidate_rows = (
        [row for row in rows if int(row["publication"].shop_id) == requested_shop_id]
        if requested_shop_id is not None
        else rows
    )
    candidates = _public_demand_candidates(
        candidate_rows,
        query=query,
        category=category,
        area=buyer_area,
        limit=1 if requested_shop_id is not None else 5,
    )
    if not candidates:
        return _no_store(
            {
                "detail": "No published merchant is currently eligible to receive this request.",
                "code": "PUBLIC_DEMAND_NO_RECIPIENT",
                "next_step": "Try a wider area or continue through the protected GSN community path.",
            },
            status_code=409,
        )

    enquiries: list[MarketplacePublicDiscoveryEnquiry] = []
    guest_access: list[dict[str, str]] = []
    notifications = []
    for row in candidates:
        publication = row["publication"]
        item = row["item"]
        enquiry = MarketplacePublicDiscoveryEnquiry(
            public_id=f"pde_{secrets.token_urlsafe(18)}",
            idempotency_key=_public_demand_retry_key(
                retry_fingerprint,
                str(publication.public_id),
            ),
            publication_public_id=publication.public_id,
            product_id=int(publication.product_id),
            shop_id=int(publication.shop_id),
            seller_user_id=int(publication.owner_user_id),
            shop_name_snapshot=str(item.get("shop_name") or "GSN shop"),
            offer_name_snapshot=str(item.get("offer_name") or "Published offer"),
            buyer_name=buyer_name,
            buyer_contact=buyer_contact,
            quantity=quantity,
            buyer_area=buyer_area,
            message=(
                f"Public demand: {query or category}."
                + (f" Category: {category}." if category else "")
                + (f" {message}" if message else "")
            ),
            status="new",
        )
        guest_token = issue_idempotent_guest_access(
            enquiry,
            retry_key=str(enquiry.idempotency_key),
        )
        db.add(enquiry)
        enquiries.append(enquiry)
        guest_access.append(
            {
                "enquiry_id": enquiry.public_id,
                "guest_access_url": guest_access_path(enquiry.public_id, guest_token),
                "guest_access_expires_at": _guest_expiry_iso(enquiry.guest_token_expires_at),
            }
        )
        notifications.append(
            create_notification(
                db,
                user_id=int(publication.owner_user_id),
                kind="public_discovery_guest_enquiry",
                title="New public demand",
                message=f"A visitor is looking for {query or category} in {buyer_area}.",
                action_url=f"/app/shop-control/public-discovery?enquiry_id={enquiry.public_id}",
                action_label="Open demand",
                commit=False,
            )
        )

    try:
        db.commit()
        for enquiry in enquiries:
            db.refresh(enquiry)
    except IntegrityError:
        db.rollback()
        existing_enquiries = (
            db.query(MarketplacePublicDiscoveryEnquiry)
            .filter(MarketplacePublicDiscoveryEnquiry.idempotency_key.like(f"{retry_prefix}%"))
            .order_by(MarketplacePublicDiscoveryEnquiry.id.asc())
            .all()
        )
        if not existing_enquiries:
            raise HTTPException(status_code=500, detail="GSN could not save this public demand.")
        return _no_store(
            _public_demand_response(
                existing_enquiries,
                query=query,
                buyer_area=buyer_area,
                retry_key_prefix=retry_fingerprint,
                db=db,
            ),
        )
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="GSN could not save this public demand.")

    for notification in notifications:
        try:
            dispatch_web_push_for_notification(db, notification)
        except Exception:
            pass
        try:
            enqueue_whatsapp_fallback_for_notification(db, notification)
        except Exception:
            pass

    return _no_store(
        {
            "status": "new",
            "enquiry_ids": [enquiry.public_id for enquiry in enquiries],
            "recipient_count": len(enquiries),
            "recipient_shops": [enquiry.shop_name_snapshot for enquiry in enquiries],
            "query": query,
            "buyer_area": buyer_area,
            "guest_access": guest_access,
        },
        status_code=201,
    )


@router.get("/owner/enquiries")
def owner_public_discovery_enquiries(
    status: Optional[Literal["new", "opened", "replied", "closed"]] = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(MarketplacePublicDiscoveryEnquiry)
        .filter(MarketplacePublicDiscoveryEnquiry.seller_user_id == int(current_user.id))
        .order_by(
            MarketplacePublicDiscoveryEnquiry.created_at.desc(),
            MarketplacePublicDiscoveryEnquiry.id.desc(),
        )
    )
    if status is not None:
        query = query.filter(MarketplacePublicDiscoveryEnquiry.status == status)
    items = query.limit(limit).all()
    return _no_store(
        {
            "items": [_serialize_enquiry(item) for item in items],
            "count": len(items),
        }
    )


@router.get("/guest/{public_id}")
def get_public_guest_enquiry(
    public_id: str,
    x_gsn_guest_token: str = Header(default="", alias="X-GSN-Guest-Token"),
    db: Session = Depends(get_db),
):
    enquiry = require_guest_enquiry(
        db,
        public_id=public_id,
        token=x_gsn_guest_token,
    )
    if enquiry.status == "new":
        enquiry.status = "opened"
        db.commit()
    messages = (
        db.query(MarketplacePublicDiscoveryGuestMessage)
        .filter(MarketplacePublicDiscoveryGuestMessage.enquiry_id == int(enquiry.id))
        .order_by(
            MarketplacePublicDiscoveryGuestMessage.created_at.asc(),
            MarketplacePublicDiscoveryGuestMessage.id.asc(),
        )
        .all()
    )
    return _no_store(
        {
            "enquiry_id": enquiry.public_id,
            "shop_name": enquiry.shop_name_snapshot,
            "offer_name": enquiry.offer_name_snapshot,
            "quantity": enquiry.quantity,
            "buyer_area": enquiry.buyer_area,
            "message": enquiry.message,
            "status": enquiry.status,
            "claimed": enquiry.conversation_request_id is not None,
            "guest_access_expires_at": (
                enquiry.guest_token_expires_at.isoformat()
                if enquiry.guest_token_expires_at
                else None
            ),
            "messages": [_guest_message_out(item) for item in messages],
        }
    )


@router.post("/guest/{public_id}/renew")
def renew_public_guest_enquiry_access(
    public_id: str,
    request: Request,
    x_gsn_guest_token: str = Header(default="", alias="X-GSN-Guest-Token"),
    db: Session = Depends(get_db),
):
    enquiry = require_guest_enquiry(
        db,
        public_id=public_id,
        token=x_gsn_guest_token,
    )
    if enquiry.conversation_request_id is not None:
        raise HTTPException(status_code=409, detail="This enquiry has moved into protected GSN chat.")
    ip = client_ip(dict(request.headers), request.client.host if request.client else "unknown")
    if not check_rate_limit(
        bucket="public_guest_access_renewal",
        key=f"{ip}:{enquiry.public_id}",
        rule=RateLimitRule(window_seconds=3600, max_requests=5),
    ):
        raise HTTPException(status_code=429, detail="Too many access renewals. Please try again later.")
    token = rotate_guest_access(enquiry, db=db)
    db.commit()
    return _no_store(
        {
            "status": "renewed",
            "enquiry_id": enquiry.public_id,
            "guest_access_url": guest_access_path(enquiry.public_id, token),
            "guest_access_expires_at": enquiry.guest_token_expires_at.isoformat(),
        }
    )


@router.post("/guest/{public_id}/recover")
def recover_public_guest_enquiry_access(
    public_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    enquiry = (
        db.query(MarketplacePublicDiscoveryEnquiry)
        .filter(
            MarketplacePublicDiscoveryEnquiry.public_id == str(public_id or "").strip(),
            MarketplacePublicDiscoveryEnquiry.claimed_user_id.is_(None),
            MarketplacePublicDiscoveryEnquiry.conversation_request_id.is_(None),
        )
        .first()
    )
    if enquiry is None or not user_contact_matches_guest_enquiry(current_user, enquiry):
        raise HTTPException(status_code=404, detail="Guest enquiry recovery is not available.")
    token = issue_guest_access(enquiry, db=db)
    db.commit()
    return _no_store(
        {
            "status": "recovered",
            "enquiry_id": enquiry.public_id,
            "guest_access_url": guest_access_path(enquiry.public_id, token),
            "guest_access_expires_at": enquiry.guest_token_expires_at.isoformat(),
        }
    )


@router.post("/guest/{public_id}/messages", status_code=201)
def create_public_guest_message(
    payload: PublicGuestMessageInput,
    public_id: str,
    request: Request,
    x_gsn_guest_token: str = Header(default="", alias="X-GSN-Guest-Token"),
    db: Session = Depends(get_db),
):
    enquiry = require_guest_enquiry(
        db,
        public_id=public_id,
        token=x_gsn_guest_token,
    )
    if enquiry.conversation_request_id is not None:
        raise HTTPException(status_code=409, detail="This enquiry has moved into protected GSN chat.")
    ip = client_ip(dict(request.headers), request.client.host if request.client else "unknown")
    if not check_rate_limit(
        bucket="public_guest_message",
        key=f"{ip}:{enquiry.public_id}",
        rule=RateLimitRule(window_seconds=600, max_requests=20),
    ):
        raise HTTPException(status_code=429, detail="Too many messages. Please try again later.")
    existing = (
        db.query(MarketplacePublicDiscoveryGuestMessage)
        .filter(
            MarketplacePublicDiscoveryGuestMessage.enquiry_id == int(enquiry.id),
            MarketplacePublicDiscoveryGuestMessage.client_message_id == payload.client_message_id,
        )
        .first()
    )
    if existing:
        return _no_store(_guest_message_out(existing), status_code=200)
    message = MarketplacePublicDiscoveryGuestMessage(
        enquiry_id=int(enquiry.id),
        author_user_id=None,
        direction="guest",
        client_message_id=payload.client_message_id,
        text=_clean_enquiry_text(payload.text),
    )
    if not message.text:
        raise HTTPException(status_code=422, detail="Message text is required.")
    db.add(message)
    if enquiry.status == "new":
        enquiry.status = "opened"
    db.commit()
    db.refresh(message)
    return _no_store(_guest_message_out(message), status_code=201)


@router.post("/guest/{public_id}/notifications/web-push")
def register_public_guest_web_push(
    payload: PublicGuestWebPushInput,
    public_id: str,
    request: Request,
    x_gsn_guest_token: str = Header(default="", alias="X-GSN-Guest-Token"),
    db: Session = Depends(get_db),
):
    enquiry = require_guest_enquiry(db, public_id=public_id, token=x_gsn_guest_token)
    ip = client_ip(dict(request.headers), request.client.host if request.client else "unknown")
    if not check_rate_limit(
        bucket="public_guest_web_push_registration",
        key=f"{ip}:{enquiry.public_id}",
        rule=RateLimitRule(window_seconds=3600, max_requests=5),
    ):
        raise HTTPException(status_code=429, detail="Too many notification registrations. Please try again later.")
    try:
        row = upsert_public_guest_web_push_subscription(
            db,
            enquiry_id=int(enquiry.id),
            guest_token_digest=token_digest(x_gsn_guest_token),
            endpoint=payload.endpoint,
            p256dh=payload.p256dh,
            auth=payload.auth,
            user_agent=request.headers.get("user-agent"),
            permission_state=payload.permission_state,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return _no_store(
        {
            "ok": True,
            "subscription_id": int(row.id),
            "message": "This browser is registered for private enquiry reply notifications.",
        }
    )


@router.delete("/guest/{public_id}/notifications/web-push")
def unregister_public_guest_web_push(
    payload: PublicGuestWebPushUnsubscribeInput,
    public_id: str,
    x_gsn_guest_token: str = Header(default="", alias="X-GSN-Guest-Token"),
    db: Session = Depends(get_db),
):
    enquiry = require_guest_enquiry(db, public_id=public_id, token=x_gsn_guest_token)
    removed = deactivate_public_guest_web_push_subscription(
        db,
        enquiry_id=int(enquiry.id),
        endpoint=payload.endpoint,
    )
    return _no_store({"ok": True, "removed": bool(removed)})


@router.post("/owner/enquiries/{public_id}/messages", status_code=201)
def create_owner_public_guest_message(
    payload: PublicGuestMessageInput,
    public_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    enquiry = (
        db.query(MarketplacePublicDiscoveryEnquiry)
        .filter(
            MarketplacePublicDiscoveryEnquiry.public_id == str(public_id or "").strip(),
            MarketplacePublicDiscoveryEnquiry.seller_user_id == int(current_user.id),
        )
        .first()
    )
    if enquiry is None:
        raise HTTPException(status_code=404, detail="Public enquiry not found.")
    if enquiry.conversation_request_id is not None:
        raise HTTPException(status_code=409, detail="This enquiry has moved into protected GSN chat.")
    existing = (
        db.query(MarketplacePublicDiscoveryGuestMessage)
        .filter(
            MarketplacePublicDiscoveryGuestMessage.enquiry_id == int(enquiry.id),
            MarketplacePublicDiscoveryGuestMessage.client_message_id == payload.client_message_id,
        )
        .first()
    )
    if existing:
        return _no_store(_guest_message_out(existing), status_code=200)
    message = MarketplacePublicDiscoveryGuestMessage(
        enquiry_id=int(enquiry.id),
        author_user_id=int(current_user.id),
        direction="merchant",
        client_message_id=payload.client_message_id,
        text=_clean_enquiry_text(payload.text),
    )
    if not message.text:
        raise HTTPException(status_code=422, detail="Message text is required.")
    db.add(message)
    enquiry.status = "replied"
    db.commit()
    db.refresh(message)
    try:
        dispatch_web_push_for_guest_enquiry(
            db,
            enquiry_id=int(enquiry.id),
            message_id=int(message.id),
        )
    except Exception:
        pass
    return _no_store(_guest_message_out(message), status_code=201)


@router.post("/guest/{public_id}/claim")
def claim_public_guest_enquiry(
    public_id: str,
    x_gsn_guest_token: str = Header(default="", alias="X-GSN-Guest-Token"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    enquiry = require_guest_enquiry(
        db,
        public_id=public_id,
        token=x_gsn_guest_token,
    )
    if enquiry.claimed_user_id is not None or enquiry.conversation_request_id is not None:
        raise HTTPException(status_code=409, detail="This enquiry has already been claimed.")
    if not user_contact_matches_guest_enquiry(current_user, enquiry):
        raise HTTPException(
            status_code=403,
            detail="Sign in with an account whose verified phone matches the enquiry contact before claiming it.",
        )
    seller_id = int(enquiry.seller_user_id or 0)
    seller = db.get(User, seller_id)
    if seller is None or seller_id == int(current_user.id):
        raise HTTPException(status_code=409, detail="This merchant conversation is no longer available.")

    messages = (
        db.query(MarketplacePublicDiscoveryGuestMessage)
        .filter(MarketplacePublicDiscoveryGuestMessage.enquiry_id == int(enquiry.id))
        .order_by(
            MarketplacePublicDiscoveryGuestMessage.created_at.asc(),
            MarketplacePublicDiscoveryGuestMessage.id.asc(),
        )
        .all()
    )
    product = db.get(MarketplaceProduct, int(enquiry.product_id or 0))
    conversation = MarketplaceRequest(
        clan_id=getattr(product, "clan_id", None),
        user_id=int(current_user.id),
        client_request_id=f"public-enquiry:{enquiry.public_id}",
        conversation_kind="general_chat",
        direct_recipient_user_id=seller_id,
        direct_status=("accepted" if any(item.direction == "merchant" for item in messages) else "pending"),
        title=f"Enquiry: {enquiry.offer_name_snapshot}",
        description=(
            f"Public enquiry for {enquiry.offer_name_snapshot}. "
            f"Quantity: {enquiry.quantity}. Area: {enquiry.buyer_area}."
        ),
        category="public_discovery",
        urgency="low",
        status="open",
        created_at=utcnow(),
    )
    db.add(conversation)
    db.flush()
    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(conversation.id),
            actor_user_id=int(current_user.id),
            event_type="public_guest_enquiry_claimed",
            detail="Public guest enquiry claimed into protected GSN chat.",
        )
    )
    for message in messages:
        author_id = int(current_user.id) if message.direction == "guest" else seller_id
        recipient_id = seller_id if message.direction == "guest" else int(current_user.id)
        db.add(
            MarketplaceRequestResponse(
                marketplace_request_id=int(conversation.id),
                author_user_id=author_id,
                recipient_user_id=recipient_id,
                client_response_id=f"guest-continuity:{enquiry.public_id}:{int(message.id)}",
                text=message.text,
                delivered_at=utcnow(),
            )
        )
    enquiry.claimed_user_id = int(current_user.id)
    enquiry.claimed_at = utcnow()
    enquiry.conversation_request_id = int(conversation.id)
    enquiry.guest_token_revoked_at = utcnow()
    enquiry.status = "replied" if any(item.direction == "merchant" for item in messages) else "opened"
    revoke_public_guest_web_push_subscriptions(db, enquiry_id=int(enquiry.id))
    db.commit()
    return _no_store(
        {
            "status": "claimed",
            "enquiry_id": enquiry.public_id,
            "conversation_request_id": int(conversation.id),
            "conversation_path": f"/app/chat?chat_id={int(conversation.id)}",
        }
    )
