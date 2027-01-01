from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import (
    ClanMembership,
    CommerceTaxonomyConcept,
    CommerceTaxonomyConceptVersion,
    MarketplaceMemberCapability,
    MarketplaceMemberRecurringNeed,
    MarketplaceRequest,
    MarketplaceRequestActivity,
    MarketplaceShop,
    MarketplaceShopCapability,
    MarketplaceShopCapabilityCoverage,
    ProtectedTradeEvent,
    ProtectedTradeRecord,
)
from app.db.notification_models import Notification
from app.services.demand_supply_intelligence_service import find_supply_for_demand
from app.services.protected_trade_service import derive_protected_trade_outcome

TRUTH_LIVE_DEMAND = "LIVE_DEMAND"
TRUTH_RECENT_DEMAND_SIGNAL = "RECENT_DEMAND_SIGNAL"
TRUTH_RECURRING_REQUEST_PATTERN = "RECURRING_REQUEST_PATTERN"
TRUTH_LIMITED_CONFIRMED_RESOLUTION = "LIMITED_CONFIRMED_RESOLUTION"
TRUTH_RESOLUTION_EVIDENCE_AVAILABLE = "RESOLUTION_EVIDENCE_AVAILABLE"

SUPPRESSION_BELOW_THRESHOLD = "BELOW_PRIVACY_THRESHOLD"
SUPPRESSION_PROTECTED_TARGET = "PROTECTED_TARGET_REQUEST"
SUPPRESSION_SENSITIVE_CATEGORY = "SENSITIVE_CATEGORY"
SUPPRESSION_OUT_OF_SCOPE_COMMUNITY = "OUT_OF_SCOPE_COMMUNITY"

PROTECTED_TARGET_MARKER = "[GSN_VISIBILITY_SCOPE:protected_target]"
OPEN_STATUS = "open"
FULFILLED_STATUS = "fulfilled"
MUTUALLY_CONFIRMED_STATE = "MUTUALLY_CONFIRMED"
DEFAULT_WINDOW_DAYS = 90
DEFAULT_MIN_REQUEST_COUNT = 3
DEFAULT_MIN_DISTINCT_REQUESTERS = 2
MAX_WINDOW_DAYS = 365
SHOP_SERVICE_ROLES = frozenset(
    {
        "repairs",
        "installs",
        "delivers",
        "rents",
        "teaches_trains",
        "professional_service",
        "other",
    }
)

_TOKEN_PATTERN = re.compile(r"[a-z0-9]+")
_STOP_WORDS = {
    "and",
    "ask",
    "community",
    "for",
    "from",
    "general",
    "help",
    "need",
    "needs",
    "request",
    "service",
    "services",
    "support",
    "the",
    "with",
}
_SENSITIVE_TERMS = {
    "abuse",
    "asylum",
    "autism",
    "bail",
    "borrow",
    "borrowing",
    "cancer",
    "care",
    "child",
    "children",
    "court",
    "debt",
    "depression",
    "disability",
    "disabled",
    "domestic",
    "eviction",
    "family",
    "hardship",
    "health",
    "homeless",
    "housing",
    "immigration",
    "legal",
    "loan",
    "medical",
    "medicine",
    "mental",
    "police",
    "politics",
    "rent",
    "safeguarding",
    "school",
    "shelter",
    "trauma",
    "violence",
    "welfare",
}


@dataclass(frozen=True)
class DemandIntelligencePolicy:
    window_days: int = DEFAULT_WINDOW_DAYS
    min_request_count: int = DEFAULT_MIN_REQUEST_COUNT
    min_distinct_requesters: int = DEFAULT_MIN_DISTINCT_REQUESTERS

    @classmethod
    def from_env(cls) -> "DemandIntelligencePolicy":
        return cls(
            window_days=_configured_int(
                "GSN_DEMAND_INTELLIGENCE_WINDOW_DAYS",
                DEFAULT_WINDOW_DAYS,
                minimum=1,
                maximum=MAX_WINDOW_DAYS,
            ),
            min_request_count=_configured_int(
                "GSN_DEMAND_INTELLIGENCE_MIN_REQUEST_COUNT",
                DEFAULT_MIN_REQUEST_COUNT,
                minimum=2,
                maximum=100,
            ),
            min_distinct_requesters=_configured_int(
                "GSN_DEMAND_INTELLIGENCE_MIN_DISTINCT_REQUESTERS",
                DEFAULT_MIN_DISTINCT_REQUESTERS,
                minimum=2,
                maximum=50,
            ),
        )


def build_demand_intelligence_for_community(
    db: Session,
    *,
    current_user_id: int,
    clan_id: int,
    policy: DemandIntelligencePolicy | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Return privacy-safe demand intelligence for one permitted community.

    This is a read model. It does not create notifications, TrustEvents,
    marketplace requests, protected trades, or relay state.
    """

    active_policy = policy or DemandIntelligencePolicy.from_env()
    current = _as_aware_utc(now or _now_utc())
    window_start = current - timedelta(days=int(active_policy.window_days))
    safe_clan_id = int(clan_id)
    safe_user_id = int(current_user_id)

    if not _has_active_membership(db, user_id=safe_user_id, clan_id=safe_clan_id):
        return _empty_result(
            clan_id=safe_clan_id,
            policy=active_policy,
            now=current,
            window_start=window_start,
            visibility_authorized=False,
        )

    rows = (
        db.query(MarketplaceRequest)
        .filter(MarketplaceRequest.clan_id == safe_clan_id)
        .filter(MarketplaceRequest.created_at >= window_start)
        .order_by(MarketplaceRequest.created_at.desc(), MarketplaceRequest.id.desc())
        .all()
    )

    buckets: dict[str, dict[str, Any]] = {}
    suppression_counts: dict[str, int] = {}
    eligible_request_total = 0
    live_request_total = 0

    for row in rows:
        if int(getattr(row, "clan_id", 0) or 0) != safe_clan_id:
            _increment(suppression_counts, SUPPRESSION_OUT_OF_SCOPE_COMMUNITY)
            continue
        if _is_protected_target(row):
            _increment(suppression_counts, SUPPRESSION_PROTECTED_TARGET)
            continue
        if _is_sensitive_request(row):
            _increment(suppression_counts, SUPPRESSION_SENSITIVE_CATEGORY)
            continue

        category = _safe_category(row)
        bucket = buckets.setdefault(
            category,
            {
                "safe_category": category,
                "request_count": 0,
                "requester_ids": set(),
                "live_request_count": 0,
                "fulfilled_requester_side_count": 0,
                "plausible_supply_signal": False,
                "confirmed_resolution_count": 0,
            },
        )
        bucket["request_count"] += 1
        bucket["requester_ids"].add(int(getattr(row, "user_id", 0) or 0))
        eligible_request_total += 1

        status = _safe_str(getattr(row, "status", None)).lower()
        if status == FULFILLED_STATUS:
            bucket["fulfilled_requester_side_count"] += 1
        if _is_live(row, now=current):
            bucket["live_request_count"] += 1
            live_request_total += 1
            if find_supply_for_demand(
                db,
                demand_id=int(row.id),
                current_user_id=safe_user_id,
                limit=1,
            ):
                bucket["plausible_supply_signal"] = True

        bucket["confirmed_resolution_count"] += _confirmed_resolution_count_for_demand(
            db,
            demand_id=int(row.id),
        )

    categories: list[dict[str, Any]] = []
    for bucket in buckets.values():
        requester_count = len(bucket["requester_ids"])
        request_count = int(bucket["request_count"])
        if (
            request_count < int(active_policy.min_request_count)
            or requester_count < int(active_policy.min_distinct_requesters)
        ):
            _increment(suppression_counts, SUPPRESSION_BELOW_THRESHOLD)
            continue
        confirmed_resolution_count = int(bucket["confirmed_resolution_count"])
        truth_labels = _truth_labels(
            live_request_count=int(bucket["live_request_count"]),
            request_count=request_count,
            requester_count=requester_count,
            confirmed_resolution_count=confirmed_resolution_count,
        )
        categories.append(
            {
                "community_id": safe_clan_id,
                "safe_category": str(bucket["safe_category"]),
                "analysis_window": _analysis_window(
                    policy=active_policy,
                    now=current,
                    window_start=window_start,
                ),
                "legitimate_request_count": request_count,
                "distinct_requester_count": requester_count,
                "live_request_count": int(bucket["live_request_count"]),
                "plausible_supply_signal": bool(bucket["plausible_supply_signal"]),
                "confirmed_resolution_count": confirmed_resolution_count,
                "requester_side_fulfilled_count": int(
                    bucket["fulfilled_requester_side_count"]
                ),
                "truth_labels": truth_labels,
                "boundary_note": (
                    "Demand intelligence is aggregate community evidence only. "
                    "It does not identify requesters, prove current need, prove market size, "
                    "rank providers, certify supply, or create trust evidence."
                ),
            }
        )

    categories.sort(
        key=lambda item: (
            -int(item["live_request_count"]),
            -int(item["legitimate_request_count"]),
            str(item["safe_category"]),
        )
    )

    demand_ids = {int(row.id) for row in rows}
    matched_request_ids: set[int] = set()
    for notification in db.query(Notification.action_url).filter(
        Notification.kind == "demand_capability_match"
    ).all():
        match = re.search(r"(?:[?&])demand_id=(\d+)(?:&|$)", str(notification.action_url or ""))
        if match and int(match.group(1)) in demand_ids:
            matched_request_ids.add(int(match.group(1)))
    response_activity_rows = (
        db.query(MarketplaceRequestActivity.marketplace_request_id)
        .filter(
            MarketplaceRequestActivity.marketplace_request_id.in_(demand_ids or {-1}),
            MarketplaceRequestActivity.event_type == "response_added",
            MarketplaceRequestActivity.created_at >= window_start,
        )
        .distinct()
        .all()
    )
    helpful_response_count = 0
    for activity in db.query(MarketplaceRequestActivity.detail).filter(
        MarketplaceRequestActivity.marketplace_request_id.in_(demand_ids or {-1}),
        MarketplaceRequestActivity.event_type == "buyer_outcome_recorded",
        MarketplaceRequestActivity.created_at >= window_start,
    ).all():
        try:
            detail = json.loads(str(activity.detail or "{}"))
        except (TypeError, ValueError):
            detail = {}
        if detail.get("outcome") == "helpful":
            helpful_response_count += 1
    fulfilled_request_count = sum(
        1 for row in rows if _safe_str(getattr(row, "status", None)).lower() == FULFILLED_STATUS
    )
    evidenced_transaction_count = sum(
        _confirmed_resolution_count_for_demand(db, demand_id=int(demand_id))
        for demand_id in demand_ids
    )

    return {
        "community_id": safe_clan_id,
        "visibility_authorized": True,
        "analysis_window": _analysis_window(
            policy=active_policy,
            now=current,
            window_start=window_start,
        ),
        "thresholds": {
            "min_request_count": int(active_policy.min_request_count),
            "min_distinct_requesters": int(active_policy.min_distinct_requesters),
        },
        "eligible_request_count": eligible_request_total,
        "live_request_count": live_request_total,
        "category_count": len(categories),
        "categories": categories,
        "suppression_summary": _suppression_summary(suppression_counts),
        "outcome_totals": {
            "matched_request_count": len(matched_request_ids),
            "received_reply_count": len(response_activity_rows),
            "helpful_reply_count": helpful_response_count,
            "fulfilled_request_count": fulfilled_request_count,
            "evidenced_transaction_count": evidenced_transaction_count,
            "boundary_note": (
                "A matched request is an eligible capability notification, a received reply is a recorded "
                "DemandBox response, a helpful reply is buyer-confirmed, fulfillment is the request status, "
                "and an evidenced transaction requires protected-trade resolution evidence."
            ),
        },
        "deferred_scope": {
            "cross_community_o3_aggregation": False,
            "notifications": False,
            "frontend_surface": False,
            "social_ranking": False,
            "paid_priority": False,
        },
    }


def build_command_centre_intelligence_for_community(
    db: Session,
    *,
    current_user_id: int,
    clan_id: int,
    policy: DemandIntelligencePolicy | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Return an aggregate capability and DemandBox activity map for one community.

    This deliberately reports community-level operating evidence only. It does not
    rank members, expose identities, infer qualifications, or certify stock.
    """

    active_policy = policy or DemandIntelligencePolicy.from_env()
    current = _as_aware_utc(now or _now_utc())
    window_start = current - timedelta(days=int(active_policy.window_days))
    safe_clan_id = int(clan_id)
    safe_user_id = int(current_user_id)

    if not _has_active_membership(db, user_id=safe_user_id, clan_id=safe_clan_id):
        return _command_centre_intelligence_result(
            clan_id=safe_clan_id,
            policy=active_policy,
            now=current,
            window_start=window_start,
            visibility_authorized=False,
            demand_intelligence=_empty_result(
                clan_id=safe_clan_id,
                policy=active_policy,
                now=current,
                window_start=window_start,
                visibility_authorized=False,
            ),
            activity_rows=[],
            capability_rows=[],
            member_capability_rows=[],
            recurring_need_rows=[],
            shop_count=0,
            activity_request_count=0,
            activity_actor_count=0,
            commerce_summary=_empty_commerce_owner_summary(),
        )

    demand_intelligence = build_demand_intelligence_for_community(
        db,
        current_user_id=safe_user_id,
        clan_id=safe_clan_id,
        policy=active_policy,
        now=current,
    )
    shop_count = (
        db.query(func.count(MarketplaceShop.id))
        .filter(
            MarketplaceShop.clan_id == safe_clan_id,
            MarketplaceShop.is_active.is_(True),
        )
        .scalar()
        or 0
    )
    capability_rows = (
        db.query(MarketplaceShopCapability)
        .join(MarketplaceShop, MarketplaceShop.id == MarketplaceShopCapability.shop_id)
        .filter(
            MarketplaceShop.clan_id == safe_clan_id,
            MarketplaceShop.is_active.is_(True),
            MarketplaceShopCapability.is_active.is_(True),
        )
        .all()
    )
    member_capability_rows = (
        db.query(MarketplaceMemberCapability)
        .filter(
            MarketplaceMemberCapability.clan_id == safe_clan_id,
            MarketplaceMemberCapability.is_active.is_(True),
            MarketplaceMemberCapability.lifecycle_status == "active",
            MarketplaceMemberCapability.mapping_status != "rejected",
        )
        .all()
    )
    recurring_need_rows = (
        db.query(MarketplaceMemberRecurringNeed)
        .filter(
            MarketplaceMemberRecurringNeed.clan_id == safe_clan_id,
            MarketplaceMemberRecurringNeed.status == "active",
        )
        .all()
    )
    activity_rows = (
        db.query(
            MarketplaceRequestActivity.event_type,
            func.count(MarketplaceRequestActivity.id),
            func.count(func.distinct(MarketplaceRequestActivity.marketplace_request_id)),
            func.count(func.distinct(MarketplaceRequestActivity.actor_user_id)),
        )
        .join(
            MarketplaceRequest,
            MarketplaceRequest.id == MarketplaceRequestActivity.marketplace_request_id,
        )
        .filter(
            MarketplaceRequest.clan_id == safe_clan_id,
            MarketplaceRequestActivity.created_at >= window_start,
        )
        .group_by(MarketplaceRequestActivity.event_type)
        .order_by(func.count(MarketplaceRequestActivity.id).desc())
        .all()
    )
    activity_totals = (
        db.query(
            func.count(func.distinct(MarketplaceRequestActivity.marketplace_request_id)),
            func.count(func.distinct(MarketplaceRequestActivity.actor_user_id)),
        )
        .join(
            MarketplaceRequest,
            MarketplaceRequest.id == MarketplaceRequestActivity.marketplace_request_id,
        )
        .filter(
            MarketplaceRequest.clan_id == safe_clan_id,
            MarketplaceRequestActivity.created_at >= window_start,
        )
        .first()
    )

    commerce_summary = _build_commerce_owner_summary(
        db,
        clan_id=safe_clan_id,
        member_capability_rows=member_capability_rows,
        shop_capability_rows=capability_rows,
    )

    return _command_centre_intelligence_result(
        clan_id=safe_clan_id,
        policy=active_policy,
        now=current,
        window_start=window_start,
        visibility_authorized=True,
        demand_intelligence=demand_intelligence,
        activity_rows=activity_rows,
        capability_rows=capability_rows,
        member_capability_rows=member_capability_rows,
        recurring_need_rows=recurring_need_rows,
        shop_count=int(shop_count),
        activity_request_count=int(activity_totals[0] or 0) if activity_totals else 0,
        activity_actor_count=int(activity_totals[1] or 0) if activity_totals else 0,
        commerce_summary=commerce_summary,
    )


def _empty_commerce_owner_summary() -> dict[str, Any]:
    return {
        "unique_shop_owner_count": 0,
        "classified_shop_owner_count": 0,
        "unclassified_shop_owner_count": 0,
        "manufacturing_owner_count": 0,
        "selling_owner_count": 0,
        "service_owner_count": 0,
        "role_owner_counts": [],
        "category_owner_counts": [],
        "area_owner_counts": [],
        "member_without_shop_count": 0,
        "declared_member_without_shop_count": 0,
        "classified_member_without_shop_count": 0,
        "unclassified_member_without_shop_count": 0,
        "member_without_shop_role_owner_counts": [],
        "member_without_shop_category_owner_counts": [],
        "member_without_shop_area_owner_counts": [],
        "boundary_note": (
            "Counts are privacy-safe aggregates of active owner-declared capabilities. "
            "Owners are deduplicated across activities; categories and areas are shown only when stored."
        ),
    }


def _build_commerce_owner_summary(
    db: Session,
    *,
    clan_id: int,
    member_capability_rows: list[MarketplaceMemberCapability],
    shop_capability_rows: list[MarketplaceShopCapability],
) -> dict[str, Any]:
    shops = (
        db.query(MarketplaceShop)
        .filter(
            MarketplaceShop.clan_id == int(clan_id),
            MarketplaceShop.is_active.is_(True),
        )
        .all()
    )
    shop_owner_by_shop_id = {int(row.id): int(row.owner_user_id) for row in shops}
    shop_owner_ids = set(shop_owner_by_shop_id.values())
    active_member_ids = {
        int(row.user_id)
        for row in db.query(ClanMembership.user_id).filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        ).all()
    }
    concept_ids = {
        (int(row.concept_id), int(row.taxonomy_release_id))
        for row in [*member_capability_rows, *shop_capability_rows]
        if row.concept_id and row.taxonomy_release_id
    }
    concept_labels: dict[tuple[int, int], tuple[str, str]] = {}
    if concept_ids:
        concept_rows = (
            db.query(CommerceTaxonomyConcept, CommerceTaxonomyConceptVersion)
            .join(
                CommerceTaxonomyConceptVersion,
                CommerceTaxonomyConceptVersion.concept_id == CommerceTaxonomyConcept.id,
            )
            .filter(CommerceTaxonomyConcept.id.in_([item[0] for item in concept_ids]))
            .all()
        )
        for concept, version in concept_rows:
            key = (int(concept.id), int(version.release_id))
            if key in concept_ids:
                concept_labels[key] = (str(concept.public_id), str(version.canonical_label))

    shop_capability_ids = [int(row.id) for row in shop_capability_rows]
    coverage_rows = (
        db.query(MarketplaceShopCapabilityCoverage)
        .filter(MarketplaceShopCapabilityCoverage.capability_id.in_(shop_capability_ids))
        .all()
        if shop_capability_ids
        else []
    )
    coverage_by_capability: dict[int, list[MarketplaceShopCapabilityCoverage]] = {}
    for row in coverage_rows:
        coverage_by_capability.setdefault(int(row.capability_id), []).append(row)

    def category_key(row: Any) -> tuple[str, str] | None:
        if not row.concept_id or not row.taxonomy_release_id:
            return None
        return concept_labels.get((int(row.concept_id), int(row.taxonomy_release_id)))

    def area_key(row: Any) -> tuple[str, str | None, str | None, str | None]:
        return (
            _safe_str(getattr(row, "scope_type", None)) or "unspecified",
            _safe_str(getattr(row, "country_code", None)) or None,
            _safe_str(getattr(row, "region_name", None)) or None,
            _safe_str(getattr(row, "locality_name", None)) or None,
        )

    def summarize_capabilities(
        rows: list[Any],
        owner_for_row: Any,
        *,
        include_shop_coverage: bool,
    ) -> dict[str, Any]:
        owner_ids: set[int] = set()
        classified_owner_ids: set[int] = set()
        role_owners: dict[str, set[int]] = {}
        category_owners: dict[tuple[str, str], set[int]] = {}
        area_owners: dict[tuple[str, str | None, str | None, str | None], set[int]] = {}
        for row in rows:
            if _safe_str(getattr(row, "mapping_status", None)).lower() == "rejected":
                continue
            owner_id = int(owner_for_row(row))
            owner_ids.add(owner_id)
            role = _safe_str(getattr(row, "role_code", None)) or "other"
            role_owners.setdefault(role, set()).add(owner_id)
            category = category_key(row)
            if category:
                classified_owner_ids.add(owner_id)
                category_owners.setdefault(category, set()).add(owner_id)
            if include_shop_coverage:
                if getattr(row, "shop_id", None) is not None:
                    for coverage in coverage_by_capability.get(int(row.id), []):
                        area_owners.setdefault(area_key(coverage), set()).add(owner_id)
                else:
                    coverage_scope = _safe_str(getattr(row, "coverage_scope_type", None))
                    if coverage_scope:
                        area_owners.setdefault(
                            (
                                coverage_scope,
                                _safe_str(getattr(row, "country_code", None)) or None,
                                _safe_str(getattr(row, "region_name", None)) or None,
                                _safe_str(getattr(row, "locality_name", None)) or None,
                            ),
                            set(),
                        ).add(owner_id)
        role_counts = [
            {"role_code": role, "owner_count": len(owners)}
            for role, owners in sorted(role_owners.items(), key=lambda item: item[0])
        ]
        category_counts = [
            {
                "category_public_id": key[0],
                "category": key[1],
                "owner_count": len(owners),
            }
            for key, owners in sorted(category_owners.items(), key=lambda item: item[0][1].lower())
        ]
        area_counts = [
            {
                "scope_type": key[0],
                "country_code": key[1],
                "region_name": key[2],
                "locality_name": key[3],
                "owner_count": len(owners),
            }
            for key, owners in sorted(
                area_owners.items(),
                key=lambda item: tuple(value or "" for value in item[0]),
            )
        ]
        return {
            "owner_ids": owner_ids,
            "classified_owner_ids": classified_owner_ids,
            "role_owners": role_owners,
            "category_counts": category_counts,
            "area_counts": area_counts,
        }

    shop_owner_member_rows = [
        row for row in member_capability_rows if int(row.user_id) in shop_owner_ids
    ]
    shop_summary = summarize_capabilities(
        [*shop_capability_rows, *shop_owner_member_rows],
        lambda row: (
            int(row.user_id)
            if getattr(row, "user_id", None) is not None
            else shop_owner_by_shop_id.get(int(row.shop_id), int(row.created_by_user_id or 0))
        ),
        include_shop_coverage=True,
    )
    member_rows_without_shop = [
        row for row in member_capability_rows if int(row.user_id) not in shop_owner_ids
    ]
    member_summary = summarize_capabilities(
        member_rows_without_shop,
        lambda row: int(row.user_id),
        include_shop_coverage=False,
    )
    no_shop_role_counts = [
        {"role_code": role, "owner_count": len(owners)}
        for role, owners in sorted(member_summary["role_owners"].items(), key=lambda item: item[0])
    ]
    shop_role_owners = shop_summary["role_owners"]
    service_owner_ids = set().union(
        *(owners for role, owners in shop_role_owners.items() if role in SHOP_SERVICE_ROLES)
    ) if shop_role_owners else set()
    unclassified_shop_owner_ids = shop_owner_ids - shop_summary["classified_owner_ids"]
    declared_no_shop_ids = member_summary["owner_ids"]

    result = _empty_commerce_owner_summary()
    result.update(
        {
            "unique_shop_owner_count": len(shop_owner_ids),
            "classified_shop_owner_count": len(shop_owner_ids & shop_summary["classified_owner_ids"]),
            "unclassified_shop_owner_count": len(unclassified_shop_owner_ids),
            "manufacturing_owner_count": len(shop_role_owners.get("manufactures", set())),
            "selling_owner_count": len(shop_role_owners.get("sells", set())),
            "service_owner_count": len(service_owner_ids),
            "role_owner_counts": [
                {"role_code": role, "owner_count": len(owners)}
                for role, owners in sorted(shop_role_owners.items(), key=lambda item: item[0])
            ],
            "category_owner_counts": shop_summary["category_counts"],
            "area_owner_counts": shop_summary["area_counts"],
            "member_without_shop_count": len(active_member_ids - shop_owner_ids),
            "declared_member_without_shop_count": len(declared_no_shop_ids),
            "classified_member_without_shop_count": len(member_summary["classified_owner_ids"]),
            "unclassified_member_without_shop_count": len(
                declared_no_shop_ids - member_summary["classified_owner_ids"]
            ),
            "member_without_shop_role_owner_counts": no_shop_role_counts,
            "member_without_shop_category_owner_counts": member_summary["category_counts"],
            "member_without_shop_area_owner_counts": [],
        }
    )
    return result


def _command_centre_intelligence_result(
    *,
    clan_id: int,
    policy: DemandIntelligencePolicy,
    now: datetime,
    window_start: datetime,
    visibility_authorized: bool,
    demand_intelligence: dict[str, Any],
    activity_rows: list[Any],
    capability_rows: list[MarketplaceShopCapability],
    member_capability_rows: list[MarketplaceMemberCapability],
    recurring_need_rows: list[MarketplaceMemberRecurringNeed],
    shop_count: int,
    activity_request_count: int,
    activity_actor_count: int,
    commerce_summary: dict[str, Any],
) -> dict[str, Any]:
    role_counts: dict[str, int] = {}
    description_counts: dict[str, int] = {}
    mapped_count = 0
    canonical_keys: set[tuple[int, str, str]] = set()
    for capability in capability_rows:
        owner_user_id = int(getattr(capability, "created_by_user_id", 0) or 0)
        role = _safe_str(getattr(capability, "role_code", None)) or "other"
        role_counts[role] = int(role_counts.get(role, 0)) + 1
        description = _safe_str(getattr(capability, "owner_description", None))
        if description:
            description_counts[description] = int(description_counts.get(description, 0)) + 1
        if _safe_str(getattr(capability, "mapping_status", None)) in {
            "owner_selected",
            "admin_approved",
        }:
            mapped_count += 1
        canonical_keys.add(
            (owner_user_id, role, _safe_str(getattr(capability, "normalized_description", None)))
        )

    member_capability_count = 0
    member_mapped_count = 0
    for capability in member_capability_rows:
        key = (
            int(getattr(capability, "user_id", 0) or 0),
            _safe_str(getattr(capability, "role_code", None)) or "other",
            _safe_str(getattr(capability, "normalized_description", None)),
        )
        if key in canonical_keys:
            continue
        canonical_keys.add(key)
        member_capability_count += 1
        role = _safe_str(getattr(capability, "role_code", None)) or "other"
        role_counts[role] = int(role_counts.get(role, 0)) + 1
        description = _safe_str(getattr(capability, "owner_description", None))
        if description:
            description_counts[description] = int(description_counts.get(description, 0)) + 1
        if _safe_str(getattr(capability, "mapping_status", None)) in {
            "owner_selected",
            "admin_approved",
        }:
            member_mapped_count += 1

    activity_summary = [
        {
            "event_type": _safe_str(row[0]) or "unknown",
            "event_count": int(row[1] or 0),
            "request_count": int(row[2] or 0),
            "actor_count": int(row[3] or 0),
        }
        for row in activity_rows
    ]
    declared_capabilities = [
        {"description": description, "declaration_count": count}
        for description, count in sorted(
            description_counts.items(),
            key=lambda item: (-item[1], item[0].lower()),
        )[:12]
    ]

    return {
        "community_id": int(clan_id),
        "visibility_authorized": bool(visibility_authorized),
        "analysis_window": _analysis_window(
            policy=policy,
            now=now,
            window_start=window_start,
        ),
        "capability_summary": {
            "active_shop_count": int(shop_count),
            "active_member_capability_count": int(member_capability_count),
            "active_capability_count": len(capability_rows) + int(member_capability_count),
            "mapped_capability_count": int(mapped_count) + int(member_mapped_count),
            "unmapped_capability_count": max(
                0,
                len(capability_rows) + int(member_capability_count)
                - int(mapped_count)
                - int(member_mapped_count),
            ),
            "active_recurring_need_count": len(recurring_need_rows),
            "recurring_needs_seeking_suppliers_count": sum(
                1 for row in recurring_need_rows if bool(getattr(row, "seeking_suppliers", False))
            ),
            "role_counts": [
                {"role_code": role, "declaration_count": count}
                for role, count in sorted(
                    role_counts.items(),
                    key=lambda item: (-item[1], item[0]),
                )
            ],
            "declared_capabilities": declared_capabilities,
            "boundary_note": (
                "Capabilities are owner-declared operating descriptions. They are not "
                "proof of stock, qualification, availability, or completed work."
            ),
        },
        "commerce_summary": commerce_summary,
        "activity_summary": {
            "event_count": sum(item["event_count"] for item in activity_summary),
            "request_count": int(activity_request_count),
            "actor_count": int(activity_actor_count),
            "event_types": activity_summary,
            "boundary_note": (
                "DemandBox activity is aggregated for operational planning. It does not "
                "rank members, expose identities, or create trust evidence."
            ),
        },
        "demand_intelligence": demand_intelligence,
        "deferred_scope": {
            "individual_member_profiling": False,
            "provider_ranking": False,
            "stock_or_qualification_certification": False,
            "cross_community_aggregation": False,
            "notifications": False,
        },
    }


def _empty_result(
    *,
    clan_id: int,
    policy: DemandIntelligencePolicy,
    now: datetime,
    window_start: datetime,
    visibility_authorized: bool,
) -> dict[str, Any]:
    return {
        "community_id": int(clan_id),
        "visibility_authorized": visibility_authorized,
        "analysis_window": _analysis_window(
            policy=policy,
            now=now,
            window_start=window_start,
        ),
        "thresholds": {
            "min_request_count": int(policy.min_request_count),
            "min_distinct_requesters": int(policy.min_distinct_requesters),
        },
        "eligible_request_count": 0,
        "live_request_count": 0,
        "category_count": 0,
        "categories": [],
        "suppression_summary": [],
        "outcome_totals": {
            "matched_request_count": 0,
            "received_reply_count": 0,
            "helpful_reply_count": 0,
            "fulfilled_request_count": 0,
            "evidenced_transaction_count": 0,
            "boundary_note": (
                "A matched request is an eligible capability notification, a received reply is a recorded "
                "DemandBox response, a helpful reply is buyer-confirmed, fulfillment is the request status, "
                "and an evidenced transaction requires protected-trade resolution evidence."
            ),
        },
        "deferred_scope": {
            "cross_community_o3_aggregation": False,
            "notifications": False,
            "frontend_surface": False,
            "social_ranking": False,
            "paid_priority": False,
        },
    }


def _truth_labels(
    *,
    live_request_count: int,
    request_count: int,
    requester_count: int,
    confirmed_resolution_count: int,
) -> list[str]:
    labels = [TRUTH_RECENT_DEMAND_SIGNAL]
    if live_request_count > 0:
        labels.insert(0, TRUTH_LIVE_DEMAND)
    if request_count >= 2 and requester_count >= 2:
        labels.append(TRUTH_RECURRING_REQUEST_PATTERN)
    if confirmed_resolution_count > 0:
        labels.append(TRUTH_RESOLUTION_EVIDENCE_AVAILABLE)
    else:
        labels.append(TRUTH_LIMITED_CONFIRMED_RESOLUTION)
    return labels


def _confirmed_resolution_count_for_demand(db: Session, *, demand_id: int) -> int:
    rows = db.query(ProtectedTradeRecord).all()
    count = 0
    for trade in rows:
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


def _analysis_window(
    *,
    policy: DemandIntelligencePolicy,
    now: datetime,
    window_start: datetime,
) -> dict[str, Any]:
    return {
        "window_days": int(policy.window_days),
        "started_at": window_start.isoformat(),
        "ended_at": now.isoformat(),
    }


def _suppression_summary(counts: dict[str, int]) -> list[dict[str, Any]]:
    return [
        {"reason": reason, "count": int(count)}
        for reason, count in sorted(counts.items())
        if int(count) > 0
    ]


def _safe_category(row: MarketplaceRequest) -> str:
    category_tokens = _tokens(getattr(row, "category", None))
    if category_tokens:
        return " ".join(sorted(category_tokens)[:3])
    fallback_tokens = _tokens(getattr(row, "title", None))
    if fallback_tokens:
        return " ".join(sorted(fallback_tokens)[:3])
    return "general"


def _is_sensitive_request(row: MarketplaceRequest) -> bool:
    tokens = _tokens(
        getattr(row, "category", None),
        getattr(row, "title", None),
        getattr(row, "description", None),
        getattr(row, "area", None),
    )
    return bool(tokens & _SENSITIVE_TERMS)


def _tokens(*values: object) -> set[str]:
    tokens: set[str] = set()
    for value in values:
        for token in _TOKEN_PATTERN.findall(str(value or "").lower()):
            if len(token) < 3 or token in _STOP_WORDS:
                continue
            tokens.add(token)
    return tokens


def _is_live(row: MarketplaceRequest, *, now: datetime) -> bool:
    if _safe_str(getattr(row, "status", None)).lower() != OPEN_STATUS:
        return False
    expires_at = getattr(row, "expires_at", None)
    if expires_at is not None and _as_aware_utc(expires_at) < now:
        return False
    return True


def _is_protected_target(row: MarketplaceRequest) -> bool:
    return PROTECTED_TARGET_MARKER in str(getattr(row, "description", "") or "")


def _has_active_membership(db: Session, *, user_id: int, clan_id: int) -> bool:
    return (
        db.query(ClanMembership.id)
        .filter(
            ClanMembership.user_id == int(user_id),
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .first()
        is not None
    )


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


def _configured_int(name: str, default: int, *, minimum: int, maximum: int) -> int:
    raw = str(os.getenv(name, "") or "").strip()
    try:
        value = int(raw) if raw else int(default)
    except ValueError:
        value = int(default)
    return max(minimum, min(maximum, value))


def _increment(counts: dict[str, int], reason: str) -> None:
    counts[reason] = int(counts.get(reason, 0) or 0) + 1


def _safe_str(value: Any) -> str:
    return str(value or "").strip()


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _as_aware_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)
