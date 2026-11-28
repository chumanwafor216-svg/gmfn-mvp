from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Iterable, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.models import (
    Clan,
    ClanMembership,
    MarketplaceProduct,
    MarketplaceRequest,
    MarketplaceRequestActivity,
    MarketplaceShop,
    OpportunityRelayRun,
    User,
)

REASON_SAME_COMMUNITY = "SAME_COMMUNITY"
REASON_LIVE_DEMAND = "LIVE_DEMAND"
REASON_ACTIVE_SUPPLY = "ACTIVE_SUPPLY"
REASON_CATEGORY_MATCH = "CATEGORY_MATCH"
REASON_AREA_COMPATIBLE = "AREA_COMPATIBLE"
REASON_RELAY_BOUNDARY_CROSSED = "RELAY_BOUNDARY_CROSSED"
REASON_LISTED_OFFERING = "LISTED_OFFERING"
REASON_AVAILABILITY_UNCONFIRMED = "AVAILABILITY_UNCONFIRMED"
REASON_PRODUCT_TITLE_MATCH = "PRODUCT_TITLE_MATCH"
REASON_PRODUCT_DESCRIPTION_MATCH = "PRODUCT_DESCRIPTION_MATCH"
REASON_SHOP_CONTEXT_MATCH = "SHOP_CONTEXT_MATCH"
REASON_RELEVANCE_RELIABLE = "RELEVANCE_RELIABLE"
REASON_PERSISTED_PURCHASE_INTENTION = "PERSISTED_PURCHASE_INTENTION"

PRODUCT_VISIBILITY_COMMUNITY = "community_visible"
PRODUCT_VISIBLE_MODES = {PRODUCT_VISIBILITY_COMMUNITY, "community", "public"}
OPEN_DEMAND_STATUS = "open"
PROTECTED_TARGET_MARKER = "[GSN_VISIBILITY_SCOPE:protected_target]"

_TOKEN_PATTERN = re.compile(r"[a-z0-9]+")
_HANDLE_PATTERN = re.compile(r"@([A-Za-z0-9._-]{3,})")
_STOP_WORDS = {
    "a",
    "an",
    "and",
    "are",
    "best",
    "brand",
    "community",
    "delivery",
    "for",
    "fresh",
    "from",
    "general",
    "good",
    "in",
    "is",
    "item",
    "market",
    "marketplace",
    "near",
    "new",
    "of",
    "offer",
    "on",
    "or",
    "product",
    "products",
    "shop",
    "the",
    "to",
    "trusted",
    "with",
}
_GENERIC_CATEGORY_TOKENS = {
    "ask",
    "help",
    "home",
    "misc",
    "miscellaneous",
    "need",
    "other",
    "request",
    "service",
    "services",
    "support",
}


@dataclass(frozen=True)
class DemandSupplyMatch:
    demand_id: int
    product_id: int
    shop_id: int
    clan_id: int
    demand_category: str | None
    demand_area: str | None
    product_title: str
    shop_name: str
    listed_price: str | None
    currency: str | None
    reason_codes: tuple[str, ...]
    ranking_score: int = 0
    semantic_score: int = 0
    created_at: datetime | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "demand_id": self.demand_id,
            "product_id": self.product_id,
            "shop_id": self.shop_id,
            "clan_id": self.clan_id,
            "demand_category": self.demand_category,
            "demand_area": self.demand_area,
            "product_title": self.product_title,
            "shop_name": self.shop_name,
            "listed_price": self.listed_price,
            "currency": self.currency,
            "reason_codes": list(self.reason_codes),
        }


@dataclass(frozen=True)
class DemandSupplyRelevance:
    semantic_score: int
    title_overlap: frozenset[str]
    description_overlap: frozenset[str]
    description_title_overlap: frozenset[str]
    shop_overlap: frozenset[str]

    @property
    def has_match(self) -> bool:
        return bool(self.title_overlap or self.description_overlap or self.shop_overlap)

    @property
    def reliable(self) -> bool:
        return bool(
            self.title_overlap
            or self.description_title_overlap
            or len(self.description_overlap) >= 2
        )


def find_supply_for_demand(
    db: Session,
    *,
    demand_id: int,
    current_user_id: int,
    limit: int = 25,
) -> list[dict[str, Any]]:
    demand = db.get(MarketplaceRequest, int(demand_id))
    if not demand or not _is_visible_live_demand(
        db, demand, current_user_id=int(current_user_id)
    ):
        return []

    supply_clan_ids = [int(demand.clan_id)]
    for target_clan_id in _relay_authorized_target_clan_ids_for_demand(
        db,
        demand=demand,
        current_user_id=int(current_user_id),
    ):
        if target_clan_id not in supply_clan_ids:
            supply_clan_ids.append(int(target_clan_id))

    matches: list[DemandSupplyMatch] = []
    for supply_clan_id in supply_clan_ids:
        relay_authorized = int(supply_clan_id) != int(demand.clan_id)
        for product, shop in _active_visible_supply_rows(
            db,
            clan_id=int(supply_clan_id),
        ):
            match = _build_match_for_supply_clan(
                demand=demand,
                product=product,
                shop=shop,
                supply_clan_id=int(supply_clan_id),
                relay_authorized=relay_authorized,
            )
            if match:
                matches.append(match)
    matches.sort(key=_demand_supply_match_sort_key)
    bounded_limit = max(int(limit), 0)
    return [match.to_dict() for match in matches[:bounded_limit]]


def find_demands_for_supply(
    db: Session,
    *,
    product_id: int,
    current_user_id: int,
    limit: int = 25,
) -> list[dict[str, Any]]:
    row = (
        db.query(MarketplaceProduct, MarketplaceShop)
        .join(MarketplaceShop, MarketplaceShop.id == MarketplaceProduct.shop_id)
        .filter(MarketplaceProduct.id == int(product_id))
        .first()
    )
    if not row:
        return []
    product, shop = row
    if not _is_active_visible_supply(product=product, shop=shop):
        return []
    if not _has_active_clan_membership(
        db,
        current_user_id=int(current_user_id),
        clan_id=int(product.clan_id),
    ):
        return []

    matches: list[DemandSupplyMatch] = []
    demands = (
        db.query(MarketplaceRequest)
        .filter(MarketplaceRequest.clan_id == int(product.clan_id))
        .filter(MarketplaceRequest.status == OPEN_DEMAND_STATUS)
        .order_by(MarketplaceRequest.created_at.desc(), MarketplaceRequest.id.desc())
        .all()
    )
    seen_demand_ids: set[int] = set()
    for demand in demands:
        if not _is_visible_live_demand(
            db,
            demand,
            current_user_id=int(current_user_id),
        ):
            continue
        match = _build_match(demand=demand, product=product, shop=shop)
        if match:
            matches.append(match)
            seen_demand_ids.add(int(demand.id))
        if len(matches) >= limit:
            return [match.to_dict() for match in matches]

    for demand in _relay_authorized_source_demands_for_target_clan(
        db,
        target_clan_id=int(product.clan_id),
    ):
        if int(demand.id) in seen_demand_ids:
            continue
        match = _build_match_for_supply_clan(
            demand=demand,
            product=product,
            shop=shop,
            supply_clan_id=int(product.clan_id),
            relay_authorized=True,
        )
        if match:
            matches.append(match)
            seen_demand_ids.add(int(demand.id))
        if len(matches) >= limit:
            break
    return [match.to_dict() for match in matches]


def resolve_demand_supply_trade_handoff(
    db: Session,
    *,
    demand_id: int,
    product_id: int,
    shop_id: int,
    current_user_id: int,
    allow_matched_seller: bool = False,
) -> dict[str, Any] | None:
    demand = db.get(MarketplaceRequest, int(demand_id))
    visibility_user_id = int(current_user_id)
    if demand and allow_matched_seller:
        visibility_user_id = int(getattr(demand, "user_id", 0) or 0)
    if not demand or not _is_visible_live_demand(
        db, demand, current_user_id=visibility_user_id
    ):
        return None

    row = (
        db.query(MarketplaceProduct, MarketplaceShop)
        .join(MarketplaceShop, MarketplaceShop.id == MarketplaceProduct.shop_id)
        .filter(MarketplaceProduct.id == int(product_id))
        .filter(MarketplaceShop.id == int(shop_id))
        .first()
    )
    if not row:
        return None

    product, shop = row
    match, has_persisted_purchase_intention = _persisted_purchase_intention_match(
        db,
        demand=demand,
        product=product,
        shop=shop,
    )
    if (
        not match
        and not has_persisted_purchase_intention
        and _is_active_visible_supply(product=product, shop=shop)
    ):
        relay_authorized = int(product.clan_id or 0) in _relay_authorized_target_clan_ids_for_demand(
            db,
            demand=demand,
            current_user_id=visibility_user_id,
        )
        match = _build_match_for_supply_clan(
            demand=demand,
            product=product,
            shop=shop,
            supply_clan_id=int(product.clan_id or 0),
            relay_authorized=relay_authorized,
        )
    if not match:
        return None

    handoff = {
        **match.to_dict(),
        "demand_title": _clean_text(getattr(demand, "title", None)) or "DemandBox request",
        "requester_user_id": int(getattr(demand, "user_id", 0) or 0),
        "seller_user_id": int(getattr(product, "seller_user_id", 0) or 0)
        or int(getattr(shop, "owner_user_id", 0) or 0),
    }
    if allow_matched_seller and int(current_user_id) not in {
        int(handoff["requester_user_id"]),
        int(handoff["seller_user_id"]),
    }:
        return None
    return handoff


def _persisted_purchase_intention_match(
    db: Session,
    *,
    demand: MarketplaceRequest,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
) -> tuple[DemandSupplyMatch | None, bool]:
    activity = (
        db.query(MarketplaceRequestActivity)
        .filter(
            MarketplaceRequestActivity.marketplace_request_id == int(demand.id),
            MarketplaceRequestActivity.actor_user_id == int(demand.user_id),
            MarketplaceRequestActivity.event_type == "purchase_intention_created",
        )
        .order_by(
            MarketplaceRequestActivity.created_at.desc(),
            MarketplaceRequestActivity.id.desc(),
        )
        .first()
    )
    if not activity:
        return None, False
    detail = _clean_text(getattr(activity, "detail", None))
    prefix = "purchase_intention:v1:"
    if not detail.startswith(prefix):
        return None, False
    if (
        not bool(getattr(product, "is_active", False))
        or not bool(getattr(shop, "is_active", False))
        or int(getattr(product, "shop_id", 0) or 0) != int(getattr(shop, "id", 0) or 0)
        or int(getattr(product, "clan_id", 0) or 0) != int(getattr(shop, "clan_id", 0) or 0)
        or int(getattr(demand, "clan_id", 0) or 0) != int(getattr(product, "clan_id", 0) or 0)
        or int(getattr(product, "seller_user_id", 0) or 0)
        != int(getattr(shop, "owner_user_id", 0) or 0)
    ):
        return None, True

    try:
        payload = json.loads(detail[len(prefix):])
        selected_product_id = int(payload.get("product_id") or 0)
        selected_shop_id = int(payload.get("shop_id") or 0)
    except (TypeError, ValueError, json.JSONDecodeError):
        return None, True
    origin_source = _clean_text(payload.get("origin_source")).lower()
    if (
        selected_product_id != int(product.id)
        or selected_shop_id != int(shop.id)
        or not re.fullmatch(r"[a-z][a-z0-9_]{1,31}", origin_source)
        or _clean_text(payload.get("status")).lower() != "purchase_requested"
    ):
        return None, True

    reason_codes = (
        REASON_SAME_COMMUNITY,
        REASON_LIVE_DEMAND,
        REASON_ACTIVE_SUPPLY,
        REASON_LISTED_OFFERING,
        REASON_AVAILABILITY_UNCONFIRMED,
        REASON_PERSISTED_PURCHASE_INTENTION,
        f"{origin_source.upper()}_ORIGIN",
    )
    return (
        DemandSupplyMatch(
            demand_id=int(demand.id),
            product_id=int(product.id),
            shop_id=int(shop.id),
            clan_id=int(product.clan_id),
            demand_category=_clean_text(getattr(demand, "category", None)) or None,
            demand_area=_clean_text(getattr(demand, "area", None)) or None,
            product_title=_clean_text(getattr(product, "name", None)) or "Marketplace item",
            shop_name=_clean_text(getattr(shop, "name", None)) or "Marketplace shop",
            listed_price=(
                str(getattr(product, "price", None))
                if getattr(product, "price", None) is not None
                else None
            ),
            currency=_clean_text(getattr(product, "currency", None)) or None,
            reason_codes=reason_codes,
            created_at=getattr(product, "created_at", None),
        ),
        True,
    )

def find_relay_supply_target_candidates(
    db: Session,
    *,
    demand: MarketplaceRequest,
    target_clan_ids: Iterable[int],
    limit_per_clan: int = 1,
) -> dict[int, int]:
    results: dict[int, int] = {}
    for target_clan_id in sorted({int(value) for value in target_clan_ids if int(value) > 0}):
        if int(target_clan_id) == int(getattr(demand, "clan_id", 0) or 0):
            continue
        count = 0
        for product, shop in _active_visible_supply_rows(db, clan_id=int(target_clan_id)):
            if _build_match_for_supply_clan(
                demand=demand,
                product=product,
                shop=shop,
                supply_clan_id=int(target_clan_id),
                relay_authorized=True,
            ):
                count += 1
                if count >= int(limit_per_clan):
                    break
        if count > 0:
            results[int(target_clan_id)] = count
    return results


def demand_supply_coverage_summary(
    db: Session,
    *,
    current_user_id: int,
    clan_id: int | None = None,
) -> dict[str, Any]:
    query = db.query(MarketplaceRequest).filter(
        MarketplaceRequest.status == OPEN_DEMAND_STATUS
    )
    if clan_id is not None:
        query = query.filter(MarketplaceRequest.clan_id == int(clan_id))

    visible_live_demand_ids: list[int] = []
    matched_demand_ids: list[int] = []
    match_count = 0
    for demand in query.order_by(MarketplaceRequest.id.asc()).all():
        if not _is_visible_live_demand(
            db,
            demand,
            current_user_id=int(current_user_id),
        ):
            continue
        visible_live_demand_ids.append(int(demand.id))
        matches = find_supply_for_demand(
            db,
            demand_id=int(demand.id),
            current_user_id=int(current_user_id),
            limit=1,
        )
        if matches:
            matched_demand_ids.append(int(demand.id))
            match_count += len(matches)

    return {
        "visible_live_demands": len(visible_live_demand_ids),
        "demands_with_plausible_supply": len(matched_demand_ids),
        "demands_without_plausible_supply": (
            len(visible_live_demand_ids) - len(matched_demand_ids)
        ),
        "sample_matched_demand_ids": matched_demand_ids[:25],
        "sample_unmatched_demand_ids": [
            demand_id
            for demand_id in visible_live_demand_ids
            if demand_id not in set(matched_demand_ids)
        ][:25],
        "sample_match_count": match_count,
        "instrumentation_scope": "same_community_visible_live_demands",
    }


def _active_visible_supply_rows(
    db: Session,
    *,
    clan_id: int,
) -> Iterable[tuple[MarketplaceProduct, MarketplaceShop]]:
    return (
        db.query(MarketplaceProduct, MarketplaceShop)
        .join(MarketplaceShop, MarketplaceShop.id == MarketplaceProduct.shop_id)
        .filter(MarketplaceProduct.clan_id == int(clan_id))
        .filter(MarketplaceProduct.is_active.is_(True))
        .filter(MarketplaceShop.is_active.is_(True))
        .filter(
            or_(
                MarketplaceProduct.visibility_mode.is_(None),
                MarketplaceProduct.visibility_mode.in_(PRODUCT_VISIBLE_MODES),
            )
        )
        .order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
        .all()
    )


def _build_match(
    *,
    demand: MarketplaceRequest,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
) -> DemandSupplyMatch | None:
    return _build_match_for_supply_clan(
        demand=demand,
        product=product,
        shop=shop,
        supply_clan_id=int(demand.clan_id or 0),
        relay_authorized=False,
    )


def _build_match_for_supply_clan(
    *,
    demand: MarketplaceRequest,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
    supply_clan_id: int,
    relay_authorized: bool = False,
) -> DemandSupplyMatch | None:
    if int(product.clan_id or 0) != int(supply_clan_id or 0):
        return None
    if not relay_authorized and int(demand.clan_id or 0) != int(product.clan_id or 0):
        return None
    relevance = _assess_relevance(demand=demand, product=product, shop=shop)
    if not relevance.has_match or not relevance.reliable:
        return None

    reason_codes = [
        REASON_LIVE_DEMAND,
        REASON_ACTIVE_SUPPLY,
        REASON_CATEGORY_MATCH,
        REASON_LISTED_OFFERING,
        REASON_AVAILABILITY_UNCONFIRMED,
    ]
    if relay_authorized:
        reason_codes.append(REASON_RELAY_BOUNDARY_CROSSED)
    else:
        reason_codes.insert(0, REASON_SAME_COMMUNITY)
    if _area_compatible(demand=demand, product=product, shop=shop):
        reason_codes.append(REASON_AREA_COMPATIBLE)
    if relevance.title_overlap:
        reason_codes.append(REASON_PRODUCT_TITLE_MATCH)
    if relevance.description_overlap:
        reason_codes.append(REASON_PRODUCT_DESCRIPTION_MATCH)
    if relevance.shop_overlap:
        reason_codes.append(REASON_SHOP_CONTEXT_MATCH)
    reason_codes.append(REASON_RELEVANCE_RELIABLE)

    area_score = 15 if REASON_AREA_COMPATIBLE in reason_codes else 0
    community_score = 4 if relay_authorized else 10
    recency_score = _product_recency_score(product)

    return DemandSupplyMatch(
        demand_id=int(demand.id),
        product_id=int(product.id),
        shop_id=int(shop.id),
        clan_id=int(supply_clan_id),
        demand_category=_clean_text(getattr(demand, "category", None)) or None,
        demand_area=_clean_text(getattr(demand, "area", None)) or None,
        product_title=_clean_text(getattr(product, "name", None)) or "Marketplace item",
        shop_name=_clean_text(getattr(shop, "name", None)) or "Marketplace shop",
        listed_price=(
            str(getattr(product, "price", None))
            if getattr(product, "price", None) is not None
            else None
        ),
        currency=_clean_text(getattr(product, "currency", None)) or None,
        reason_codes=tuple(reason_codes),
        ranking_score=(
            int(relevance.semantic_score)
            + int(area_score)
            + int(community_score)
            + int(recency_score)
        ),
        semantic_score=int(relevance.semantic_score),
        created_at=getattr(product, "created_at", None),
    )


def _is_visible_live_demand(
    db: Session,
    demand: MarketplaceRequest,
    *,
    current_user_id: int,
    now: Optional[datetime] = None,
) -> bool:
    clan_id = getattr(demand, "clan_id", None)
    if not clan_id:
        return False
    if not _has_active_clan_membership(
        db,
        current_user_id=int(current_user_id),
        clan_id=int(clan_id),
    ):
        return False
    if str(getattr(demand, "status", "") or "").lower() != OPEN_DEMAND_STATUS:
        return False
    expires_at = getattr(demand, "expires_at", None)
    current_time = _as_aware_utc(now) if now is not None else _now_utc()
    if expires_at is not None and _as_aware_utc(expires_at) <= current_time:
        return False
    if PROTECTED_TARGET_MARKER in str(getattr(demand, "description", "") or ""):
        return (
            int(getattr(demand, "user_id", 0) or 0) == int(current_user_id)
            or int(current_user_id) in _mentioned_member_ids(db, demand)
        )
    return True


def _relay_authorized_target_clan_ids_for_demand(
    db: Session,
    *,
    demand: MarketplaceRequest,
    current_user_id: int,
) -> list[int]:
    if int(getattr(demand, "user_id", 0) or 0) != int(current_user_id):
        return []
    rows = (
        db.query(OpportunityRelayRun)
        .filter(
            OpportunityRelayRun.source_type == "marketplace_request",
            OpportunityRelayRun.source_id == int(demand.id),
            OpportunityRelayRun.origin_clan_id == int(getattr(demand, "clan_id", 0) or 0),
            OpportunityRelayRun.status == "boundary_crossed",
            OpportunityRelayRun.boundary_crossed_at.isnot(None),
        )
        .distinct()
        .all()
    )
    return [
        int(run.target_clan_id)
        for run in rows
        if _relay_authorization_is_current(db, run=run, demand=demand)
    ]


def _relay_authorized_source_demands_for_target_clan(
    db: Session,
    *,
    target_clan_id: int,
) -> list[MarketplaceRequest]:
    rows = (
        db.query(MarketplaceRequest, OpportunityRelayRun)
        .join(
            OpportunityRelayRun,
            (OpportunityRelayRun.source_type == "marketplace_request")
            & (OpportunityRelayRun.source_id == MarketplaceRequest.id),
        )
        .filter(
            OpportunityRelayRun.target_clan_id == int(target_clan_id),
            OpportunityRelayRun.status == "boundary_crossed",
            OpportunityRelayRun.boundary_crossed_at.isnot(None),
            MarketplaceRequest.status == OPEN_DEMAND_STATUS,
            (MarketplaceRequest.expires_at.is_(None)) | (MarketplaceRequest.expires_at > _now_utc()),
            or_(
                MarketplaceRequest.description.is_(None),
                ~MarketplaceRequest.description.contains(PROTECTED_TARGET_MARKER),
            ),
        )
        .order_by(MarketplaceRequest.created_at.desc(), MarketplaceRequest.id.desc())
        .all()
    )
    return [
        demand
        for demand, run in rows
        if _relay_authorization_is_current(db, run=run, demand=demand)
    ]


def _relay_authorization_is_current(
    db: Session, *, run: OpportunityRelayRun, demand: MarketplaceRequest
) -> bool:
    requester = int(getattr(demand, "user_id", 0) or 0)
    origin = int(getattr(run, "origin_clan_id", 0) or 0)
    target = int(getattr(run, "target_clan_id", 0) or 0)
    bridge = int(getattr(run, "boundary_crossed_by_user_id", 0) or 0)
    if not requester or not bridge or origin != int(demand.clan_id or 0):
        return False
    if not target or target == origin:
        return False
    from app.services.marketplace_relay_governance_service import (
        current_relay_governance_authorizes,
    )

    if not current_relay_governance_authorizes(
        db,
        demand=demand,
        origin_clan_id=origin,
        target_clan_id=target,
    ):
        return False
    return _relay_memberships_are_current(db, requester, bridge, origin, target)


def _relay_memberships_are_current(
    db: Session, requester: int, bridge: int, origin: int, target: int
) -> bool:
    active_clans = db.query(Clan.id).filter(
        Clan.id.in_([origin, target]), Clan.status == "active"
    ).count()
    if active_clans != 2:
        return False
    return all(
        _has_active_clan_membership(db, current_user_id=user, clan_id=clan)
        for user, clan in ((requester, origin), (bridge, origin), (bridge, target))
    )


def _mentioned_member_ids(db: Session, demand: MarketplaceRequest) -> set[int]:
    handle_keys = {_handle_key(handle) for handle in _mentioned_handles(demand)}
    handle_keys.discard("")
    clan_id = getattr(demand, "clan_id", None)
    if not handle_keys or not clan_id:
        return set()

    rows = (
        db.query(User.id, User.gmfn_id)
        .join(ClanMembership, ClanMembership.user_id == User.id)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
            User.gmfn_id.isnot(None),
        )
        .all()
    )
    return {
        int(user_id)
        for user_id, gmfn_id in rows
        if _handle_key(str(gmfn_id)) in handle_keys
    }


def _mentioned_handles(demand: MarketplaceRequest) -> list[str]:
    found: list[str] = []
    seen: set[str] = set()
    request_text = " ".join(
        str(value or "")
        for value in (
            getattr(demand, "title", None),
            getattr(demand, "description", None),
        )
    )
    for match in _HANDLE_PATTERN.finditer(request_text):
        token = match.group(1).strip(".,;:!?)]}")
        key = _handle_key(token)
        if not key or key in seen:
            continue
        seen.add(key)
        found.append(f"@{token}")
        if len(found) >= 8:
            break
    return found


def _handle_key(value: str) -> str:
    return _clean_text(value).lstrip("@").lower()

def _is_active_visible_supply(
    *,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
) -> bool:
    visibility_mode = str(
        getattr(product, "visibility_mode", PRODUCT_VISIBILITY_COMMUNITY)
        or PRODUCT_VISIBILITY_COMMUNITY
    ).lower()
    return (
        bool(getattr(product, "is_active", False))
        and bool(getattr(shop, "is_active", False))
        and visibility_mode in PRODUCT_VISIBLE_MODES
    )


def _has_active_clan_membership(
    db: Session,
    *,
    current_user_id: int,
    clan_id: int,
) -> bool:
    return (
        db.query(ClanMembership.id)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.user_id == int(current_user_id),
            ClanMembership.left_at.is_(None),
        )
        .first()
        is not None
    )


def _assess_relevance(
    *,
    demand: MarketplaceRequest,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
) -> DemandSupplyRelevance:
    demand_tokens = _demand_compatibility_tokens(demand)
    area_tokens = _tokens(getattr(demand, "area", None))
    demand_title_tokens = (
        _tokens(getattr(demand, "title", None))
        - _GENERIC_CATEGORY_TOKENS
        - area_tokens
    )
    product_description_tokens = _tokens(
        getattr(product, "description", None),
        strip_marketplace_prefixes=True,
    )
    title_overlap = frozenset(
        demand_tokens & _tokens(getattr(product, "name", None), strip_marketplace_prefixes=True)
    )
    description_overlap = frozenset(
        demand_tokens & product_description_tokens
    )
    description_title_overlap = frozenset(
        demand_title_tokens & product_description_tokens
    )
    shop_overlap = frozenset(
        demand_tokens
        & _tokens(
            getattr(shop, "name", None),
            getattr(shop, "description", None),
            strip_marketplace_prefixes=True,
        )
    )

    semantic_score = 0
    if title_overlap:
        semantic_score += 35 + min(15, len(title_overlap) * 5)
    if description_overlap:
        semantic_score += 20 + min(9, len(description_overlap) * 3)
    if shop_overlap:
        semantic_score += 5

    return DemandSupplyRelevance(
        semantic_score=min(70, semantic_score),
        title_overlap=title_overlap,
        description_overlap=description_overlap,
        description_title_overlap=description_title_overlap,
        shop_overlap=shop_overlap,
    )


def _area_compatible(
    *,
    demand: MarketplaceRequest,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
) -> bool:
    area_tokens = _tokens(getattr(demand, "area", None))
    if not area_tokens:
        return False
    return bool(area_tokens & _supply_tokens(product=product, shop=shop))


def _demand_compatibility_tokens(demand: MarketplaceRequest) -> set[str]:
    area_tokens = _tokens(getattr(demand, "area", None))
    request_tokens = _tokens(
        getattr(demand, "title", None),
        getattr(demand, "description", None),
    )
    specific_request_tokens = (
        request_tokens - _GENERIC_CATEGORY_TOKENS - area_tokens
    )
    if specific_request_tokens:
        return specific_request_tokens

    category_tokens = _tokens(getattr(demand, "category", None))
    return category_tokens - _GENERIC_CATEGORY_TOKENS


def _supply_tokens(
    *,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
) -> set[str]:
    return _tokens(
        getattr(product, "name", None),
        getattr(product, "description", None),
        getattr(shop, "name", None),
        getattr(shop, "description", None),
        strip_marketplace_prefixes=True,
    )


def _product_recency_score(product: MarketplaceProduct) -> int:
    created_at = getattr(product, "created_at", None)
    if created_at is None:
        return 0
    age_days = max(0.0, (_now_utc() - _as_aware_utc(created_at)).total_seconds() / 86400)
    if age_days <= 30:
        return 5
    if age_days <= 90:
        return 3
    return 1


def _demand_supply_match_sort_key(match: DemandSupplyMatch) -> tuple[float, ...]:
    created_at = match.created_at
    created_timestamp = (
        _as_aware_utc(created_at).timestamp()
        if created_at is not None
        else 0.0
    )
    return (
        -float(match.ranking_score),
        -float(match.semantic_score),
        -created_timestamp,
        float(match.product_id),
    )


def _tokens(*values: object, strip_marketplace_prefixes: bool = False) -> set[str]:
    tokens: set[str] = set()
    for value in values:
        text = _marketplace_display_text(value) if strip_marketplace_prefixes else str(value or "")
        for token in _TOKEN_PATTERN.findall(text.lower()):
            if len(token) < 3 or token in _STOP_WORDS:
                continue
            tokens.update(_token_variants(token))
    return tokens


def _token_variants(token: str) -> set[str]:
    variants = {token}
    if token.endswith("ing") and len(token) > 5:
        variants.add(token[:-3])
    if token.endswith("ers") and len(token) > 6:
        variants.add(token[:-3])
    elif token.endswith("er") and len(token) > 5:
        variants.add(token[:-2])
    if token.endswith("ants") and len(token) > 7:
        variants.add(token[:-4])
    elif token.endswith("ant") and len(token) > 6:
        variants.add(token[:-3])
    if token.endswith("s") and len(token) > 4:
        variants.add(token[:-1])
    return {variant for variant in variants if len(variant) >= 3 and variant not in _STOP_WORDS}


def _marketplace_display_text(value: object) -> str:
    text = str(value or "")
    if not text:
        return ""
    text = re.sub(r"^\[BLOCK:\d+\]\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"^\[LABEL:.+?\]\s*", "", text, flags=re.IGNORECASE)
    return text.strip()


def _clean_text(value: Any) -> str:
    return " ".join(str(value or "").strip().split())


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _as_aware_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)
