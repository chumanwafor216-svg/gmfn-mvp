from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path


import pytest
from fastapi import HTTPException
from sqlalchemy import text

from app.api.routes import marketplace_requests
from app.core.auth import get_current_user
from app.main import app
from app.db.database import SessionLocal, engine
from app.db.models import MarketplaceRequest

ROOT = Path(__file__).resolve().parents[1]

class Obj:
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


from app.services.demand_supply_intelligence_service import (
    REASON_CAPABILITY_AREA_COMPATIBLE,
    REASON_CAPABILITY_AVAILABLE,
    REASON_CAPABILITY_MATCH,
    REASON_CAPABILITY_OWNER_DECLARED,
    REASON_ACTIVE_SUPPLY,
    REASON_AVAILABILITY_UNCONFIRMED,
    REASON_AREA_COMPATIBLE,
    REASON_CATEGORY_MATCH,
    REASON_LIVE_DEMAND,
    REASON_LISTED_OFFERING,
    REASON_PRODUCT_DESCRIPTION_MATCH,
    REASON_PRODUCT_TITLE_MATCH,
    REASON_RELEVANCE_RELIABLE,
    REASON_SAME_COMMUNITY,
    REASON_SHOP_CONTEXT_MATCH,
    demand_supply_coverage_summary,
    find_capability_recipients_for_demand,
    find_demands_for_supply,
    find_supply_for_demand,
    find_supply_for_surface_query,
    route_capability_match_notifications,
    summarize_capability_match_outcome,
)


def _seed_base() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role, gmfn_id, display_name, trust_score)
                VALUES
                    (1, 'member@example.com', 'hashed', 'member', 'GSN-U-MEMBER', 'Member One', 10),
                    (2, 'seller@example.com', 'hashed', 'member', 'GSN-U-SELLER', 'Plumbing Seller', 10),
                    (3, 'seller-two@example.com', 'hashed', 'member', 'GSN-U-SELLER2', 'Food Seller', 99),
                    (4, 'inactive@example.com', 'hashed', 'member', 'GSN-U-INACTIVE', 'Inactive Seller', 99),
                    (5, 'other@example.com', 'hashed', 'member', 'GSN-U-OTHER', 'Other Seller', 99)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clans (
                    id, name, marketplace_name, community_code, status, invite_code, invite_uses, created_at
                )
                VALUES
                    (1, 'Blessed Community', 'Blessed Marketplace', 'GMFN-C-000001', 'active', 'invite-1', 0, CURRENT_TIMESTAMP),
                    (2, 'Other Community', 'Other Marketplace', 'GMFN-C-000002', 'active', 'invite-2', 0, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES
                    (1, 1, 1, 'member', 0),
                    (2, 1, 2, 'member', 0),
                    (3, 1, 3, 'member', 0),
                    (4, 1, 4, 'member', 0),
                    (5, 2, 5, 'member', 0)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, description, is_active, created_at
                )
                VALUES
                    (10, 1, 2, 'Blessed Plumbing Shop', 'Repairs in Ajah and Lekki', 1, CURRENT_TIMESTAMP),
                    (11, 1, 3, 'Blessed Food Shop', 'Rice and food staples in Ajah', 1, CURRENT_TIMESTAMP),
                    (12, 1, 4, 'Inactive Plumbing Shop', 'Plumbing but closed', 0, CURRENT_TIMESTAMP),
                    (20, 2, 5, 'Other Plumbing Shop', 'Plumbing in another community', 1, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO user_settings (user_id, demand_opportunity_alerts_enabled)
                VALUES (2, 1)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_products (
                    id, clan_id, shop_id, seller_user_id, title, description,
                    price, currency, image_url, video_url, visibility_mode, is_active, created_at
                )
                VALUES
                    (100, 1, 10, 2, 'Emergency Plumbing Repair', 'Plumbing service for Ajah homes', '12000', 'NGN', NULL, NULL, 'community_visible', 1, CURRENT_TIMESTAMP),
                    (101, 1, 11, 3, 'Food Rice Bags', 'Food staples and rice', '25000', 'NGN', NULL, NULL, 'community_visible', 1, CURRENT_TIMESTAMP),
                    (102, 1, 10, 2, 'Dormant Plumbing Listing', 'Plumbing but unavailable', '12000', 'NGN', NULL, NULL, 'community_visible', 0, CURRENT_TIMESTAMP),
                    (103, 1, 12, 4, 'Closed Shop Plumbing', 'Plumbing from inactive shop', '12000', 'NGN', NULL, NULL, 'community_visible', 1, CURRENT_TIMESTAMP),
                    (104, 1, 10, 2, 'Private Plumbing Vault', 'Plumbing hidden in vault', '12000', 'NGN', NULL, NULL, 'vault_private', 1, CURRENT_TIMESTAMP),
                    (200, 2, 20, 5, 'Other Community Plumbing', 'Plumbing outside allowed community', '12000', 'NGN', NULL, NULL, 'community_visible', 1, CURRENT_TIMESTAMP)
                """
            )
        )


def _seed_request(
    *,
    request_id: int,
    clan_id: int = 1,
    user_id: int = 1,
    title: str = "Need urgent plumbing help",
    description: str = "Pipe leak near Ajah",
    category: str = "plumbing",
    area: str | None = "Ajah",
    status: str = "open",
    expires_delta: timedelta | None = timedelta(days=1),
) -> None:
    expires_at = None
    if expires_delta is not None:
        expires_at = datetime.now(timezone.utc) + expires_delta
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_requests (
                    id, clan_id, user_id, title, description, category, urgency,
                    area, payment_mode, allow_trust_credit, status, expires_at, created_at
                )
                VALUES (
                    :id, :clan_id, :user_id, :title, :description, :category, 'medium',
                    :area, 'cash', 0, :status, :expires_at, CURRENT_TIMESTAMP
                )
                """
            ),
            {
                "id": request_id,
                "clan_id": clan_id,
                "user_id": user_id,
                "title": title,
                "description": description,
                "category": category,
                "area": area,
                "status": status,
                "expires_at": expires_at,
            },
        )


def _seed_capability(
    *,
    capability_id: int,
    shop_id: int = 10,
    owner_description: str = "Plumbing repairs",
    availability_status: str = "available",
    scope_type: str = "locality",
    locality_name: str | None = "Ajah",
    region_name: str | None = "Lagos",
    country_code: str | None = "NG",
) -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shop_capabilities (
                    id, public_id, shop_id, owner_description, normalized_description,
                    role_code, mapping_status, claim_basis, is_active, created_by_user_id,
                    created_at, updated_at
                )
                VALUES (
                    :id, :public_id, :shop_id, :description, :normalized_description,
                    'professional_service', 'unmapped', 'owner_declared', 1, 2,
                    CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                )
                """
            ),
            {
                "id": capability_id,
                "public_id": f"GSN-CAP-{capability_id}",
                "shop_id": shop_id,
                "description": owner_description,
                "normalized_description": owner_description.lower(),
            },
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shop_capability_availability (
                    capability_id, availability_status, updated_at
                ) VALUES (:capability_id, :availability_status, CURRENT_TIMESTAMP)
                """
            ),
            {
                "capability_id": capability_id,
                "availability_status": availability_status,
            },
        )
        if scope_type:
            conn.execute(
                text(
                    """
                    INSERT INTO marketplace_shop_capability_coverage (
                        capability_id, scope_type, country_code, region_name, locality_name,
                        created_at
                    ) VALUES (
                        :capability_id, :scope_type, :country_code, :region_name,
                        :locality_name, CURRENT_TIMESTAMP
                    )
                    """
                ),
                {
                    "capability_id": capability_id,
                    "scope_type": scope_type,
                    "country_code": country_code,
                    "region_name": region_name,
                    "locality_name": locality_name,
                },
            )


def test_capability_routing_matches_available_member_in_declared_area():
    _seed_base()
    _seed_request(request_id=201)
    _seed_capability(capability_id=301)

    with SessionLocal() as db:
        matches = find_capability_recipients_for_demand(
            db,
            demand_id=201,
            current_user_id=1,
        )

    assert [match["user_id"] for match in matches] == [2]
    assert matches[0]["availability_status"] == "available"
    assert matches[0]["reason_codes"] == [
        "SAME_COMMUNITY",
        "LIVE_DEMAND",
        REASON_CAPABILITY_MATCH,
        REASON_CAPABILITY_AVAILABLE,
        REASON_CAPABILITY_OWNER_DECLARED,
        REASON_CAPABILITY_AREA_COMPATIBLE,
    ]
    assert "requester_user_id" not in matches[0]


def test_capability_routing_rejects_wrong_area_unavailable_quiet_and_protected_requests():
    _seed_base()
    _seed_request(request_id=202)
    _seed_capability(
        capability_id=302,
        availability_status="unavailable",
        locality_name="Lekki",
    )

    with SessionLocal() as db:
        assert find_capability_recipients_for_demand(
            db,
            demand_id=202,
            current_user_id=1,
        ) == []

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                UPDATE user_settings
                SET quiet_notifications = 1
                WHERE user_id = 2
                """
            )
        )
        conn.execute(
            text(
                """
                UPDATE marketplace_shop_capability_availability
                SET availability_status = 'available'
                WHERE capability_id = 302
                """
            )
        )
        conn.execute(
            text(
                """
                UPDATE marketplace_requests
                SET description = '[GSN_VISIBILITY_SCOPE:protected_target] private request'
                WHERE id = 202
                """
            )
        )

    with SessionLocal() as db:
        assert find_capability_recipients_for_demand(
            db,
            demand_id=202,
            current_user_id=1,
        ) == []


def test_capability_notifications_are_deduplicated_and_measure_actual_reply():
    _seed_base()
    _seed_request(request_id=203)
    _seed_capability(capability_id=303)

    from app.db.models import MarketplaceRequest, MarketplaceRequestResponse, User

    with SessionLocal() as db:
        demand = db.get(MarketplaceRequest, 203)
        requester = db.get(User, 1)
        first = route_capability_match_notifications(
            db,
            demand=demand,
            requester=requester,
            action_url="/app/demand-box?clan_id=1&queue=open&demand_id=203",
        )
        second = route_capability_match_notifications(
            db,
            demand=demand,
            requester=requester,
            action_url="/app/demand-box?clan_id=1&queue=open&demand_id=203",
        )
        assert first == {"eligible_match_count": 1, "notifications_created": 1}
        assert second == {"eligible_match_count": 1, "notifications_created": 0}

        db.add(
            MarketplaceRequestResponse(
                marketplace_request_id=203,
                author_user_id=2,
                recipient_user_id=1,
                client_response_id="capability-reply-203",
                text="I can help and will confirm the price shortly.",
            )
        )
        db.commit()
        outcome = summarize_capability_match_outcome(db, demand_id=203)

    assert outcome["matched_recipient_count"] == 1
    assert outcome["responded_recipient_count"] == 1
    assert outcome["response_rate"] == 1.0
    assert outcome["buyer_received_non_empty_response"] is True
    assert outcome["useful_response_confirmed"] is False
    with engine.begin() as conn:
        assert conn.execute(
            text(
                """
                SELECT COUNT(*) FROM notifications
                WHERE kind = 'demand_capability_match' AND user_id = 2
                """
            )
        ).scalar_one() == 1


def test_buyer_outcome_separates_reply_usefulness_and_completion():
    _seed_base()
    _seed_request(request_id=205)
    _seed_capability(capability_id=306)

    from app.db.models import MarketplaceRequest, MarketplaceRequestResponse, User
    from app.schemas.marketplace_requests import MarketplaceRequestBuyerOutcomeCreate

    with SessionLocal() as db:
        demand = db.get(MarketplaceRequest, 205)
        requester = db.get(User, 1)
        route_capability_match_notifications(
            db,
            demand=demand,
            requester=requester,
            action_url="/app/demand-box?clan_id=1&queue=open&demand_id=205",
        )
        response = MarketplaceRequestResponse(
            marketplace_request_id=205,
            author_user_id=2,
            recipient_user_id=1,
            client_response_id="capability-reply-205",
            text="I can help with this repair.",
        )
        db.add(response)
        db.commit()
        db.refresh(response)

        still_looking = marketplace_requests.record_marketplace_request_capability_match_outcome(
            MarketplaceRequestBuyerOutcomeCreate(
                outcome="still_looking",
                response_id=response.id,
            ),
            request_id=205,
            db=db,
            current_user=requester,
        )
        assert still_looking["buyer_outcome"] == "still_looking"
        assert still_looking["useful_response_confirmed"] is False
        assert still_looking["reply_status"] == "reply_received"
        assert still_looking["buyer_outcome_response_origin"] == "notified_provider"

        helpful = marketplace_requests.record_marketplace_request_capability_match_outcome(
            MarketplaceRequestBuyerOutcomeCreate(
                outcome="helpful",
                response_id=response.id,
            ),
            request_id=205,
            db=db,
            current_user=requester,
        )
        assert helpful["buyer_outcome"] == "helpful"
        assert helpful["useful_response_confirmed"] is True
        assert helpful["buyer_outcome_response_origin"] == "notified_provider"

        demand.status = "fulfilled"
        db.commit()
        completed = summarize_capability_match_outcome(db, demand_id=205)

    assert completed["transaction_status"] == "fulfilled_not_evidenced"
    assert completed["fulfilled_request"] is True
    assert completed["evidenced_transaction"] is False
    assert completed["completed_transaction"] is False


def test_public_reply_is_counted_without_capability_notification():
    _seed_base()
    _seed_request(request_id=204)

    from app.db.models import MarketplaceRequestResponse

    with SessionLocal() as db:
        db.add(
            MarketplaceRequestResponse(
                marketplace_request_id=204,
                author_user_id=2,
                recipient_user_id=1,
                client_response_id="public-reply-204",
                text="The public reply is available.",
            )
        )
        db.commit()
        outcome = summarize_capability_match_outcome(db, demand_id=204)

    assert outcome["matched_recipient_count"] == 0
    assert outcome["responded_recipient_count"] == 1
    assert outcome["response_rate"] == 0.0
    assert outcome["buyer_received_non_empty_response"] is True
    assert outcome["match_status"] == "no_match"
    assert outcome["reply_status"] == "reply_received"

    from app.db.models import MarketplaceRequestResponse, User
    from app.schemas.marketplace_requests import MarketplaceRequestBuyerOutcomeCreate

    with SessionLocal() as db:
        requester = db.get(User, 1)
        response = db.query(MarketplaceRequestResponse).filter(
            MarketplaceRequestResponse.marketplace_request_id == 204,
        ).one()
        helpful = marketplace_requests.record_marketplace_request_capability_match_outcome(
            MarketplaceRequestBuyerOutcomeCreate(
                outcome="helpful",
                response_id=response.id,
            ),
            request_id=204,
            db=db,
            current_user=requester,
        )
        assert helpful["buyer_outcome"] == "helpful"
        assert helpful["buyer_outcome_response_origin"] == "organic_reply"


def test_demandbox_creation_routes_only_to_capability_eligible_members():
    _seed_base()
    _seed_capability(capability_id=304)

    from app.db.models import User
    from app.schemas.marketplace_requests import MarketplaceRequestCreate

    with SessionLocal() as db:
        response = marketplace_requests.create_marketplace_request(
            MarketplaceRequestCreate(
                clan_id=1,
                title="Need urgent plumbing help",
                description="Pipe leak near Ajah",
                category="plumbing",
                area="Ajah",
            ),
            db=db,
            current_user=db.get(User, 1),
        )

    assert response.id == 1
    with engine.begin() as conn:
        notifications = conn.execute(
            text(
                """
                SELECT user_id, kind
                FROM notifications
                ORDER BY id ASC
                """
            )
        ).mappings().all()

    assert [dict(row) for row in notifications] == [
        {"user_id": 2, "kind": "demand_capability_match"},
        {"user_id": 1, "kind": "demand_posted"},
    ]


def test_demandbox_http_creation_matches_declared_capability_and_reads_outcome(
    client,
):
    _seed_base()
    _seed_capability(capability_id=305)

    selected_user = {"value": Obj(id=1, email="member@example.com", role="member")}
    app.dependency_overrides[get_current_user] = lambda: selected_user["value"]

    try:
        created = client.post(
            "/marketplace/requests",
            json={
                "clan_id": 1,
                "title": "Need urgent plumbing help",
                "description": "Pipe leak near Ajah",
                "category": "plumbing",
                "area": "Ajah",
            },
        )
        assert created.status_code == 200, created.text
        request_id = int(created.json()["id"])

        outcome = client.get(
            f"/marketplace/requests/{request_id}/capability-match-outcome"
        )
        assert outcome.status_code == 200, outcome.text
        assert outcome.json()["matched_recipient_count"] == 1

        selected_user["value"] = Obj(
            id=2,
            email="seller@example.com",
            role="member",
        )
        notifications = client.get("/notifications/me?limit=20")
        assert notifications.status_code == 200, notifications.text
        matches = [
            item
            for item in notifications.json()["items"]
            if item["kind"] == "demand_capability_match"
            and f"demand_id={request_id}" in item["action_url"]
        ]
        assert len(matches) == 1
    finally:
        app.dependency_overrides.pop(get_current_user, None)


def test_same_community_demand_finds_active_category_supply_with_reason_codes():
    _seed_base()
    _seed_request(request_id=1)

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=1, current_user_id=1)

    assert [match["product_id"] for match in matches] == [100]
    assert matches[0]["reason_codes"] == [
        REASON_SAME_COMMUNITY,
        REASON_LIVE_DEMAND,
        REASON_ACTIVE_SUPPLY,
        REASON_CATEGORY_MATCH,
        REASON_LISTED_OFFERING,
        REASON_AVAILABILITY_UNCONFIRMED,
        REASON_AREA_COMPATIBLE,
        REASON_PRODUCT_TITLE_MATCH,
        REASON_PRODUCT_DESCRIPTION_MATCH,
        REASON_SHOP_CONTEXT_MATCH,
        REASON_RELEVANCE_RELIABLE,
    ]
    assert "seller_user_id" not in matches[0]
    assert "requester_user_id" not in matches[0]


def test_wrong_category_and_inactive_private_or_cross_community_supply_are_excluded():
    _seed_base()
    _seed_request(request_id=1)

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=1, current_user_id=1)

    product_ids = {match["product_id"] for match in matches}
    assert 100 in product_ids
    assert 101 not in product_ids
    assert 102 not in product_ids
    assert 103 not in product_ids
    assert 104 not in product_ids
    assert 200 not in product_ids


def test_closed_or_expired_demand_is_not_matched():
    _seed_base()
    _seed_request(request_id=1, status="fulfilled")
    _seed_request(request_id=2, status="cancelled")
    _seed_request(request_id=3, status="open", expires_delta=timedelta(hours=-1))

    with SessionLocal() as db:
        assert find_supply_for_demand(db, demand_id=1, current_user_id=1) == []
        assert find_supply_for_demand(db, demand_id=2, current_user_id=1) == []
        assert find_supply_for_demand(db, demand_id=3, current_user_id=1) == []


def test_non_member_cannot_see_other_community_demand_matches():
    _seed_base()
    _seed_request(request_id=1, clan_id=2, user_id=4)

    with SessionLocal() as db:
        assert find_supply_for_demand(db, demand_id=1, current_user_id=1) == []


def test_paid_spotlight_and_trust_posture_do_not_alter_organic_matching():
    _seed_base()
    _seed_request(request_id=1)
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO feature_entitlements (
                    id, owner_user_id, clan_id, shop_id, feature_code, plan_code,
                    quantity_total, quantity_used, status, starts_at, expires_at,
                    revoked_at, payment_reference, created_at, updated_at
                )
                VALUES (
                    1, 3, 1, 11, 'spotlight_priority', 'spotlight_credit_pack',
                    10, 0, 'active', CURRENT_TIMESTAMP, NULL,
                    NULL, 'paid-food-spotlight', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                )
                """
            )
        )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=1, current_user_id=1)

    assert [match["product_id"] for match in matches] == [100]
    assert all("TRUST" not in code and "CCI" not in code for match in matches for code in match["reason_codes"])


def test_supply_to_demand_reciprocal_query_uses_same_rules():
    _seed_base()
    _seed_request(request_id=1)
    _seed_request(request_id=2, category="food", title="Need food", description="Need rice")

    with SessionLocal() as db:
        plumbing_matches = find_demands_for_supply(db, product_id=100, current_user_id=1)
        food_matches = find_demands_for_supply(db, product_id=101, current_user_id=1)

    assert [match["demand_id"] for match in plumbing_matches] == [1]
    assert [match["demand_id"] for match in food_matches] == [2]


def test_coverage_summary_counts_visible_live_demands_with_supply_matches():
    _seed_base()
    _seed_request(request_id=1)
    _seed_request(request_id=2, category="tailoring", title="Need tailoring")
    _seed_request(request_id=3, status="fulfilled")

    with SessionLocal() as db:
        summary = demand_supply_coverage_summary(db, current_user_id=1, clan_id=1)

    assert summary == {
        "visible_live_demands": 2,
        "demands_with_plausible_supply": 1,
        "demands_without_plausible_supply": 1,
        "sample_matched_demand_ids": [1],
        "sample_unmatched_demand_ids": [2],
        "sample_match_count": 1,
        "instrumentation_scope": "same_community_visible_live_demands",
    }


def _seed_product(
    *,
    product_id: int,
    title: str,
    description: str,
    shop_id: int = 10,
    seller_user_id: int = 2,
    created_at: datetime | None = None,
) -> None:
    created_at = created_at or datetime.now(timezone.utc)
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_products (
                    id, clan_id, shop_id, seller_user_id, title, description,
                    price, currency, image_url, video_url, visibility_mode, is_active, created_at
                )
                VALUES (
                    :id, 1, :shop_id, :seller_user_id, :title, :description,
                    '10000', 'NGN', NULL, NULL, 'community_visible', 1, :created_at
                )
                """
            ),
            {
                "id": product_id,
                "shop_id": shop_id,
                "seller_user_id": seller_user_id,
                "title": title,
                "description": description,
                "created_at": created_at,
            },
        )


def test_service_text_matching_handles_painter_painting_without_new_taxonomy():
    _seed_base()
    _seed_product(
        product_id=300,
        title="Room Painter Service",
        description="Interior painting for rooms and flats",
    )
    _seed_request(
        request_id=30,
        title="Need a painter",
        description="One small room needs painting",
        category="painting",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=30, current_user_id=1)

    assert [match["product_id"] for match in matches] == [300]
    assert REASON_CATEGORY_MATCH in matches[0]["reason_codes"]


def test_service_text_matching_handles_tutor_tutoring_with_metadata_prefixes():
    _seed_base()
    _seed_product(
        product_id=301,
        title="[BLOCK:2] Maths Tutoring",
        description="[LABEL:Weekend] Tutor support for exam preparation",
    )
    _seed_request(
        request_id=31,
        title="Need a maths tutor",
        description="Looking for tutoring after school",
        category="services",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=31, current_user_id=1)

    assert [match["product_id"] for match in matches] == [301]


def test_service_text_matching_handles_accountant_accounting():
    _seed_base()
    _seed_product(
        product_id=302,
        title="Small Business Accounting",
        description="Accountant service for records and tax preparation",
    )
    _seed_request(
        request_id=32,
        title="Need an accountant",
        description="Accounting help for a small shop",
        category="accountant",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=32, current_user_id=1)

    assert [match["product_id"] for match in matches] == [302]


def test_generic_category_uses_legitimate_demand_text_but_not_unrelated_service():
    _seed_base()
    _seed_product(
        product_id=303,
        title="Room Painting Service",
        description="Painter available for small rooms",
    )
    _seed_product(
        product_id=304,
        title="Math Tutor Service",
        description="Tutoring for junior students",
    )
    _seed_request(
        request_id=33,
        title="Need a painter",
        description="Painting for one bedroom",
        category="home services",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=33, current_user_id=1)

    assert [match["product_id"] for match in matches] == [303]


def test_stop_words_alone_cannot_create_a_demand_supply_match():
    _seed_base()
    _seed_product(
        product_id=305,
        title="The Good Community Service",
        description="General offer for the community",
    )
    _seed_request(
        request_id=34,
        title="Need the and with",
        description="General community service request",
        category="the and with general service",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=34, current_user_id=1)

    assert matches == []


def test_realistic_plumber_request_orders_title_then_description_then_shop_only():
    _seed_base()
    _seed_product(
        product_id=310,
        title="Emergency Plumber",
        description="Pipe and tap repairs",
        created_at=datetime.now(timezone.utc) - timedelta(days=45),
    )
    _seed_product(
        product_id=311,
        title="Home maintenance call-out",
        description="Plumber for leaking pipes",
    )
    _seed_product(
        product_id=312,
        title="General household help",
        description="Call to discuss the work",
    )
    _seed_product(
        product_id=313,
        title="Mobile mechanic",
        description="Vehicle repair and servicing",
        shop_id=11,
        seller_user_id=3,
    )
    _seed_request(
        request_id=35,
        title="Need a plumber",
        description="Leaking pipe under the sink",
        category="Repairs",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=35, current_user_id=1)

    assert [match["product_id"] for match in matches] == [310, 100, 311]
    assert REASON_RELEVANCE_RELIABLE in matches[0]["reason_codes"]
    assert REASON_PRODUCT_TITLE_MATCH in matches[0]["reason_codes"]
    assert REASON_RELEVANCE_RELIABLE in matches[2]["reason_codes"]
    assert REASON_PRODUCT_DESCRIPTION_MATCH in matches[2]["reason_codes"]
    assert 312 not in [match["product_id"] for match in matches]
    assert 313 not in [match["product_id"] for match in matches]


@pytest.mark.parametrize(
    ("request_title", "product_title"),
    [
        ("Need mechanics", "Local mechanic service"),
        ("Need vegetables", "Fresh vegetable basket"),
    ],
)
def test_safe_plural_variations_match_without_fuzzy_guessing(request_title, product_title):
    _seed_base()
    _seed_product(product_id=320, title=product_title, description="Available to order")
    _seed_request(
        request_id=36,
        title=request_title,
        description="Please contact me",
        category="Other",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=36, current_user_id=1)

    assert [match["product_id"] for match in matches] == [320]
    assert REASON_RELEVANCE_RELIABLE in matches[0]["reason_codes"]


def test_ogili_request_prefers_ogili_and_does_not_promote_unrelated_food():
    _seed_base()
    _seed_product(product_id=330, title="Ogili seasoning", description="Traditional ogili wrap")
    _seed_product(product_id=331, title="Vegetable basket", description="Ugu and spinach")
    _seed_request(
        request_id=37,
        title="Need ogili",
        description="One small wrap",
        category="Food",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=37, current_user_id=1)

    assert [match["product_id"] for match in matches] == [330]


def test_ambiguous_ogiri_spelling_is_not_silently_treated_as_ogili():
    _seed_base()
    _seed_product(product_id=340, title="Ogili seasoning", description="Traditional ogili wrap")
    _seed_request(
        request_id=38,
        title="Need ogiri",
        description="One small wrap",
        category="Food",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=38, current_user_id=1)

    assert matches == []


def test_result_limit_is_applied_after_relevance_ordering():
    _seed_base()
    _seed_product(product_id=350, title="General household help", description="Plumber details in shop")
    _seed_product(product_id=351, title="Emergency plumber", description="Pipe leak repair")
    _seed_product(product_id=352, title="Plumber call-out", description="Sink and tap repair")
    _seed_request(
        request_id=39,
        title="Need plumber",
        description="Pipe leak",
        category="Repairs",
        area=None,
    )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=39, current_user_id=1, limit=2)

    assert [match["product_id"] for match in matches] == [351, 100]
    assert 350 not in [match["product_id"] for match in matches]


def test_intelligence_service_does_not_depend_on_paid_or_trust_ranking_engines():
    source = (ROOT / "app/services/demand_supply_intelligence_service.py").read_text()
    lowered = source.lower()

    assert "featureentitlement" not in source
    assert "marketplacebroadcast" not in source
    assert "spotlight" not in lowered
    assert "trust_score" not in lowered
    assert "cci" not in lowered


def _table_count(table_name: str) -> int:
    with engine.begin() as conn:
        return int(conn.execute(text(f"SELECT COUNT(*) FROM {table_name}")).scalar_one())


def _route_user(user_id: int) -> Obj:
    return Obj(id=user_id, email=f"user-{user_id}@example.com", role="member")


def test_demand_supply_read_api_returns_authorised_matches_without_private_contacts():
    _seed_base()
    _seed_request(request_id=40)

    with SessionLocal() as db:
        result = marketplace_requests.get_marketplace_request_supply_matches(
            request_id=40,
            db=db,
            current_user=_route_user(1),
            limit=10,
        )

    data = result.model_dump()
    assert data["request_id"] == 40
    assert data["count"] == 1
    assert data["matches"][0]["product_id"] == 100
    assert data["matches"][0]["shop_id"] == 10
    assert data["matches"][0]["public_shop_path"] == (
        "/shop/GSN-U-SELLER?product_id=100&clan_id=1&gsn_source=demand_box_match"
    )
    assert data["matches"][0]["reason_codes"] == [
        REASON_SAME_COMMUNITY,
        REASON_LIVE_DEMAND,
        REASON_ACTIVE_SUPPLY,
        REASON_CATEGORY_MATCH,
        REASON_LISTED_OFFERING,
        REASON_AVAILABILITY_UNCONFIRMED,
        REASON_AREA_COMPATIBLE,
        REASON_PRODUCT_TITLE_MATCH,
        REASON_PRODUCT_DESCRIPTION_MATCH,
        REASON_SHOP_CONTEXT_MATCH,
        REASON_RELEVANCE_RELIABLE,
    ]
    assert "seller_user_id" not in data["matches"][0]
    assert "requester_user_id" not in data["matches"][0]
    assert "trust" not in str(data["matches"][0]).lower()
    assert "cci" not in str(data["matches"][0]).lower()


def test_demand_supply_read_api_empty_match_is_normal_200():
    _seed_base()
    _seed_request(request_id=41, category="tailoring", title="Need tailoring")

    with SessionLocal() as db:
        result = marketplace_requests.get_marketplace_request_supply_matches(
            request_id=41,
            db=db,
            current_user=_route_user(1),
            limit=10,
        )

    assert result.count == 0
    assert result.matches == []


def test_demand_supply_read_api_does_not_probe_inaccessible_or_closed_demand():
    _seed_base()
    _seed_request(request_id=42, clan_id=2, user_id=5)
    _seed_request(request_id=43, status="fulfilled")
    _seed_request(request_id=44, status="cancelled")
    _seed_request(request_id=45, status="open", expires_delta=timedelta(hours=-1))

    with SessionLocal() as db:
        for request_id in [42, 43, 44, 45]:
            with pytest.raises(HTTPException) as exc:
                marketplace_requests.get_marketplace_request_supply_matches(
                    request_id=request_id,
                    db=db,
                    current_user=_route_user(1),
                    limit=10,
                )
            assert exc.value.status_code == 404


def test_demand_supply_read_api_preserves_protected_target_visibility():
    _seed_base()
    _seed_request(
        request_id=46,
        title="Need plumbing help from @GSN-U-SELLER",
        description="[GSN_VISIBILITY_SCOPE:protected_target]\n\nPrivate ask for @GSN-U-SELLER",
        category="plumbing",
    )

    with SessionLocal() as db:
        target_result = marketplace_requests.get_marketplace_request_supply_matches(
            request_id=46,
            db=db,
            current_user=_route_user(2),
            limit=10,
        )
        with pytest.raises(HTTPException) as exc:
            marketplace_requests.get_marketplace_request_supply_matches(
                request_id=46,
                db=db,
                current_user=_route_user(3),
                limit=10,
            )

    assert target_result.count == 1
    assert target_result.matches[0].product_id == 100
    assert exc.value.status_code == 404


def test_supply_to_demand_read_api_reuses_reciprocal_matching_boundary():
    _seed_base()
    _seed_request(request_id=47)
    _seed_request(request_id=48, category="food", title="Need food")

    with SessionLocal() as db:
        result = marketplace_requests.get_supply_demand_matches(
            product_id=100,
            db=db,
            current_user=_route_user(1),
            limit=10,
        )
        with pytest.raises(HTTPException) as exc:
            marketplace_requests.get_supply_demand_matches(
                product_id=104,
                db=db,
                current_user=_route_user(1),
                limit=10,
            )

    assert result.product_id == 100
    assert [match.demand_id for match in result.matches] == [47]
    assert exc.value.status_code == 404


def test_demand_supply_match_read_does_not_create_notifications_or_trust_events():
    _seed_base()
    _seed_request(request_id=49)
    before_notifications = _table_count("notifications")
    before_trust_events = _table_count("trust_events")

    with SessionLocal() as db:
        marketplace_requests.get_marketplace_request_supply_matches(
            request_id=49,
            db=db,
            current_user=_route_user(1),
            limit=10,
        )

    assert _table_count("notifications") == before_notifications
    assert _table_count("trust_events") == before_trust_events


def test_demand_supply_attention_events_are_attention_only(client):
    _seed_base()
    _seed_request(request_id=50)
    payloads = [
        {
            "event_type": "match_available",
            "shop_id": 10,
            "product_id": 100,
            "clan_id": 1,
            "source": "demand_box_intelligence",
            "client_event_id": "match-available-50-100",
        },
        {
            "event_type": "matches_opened",
            "shop_id": 10,
            "product_id": 100,
            "clan_id": 1,
            "source": "demand_box_intelligence",
            "client_event_id": "matches-opened-50-100",
        },
        {
            "event_type": "supply_opened",
            "shop_id": 10,
            "product_id": 100,
            "clan_id": 1,
            "source": "demand_box_intelligence",
            "client_event_id": "supply-opened-50-100",
        },
    ]

    for payload in payloads:
        response = client.post("/marketplace/analytics/attention", json=payload)
        assert response.status_code == 200, response.text
        assert response.json()["recorded"] is True

    assert _table_count("marketplace_attention_events") == 3
    assert _table_count("notifications") == 0
    assert _table_count("trust_events") == 0


def test_demand_supply_trade_handoff_does_not_create_until_start_record(client, override_current_user_user):
    _seed_base()
    _seed_request(request_id=60)

    assert _table_count("protected_trade_records") == 0
    assert _table_count("protected_trade_events") == 0
    assert _table_count("trust_events") == 0

    matches_response = client.get("/marketplace/requests/60/supply-matches?limit=10")
    assert matches_response.status_code == 200, matches_response.text
    assert matches_response.json()["count"] == 1
    assert _table_count("protected_trade_records") == 0

    handoff_response = client.get(
        "/marketplace/requests/60/supply-matches/100/trade-handoff?shop_id=10"
    )
    assert handoff_response.status_code == 200, handoff_response.text
    handoff = handoff_response.json()
    assert handoff["source_marker"] == "demand_supply_match"
    assert handoff["product_id"] == 100
    assert handoff["shop_id"] == 10
    assert "seller_user_id" not in handoff
    assert "requester_user_id" not in handoff
    assert _table_count("protected_trade_records") == 0

    attention_response = client.post(
        "/marketplace/analytics/attention",
        json={
            "event_type": "supply_opened",
            "shop_id": 10,
            "product_id": 100,
            "clan_id": 1,
            "source": "demand_box_intelligence",
            "client_event_id": "supply-opened-60-100",
        },
    )
    assert attention_response.status_code == 200, attention_response.text
    assert _table_count("protected_trade_records") == 0

    app.dependency_overrides[get_current_user] = lambda: Obj(id=2, email="seller@example.com", role="user")

    create_response = client.post(
        "/protected-trades",
        json={
            "clan_id": 1,
            "participant_role": "seller",
            "source_demand_id": 60,
            "source_match_product_id": 100,
            "source_match_shop_id": 10,
            "source_match_reason_codes": handoff["reason_codes"],
            "item_title": handoff["item_title"],
            "terms_summary": "Requester and provider agreed to inspect the plumbing issue before any payment.",
            "currency": "NGN",
            "meta": {
                "source": "demand_supply_match",
                "not_recommendation": True,
                "not_endorsement": True,
                "not_payment_proof": True,
            },
        },
    )
    assert create_response.status_code == 201, create_response.text
    created = create_response.json()
    assert created["buyer_user_id"] == 1
    assert created["seller_user_id"] == 2
    assert created["shop_id"] == 10
    assert created["product_id"] == 100
    assert created["amount"] is None
    assert created["meta"]["source"] == "demand_supply_match"
    assert created["meta"]["source_demand_id"] == 60
    assert created["meta"]["source_match_product_id"] == 100
    assert created["meta"]["source_match_shop_id"] == 10
    assert created["meta"]["not_recommendation"] is True
    assert created["meta"]["not_endorsement"] is True
    assert created["meta"]["not_payment_proof"] is True
    assert _table_count("protected_trade_records") == 1
    assert _table_count("protected_trade_events") == 2

    with SessionLocal() as db:
        rows = db.execute(text("SELECT event_type, meta_json FROM trust_events ORDER BY id ASC")).fetchall()
    assert [row[0] for row in rows] == ["protected_trade.created", "protected_trade.terms.issued"]
    assert "demand_supply_match" in (rows[0][1] or "")


def test_demand_supply_trade_handoff_rejects_tampered_or_inaccessible_context(client, override_current_user_user):
    _seed_base()
    _seed_request(request_id=61)
    _seed_request(
        request_id=62,
        user_id=2,
        description="[GSN_VISIBILITY_SCOPE:protected_target] private plumbing request",
    )

    tampered_shop = client.post(
        "/protected-trades",
        json={
            "clan_id": 1,
            "participant_role": "seller",
            "source_demand_id": 61,
            "source_match_product_id": 100,
            "source_match_shop_id": 11,
            "item_title": "Emergency Plumbing Repair",
            "terms_summary": "Tampered shop should not create evidence.",
            "currency": "NGN",
        },
    )
    assert tampered_shop.status_code == 403, tampered_shop.text

    protected_target = client.get(
        "/marketplace/requests/62/supply-matches/100/trade-handoff?shop_id=10"
    )
    assert protected_target.status_code == 404, protected_target.text

    inaccessible_create = client.post(
        "/protected-trades",
        json={
            "clan_id": 1,
            "participant_role": "seller",
            "source_demand_id": 62,
            "source_match_product_id": 100,
            "source_match_shop_id": 10,
            "item_title": "Emergency Plumbing Repair",
            "terms_summary": "Protected target should not create evidence.",
            "currency": "NGN",
        },
    )
    assert inaccessible_create.status_code == 403, inaccessible_create.text
    assert _table_count("protected_trade_records") == 0
    assert _table_count("trust_events") == 0


def test_persisted_vault_purchase_intention_allows_exact_private_trade_handoff(
    client,
    override_current_user_user,
):
    _seed_base()
    _seed_request(
        request_id=64,
        title="Purchase request: Private Plumbing Vault",
        description=(
            "Purchase request: Private Plumbing Vault\n"
            "Shop: Blessed Plumbing Shop\n"
            "Quantity: 2\n"
            "Fulfilment: Collection\n"
            "[GSN_VISIBILITY_SCOPE:protected_target] @GSN-U-SELLER"
        ),
        category="buying",
    )
    detail = "purchase_intention:v1:" + json.dumps(
        {
            "product_id": 104,
            "shop_id": 10,
            "intent_type": "buy_now",
            "quantity": 2,
            "fulfilment_method": "collection",
            "origin_source": "vault",
            "status": "purchase_requested",
            "unit_price": "12000",
            "currency": "NGN",
        },
        separators=(",", ":"),
    )
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_request_activities (
                    marketplace_request_id, actor_user_id, event_type, detail, created_at
                ) VALUES (
                    64, 1, 'purchase_intention_created', :detail, CURRENT_TIMESTAMP
                )
                """
            ),
            {"detail": detail},
        )

    app.dependency_overrides[get_current_user] = lambda: Obj(
        id=2,
        email="seller@example.com",
        role="user",
    )
    handoff_response = client.get(
        "/marketplace/requests/64/supply-matches/104/trade-handoff?shop_id=10"
    )
    assert handoff_response.status_code == 200, handoff_response.text
    handoff = handoff_response.json()
    assert handoff["product_id"] == 104
    assert handoff["shop_id"] == 10
    assert handoff["reason_codes"][-2:] == [
        "PERSISTED_PURCHASE_INTENTION",
        "VAULT_ORIGIN",
    ]
    assert _table_count("protected_trade_records") == 0

    created = client.post(
        "/protected-trades",
        json={
            "clan_id": 1,
            "participant_role": "seller",
            "source_demand_id": 64,
            "source_match_product_id": 104,
            "source_match_shop_id": 10,
            "source_match_reason_codes": handoff["reason_codes"],
            "item_title": handoff["item_title"],
            "terms_summary": "Collection place and time must be confirmed in the private conversation.",
            "currency": "NGN",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["buyer_user_id"] == 1
    assert created.json()["seller_user_id"] == 2
    assert created.json()["product_id"] == 104
    assert _table_count("protected_trade_records") == 1


def test_persisted_vault_purchase_intention_rejects_tampering_and_nonparticipants(
    client,
    override_current_user_user,
):
    _seed_base()
    _seed_request(
        request_id=65,
        title="Purchase request: Private Plumbing Vault",
        description="[GSN_VISIBILITY_SCOPE:protected_target] @GSN-U-SELLER",
        category="buying",
    )
    detail = "purchase_intention:v1:" + json.dumps(
        {
            "product_id": 104,
            "shop_id": 10,
            "intent_type": "buy_now",
            "quantity": 1,
            "fulfilment_method": "collection",
            "origin_source": "vault",
            "status": "purchase_requested",
        },
        separators=(",", ":"),
    )
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_request_activities (
                    marketplace_request_id, actor_user_id, event_type, detail, created_at
                ) VALUES (
                    65, 1, 'purchase_intention_created', :detail, CURRENT_TIMESTAMP
                )
                """
            ),
            {"detail": detail},
        )

    app.dependency_overrides[get_current_user] = lambda: Obj(
        id=5,
        email="other@example.com",
        role="user",
    )
    nonparticipant = client.get(
        "/marketplace/requests/65/supply-matches/104/trade-handoff?shop_id=10"
    )
    assert nonparticipant.status_code == 404, nonparticipant.text

    app.dependency_overrides[get_current_user] = lambda: Obj(
        id=2,
        email="seller@example.com",
        role="user",
    )
    wrong_product = client.get(
        "/marketplace/requests/65/supply-matches/100/trade-handoff?shop_id=10"
    )
    assert wrong_product.status_code == 404, wrong_product.text
    wrong_shop = client.get(
        "/marketplace/requests/65/supply-matches/104/trade-handoff?shop_id=11"
    )
    assert wrong_shop.status_code == 404, wrong_shop.text
    assert _table_count("protected_trade_records") == 0


def test_demand_supply_seller_contact_is_requester_only_and_read_only(
    client,
    override_current_user_user,
):
    _seed_base()
    _seed_request(request_id=63)
    with engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE marketplace_shops SET whatsapp_number = '+2348012345678' WHERE id = 10"
            )
        )

    before_notifications = _table_count("notifications")
    before_trade_records = _table_count("protected_trade_records")
    before_trust_events = _table_count("trust_events")

    response = client.get(
        "/marketplace/requests/63/supply-matches/100/seller-contact?shop_id=10"
    )

    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "private, no-store"
    body = response.json()
    assert body["demand_id"] == 63
    assert body["product_id"] == 100
    assert body["shop_id"] == 10
    assert body["seller_user_id"] == 2
    assert body["seller_is_gsn_member"] is True
    assert body["contact_available"] is True
    assert body["whatsapp_number"] == "+2348012345678"
    assert body["back_to_request_path"] == "/app/demand-box?demand_id=63"
    assert body["public_shop_path"].startswith("/shop/GSN-U-SELLER?")
    assert "Need urgent plumbing help" in body["prepared_message"]
    assert "Pipe leak near Ajah" in body["prepared_message"]
    assert "Emergency Plumbing Repair" in body["prepared_message"]
    assert "no agreement has been made yet" in body["prepared_message"]
    assert "requester_user_id" not in body
    assert _table_count("notifications") == before_notifications
    assert _table_count("protected_trade_records") == before_trade_records
    assert _table_count("trust_events") == before_trust_events


def test_requester_can_start_validated_private_chat_with_matched_seller(
    client,
    override_current_user_user,
):
    _seed_base()
    _seed_request(request_id=67)

    blocked_without_match = client.post(
        "/demand-box/requests/67/responses",
        data={
            "payload_json": '{"text":"Can you help?","client_response_id":"seller-chat-67-a","recipient_user_id":2}'
        },
    )
    assert blocked_without_match.status_code == 403, blocked_without_match.text

    started = client.post(
        "/demand-box/requests/67/responses",
        data={
            "payload_json": '{"text":"Can you help?","client_response_id":"seller-chat-67-b","recipient_user_id":2,"supply_product_id":100,"supply_shop_id":10}'
        },
    )
    assert started.status_code == 200, started.text
    assert started.json()["author_user_id"] == 1
    assert started.json()["recipient_user_id"] == 2
    assert started.json()["is_unread"] is False

    duplicate = client.post(
        "/demand-box/requests/67/responses",
        data={
            "payload_json": '{"text":"Duplicate","client_response_id":"seller-chat-67-b","recipient_user_id":2,"supply_product_id":100,"supply_shop_id":10}'
        },
    )
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["id"] == started.json()["id"]

    wrong_seller = client.post(
        "/demand-box/requests/67/responses",
        data={
            "payload_json": '{"text":"Wrong recipient","client_response_id":"seller-chat-67-c","recipient_user_id":3,"supply_product_id":100,"supply_shop_id":10}'
        },
    )
    assert wrong_seller.status_code == 403, wrong_seller.text


def test_matched_product_purchase_uses_existing_demand_and_restores_seller_context(
    client,
    override_current_user_user,
):
    _seed_base()
    _seed_request(request_id=68, category="Repairs")

    payload = {
        "shop_id": 10,
        "client_request_id": "demand-match-purchase-68-a",
        "intent_type": "buy_now",
        "quantity": 2,
        "fulfilment_method": "delivery",
    }
    created = client.post(
        "/marketplace/requests/68/supply-matches/100/purchase-intention",
        json=payload,
    )

    assert created.status_code == 200, created.text
    body = created.json()
    assert body["id"] == 68
    assert body["category"] == "Repairs"
    assert body["product_context"] == {
        "product_id": 100,
        "shop_id": 10,
        "product_title": "Emergency Plumbing Repair",
        "shop_name": "Blessed Plumbing Shop",
        "listed_price": "12000",
        "currency": "NGN",
        "shop_path": "/shop/GSN-U-SELLER?product_id=100&clan_id=1&gsn_source=demand_box_match_purchase",
    }
    assert body["commercial_intent"] == {
        "intent_type": "buy_now",
        "quantity": 2,
        "fulfilment_method": "delivery",
        "origin_source": "demand_box",
        "status": "purchase_requested",
        "unit_price": "12000",
        "currency": "NGN",
    }
    assert body["purchase_continuation"] == {
        "reused_existing": False,
        "current_stage": "purchase_requested",
    }
    assert _table_count("marketplace_requests") == 1
    assert _table_count("marketplace_request_responses") == 1
    assert _table_count("notifications") == 1

    replay = client.post(
        "/marketplace/requests/68/supply-matches/100/purchase-intention",
        json=payload,
    )
    assert replay.status_code == 200, replay.text
    assert replay.json()["purchase_continuation"]["reused_existing"] is True
    assert _table_count("marketplace_requests") == 1
    assert _table_count("marketplace_request_responses") == 1
    assert _table_count("notifications") == 1

    changed_terms = client.post(
        "/marketplace/requests/68/supply-matches/100/purchase-intention",
        json={**payload, "client_request_id": "demand-match-purchase-68-b", "quantity": 3},
    )
    assert changed_terms.status_code == 409, changed_terms.text
    assert "saved purchase terms" in changed_terms.json()["detail"]
    assert _table_count("marketplace_request_responses") == 1
    assert _table_count("notifications") == 1

    with SessionLocal() as db:
        notification = db.execute(
            text("SELECT action_url FROM notifications WHERE user_id = 2 ORDER BY id DESC LIMIT 1")
        ).scalar_one()
    assert notification == "/app/demand-box?clan_id=1&queue=tagged&demand_id=68&focus=conversation"

    app.dependency_overrides[get_current_user] = lambda: Obj(
        id=2,
        email="seller@example.com",
        role="user",
    )
    seller_rows = client.get(
        "/marketplace/requests?clan_id=1&status=open&limit=50"
    )
    assert seller_rows.status_code == 200, seller_rows.text
    seller_row = next(row for row in seller_rows.json() if row["id"] == 68)
    assert seller_row["product_context"]["product_id"] == 100
    assert seller_row["product_context"]["shop_id"] == 10
    assert seller_row["commercial_intent"]["quantity"] == 2
    assert seller_row["commercial_intent"]["fulfilment_method"] == "delivery"

    seller_thread = client.get("/demand-box/requests/68/responses")
    assert seller_thread.status_code == 200, seller_thread.text
    assert len(seller_thread.json()) == 1
    assert seller_thread.json()[0]["author_user_id"] == 1
    assert seller_thread.json()[0]["recipient_user_id"] == 2
    assert "No agreement or payment has been made yet" in seller_thread.json()[0]["text"]

    trade = client.post(
        "/protected-trades",
        json={
            "clan_id": 1,
            "participant_role": "seller",
            "source_demand_id": 68,
            "source_match_product_id": 100,
            "source_match_shop_id": 10,
            "item_title": "Emergency Plumbing Repair",
            "quantity": "2",
            "amount": "24000",
            "currency": "NGN",
            "terms_summary": "Delivery after the buyer accepts the final terms.",
        },
    )
    assert trade.status_code == 201, trade.text
    assert trade.json()["buyer_user_id"] == 1
    assert trade.json()["seller_user_id"] == 2
    assert trade.json()["meta"]["source_demand_id"] == 68
    assert trade.json()["meta"]["source_match_product_id"] == 100
    assert trade.json()["meta"]["source_match_shop_id"] == 10
    assert trade.json()["meta"]["source_trade_identity"] == "demand-match:68:100:10:2:1"

    repeated_trade = client.post(
        "/protected-trades",
        json={
            "clan_id": 1,
            "participant_role": "seller",
            "source_demand_id": 68,
            "source_match_product_id": 100,
            "source_match_shop_id": 10,
            "item_title": "Emergency Plumbing Repair",
            "quantity": "2",
            "amount": "24000",
            "currency": "NGN",
            "terms_summary": "Delivery after the buyer accepts the final terms.",
        },
    )
    assert repeated_trade.status_code == 201, repeated_trade.text
    assert repeated_trade.json()["id"] == trade.json()["id"]
    assert repeated_trade.json()["trade_code"] == trade.json()["trade_code"]
    assert _table_count("protected_trade_records") == 1
    assert _table_count("protected_trade_events") == 2


def test_matched_product_purchase_revalidates_price_mode_and_shop(
    client,
    override_current_user_user,
):
    _seed_base()
    _seed_request(request_id=69, category="Repairs")

    wrong_shop = client.post(
        "/marketplace/requests/69/supply-matches/100/purchase-intention",
        json={
            "shop_id": 11,
            "client_request_id": "demand-match-purchase-69-a",
            "intent_type": "buy_now",
            "quantity": 1,
            "fulfilment_method": "collection",
        },
    )
    assert wrong_shop.status_code == 404, wrong_shop.text

    wrong_mode = client.post(
        "/marketplace/requests/69/supply-matches/100/purchase-intention",
        json={
            "shop_id": 10,
            "client_request_id": "demand-match-purchase-69-b",
            "intent_type": "request_quote",
            "quantity": 1,
            "fulfilment_method": "on_request",
        },
    )
    assert wrong_mode.status_code == 409, wrong_mode.text
    assert _table_count("marketplace_request_responses") == 0
    assert _table_count("notifications") == 0

def test_demand_supply_seller_contact_fails_closed_when_contact_is_unavailable(
    client,
    override_current_user_user,
):
    _seed_base()
    _seed_request(request_id=64)

    response = client.get(
        "/marketplace/requests/64/supply-matches/100/seller-contact?shop_id=10"
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["contact_available"] is False
    assert body["whatsapp_number"] is None
    assert body["prepared_message"]
    assert body["public_shop_path"]


def test_demand_supply_seller_contact_rejects_non_requester_and_tampering(
    client,
    override_current_user_user,
):
    _seed_base()
    _seed_request(request_id=65, user_id=2)
    _seed_request(request_id=66)
    with engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE marketplace_shops SET whatsapp_number = '+2348012345678' WHERE id = 10"
            )
        )

    non_requester = client.get(
        "/marketplace/requests/65/supply-matches/100/seller-contact?shop_id=10"
    )
    tampered = client.get(
        "/marketplace/requests/66/supply-matches/100/seller-contact?shop_id=11"
    )

    assert non_requester.status_code == 403, non_requester.text
    assert tampered.status_code == 404, tampered.text
    assert "+2348012345678" not in non_requester.text
    assert "+2348012345678" not in tampered.text

def test_demand_supply_handoff_supports_services_and_products_without_mandatory_payment(client, override_current_user_user):
    app.dependency_overrides[get_current_user] = lambda: Obj(id=2, email="seller@example.com", role="user")
    _seed_base()
    cases = [
        (70, 300, "Need painter for kitchen", "painting painter", "Painter on-site service", "Painting and painter service for homes"),
        (71, 301, "Need remote tutor", "tutoring tutor", "Remote tutor listing", "Tutoring and tutor sessions online"),
        (72, 302, "Need laptop delivered", "laptop", "Laptop delivery", "Laptop supply with delivery available"),
    ]
    for request_id, product_id, demand_title, category, product_title, product_description in cases:
        _seed_request(
            request_id=request_id,
            title=demand_title,
            description=demand_title,
            category=category,
            area=None,
        )
        with engine.begin() as conn:
            conn.execute(
                text(
                    """
                    INSERT INTO marketplace_products (
                        id, clan_id, shop_id, seller_user_id, title, description,
                        price, currency, image_url, video_url, visibility_mode, is_active, created_at
                    )
                    VALUES (:id, 1, 10, 2, :title, :description, NULL, 'NGN', NULL, NULL, 'community_visible', 1, CURRENT_TIMESTAMP)
                    """
                ),
                {"id": product_id, "title": product_title, "description": product_description},
            )

        response = client.post(
            "/protected-trades",
            json={
                "clan_id": 1,
                "participant_role": "seller",
                "source_demand_id": request_id,
                "source_match_product_id": product_id,
                "source_match_shop_id": 10,
                "item_title": product_title,
                "terms_summary": f"Requester and provider agreed the next step for {product_title}.",
                "currency": "NGN",
            },
        )
        assert response.status_code == 201, response.text
        created = response.json()
        assert created["amount"] is None
        assert created["buyer_user_id"] == 1
        assert created["seller_user_id"] == 2
        assert created["product_id"] == product_id
        assert created["meta"]["source"] == "demand_supply_match"

    assert _table_count("protected_trade_records") == 3
    assert _table_count("protected_trade_events") == 6
    assert _table_count("trust_events") == 6
def test_taxonomy_relationships_keep_exact_supply_first_and_complements_separate():
    _seed_base()
    _seed_request(
        request_id=501,
        title="Need nails",
        description="10mm nails",
        category="nails",
        area=None,
    )
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_products (
                    id, clan_id, shop_id, seller_user_id, title, description,
                    price, currency, visibility_mode, is_active, created_at
                ) VALUES
                    (105, 1, 10, 2, 'Steel nails', '10mm nails', '1000', 'NGN', 'community_visible', 1, CURRENT_TIMESTAMP),
                    (106, 1, 11, 3, 'Claw hammer', 'Heavy duty hand tool', '7000', 'NGN', 'community_visible', 1, CURRENT_TIMESTAMP),
                    (107, 1, 11, 3, 'Pliers', 'Grip and cutting tool', '4500', 'NGN', 'community_visible', 1, CURRENT_TIMESTAMP),
                    (108, 1, 11, 3, 'Unavailable hammer', 'Hammer stock is not available', '6000', 'NGN', 'community_visible', 0, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO commerce_taxonomy_releases (
                    id, public_id, version_number, status, languages_json,
                    steward_user_id, backup_steward_name, safety_reviewer_name
                ) VALUES (1, 'GSN-TAX-R-TRADE-TEST', 1, 'published', '[\"en\",\"en-NG\"]', 1, 'Backup', 'Reviewer')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO commerce_taxonomy_concepts (id, public_id, created_by_user_id)
                VALUES
                    (1, 'GSN-TAX-C-NAILS', 1),
                    (2, 'GSN-TAX-C-HAMMER', 1),
                    (3, 'GSN-TAX-C-PLIERS', 1)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO commerce_taxonomy_concept_versions (
                    id, release_id, concept_id, canonical_label, concept_kind,
                    sensitivity, lifecycle_status, sort_order, created_by_user_id
                ) VALUES
                    (1, 1, 1, 'Nails', 'product', 'standard', 'active', 0, 1),
                    (2, 1, 2, 'Hammer', 'product', 'standard', 'active', 0, 1),
                    (3, 1, 3, 'Pliers', 'product', 'standard', 'active', 0, 1)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO commerce_taxonomy_terms (
                    id, release_id, concept_id, locale, term, normalized_term,
                    term_kind, review_status, reviewed_by_user_id, reviewed_at, created_by_user_id
                ) VALUES
                    (1, 1, 1, 'en', 'nails', 'nails', 'canonical', 'approved', 1, CURRENT_TIMESTAMP, 1),
                    (2, 1, 2, 'en', 'hammer', 'hammer', 'canonical', 'approved', 1, CURRENT_TIMESTAMP, 1),
                    (3, 1, 3, 'en', 'pliers', 'pliers', 'canonical', 'approved', 1, CURRENT_TIMESTAMP, 1)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO commerce_taxonomy_relationships (
                    id, release_id, source_concept_id, target_concept_id,
                    relationship_kind, created_by_user_id
                ) VALUES
                    (1, 1, 1, 2, 'complement', 1),
                    (2, 1, 1, 3, 'complement', 1)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_product_capabilities (
                    id, product_id, concept_id, taxonomy_release_id,
                    mapping_status, mapped_by_user_id
                ) VALUES
                    (1, 105, 1, 1, 'admin_approved', 1),
                    (2, 106, 2, 1, 'admin_approved', 1),
                    (3, 107, 3, 1, 'admin_approved', 1),
                    (4, 108, 2, 1, 'admin_approved', 1)
                """
            )
        )

    with SessionLocal() as db:
        matches = find_supply_for_demand(db, demand_id=501, current_user_id=1)

    assert [item["relationship_kind"] for item in matches] == [
        "exact",
        "complement",
        "complement",
    ]
    assert [item["product_id"] for item in matches] == [105, 106, 107]
    assert [item["shop_id"] for item in matches] == [10, 11, 11]
    assert all(item["listed_price"] for item in matches)
    assert "TAXONOMY_COMPLEMENT" in matches[1]["reason_codes"]
    assert "TAXONOMY_COMPLEMENT" in matches[2]["reason_codes"]
    assert all("AVAILABILITY_UNCONFIRMED" in item["reason_codes"] for item in matches)
    with SessionLocal() as db:
        assert db.query(MarketplaceRequest).count() == 1
        api_result = marketplace_requests.get_marketplace_request_supply_matches(
            request_id=501,
            db=db,
            current_user=_route_user(1),
            limit=10,
        )
    api_data = api_result.model_dump()
    assert [item["product_id"] for item in api_data["exact_matches"]] == [105]
    assert [item["product_id"] for item in api_data["complement_matches"]] == [106, 107]
    assert api_data["substitute_matches"] == []


def test_surface_query_does_not_promote_generic_panel_to_exact_removable_panel():
    _seed_base()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_products (
                    id, clan_id, shop_id, seller_user_id, title, description,
                    price, currency, visibility_mode, is_active, created_at
                ) VALUES (
                    109, 1, 10, 2, 'EPS panel',
                    'Generic insulated EPS panel',
                    '30000', 'NGN', 'community_visible', 1, CURRENT_TIMESTAMP
                )
                """
            )
        )

    with SessionLocal() as db:
        matches = find_supply_for_surface_query(
            db,
            query="removable exterior panel",
            clan_id=1,
            current_user_id=1,
        )

    assert matches == []
