from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any, Iterable, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.models import (
    Clan,
    ClanMembership,
    CommerceTaxonomyConceptVersion,
    CommerceTaxonomyRelationship,
    CommerceTaxonomyRelease,
    CommerceTaxonomyTerm,
    DemandAudioAttachment,
    MarketplaceProduct,
    MarketplaceProductCapability,
    MarketplaceRequest,
    MarketplaceRequestActivity,
    MarketplaceRequestResponse,
    MarketplaceMemberCapability,
    MarketplaceMemberRecurringNeed,
    MarketplaceShop,
    MarketplaceShopCapability,
    MarketplaceShopCapabilityAvailability,
    MarketplaceShopCapabilityCoverage,
    OpportunityRelayRun,
    ProtectedTradeEvent,
    ProtectedTradeRecord,
    User,
    UserSettings,
)
from app.db.notification_models import Notification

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
REASON_CAPABILITY_MATCH = "CAPABILITY_MATCH"
REASON_CAPABILITY_AVAILABLE = "CAPABILITY_AVAILABLE"
REASON_CAPABILITY_AREA_COMPATIBLE = "CAPABILITY_AREA_COMPATIBLE"
REASON_CAPABILITY_OWNER_DECLARED = "CAPABILITY_OWNER_DECLARED"
REASON_TAXONOMY_EXACT = "TAXONOMY_EXACT"
REASON_TAXONOMY_SUBSTITUTE = "TAXONOMY_SUBSTITUTE"
REASON_TAXONOMY_COMPLEMENT = "TAXONOMY_COMPLEMENT"

PRODUCT_VISIBILITY_COMMUNITY = "community_visible"
PRODUCT_VISIBLE_MODES = {PRODUCT_VISIBILITY_COMMUNITY, "community", "public"}
OPEN_DEMAND_STATUS = "open"
PROTECTED_TARGET_MARKER = "[GSN_VISIBILITY_SCOPE:protected_target]"
MUTUALLY_CONFIRMED_STATE = "MUTUALLY_CONFIRMED"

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
_GENERIC_PRODUCT_TOKENS = {
    "accessory",
    "accessories",
    "item",
    "items",
    "material",
    "materials",
    "panel",
    "panels",
    "product",
    "products",
    "tool",
    "tools",
}


def _meta_dict(*values: Any) -> dict[str, Any]:
    for value in values:
        if isinstance(value, dict):
            return value
        if isinstance(value, str) and value.strip():
            try:
                parsed = json.loads(value)
            except Exception:
                continue
            if isinstance(parsed, dict):
                return parsed
    return {}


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
    availability_status: str | None
    reason_codes: tuple[str, ...]
    ranking_score: int = 0
    semantic_score: int = 0
    created_at: datetime | None = None
    relationship_kind: str = "exact"
    image_url: str | None = None
    image_urls: tuple[str, ...] = ()
    availability_area: tuple[str, ...] = ()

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
            "availability_status": self.availability_status,
            "reason_codes": list(self.reason_codes),
            "relationship_kind": self.relationship_kind,
            "image_url": self.image_url,
            "image_urls": list(self.image_urls),
            "availability_area": list(self.availability_area),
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
                db=db,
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


def find_supply_for_surface_query(
    db: Session,
    *,
    query: str,
    clan_id: int,
    current_user_id: int,
    limit: int = 25,
    allowed_product_ids: Optional[Iterable[int]] = None,
    allow_vault_private: bool = False,
    area: str | None = None,
    relationship_kind: str | None = None,
) -> list[dict[str, Any]]:
    """Resolve a read-only surface query through the DemandBox matcher.

    This uses the same taxonomy, visibility, ranking, and relationship rules as
    a live DemandBox request without persisting a synthetic request or creating
    a commercial action.
    """
    if not _has_active_clan_membership(
        db,
        current_user_id=int(current_user_id),
        clan_id=int(clan_id),
    ):
        return []

    clean_query = _clean_text(query)
    if not clean_query:
        return []

    demand = SimpleNamespace(
        id=0,
        clan_id=int(clan_id),
        user_id=int(current_user_id),
        title=clean_query,
        description=clean_query,
        category=None,
        area=_clean_text(area) or None,
        status=OPEN_DEMAND_STATUS,
        expires_at=_now_utc().replace(microsecond=0),
    )
    allowed_ids = {
        int(product_id)
        for product_id in (allowed_product_ids or ())
        if int(product_id) > 0
    }
    if allow_vault_private and not allowed_ids:
        return []

    if allow_vault_private:
        rows = (
            db.query(MarketplaceProduct, MarketplaceShop)
            .join(MarketplaceShop, MarketplaceShop.id == MarketplaceProduct.shop_id)
            .filter(MarketplaceProduct.clan_id == int(clan_id))
            .filter(MarketplaceProduct.id.in_(sorted(allowed_ids)))
            .filter(MarketplaceProduct.is_active.is_(True))
            .filter(MarketplaceProduct.visibility_mode == "vault_private")
            .filter(MarketplaceShop.is_active.is_(True))
            .all()
        )
    else:
        rows = _active_visible_supply_rows(db, clan_id=int(clan_id))

    matches: list[DemandSupplyMatch] = []
    for product, shop in rows:
        if allowed_ids and int(product.id) not in allowed_ids:
            continue
        match = _build_match_for_supply_clan(
            db=db,
            demand=demand,
            product=product,
            shop=shop,
            supply_clan_id=int(clan_id),
            relay_authorized=False,
            confirmed_availability_only=True,
        )
        if match and relationship_kind and match.relationship_kind != relationship_kind:
            continue
        if (
            match
            and demand.area
            and REASON_AREA_COMPATIBLE not in match.reason_codes
        ):
            continue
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
        match = _build_match(db=db, demand=demand, product=product, shop=shop)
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
            db=db,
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


def find_capability_recipients_for_demand(
    db: Session,
    *,
    demand_id: int,
    current_user_id: int,
    limit: int = 25,
    now: Optional[datetime] = None,
) -> list[dict[str, Any]]:
    """Find same-community members who explicitly made a capability available.

    Capability descriptions and coverage are owner-declared signals. They are
    suitable for routing a possible opportunity, not for certifying a member,
    confirming stock, or making a recommendation.
    """

    demand = db.get(MarketplaceRequest, int(demand_id))
    if not demand or PROTECTED_TARGET_MARKER in str(getattr(demand, "description", "") or ""):
        return []
    if not _is_visible_live_demand(
        db,
        demand,
        current_user_id=int(current_user_id),
        now=now,
    ):
        return []

    current_time = _as_aware_utc(now) if now is not None else _now_utc()
    demand_tokens = _demand_compatibility_tokens(demand)
    if not demand_tokens:
        return []
    area_tokens = _tokens(getattr(demand, "area", None))

    capability_rows = (
        db.query(MarketplaceShopCapability, MarketplaceShop)
        .join(MarketplaceShop, MarketplaceShop.id == MarketplaceShopCapability.shop_id)
        .filter(
            MarketplaceShopCapability.is_active.is_(True),
            MarketplaceShopCapability.mapping_status != "rejected",
            MarketplaceShop.is_active.is_(True),
            MarketplaceShop.clan_id == int(demand.clan_id),
        )
        .all()
    )
    capability_ids = [int(capability.id) for capability, _ in capability_rows]
    availability_by_capability = {
        int(row.capability_id): row
        for row in db.query(MarketplaceShopCapabilityAvailability)
        .filter(MarketplaceShopCapabilityAvailability.capability_id.in_(capability_ids))
        .all()
    }
    coverage_by_capability: dict[int, list[MarketplaceShopCapabilityCoverage]] = {}
    for row in (
        db.query(MarketplaceShopCapabilityCoverage)
        .filter(MarketplaceShopCapabilityCoverage.capability_id.in_(capability_ids))
        .all()
    ):
        coverage_by_capability.setdefault(int(row.capability_id), []).append(row)

    member_capability_rows = (
        db.query(MarketplaceMemberCapability)
        .filter(
            MarketplaceMemberCapability.clan_id == int(demand.clan_id),
            MarketplaceMemberCapability.is_active.is_(True),
            MarketplaceMemberCapability.lifecycle_status == "active",
            MarketplaceMemberCapability.mapping_status != "rejected",
        )
        .all()
    )
    member_user_ids = {int(row.user_id) for row in member_capability_rows}

    owner_ids = {
        int(getattr(shop, "owner_user_id", 0) or 0)
        for _, shop in capability_rows
        if int(getattr(shop, "owner_user_id", 0) or 0) > 0
    }
    all_candidate_user_ids = owner_ids | member_user_ids
    active_member_ids = {
        int(row.user_id)
        for row in db.query(ClanMembership.user_id)
        .filter(
            ClanMembership.clan_id == int(demand.clan_id),
            ClanMembership.left_at.is_(None),
            ClanMembership.user_id.in_(all_candidate_user_ids),
        )
        .distinct()
        .all()
    }
    quiet_user_ids = {
        int(row.user_id)
        for row in db.query(UserSettings.user_id)
        .filter(
            UserSettings.user_id.in_(all_candidate_user_ids),
            UserSettings.quiet_notifications.is_(True),
        )
        .all()
    }
    opted_in_user_ids = {
        int(row.user_id)
        for row in db.query(UserSettings.user_id)
        .filter(
            UserSettings.user_id.in_(all_candidate_user_ids),
            UserSettings.demand_opportunity_alerts_enabled.is_(True),
        )
        .all()
    }

    matches_by_user: dict[int, dict[str, Any]] = {}
    for capability, shop in capability_rows:
        owner_user_id = int(getattr(shop, "owner_user_id", 0) or 0)
        if (
            owner_user_id <= 0
            or owner_user_id == int(getattr(demand, "user_id", 0) or 0)
            or owner_user_id not in active_member_ids
            or owner_user_id in quiet_user_ids
            or owner_user_id not in opted_in_user_ids
        ):
            continue

        availability = availability_by_capability.get(int(capability.id))
        availability_status = str(
            getattr(availability, "availability_status", "unspecified") or "unspecified"
        ).lower()
        if availability_status not in {"available", "on_request"}:
            continue
        available_from = getattr(availability, "available_from", None)
        available_until = getattr(availability, "available_until", None)
        if (
            available_from is not None
            and _as_aware_utc(available_from) > current_time
        ) or (
            available_until is not None
            and _as_aware_utc(available_until) < current_time
        ):
            continue

        capability_tokens = _tokens(
            getattr(capability, "owner_description", None),
            getattr(capability, "role_code", None),
        )
        overlap = demand_tokens & capability_tokens
        if not overlap:
            continue

        area_compatible = not area_tokens
        area_score = 0
        for coverage in coverage_by_capability.get(int(capability.id), []):
            scope_type = str(getattr(coverage, "scope_type", "") or "").lower()
            if scope_type == "remote":
                area_compatible = True
                area_score = max(area_score, 5)
                continue
            coverage_tokens = _tokens(
                getattr(coverage, "locality_name", None),
                getattr(coverage, "region_name", None),
                getattr(coverage, "country_code", None),
            )
            coverage_overlap = area_tokens & coverage_tokens
            if coverage_overlap:
                area_compatible = True
                area_score = max(area_score, 20 if scope_type == "locality" else 10)
        if not area_compatible:
            continue

        reason_codes = [
            REASON_SAME_COMMUNITY,
            REASON_LIVE_DEMAND,
            REASON_CAPABILITY_MATCH,
            REASON_CAPABILITY_AVAILABLE,
            REASON_CAPABILITY_OWNER_DECLARED,
        ]
        if area_tokens:
            reason_codes.append(REASON_CAPABILITY_AREA_COMPATIBLE)
        ranking_score = len(overlap) * 20 + area_score + (
            5 if availability_status == "available" else 0
        )
        candidate = {
            "demand_id": int(demand.id),
            "user_id": owner_user_id,
            "capability_id": int(capability.id),
            "shop_id": int(shop.id),
            "clan_id": int(demand.clan_id),
            "availability_status": availability_status,
            "reason_codes": reason_codes,
            "ranking_score": ranking_score,
            "matched_terms": sorted(overlap),
        }
        prior = matches_by_user.get(owner_user_id)
        if prior is None or int(candidate["ranking_score"]) > int(prior["ranking_score"]):
            matches_by_user[owner_user_id] = candidate

    shop_capability_keys = {
        (
            int(getattr(shop, "owner_user_id", 0) or 0),
            str(getattr(capability, "role_code", "other") or "other"),
            str(getattr(capability, "normalized_description", "") or ""),
        )
        for capability, shop in capability_rows
    }
    for capability in member_capability_rows:
        owner_user_id = int(getattr(capability, "user_id", 0) or 0)
        if (
            owner_user_id <= 0
            or owner_user_id == int(getattr(demand, "user_id", 0) or 0)
            or owner_user_id not in active_member_ids
            or owner_user_id in quiet_user_ids
            or owner_user_id not in opted_in_user_ids
        ):
            continue

        capability_key = (
            owner_user_id,
            str(getattr(capability, "role_code", "other") or "other"),
            str(getattr(capability, "normalized_description", "") or ""),
        )
        if capability_key in shop_capability_keys:
            continue

        availability_status = str(
            getattr(capability, "availability_status", "unspecified") or "unspecified"
        ).lower()
        if availability_status not in {"available", "on_request"}:
            continue
        available_from = getattr(capability, "available_from", None)
        available_until = getattr(capability, "available_until", None)
        if (
            available_from is not None and _as_aware_utc(available_from) > current_time
        ) or (
            available_until is not None and _as_aware_utc(available_until) < current_time
        ):
            continue

        capability_tokens = _tokens(
            getattr(capability, "owner_description", None),
            getattr(capability, "role_code", None),
        )
        overlap = demand_tokens & capability_tokens
        if not overlap:
            continue

        coverage_tokens = _tokens(
            getattr(capability, "locality_name", None),
            getattr(capability, "region_name", None),
            getattr(capability, "country_code", None),
        )
        scope_type = str(getattr(capability, "coverage_scope_type", "remote") or "remote").lower()
        area_compatible = not area_tokens or scope_type == "remote" or bool(area_tokens & coverage_tokens)
        if not area_compatible:
            continue
        area_score = 20 if area_tokens and scope_type == "locality" and area_tokens & coverage_tokens else 10 if area_tokens and coverage_tokens else 5 if scope_type == "remote" else 0
        reason_codes = [
            REASON_SAME_COMMUNITY,
            REASON_LIVE_DEMAND,
            REASON_CAPABILITY_MATCH,
            REASON_CAPABILITY_AVAILABLE,
            REASON_CAPABILITY_OWNER_DECLARED,
        ]
        if area_tokens:
            reason_codes.append(REASON_CAPABILITY_AREA_COMPATIBLE)
        candidate = {
            "demand_id": int(demand.id),
            "user_id": owner_user_id,
            "capability_id": int(capability.id),
            "shop_id": None,
            "clan_id": int(demand.clan_id),
            "availability_status": availability_status,
            "reason_codes": reason_codes,
            "ranking_score": len(overlap) * 20 + area_score + (5 if availability_status == "available" else 0),
            "matched_terms": sorted(overlap),
            "source": "member_profile",
        }
        prior = matches_by_user.get(owner_user_id)
        if prior is None or int(candidate["ranking_score"]) > int(prior["ranking_score"]):
            matches_by_user[owner_user_id] = candidate

    ordered = sorted(
        matches_by_user.values(),
        key=lambda item: (-int(item["ranking_score"]), int(item["user_id"])),
    )
    return ordered[: max(int(limit), 0)]


def find_suppliers_for_recurring_need(
    db: Session,
    *,
    need_id: int,
    current_user_id: int,
    limit: int = 25,
) -> list[dict[str, Any]]:
    """Resolve explicit recurring supplier searches without creating DemandBox requests."""

    need = db.get(MarketplaceMemberRecurringNeed, int(need_id))
    if (
        need is None
        or int(getattr(need, "user_id", 0) or 0) != int(current_user_id)
        or not bool(getattr(need, "seeking_suppliers", False))
        or str(getattr(need, "status", "active") or "active") != "active"
        or not _has_active_clan_membership(
            db,
            current_user_id=int(current_user_id),
            clan_id=int(need.clan_id),
        )
    ):
        return []

    current_time = _now_utc()
    need_tokens = _tokens(
        getattr(need, "title", None),
        getattr(need, "description", None),
        getattr(need, "category", None),
    )
    if not need_tokens:
        return []
    area_tokens = _tokens(getattr(need, "area", None))

    shop_rows = (
        db.query(MarketplaceShopCapability, MarketplaceShop)
        .join(MarketplaceShop, MarketplaceShop.id == MarketplaceShopCapability.shop_id)
        .filter(
            MarketplaceShopCapability.is_active.is_(True),
            MarketplaceShopCapability.mapping_status != "rejected",
            MarketplaceShop.is_active.is_(True),
            MarketplaceShop.clan_id == int(need.clan_id),
        )
        .all()
    )
    shop_capability_ids = [int(capability.id) for capability, _ in shop_rows]
    shop_availability = {
        int(row.capability_id): row
        for row in db.query(MarketplaceShopCapabilityAvailability)
        .filter(MarketplaceShopCapabilityAvailability.capability_id.in_(shop_capability_ids))
        .all()
    }
    shop_coverage: dict[int, list[MarketplaceShopCapabilityCoverage]] = {}
    for row in (
        db.query(MarketplaceShopCapabilityCoverage)
        .filter(MarketplaceShopCapabilityCoverage.capability_id.in_(shop_capability_ids))
        .all()
    ):
        shop_coverage.setdefault(int(row.capability_id), []).append(row)

    member_rows = (
        db.query(MarketplaceMemberCapability)
        .filter(
            MarketplaceMemberCapability.clan_id == int(need.clan_id),
            MarketplaceMemberCapability.is_active.is_(True),
            MarketplaceMemberCapability.lifecycle_status == "active",
            MarketplaceMemberCapability.mapping_status != "rejected",
        )
        .all()
    )
    owner_ids = {
        int(getattr(shop, "owner_user_id", 0) or 0)
        for _, shop in shop_rows
        if int(getattr(shop, "owner_user_id", 0) or 0) > 0
    } | {
        int(getattr(capability, "user_id", 0) or 0)
        for capability in member_rows
        if int(getattr(capability, "user_id", 0) or 0) > 0
    }
    active_member_ids = {
        int(row.user_id)
        for row in db.query(ClanMembership.user_id)
        .filter(
            ClanMembership.clan_id == int(need.clan_id),
            ClanMembership.left_at.is_(None),
            ClanMembership.user_id.in_(owner_ids),
        )
        .distinct()
        .all()
    }
    opted_in_user_ids = {
        int(row.user_id)
        for row in db.query(UserSettings.user_id)
        .filter(
            UserSettings.user_id.in_(owner_ids),
            UserSettings.demand_opportunity_alerts_enabled.is_(True),
            or_(
                UserSettings.quiet_notifications.is_(False),
                UserSettings.quiet_notifications.is_(None),
            ),
        )
        .all()
    }

    candidates: dict[int, dict[str, Any]] = {}

    def consider(
        *,
        owner_user_id: int,
        capability_id: int,
        shop_id: int | None,
        description: object,
        role_code: object,
        availability_status: object,
        available_from: object,
        available_until: object,
        scope_type: object,
        coverage_values: Iterable[object],
        source: str,
    ) -> None:
        if (
            owner_user_id <= 0
            or owner_user_id == int(current_user_id)
            or owner_user_id not in active_member_ids
            or owner_user_id not in opted_in_user_ids
        ):
            return
        status = str(availability_status or "unspecified").lower()
        if status not in {"available", "on_request"}:
            return
        if (
            available_from is not None
            and _as_aware_utc(available_from) > current_time
        ) or (
            available_until is not None
            and _as_aware_utc(available_until) < current_time
        ):
            return
        overlap = need_tokens & _tokens(description, role_code)
        if not overlap:
            return
        scope = str(scope_type or "remote").lower()
        coverage_tokens = _tokens(*coverage_values)
        area_compatible = not area_tokens or scope == "remote" or bool(area_tokens & coverage_tokens)
        if not area_compatible:
            return
        area_score = 20 if area_tokens and scope == "locality" and area_tokens & coverage_tokens else 10 if area_tokens and coverage_tokens else 5 if scope == "remote" else 0
        candidate = {
            "need_id": int(need.id),
            "user_id": owner_user_id,
            "capability_id": int(capability_id),
            "shop_id": shop_id,
            "clan_id": int(need.clan_id),
            "availability_status": status,
            "source": source,
            "reason_codes": [
                REASON_SAME_COMMUNITY,
                REASON_ACTIVE_SUPPLY,
                REASON_CAPABILITY_MATCH,
                REASON_CAPABILITY_AVAILABLE,
                REASON_CAPABILITY_OWNER_DECLARED,
            ] + ([REASON_CAPABILITY_AREA_COMPATIBLE] if area_tokens else []),
            "ranking_score": len(overlap) * 20 + area_score + (5 if status == "available" else 0),
            "matched_terms": sorted(overlap),
        }
        prior = candidates.get(owner_user_id)
        if prior is None or int(candidate["ranking_score"]) > int(prior["ranking_score"]):
            candidates[owner_user_id] = candidate

    for capability, shop in shop_rows:
        availability = shop_availability.get(int(capability.id))
        coverage = shop_coverage.get(int(capability.id), [])
        coverage_rows = coverage or [None]
        for coverage_row in coverage_rows:
            consider(
                owner_user_id=int(getattr(shop, "owner_user_id", 0) or 0),
                capability_id=int(capability.id),
                shop_id=int(shop.id),
                description=getattr(capability, "owner_description", None),
                role_code=getattr(capability, "role_code", None),
                availability_status=getattr(availability, "availability_status", "unspecified"),
                available_from=getattr(availability, "available_from", None),
                available_until=getattr(availability, "available_until", None),
                scope_type=getattr(coverage_row, "scope_type", "remote"),
                coverage_values=[
                    getattr(coverage_row, "locality_name", None),
                    getattr(coverage_row, "region_name", None),
                    getattr(coverage_row, "country_code", None),
                ],
                source="shop_capability",
            )

    for capability in member_rows:
        consider(
            owner_user_id=int(getattr(capability, "user_id", 0) or 0),
            capability_id=int(capability.id),
            shop_id=None,
            description=getattr(capability, "owner_description", None),
            role_code=getattr(capability, "role_code", None),
            availability_status=getattr(capability, "availability_status", "unspecified"),
            available_from=getattr(capability, "available_from", None),
            available_until=getattr(capability, "available_until", None),
            scope_type=getattr(capability, "coverage_scope_type", "remote"),
            coverage_values=[
                getattr(capability, "locality_name", None),
                getattr(capability, "region_name", None),
                getattr(capability, "country_code", None),
            ],
            source="member_profile",
        )

    return sorted(
        candidates.values(),
        key=lambda item: (-int(item["ranking_score"]), int(item["user_id"])),
    )[: max(int(limit), 0)]


def route_capability_match_notifications(
    db: Session,
    *,
    demand: MarketplaceRequest,
    requester: User,
    action_url: str,
    limit: int = 25,
) -> dict[str, int]:
    """Notify eligible capability holders once for one public DemandBox request."""

    if PROTECTED_TARGET_MARKER in str(getattr(demand, "description", "") or ""):
        return {"eligible_match_count": 0, "notifications_created": 0}

    from app.services.notification_service import dispatch_notification_channels, ensure_notification

    matches = find_capability_recipients_for_demand(
        db,
        demand_id=int(demand.id),
        current_user_id=int(requester.id),
        limit=int(limit),
    )
    new_notifications: list[Notification] = []
    request_title = _clean_text(getattr(demand, "title", None)) or "a DemandBox request"
    area = _clean_text(getattr(demand, "area", None))
    location = f" near {area}" if area else ""
    message = (
        f"A GSN member needs: {request_title}{location}. "
        "Review the request and confirm whether you can help, your price, and your service area."
    )
    for match in matches:
        notification = ensure_notification(
            db,
            user_id=int(match["user_id"]),
            kind="demand_capability_match",
            title="Possible match for your capability",
            message=message,
            action_url=action_url,
            action_label="Review request",
            commit=False,
        )
        if notification.id is None:
            new_notifications.append(notification)

    if new_notifications:
        db.commit()
        for notification in new_notifications:
            db.refresh(notification)
            dispatch_notification_channels(db, notification)

    return {
        "eligible_match_count": len(matches),
        "notifications_created": len(new_notifications),
    }


def demand_response_origin(
    db: Session,
    *,
    demand_id: int,
    responder_user_id: int,
) -> str:
    """Classify a real reply without making capability notification mandatory."""

    for notification in db.query(Notification).filter(
        Notification.kind == "demand_capability_match",
        Notification.user_id == int(responder_user_id),
    ).all():
        match = re.search(
            r"(?:[?&])demand_id=(\d+)(?:&|$)",
            str(notification.action_url or ""),
        )
        if match and int(match.group(1)) == int(demand_id):
            return "notified_provider"
    return "organic_reply"


def summarize_capability_match_outcome(
    db: Session,
    *,
    demand_id: int,
) -> dict[str, Any]:
    """Measure delivered matches and actual replies without exposing identities."""

    demand = db.get(MarketplaceRequest, int(demand_id))
    if demand is None:
        return {
            "demand_id": int(demand_id),
            "matched_recipient_count": 0,
            "responded_recipient_count": 0,
            "response_rate": 0.0,
            "buyer_received_non_empty_response": False,
            "useful_response_confirmed": False,
            "match_status": "no_match",
            "reply_status": "no_reply",
            "buyer_outcome": None,
            "buyer_outcome_response_origin": None,
            "transaction_status": "unknown",
            "fulfilled_request": False,
            "evidenced_transaction": False,
            "evidenced_transaction_count": 0,
            "completed_transaction": False,
        }

    matched_user_ids: set[int] = set()
    for notification in db.query(Notification).filter(
        Notification.kind == "demand_capability_match"
    ).all():
        match = re.search(r"(?:[?&])demand_id=(\d+)(?:&|$)", str(notification.action_url or ""))
        if match and int(match.group(1)) == int(demand.id):
            matched_user_ids.add(int(notification.user_id))

    response_rows = []
    if matched_user_ids:
        response_rows = (
            db.query(MarketplaceRequestResponse)
            .filter(
                MarketplaceRequestResponse.marketplace_request_id == int(demand.id),
                MarketplaceRequestResponse.author_user_id.in_(matched_user_ids),
                MarketplaceRequestResponse.recipient_user_id == int(demand.user_id),
            )
            .all()
        )
    else:
        response_rows = (
            db.query(MarketplaceRequestResponse)
            .filter(
                MarketplaceRequestResponse.marketplace_request_id == int(demand.id),
                MarketplaceRequestResponse.recipient_user_id == int(demand.user_id),
            )
            .all()
        )
    response_ids = [int(row.id) for row in response_rows]
    audio_response_ids = set()
    if response_ids:
        audio_response_ids = {
            int(row.response_id)
            for row in db.query(DemandAudioAttachment.response_id)
            .filter(DemandAudioAttachment.response_id.in_(response_ids))
            .all()
            if row.response_id is not None
        }
    responder_ids = {
        int(row.author_user_id)
        for row in response_rows
        if _clean_text(getattr(row, "text", None)) or int(row.id) in audio_response_ids
    }
    matched_count = len(matched_user_ids)
    responded_count = len(responder_ids)
    outcome = None
    outcome_response_id = None
    outcome_response_origin = None
    latest_outcome = (
        db.query(MarketplaceRequestActivity)
        .filter(
            MarketplaceRequestActivity.marketplace_request_id == int(demand.id),
            MarketplaceRequestActivity.actor_user_id == int(demand.user_id),
            MarketplaceRequestActivity.event_type == "buyer_outcome_recorded",
        )
        .order_by(
            MarketplaceRequestActivity.created_at.desc(),
            MarketplaceRequestActivity.id.desc(),
        )
        .first()
    )
    if latest_outcome:
        try:
            detail = json.loads(str(latest_outcome.detail or "{}"))
        except (TypeError, ValueError):
            detail = {}
        if detail.get("outcome") in {"helpful", "still_looking"}:
            outcome = detail["outcome"]
            outcome_response_id = int(detail["response_id"]) if detail.get("response_id") else None
            outcome_response_origin = detail.get("response_origin")
            if outcome_response_origin not in {"organic_reply", "notified_provider"}:
                outcome_response_origin = None
    request_status = str(getattr(demand, "status", "open") or "open").lower()
    fulfilled_request = request_status == "fulfilled"
    evidenced_transaction_count = _evidenced_transaction_count_for_demand(
        db,
        demand_id=int(demand.id),
    )
    evidenced_transaction = evidenced_transaction_count > 0
    if request_status == "cancelled":
        transaction_status = "cancelled"
    elif request_status == "expired":
        transaction_status = "expired"
    elif fulfilled_request and evidenced_transaction:
        transaction_status = "evidenced"
    elif fulfilled_request:
        transaction_status = "fulfilled_not_evidenced"
    else:
        transaction_status = "open"
    return {
        "demand_id": int(demand.id),
        "matched_recipient_count": matched_count,
        "responded_recipient_count": responded_count,
        "response_rate": round(responded_count / matched_count, 4) if matched_count else 0.0,
        "buyer_received_non_empty_response": bool(responded_count),
        "useful_response_confirmed": outcome == "helpful",
        "match_status": "matched" if matched_count else "no_match",
        "reply_status": "reply_received" if responded_count else "no_reply",
        "buyer_outcome": outcome,
        "buyer_outcome_response_id": outcome_response_id,
        "buyer_outcome_response_origin": outcome_response_origin,
        "transaction_status": transaction_status,
        "fulfilled_request": fulfilled_request,
        "evidenced_transaction": evidenced_transaction,
        "evidenced_transaction_count": evidenced_transaction_count,
        "completed_transaction": evidenced_transaction,
        "measurement_note": (
            "A capability notification is a match, a non-empty private text or voice reply is a reply, "
            "Helpful is buyer-confirmed usefulness, fulfilled is the buyer request status, and an evidenced "
            "transaction requires the existing protected-trade evidence state."
        ),
    }


def _evidenced_transaction_count_for_demand(db: Session, *, demand_id: int) -> int:
    from app.services.protected_trade_service import derive_protected_trade_outcome

    count = 0
    for trade in db.query(ProtectedTradeRecord).all():
        meta = _meta_dict(getattr(trade, "meta", None), getattr(trade, "meta_json", None))
        if int(meta.get("source_demand_id") or 0) != int(demand_id):
            continue
        events = (
            db.query(ProtectedTradeEvent)
            .filter(ProtectedTradeEvent.trade_id == int(trade.id))
            .order_by(ProtectedTradeEvent.created_at.asc(), ProtectedTradeEvent.id.asc())
            .all()
        )
        outcome = derive_protected_trade_outcome(trade, events=events)
        if outcome.get("derived_outcome_state") == MUTUALLY_CONFIRMED_STATE:
            count += 1
    return count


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
            db=db,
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

    availability_status = _product_availability_status(
        db,
        product=product,
        shop=shop,
    )
    reason_codes = (
        REASON_SAME_COMMUNITY,
        REASON_LIVE_DEMAND,
        REASON_ACTIVE_SUPPLY,
        REASON_LISTED_OFFERING,
        REASON_CAPABILITY_AVAILABLE
        if availability_status == "available"
        else REASON_AVAILABILITY_UNCONFIRMED,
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
            availability_status=availability_status,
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
                db=db,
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


def _product_availability_status(
    db: Session,
    *,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
    now: Optional[datetime] = None,
) -> str:
    """Resolve owner-declared product availability without inferring stock."""
    concept_ids = {
        int(row[0])
        for row in (
            db.query(MarketplaceProductCapability.concept_id)
            .filter(MarketplaceProductCapability.product_id == int(product.id))
            .filter(MarketplaceProductCapability.mapping_status.in_(("owner_selected", "admin_approved")))
            .all()
        )
    }
    if not concept_ids:
        return "unspecified"

    capability_ids = [
        int(row[0])
        for row in (
            db.query(MarketplaceShopCapability.id)
            .filter(MarketplaceShopCapability.shop_id == int(shop.id))
            .filter(MarketplaceShopCapability.concept_id.in_(sorted(concept_ids)))
            .filter(MarketplaceShopCapability.is_active.is_(True))
            .filter(MarketplaceShopCapability.mapping_status.in_(("owner_selected", "admin_approved")))
            .all()
        )
    ]
    if not capability_ids:
        return "unspecified"

    current = _as_aware_utc(now) if now is not None else _now_utc()
    states: list[str] = []
    for row in (
        db.query(MarketplaceShopCapabilityAvailability)
        .filter(MarketplaceShopCapabilityAvailability.capability_id.in_(capability_ids))
        .all()
    ):
        state = _clean_text(getattr(row, "availability_status", None)).lower() or "unspecified"
        if state not in {"available", "on_request"}:
            continue
        available_from = getattr(row, "available_from", None)
        available_until = getattr(row, "available_until", None)
        if available_from is not None and _as_aware_utc(available_from) > current:
            continue
        if available_until is not None and _as_aware_utc(available_until) < current:
            continue
        states.append(state)

    if "available" in states:
        return "available"
    if "on_request" in states:
        return "on_request"
    return "unspecified"


def _product_media_urls(product: MarketplaceProduct) -> tuple[str, ...]:
    values: list[str] = []
    primary = _clean_text(getattr(product, "image_url", None))
    if primary:
        values.append(primary)
    raw = getattr(product, "image_urls_json", None)
    try:
        parsed = json.loads(raw) if raw else []
    except (TypeError, ValueError, json.JSONDecodeError):
        parsed = []
    if isinstance(parsed, list):
        values.extend(_clean_text(value) for value in parsed if _clean_text(value))
    return tuple(dict.fromkeys(values))


def _product_availability_areas(
    db: Session,
    *,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
) -> tuple[str, ...]:
    concept_ids = {
        int(row[0])
        for row in (
            db.query(MarketplaceProductCapability.concept_id)
            .filter(MarketplaceProductCapability.product_id == int(product.id))
            .filter(MarketplaceProductCapability.mapping_status.in_(
                ("owner_selected", "admin_approved")
            ))
            .all()
        )
    }
    if not concept_ids:
        return ()
    capability_ids = [
        int(row[0])
        for row in (
            db.query(MarketplaceShopCapability.id)
            .filter(MarketplaceShopCapability.shop_id == int(shop.id))
            .filter(MarketplaceShopCapability.concept_id.in_(sorted(concept_ids)))
            .filter(MarketplaceShopCapability.is_active.is_(True))
            .filter(MarketplaceShopCapability.mapping_status.in_(
                ("owner_selected", "admin_approved")
            ))
            .all()
        )
    ]
    labels: list[str] = []
    for row in (
        db.query(MarketplaceShopCapabilityCoverage)
        .filter(MarketplaceShopCapabilityCoverage.capability_id.in_(capability_ids))
        .all()
    ):
        region = _clean_text(getattr(row, "region_name", None))
        country = _clean_text(getattr(row, "country_code", None))
        label = ", ".join(value for value in (region, country) if value)
        if label:
            labels.append(label)
    return tuple(dict.fromkeys(labels))


def _area_compatible_with_evidence(
    db: Session,
    *,
    demand: MarketplaceRequest,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
) -> bool:
    area_tokens = _tokens(getattr(demand, "area", None))
    if not area_tokens:
        return False
    availability_areas = _product_availability_areas(db, product=product, shop=shop)
    if availability_areas:
        return bool(area_tokens & _tokens(*availability_areas))
    return _area_compatible(demand=demand, product=product, shop=shop)


def _taxonomy_normalize(value: object) -> str:
    return " ".join(str(value or "").strip().casefold().split())


def _approved_taxonomy_concept_ids_for_demand(
    db: Session,
    *,
    demand: MarketplaceRequest,
) -> set[int]:
    candidates = {
        _taxonomy_normalize(getattr(demand, "category", None)),
        _taxonomy_normalize(getattr(demand, "title", None)),
    }
    candidates.update(
        _taxonomy_normalize(token)
        for token in _tokens(
            getattr(demand, "title", None),
            getattr(demand, "description", None),
            getattr(demand, "category", None),
        )
    )
    candidates.discard("")
    if not candidates:
        return set()
    return {
        int(row[0])
        for row in (
            db.query(CommerceTaxonomyTerm.concept_id)
            .join(
                CommerceTaxonomyRelease,
                CommerceTaxonomyRelease.id == CommerceTaxonomyTerm.release_id,
            )
            .filter(CommerceTaxonomyRelease.status == "published")
            .filter(CommerceTaxonomyTerm.review_status == "approved")
            .filter(CommerceTaxonomyTerm.normalized_term.in_(candidates))
            .all()
        )
    }


def _product_taxonomy_concepts(
    db: Session,
    *,
    product_id: int,
) -> dict[int, set[int]]:
    rows = (
        db.query(
            MarketplaceProductCapability.taxonomy_release_id,
            MarketplaceProductCapability.concept_id,
        )
        .join(
            CommerceTaxonomyRelease,
            CommerceTaxonomyRelease.id == MarketplaceProductCapability.taxonomy_release_id,
        )
        .filter(MarketplaceProductCapability.product_id == int(product_id))
        .filter(MarketplaceProductCapability.mapping_status.in_(("owner_selected", "admin_approved")))
        .filter(CommerceTaxonomyRelease.status == "published")
        .all()
    )
    by_release: dict[int, set[int]] = {}
    for release_id, concept_id in rows:
        by_release.setdefault(int(release_id), set()).add(int(concept_id))
    return by_release


def _taxonomy_relationship_kind(
    db: Session,
    *,
    demand: MarketplaceRequest,
    product: MarketplaceProduct,
) -> str | None:
    demand_concepts = _approved_taxonomy_concept_ids_for_demand(db, demand=demand)
    if not demand_concepts:
        return None
    product_concepts_by_release = _product_taxonomy_concepts(db, product_id=int(product.id))
    product_concepts = (
        set().union(*product_concepts_by_release.values())
        if product_concepts_by_release
        else set()
    )
    if demand_concepts & product_concepts:
        return "exact"
    if not product_concepts_by_release:
        return None
    relation_rows = (
        db.query(CommerceTaxonomyRelationship.relationship_kind)
        .filter(CommerceTaxonomyRelationship.source_concept_id.in_(demand_concepts))
        .filter(CommerceTaxonomyRelationship.target_concept_id.in_(product_concepts))
        .filter(
            CommerceTaxonomyRelationship.release_id.in_(
                list(product_concepts_by_release.keys())
            )
        )
        .all()
    )
    kinds = {str(row[0]) for row in relation_rows}
    if "substitute" in kinds:
        return "substitute"
    if "complement" in kinds:
        return "complement"
    return None


def _build_match(
    db: Session,
    *,
    demand: MarketplaceRequest,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
) -> DemandSupplyMatch | None:
    return _build_match_for_supply_clan(
        db=db,
        demand=demand,
        product=product,
        shop=shop,
        supply_clan_id=int(demand.clan_id or 0),
        relay_authorized=False,
    )


def _build_match_for_supply_clan(
    db: Session,
    *,
    demand: MarketplaceRequest,
    product: MarketplaceProduct,
    shop: MarketplaceShop,
    supply_clan_id: int,
    relay_authorized: bool = False,
    confirmed_availability_only: bool = False,
) -> DemandSupplyMatch | None:
    if int(product.clan_id or 0) != int(supply_clan_id or 0):
        return None
    if not relay_authorized and int(demand.clan_id or 0) != int(product.clan_id or 0):
        return None
    relevance = _assess_relevance(demand=demand, product=product, shop=shop)
    relationship_kind = (
        "exact"
        if relevance.has_match and relevance.reliable
        else _taxonomy_relationship_kind(db, demand=demand, product=product)
    )
    if relationship_kind is None:
        return None

    availability_status = _product_availability_status(
        db,
        product=product,
        shop=shop,
    )
    if confirmed_availability_only and availability_status != "available":
        return None

    reason_codes = [
        REASON_LIVE_DEMAND,
        REASON_ACTIVE_SUPPLY,
        REASON_CATEGORY_MATCH,
        REASON_LISTED_OFFERING,
    ]
    reason_codes.append(
        REASON_CAPABILITY_AVAILABLE
        if availability_status == "available"
        else REASON_AVAILABILITY_UNCONFIRMED
    )
    if relay_authorized:
        reason_codes.append(REASON_RELAY_BOUNDARY_CROSSED)
    else:
        reason_codes.insert(0, REASON_SAME_COMMUNITY)
    availability_areas = _product_availability_areas(db, product=product, shop=shop)
    area_compatible = _area_compatible_with_evidence(
        db,
        demand=demand,
        product=product,
        shop=shop,
    )
    if area_compatible:
        reason_codes.append(REASON_AREA_COMPATIBLE)
    if relevance.title_overlap:
        reason_codes.append(REASON_PRODUCT_TITLE_MATCH)
    if relevance.description_overlap:
        reason_codes.append(REASON_PRODUCT_DESCRIPTION_MATCH)
    if relevance.shop_overlap:
        reason_codes.append(REASON_SHOP_CONTEXT_MATCH)
    if relevance.reliable:
        reason_codes.append(REASON_RELEVANCE_RELIABLE)
    if relationship_kind == "exact" and not relevance.reliable:
        reason_codes.append(REASON_TAXONOMY_EXACT)
    elif relationship_kind == "substitute":
        reason_codes.append(REASON_TAXONOMY_SUBSTITUTE)
    elif relationship_kind == "complement":
        reason_codes.append(REASON_TAXONOMY_COMPLEMENT)

    area_score = 15 if REASON_AREA_COMPATIBLE in reason_codes else 0
    community_score = 4 if relay_authorized else 10
    recency_score = _product_recency_score(product)
    relationship_score = {
        "exact": 0 if relevance.reliable else 55,
        "substitute": 25,
        "complement": 20,
    }[relationship_kind]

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
        availability_status=availability_status,
        reason_codes=tuple(reason_codes),
        ranking_score=(
            int(relevance.semantic_score)
            + int(relationship_score)
            + int(area_score)
            + int(community_score)
            + int(recency_score)
        ),
        semantic_score=int(relevance.semantic_score),
        created_at=getattr(product, "created_at", None),
        relationship_kind=relationship_kind,
        image_url=_clean_text(getattr(product, "image_url", None)) or None,
        image_urls=_product_media_urls(product),
        availability_area=availability_areas,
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
        - _GENERIC_PRODUCT_TOKENS
        - area_tokens
    )
    specific_demand_tokens = demand_tokens - _GENERIC_PRODUCT_TOKENS
    product_name_tokens = _tokens(
        getattr(product, "name", None), strip_marketplace_prefixes=True
    )
    product_description_tokens = _tokens(
        getattr(product, "description", None),
        strip_marketplace_prefixes=True,
    )
    title_overlap = frozenset(
        specific_demand_tokens & (product_name_tokens - _GENERIC_PRODUCT_TOKENS)
    )
    description_overlap = frozenset(
        specific_demand_tokens
        & (product_description_tokens - _GENERIC_PRODUCT_TOKENS)
    )
    description_title_overlap = frozenset(
        demand_title_tokens & (product_description_tokens - _GENERIC_PRODUCT_TOKENS)
    )
    shop_overlap = frozenset(
        specific_demand_tokens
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
    relationship_priority = {
        "exact": 0,
        "substitute": 1,
        "complement": 2,
    }
    created_at = match.created_at
    created_timestamp = (
        _as_aware_utc(created_at).timestamp()
        if created_at is not None
        else 0.0
    )
    return (
        float(relationship_priority.get(match.relationship_kind, 3)),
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
