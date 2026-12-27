from __future__ import annotations

from datetime import datetime, timedelta, timezone
from urllib.parse import unquote

import pytest

from app.main import app
from app.core.auth import get_current_user
from app.api.routes import marketplace_public_discovery as public_discovery_routes
from app.db.database import SessionLocal
from app.db.models import (
    Clan,
    CommerceTaxonomyConcept,
    CommerceTaxonomyConceptVersion,
    CommerceTaxonomyRelease,
    MarketplaceProduct,
    MarketplaceProductCapability,
    MarketplacePublicDiscoveryEnquiry,
    MarketplacePublicDiscoveryGuestMessage,
    MarketplacePublicDiscoveryPublication,
    MarketplacePublicDiscoverySearchEvent,
    MarketplaceShop,
    MarketplaceShopCapability,
    MarketplaceShopCapabilityAvailability,
    MarketplaceShopCapabilityCoverage,
    MarketplaceRequest,
    MarketplaceRequestResponse,
    User,
    UserSettings,
)
from app.db.notification_models import (
    Notification,
    PublicGuestWebPushSubscription,
    WhatsAppNotificationDelivery,
)
from app.services.public_guest_continuity_service import (
    GUEST_ACCESS_LIFETIME,
    GUEST_MESSAGE_RETENTION,
    purge_expired_guest_continuity,
)


DISCOVERY_FLAG = "GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED"
PRIVACY_FLAG = "GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED"
PILOT_RESTRICTION_FLAG = "GSN_PUBLIC_DISCOVERY_PILOT_RESTRICTION_ENABLED"
PILOT_MERCHANTS = "GSN_PUBLIC_DISCOVERY_PILOT_MERCHANT_IDS"
PILOT_LISTINGS = "GSN_PUBLIC_DISCOVERY_PILOT_LISTING_IDS"


@pytest.fixture(autouse=True)
def _approved_discovery_pilot_scope(monkeypatch):
    monkeypatch.setenv(PILOT_RESTRICTION_FLAG, "true")
    monkeypatch.setenv(PILOT_MERCHANTS, "1")
    monkeypatch.setenv(PILOT_LISTINGS, "1,2,3,4,5,6")


def _seed_discovery_case() -> None:
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        owner = User(
            id=1,
            email="pytest@example.com",
            hashed_password="hashed",
            display_name="Discovery Owner",
            role="user",
            gmfn_id="GMFN-U-DISCOVERY",
            phone_e164="+447700900123",
            phone_verified_at=now,
        )
        community = Clan(id=1, name="Private Community", invite_code="DISCOVERY-COMMUNITY")
        db.add_all([owner, community])
        db.flush()
        db.add(
            UserSettings(
                user_id=1,
                show_shop_public=True,
                show_whatsapp_public=False,
                show_phone_public=False,
                show_telegram_public=False,
                whatsapp_alerts_enabled=True,
            )
        )
        shop = MarketplaceShop(
            id=1,
            clan_id=1,
            owner_user_id=1,
            name="Safe Repairs",
            description="General repair services",
            whatsapp_number="+441234567890",
            telegram_handle="private-handle",
            is_active=True,
        )
        db.add(shop)
        db.flush()
        products = [
            MarketplaceProduct(
                id=1,
                clan_id=1,
                shop_id=1,
                seller_user_id=1,
                name="Mobile phone repair",
                description="Screen and battery repair",
                price="25",
                currency="GBP",
                image_url="https://example.invalid/phone.jpg",
                visibility_mode="community_visible",
                is_active=True,
            ),
            MarketplaceProduct(
                id=2,
                clan_id=1,
                shop_id=1,
                seller_user_id=1,
                name="Legacy secret inventory",
                description="Must not be inferred",
                visibility_mode="community_visible",
                is_active=True,
            ),
            MarketplaceProduct(
                id=3,
                clan_id=1,
                shop_id=1,
                seller_user_id=1,
                name="Private vault item",
                description="Protected private offer",
                visibility_mode="vault_private",
                is_active=True,
            ),
            MarketplaceProduct(
                id=4,
                clan_id=1,
                shop_id=1,
                seller_user_id=1,
                name="Paused public item",
                visibility_mode="community_visible",
                is_active=True,
            ),
            MarketplaceProduct(
                id=5,
                clan_id=1,
                shop_id=1,
                seller_user_id=1,
                name="Expired public item",
                visibility_mode="community_visible",
                is_active=True,
            ),
        ]
        db.add_all(products)
        db.flush()
        db.add_all(
            [
                MarketplacePublicDiscoveryPublication(
                    public_id="pd_visible",
                    shop_id=1,
                    product_id=1,
                    owner_user_id=1,
                    state="published",
                    published_at=now,
                ),
                MarketplacePublicDiscoveryPublication(
                    public_id="pd_vault",
                    shop_id=1,
                    product_id=3,
                    owner_user_id=1,
                    state="published",
                    published_at=now,
                ),
                MarketplacePublicDiscoveryPublication(
                    public_id="pd_paused",
                    shop_id=1,
                    product_id=4,
                    owner_user_id=1,
                    state="paused",
                ),
                MarketplacePublicDiscoveryPublication(
                    public_id="pd_expired",
                    shop_id=1,
                    product_id=5,
                    owner_user_id=1,
                    state="published",
                    published_at=now - timedelta(days=2),
                    expires_at=now - timedelta(days=1),
                ),
            ]
        )

        release = CommerceTaxonomyRelease(
            id=1,
            public_id="taxonomy-release-v1",
            version_number=1,
            status="published",
            steward_user_id=1,
            published_by_user_id=1,
            published_at=now,
        )
        concept = CommerceTaxonomyConcept(
            id=1,
            public_id="taxonomy-phone-repair",
            created_by_user_id=1,
        )
        db.add_all([release, concept])
        db.flush()
        db.add(
            CommerceTaxonomyConceptVersion(
                release_id=1,
                concept_id=1,
                canonical_label="Phone repairs",
                concept_kind="service",
                sensitivity="standard",
                lifecycle_status="active",
                created_by_user_id=1,
            )
        )
        capability = MarketplaceShopCapability(
            id=1,
            public_id="capability-phone-repair",
            shop_id=1,
            concept_id=1,
            taxonomy_release_id=1,
            owner_description="Repairs phones and tablets",
            normalized_description="repairs phones and tablets",
            role_code="repairs",
            mapping_status="owner_selected",
            created_by_user_id=1,
        )
        db.add(capability)
        db.flush()
        db.add_all(
            [
                MarketplaceShopCapabilityAvailability(
                    capability_id=1,
                    availability_status="available",
                ),
                MarketplaceShopCapabilityCoverage(
                    capability_id=1,
                    scope_type="region",
                    country_code="GB",
                    region_name="Scotland",
                ),
                MarketplaceProductCapability(
                    product_id=1,
                    concept_id=1,
                    taxonomy_release_id=1,
                    mapping_status="owner_selected",
                    mapped_by_user_id=1,
                ),
            ]
        )
        db.commit()


def test_discovery_fails_closed_without_both_authorities(client, monkeypatch) -> None:
    monkeypatch.delenv(DISCOVERY_FLAG, raising=False)
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    response = client.get("/marketplace/public-discovery")
    assert response.status_code == 503
    assert response.json()["code"] == "PUBLIC_DISCOVERY_NOT_READY"
    assert response.headers["cache-control"].startswith("private, no-store")

    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.delenv(PRIVACY_FLAG, raising=False)
    response = client.get("/marketplace/public-discovery")
    assert response.status_code == 503


def test_discovery_fails_closed_without_valid_pilot_scope(client, monkeypatch) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    monkeypatch.setenv(PILOT_RESTRICTION_FLAG, "true")
    monkeypatch.setenv(PILOT_MERCHANTS, "1,invalid")
    monkeypatch.setenv(PILOT_LISTINGS, "1")

    response = client.get("/marketplace/public-discovery")

    assert response.status_code == 503
    assert response.json()["code"] == "PUBLIC_DISCOVERY_NOT_READY"
    assert response.headers["cache-control"].startswith("private, no-store")


def test_anonymous_search_only_projects_eligible_publications(client, monkeypatch) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    response = client.get(
        "/marketplace/public-discovery",
        params={"q": "repair", "category": "phone", "area": "scotland"},
    )

    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["total"] == 1
    assert payload["count"] == 1
    assert payload["next_cursor"] is None
    assert payload["suggestions"] == ["Mobile phone repair", "Safe Repairs", "Phone repairs"]
    item = payload["items"][0]
    assert item["publication_id"] == "pd_visible"
    assert item["offer_name"] == "Mobile phone repair"
    assert item["categories"] == ["Phone repairs"]
    assert item["listing_kind"] == "service"
    assert item["taxonomy_concept_ids"] == [1]
    assert item["service_areas"] == ["Scotland, GB"]
    assert item["availability"] == "available"
    assert item["contact_available"] is False
    assert item["shop_path"] == "/shop/GMFN-U-DISCOVERY"
    serialized = response.text
    assert "+441234567890" not in serialized
    assert "private-handle" not in serialized
    assert "Private Community" not in serialized
    assert "Legacy secret inventory" not in serialized
    assert "Private vault item" not in serialized
    assert "Expired public item" not in serialized

    with SessionLocal() as db:
        event = db.query(MarketplacePublicDiscoverySearchEvent).one()
        assert event.query_hash
        assert event.result_count == 1
        assert event.excluded_unavailable_count == 2
        assert event.zero_result is False
        assert event.has_category_filter is True
        assert event.has_area_filter is True
        assert event.coverage_complete is True
        assert event.scan_limit_reached is False
        assert event.scanned_publication_count == 3


def test_public_pilot_excludes_unapproved_listing_from_search_and_enquiry(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    monkeypatch.setenv(PILOT_LISTINGS, "2")
    _seed_discovery_case()

    search = client.get(
        "/marketplace/public-discovery",
        params={"q": "repair", "category": "phone", "area": "scotland"},
    )
    assert search.status_code == 200
    assert search.json()["total"] == 0


def test_guest_enquiry_reaches_the_selected_seller_without_account(
    client,
    monkeypatch,
    override_current_user_user,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    response = client.post(
        "/marketplace/public-discovery/enquiries",
        json={
            "publication_id": "pd_visible",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "1 bag",
            "buyer_area": "New Haven, Enugu",
            "message": "Please tell me when I can collect it.",
        },
    )

    assert response.status_code == 201, response.text
    result = response.json()
    assert result["offer_name"] == "Mobile phone repair"
    assert result["quantity"] == "1 bag"
    assert result["buyer_area"] == "New Haven, Enugu"

    with SessionLocal() as db:
        enquiry = db.query(MarketplacePublicDiscoveryEnquiry).one()
        assert enquiry.seller_user_id == 1
        assert enquiry.product_id == 1
        assert enquiry.shop_id == 1
        assert enquiry.status == "new"
        assert enquiry.buyer_contact == "+447900000000"
        notification = (
            db.query(Notification)
            .filter(Notification.kind == "public_discovery_guest_enquiry")
            .one()
        )
        assert notification.user_id == 1
        assert notification.action_url.endswith(enquiry.public_id)
        delivery = db.query(WhatsAppNotificationDelivery).one()
        assert delivery.notification_id == notification.id
        assert delivery.user_id == 1
        assert delivery.status == "queued"

    inbox = client.get("/marketplace/public-discovery/owner/enquiries")
    assert inbox.status_code == 200, inbox.text
    assert inbox.json()["count"] == 1
    assert inbox.json()["items"][0]["enquiry_id"] == result["enquiry_id"]
    assert inbox.json()["items"][0]["offer_name"] == "Mobile phone repair"


def test_guest_enquiry_continuity_claims_into_existing_general_chat(
    client,
    monkeypatch,
    override_current_user_user,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()
    with SessionLocal() as db:
        db.add(
            User(
                id=2,
                email="buyer@example.com",
                hashed_password="hashed",
                role="user",
                gmfn_id="GMFN-U-BUYER",
                phone_e164="+447900000000",
                phone_verified_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    created = client.post(
        "/marketplace/public-discovery/enquiries",
        json={
            "publication_id": "pd_visible",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "1 bag",
            "buyer_area": "Scotland",
            "message": "Can I collect this tomorrow?",
        },
    )
    assert created.status_code == 201, created.text
    enquiry_id = created.json()["enquiry_id"]
    guest_url = created.json()["guest_access_url"]
    token = unquote(guest_url.split("#token=", 1)[1])
    headers = {"X-GSN-Guest-Token": token}

    assert client.get(f"/marketplace/public-discovery/guest/{enquiry_id}").status_code == 404
    opened = client.get(f"/marketplace/public-discovery/guest/{enquiry_id}", headers=headers)
    assert opened.status_code == 200, opened.text
    assert opened.json()["messages"] == []

    merchant_reply = client.post(
        f"/marketplace/public-discovery/owner/enquiries/{enquiry_id}/messages",
        json={"client_message_id": "merchant-reply-1", "text": "Yes, please confirm a time."},
    )
    assert merchant_reply.status_code == 201, merchant_reply.text
    guest_message = client.post(
        f"/marketplace/public-discovery/guest/{enquiry_id}/messages",
        headers=headers,
        json={"client_message_id": "guest-message-1", "text": "Tomorrow at 10am works."},
    )
    assert guest_message.status_code == 201, guest_message.text

    app.dependency_overrides[get_current_user] = lambda: User(
        id=2,
        email="buyer@example.com",
        role="user",
        phone_e164="+447900000000",
        phone_verified_at=datetime.now(timezone.utc),
    )
    try:
        claimed = client.post(
            f"/marketplace/public-discovery/guest/{enquiry_id}/claim",
            headers=headers,
        )
        assert claimed.status_code == 200, claimed.text
        conversation_id = claimed.json()["conversation_request_id"]
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    with SessionLocal() as db:
        enquiry = db.query(MarketplacePublicDiscoveryEnquiry).one()
        conversation = db.get(MarketplaceRequest, conversation_id)
        responses = (
            db.query(MarketplaceRequestResponse)
            .filter(MarketplaceRequestResponse.marketplace_request_id == conversation_id)
            .order_by(MarketplaceRequestResponse.id.asc())
            .all()
        )
        assert enquiry.conversation_request_id == conversation_id
        assert enquiry.guest_token_revoked_at is not None
        assert conversation.conversation_kind == "general_chat"
        assert conversation.user_id == 2
        assert conversation.direct_recipient_user_id == 1
        assert [row.text for row in responses] == ["Yes, please confirm a time.", "Tomorrow at 10am works."]

    app.dependency_overrides[get_current_user] = lambda: User(
        id=2,
        email="buyer@example.com",
        role="user",
        phone_e164="+447900000000",
        phone_verified_at=datetime.now(timezone.utc),
    )
    try:
        assert client.post(
            f"/marketplace/public-discovery/guest/{enquiry_id}/claim",
            headers=headers,
        ).status_code == 410
        assert client.post(
            f"/marketplace/public-discovery/guest/{enquiry_id}/messages",
            headers=headers,
            json={"client_message_id": "guest-message-2", "text": "Should not be accepted."},
        ).status_code == 410
    finally:
        app.dependency_overrides.pop(get_current_user, None)


def test_guest_claim_requires_verified_matching_contact(
    client,
    monkeypatch,
    override_current_user_user,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()
    created = client.post(
        "/marketplace/public-discovery/enquiries",
        json={
            "publication_id": "pd_visible",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "1 bag",
            "buyer_area": "Scotland",
        },
    )
    token = unquote(created.json()["guest_access_url"].split("#token=", 1)[1])
    app.dependency_overrides[get_current_user] = lambda: User(
        id=1,
        email="pytest@example.com",
        role="user",
        phone_e164="+441111111111",
        phone_verified_at=datetime.now(timezone.utc),
    )
    try:
        response = client.post(
            f"/marketplace/public-discovery/guest/{created.json()['enquiry_id']}/claim",
            headers={"X-GSN-Guest-Token": token},
        )
        assert response.status_code == 403
        assert "verified phone" in response.json()["detail"]
    finally:
        app.dependency_overrides.pop(get_current_user, None)


def test_guest_access_can_rotate_and_recover_with_verified_matching_account(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()
    created = client.post(
        "/marketplace/public-discovery/enquiries",
        json={
            "publication_id": "pd_visible",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "1 bag",
            "buyer_area": "Scotland",
        },
    )
    assert created.status_code == 201, created.text
    enquiry_id = created.json()["enquiry_id"]
    old_token = unquote(created.json()["guest_access_url"].split("#token=", 1)[1])

    renewed = client.post(
        f"/marketplace/public-discovery/guest/{enquiry_id}/renew",
        headers={"X-GSN-Guest-Token": old_token},
    )
    assert renewed.status_code == 200, renewed.text
    new_token = unquote(renewed.json()["guest_access_url"].split("#token=", 1)[1])
    assert new_token != old_token
    assert client.get(
        f"/marketplace/public-discovery/guest/{enquiry_id}",
        headers={"X-GSN-Guest-Token": old_token},
    ).status_code == 410

    app.dependency_overrides[get_current_user] = lambda: User(
        id=2,
        email="buyer@example.com",
        role="user",
        phone_e164="+447900000000",
        phone_verified_at=datetime.now(timezone.utc),
    )
    try:
        recovered = client.post(f"/marketplace/public-discovery/guest/{enquiry_id}/recover")
        assert recovered.status_code == 200, recovered.text
        recovered_token = unquote(
            recovered.json()["guest_access_url"].split("#token=", 1)[1]
        )
        assert recovered_token != new_token
        assert client.get(
            f"/marketplace/public-discovery/guest/{enquiry_id}",
            headers={"X-GSN-Guest-Token": recovered_token},
        ).status_code == 200
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    with SessionLocal() as db:
        enquiry = db.query(MarketplacePublicDiscoveryEnquiry).one()
        expiry = enquiry.guest_token_expires_at - enquiry.created_at
        assert GUEST_ACCESS_LIFETIME == timedelta(days=14)
        assert expiry >= timedelta(days=13, hours=23)


def test_guest_web_push_is_token_scoped_and_rotation_revokes_old_subscription(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()
    created = client.post(
        "/marketplace/public-discovery/enquiries",
        json={
            "publication_id": "pd_visible",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "1 bag",
            "buyer_area": "Scotland",
        },
    )
    assert created.status_code == 201, created.text
    enquiry_id = created.json()["enquiry_id"]
    old_token = unquote(created.json()["guest_access_url"].split("#token=", 1)[1])
    payload = {
        "endpoint": "https://push.example.test/subscription-1",
        "p256dh": "p" * 16,
        "auth": "a" * 8,
        "permission_state": "granted",
    }
    assert client.post(
        f"/marketplace/public-discovery/guest/{enquiry_id}/notifications/web-push",
        headers={"X-GSN-Guest-Token": "wrong-token"},
        json=payload,
    ).status_code == 410
    registered = client.post(
        f"/marketplace/public-discovery/guest/{enquiry_id}/notifications/web-push",
        headers={"X-GSN-Guest-Token": old_token},
        json=payload,
    )
    assert registered.status_code == 200, registered.text

    with SessionLocal() as db:
        row = db.query(PublicGuestWebPushSubscription).one()
        assert row.is_active is True
        assert row.guest_token_digest

    renewed = client.post(
        f"/marketplace/public-discovery/guest/{enquiry_id}/renew",
        headers={"X-GSN-Guest-Token": old_token},
    )
    assert renewed.status_code == 200, renewed.text
    with SessionLocal() as db:
        assert db.query(PublicGuestWebPushSubscription).one().is_active is False

    dispatched: list[dict[str, int]] = []
    monkeypatch.setattr(
        public_discovery_routes,
        "dispatch_web_push_for_guest_enquiry",
        lambda db, *, enquiry_id, message_id: dispatched.append(
            {"enquiry_id": int(enquiry_id), "message_id": int(message_id)}
        ),
    )
    app.dependency_overrides[get_current_user] = lambda: User(
        id=1,
        email="pytest@example.com",
        role="user",
    )
    try:
        reply = client.post(
            f"/marketplace/public-discovery/owner/enquiries/{enquiry_id}/messages",
            json={"client_message_id": "reply-after-rotation", "text": "Reply"},
        )
    finally:
        app.dependency_overrides.pop(get_current_user, None)
    assert reply.status_code == 201, reply.text
    assert len(dispatched) == 1
    assert dispatched[0]["message_id"] == reply.json()["id"]


def test_unclaimed_guest_continuity_is_redacted_after_retention_window(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()
    created = client.post(
        "/marketplace/public-discovery/enquiries",
        json={
            "publication_id": "pd_visible",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "1 bag",
            "buyer_area": "Scotland",
            "message": "Private buyer note",
        },
    )
    enquiry_id = created.json()["enquiry_id"]
    token = unquote(created.json()["guest_access_url"].split("#token=", 1)[1])
    assert client.post(
        f"/marketplace/public-discovery/guest/{enquiry_id}/messages",
        headers={"X-GSN-Guest-Token": token},
        json={"client_message_id": "retention-message-1", "text": "Private follow-up"},
    ).status_code == 201

    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        enquiry = db.query(MarketplacePublicDiscoveryEnquiry).one()
        enquiry.created_at = now - GUEST_MESSAGE_RETENTION - timedelta(minutes=1)
        db.commit()
        result = purge_expired_guest_continuity(db, now=now)
        assert result == {"enquiries_redacted": 1, "messages_deleted": 1}
        refreshed = db.query(MarketplacePublicDiscoveryEnquiry).one()
        assert refreshed.buyer_contact.startswith("[retained without")
        assert refreshed.message is None
        assert db.query(MarketplacePublicDiscoveryGuestMessage).count() == 0

    assert client.get(
        f"/marketplace/public-discovery/guest/{enquiry_id}",
        headers={"X-GSN-Guest-Token": token},
    ).status_code == 410


def test_counts_suggestions_and_zero_results_exclude_protected_inventory(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    response = client.get("/marketplace/public-discovery", params={"q": "secret"})
    assert response.status_code == 200
    assert response.json()["items"] == []
    assert response.json()["total"] == 0
    assert response.json()["suggestions"] == []

    with SessionLocal() as db:
        event = db.query(MarketplacePublicDiscoverySearchEvent).one()
        assert event.zero_result is True
        assert event.result_count == 0
        assert event.coverage_complete is True


def test_pagination_and_partial_coverage_are_truthful(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()
    monkeypatch.setattr(
        "app.api.routes.marketplace_public_discovery.PUBLIC_DISCOVERY_SCAN_LIMIT",
        1,
    )
    with SessionLocal() as db:
        visible = (
            db.query(MarketplacePublicDiscoveryPublication)
            .filter_by(public_id="pd_visible")
            .one()
        )
        visible.published_at = datetime.now(timezone.utc) + timedelta(seconds=1)
        db.commit()

    first = client.get(
        "/marketplace/public-discovery",
        params={"limit": 1},
    )
    assert first.status_code == 200, first.text
    payload = first.json()
    assert payload["count"] == 1
    assert payload["total"] == 1
    assert payload["next_cursor"] is None
    assert payload["scan_limit_reached"] is True
    assert payload["coverage_complete"] is False
    assert payload["total_is_complete"] is False
    assert payload["scanned_publication_count"] == 2
    assert payload["evaluated_publication_count"] == 1
    assert payload["scan_limit"] == 1

    with SessionLocal() as db:
        event = db.query(MarketplacePublicDiscoverySearchEvent).one()
        assert event.result_count == 1
        assert event.zero_result is False
        assert event.coverage_complete is False
        assert event.scan_limit_reached is True
        assert event.scanned_publication_count == 2
        assert event.evaluated_publication_count == 1
        assert event.coverage_known is True


def test_existing_cursor_pages_without_repeating_results(client, monkeypatch) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()
    with SessionLocal() as db:
        first = db.query(MarketplacePublicDiscoveryPublication).filter_by(product_id=1).one()
        product = MarketplaceProduct(
            id=6,
            clan_id=1,
            shop_id=1,
            seller_user_id=1,
            name="Tablet repair",
            description="Tablet screen repair",
            visibility_mode="community_visible",
            is_active=True,
        )
        db.add(product)
        db.flush()
        db.add(
            MarketplacePublicDiscoveryPublication(
                public_id="pd_tablet",
                shop_id=1,
                product_id=6,
                owner_user_id=1,
                state="published",
                published_at=first.published_at - timedelta(seconds=1),
            )
        )
        db.commit()

    page_one = client.get("/marketplace/public-discovery", params={"q": "repair", "limit": 1})
    assert page_one.status_code == 200
    first_payload = page_one.json()
    assert first_payload["total"] == 2
    assert first_payload["count"] == 1
    assert first_payload["next_cursor"] == 1

    page_two = client.get(
        "/marketplace/public-discovery",
        params={"q": "repair", "limit": 1, "cursor": first_payload["next_cursor"]},
    )
    assert page_two.status_code == 200
    second_payload = page_two.json()
    assert second_payload["total"] == 2
    assert second_payload["count"] == 1
    assert second_payload["next_cursor"] is None
    assert first_payload["items"][0]["publication_id"] != second_payload["items"][0]["publication_id"]


def test_owner_controls_require_confirmation_and_preserve_direct_shop(
    client,
    monkeypatch,
    override_current_user_user,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    preview = client.get("/marketplace/public-discovery/owner/preview")
    assert preview.status_code == 200, preview.text
    legacy = next(item for item in preview.json()["items"] if item["product_id"] == 2)
    assert legacy["effective_state"] == "legacy_unpublished"
    assert legacy["eligible_to_publish"] is True

    rejected = client.put(
        "/marketplace/public-discovery/owner/products/2",
        json={"state": "published", "confirm_publication": False},
    )
    assert rejected.status_code == 409

    published = client.put(
        "/marketplace/public-discovery/owner/products/2",
        json={"state": "published", "confirm_publication": True},
    )
    assert published.status_code == 200, published.text
    assert published.json()["publication"]["effective_state"] == "published"
    assert published.json()["direct_shop_link_changed"] is False
    assert published.json()["payment_changed"] is False
    assert published.json()["spotlight_changed"] is False

    hidden = client.put(
        "/marketplace/public-discovery/owner/products/2",
        json={"state": "hidden"},
    )
    assert hidden.status_code == 200
    assert hidden.json()["publication"]["effective_state"] == "hidden"

    direct_shop = client.get("/marketplace/public/shop/GMFN-U-DISCOVERY")
    assert direct_shop.status_code == 200, direct_shop.text
    assert {item["id"] for item in direct_shop.json()["products"]} >= {1, 2}

    search = client.get("/marketplace/public-discovery", params={"q": "legacy"})
    assert search.status_code == 200
    assert search.json()["total"] == 0


def test_unmatched_guest_demand_reaches_grounded_published_candidate(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    response = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "query": "beans",
            "category": "phone",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "2 bags",
            "buyer_area": "Scotland",
            "message": "Please confirm whether this can be sourced.",
        },
    )

    assert response.status_code == 201, response.text
    payload = response.json()
    assert payload["recipient_count"] == 1
    assert payload["recipient_shops"] == ["Safe Repairs"]
    with SessionLocal() as db:
        enquiry = db.query(MarketplacePublicDiscoveryEnquiry).one()
        assert enquiry.seller_user_id == 1
        assert enquiry.offer_name_snapshot == "Mobile phone repair"
        assert enquiry.message.startswith("Public demand: beans.")
        notification = (
            db.query(Notification)
            .filter(Notification.kind == "public_discovery_guest_enquiry")
            .one()
        )
        assert notification.user_id == 1
        assert notification.title == "New public demand"


def test_guest_demand_retry_reuses_enquiry_link_and_notification(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    monkeypatch.setenv("GMFN_SECRET_KEY", "public-demand-retry-test-secret")
    _seed_discovery_case()
    payload = {
        "query": "beans",
        "category": "phone",
        "buyer_name": "Ada Buyer",
        "buyer_contact": "+447900000000",
        "quantity": "2 bags",
        "buyer_area": "Scotland",
        "message": "Please confirm whether this can be sourced.",
        "client_request_id": "public-demand-retry-1",
    }

    first = client.post("/marketplace/public-discovery/demands", json=payload)
    second = client.post("/marketplace/public-discovery/demands", json=payload)

    assert first.status_code == 201, first.text
    assert second.status_code == 200, second.text
    assert second.json()["enquiry_ids"] == first.json()["enquiry_ids"]
    assert second.json()["guest_access"] == first.json()["guest_access"]
    with SessionLocal() as db:
        assert db.query(MarketplacePublicDiscoveryEnquiry).count() == 1
        assert (
            db.query(Notification)
            .filter(Notification.kind == "public_discovery_guest_enquiry")
            .count()
            == 1
        )


def test_guest_demand_retry_does_not_reissue_link_after_claim(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    monkeypatch.setenv("GMFN_SECRET_KEY", "public-demand-claimed-retry-secret")
    _seed_discovery_case()
    with SessionLocal() as db:
        db.add(
            User(
                id=2,
                email="buyer@example.com",
                hashed_password="hashed",
                role="user",
                gmfn_id="GMFN-U-BUYER",
                phone_e164="+447900000000",
                phone_verified_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
    payload = {
        "query": "beans",
        "category": "phone",
        "buyer_name": "Ada Buyer",
        "buyer_contact": "+447900000000",
        "quantity": "2 bags",
        "buyer_area": "Scotland",
        "message": "Please confirm whether this can be sourced.",
        "client_request_id": "public-demand-claimed-retry-1",
    }

    first = client.post("/marketplace/public-discovery/demands", json=payload)
    assert first.status_code == 201, first.text
    enquiry_id = first.json()["enquiry_ids"][0]
    original_token = unquote(first.json()["guest_access"][0]["guest_access_url"].split("#token=", 1)[1])

    app.dependency_overrides[get_current_user] = lambda: User(
        id=2,
        email="buyer@example.com",
        role="user",
        phone_e164="+447900000000",
        phone_verified_at=datetime.now(timezone.utc),
    )
    try:
        claimed = client.post(
            f"/marketplace/public-discovery/guest/{enquiry_id}/claim",
            headers={"X-GSN-Guest-Token": original_token},
        )
    finally:
        app.dependency_overrides.pop(get_current_user, None)
    assert claimed.status_code == 200, claimed.text

    replay = client.post("/marketplace/public-discovery/demands", json=payload)
    assert replay.status_code == 200, replay.text
    assert replay.json()["status"] == "claimed"
    assert replay.json()["enquiry_ids"] == [enquiry_id]
    assert replay.json()["guest_access"] == []
    assert client.get(
        f"/marketplace/public-discovery/guest/{enquiry_id}",
        headers={"X-GSN-Guest-Token": original_token},
    ).status_code == 410


def test_guest_demand_retry_does_not_reissue_expired_or_revoked_link(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    monkeypatch.setenv("GMFN_SECRET_KEY", "public-demand-closed-retry-secret")
    _seed_discovery_case()

    def submit(client_request_id: str) -> tuple[str, str]:
        response = client.post(
            "/marketplace/public-discovery/demands",
            json={
                "query": "beans",
                "category": "phone",
                "buyer_name": "Ada Buyer",
                "buyer_contact": "+447900000000",
                "quantity": "2 bags",
                "buyer_area": "Scotland",
                "message": "Please confirm whether this can be sourced.",
                "client_request_id": client_request_id,
            },
        )
        assert response.status_code == 201, response.text
        payload = response.json()
        token = unquote(payload["guest_access"][0]["guest_access_url"].split("#token=", 1)[1])
        return payload["enquiry_ids"][0], token

    expired_id, expired_token = submit("public-demand-expired-retry-1")
    with SessionLocal() as db:
        enquiry = db.query(MarketplacePublicDiscoveryEnquiry).filter_by(public_id=expired_id).one()
        enquiry.guest_token_expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    expired_replay = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "query": "beans",
            "category": "phone",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "2 bags",
            "buyer_area": "Scotland",
            "message": "Please confirm whether this can be sourced.",
            "client_request_id": "public-demand-expired-retry-1",
        },
    )
    assert expired_replay.status_code == 200, expired_replay.text
    assert expired_replay.json()["status"] == "closed"
    assert expired_replay.json()["guest_access"] == []
    assert expired_replay.json()["closed_count"] == 1
    assert client.get(
        f"/marketplace/public-discovery/guest/{expired_id}",
        headers={"X-GSN-Guest-Token": expired_token},
    ).status_code == 410

    revoked_id, revoked_token = submit("public-demand-revoked-retry-1")
    with SessionLocal() as db:
        enquiry = db.query(MarketplacePublicDiscoveryEnquiry).filter_by(public_id=revoked_id).one()
        enquiry.guest_token_revoked_at = datetime.now(timezone.utc)
        db.commit()
    revoked_replay = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "query": "beans",
            "category": "phone",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "2 bags",
            "buyer_area": "Scotland",
            "message": "Please confirm whether this can be sourced.",
            "client_request_id": "public-demand-revoked-retry-1",
        },
    )
    assert revoked_replay.status_code == 200, revoked_replay.text
    assert revoked_replay.json()["status"] == "closed"
    assert revoked_replay.json()["guest_access"] == []
    assert revoked_replay.json()["closed_count"] == 1
    assert client.get(
        f"/marketplace/public-discovery/guest/{revoked_id}",
        headers={"X-GSN-Guest-Token": revoked_token},
    ).status_code == 410
    with SessionLocal() as db:
        assert db.query(MarketplacePublicDiscoveryEnquiry).count() == 2
        assert (
            db.query(Notification)
            .filter(Notification.kind == "public_discovery_guest_enquiry")
            .count()
            == 2
        )


def test_guest_demand_rejects_unrelated_same_locality_seller(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    response = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "query": "beans",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "2 bags",
            "buyer_area": "Scotland",
        },
    )

    assert response.status_code == 409, response.text
    assert response.json()["code"] == "PUBLIC_DEMAND_NO_RECIPIENT"
    with SessionLocal() as db:
        assert db.query(MarketplacePublicDiscoveryEnquiry).count() == 0


def test_shop_diary_guest_demand_is_scoped_to_the_opened_shop(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    response = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "shop_id": 1,
            "query": "beans",
            "category": "phone",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "2 bags",
            "buyer_area": "Scotland",
        },
    )

    assert response.status_code == 201, response.text
    assert response.json()["recipient_count"] == 1
    with SessionLocal() as db:
        enquiry = db.query(MarketplacePublicDiscoveryEnquiry).one()
        assert enquiry.shop_id == 1
        assert enquiry.seller_user_id == 1

    denied = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "shop_id": 999,
            "query": "beans",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "2 bags",
            "buyer_area": "Scotland",
        },
    )
    assert denied.status_code == 409, denied.text
    assert denied.json()["code"] == "PUBLIC_DEMAND_NO_RECIPIENT"


def test_shop_diary_guest_demand_reaches_unrelated_need_and_only_selected_merchant(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    monkeypatch.setenv(PILOT_MERCHANTS, "1,2")
    monkeypatch.setenv(PILOT_LISTINGS, "1,7")
    _seed_discovery_case()

    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        owner = User(
            id=2,
            email="second-owner@example.com",
            hashed_password="hashed",
            display_name="Second Owner",
            role="user",
            gmfn_id="GMFN-U-SECOND",
            phone_e164="+447700900124",
            phone_verified_at=now,
        )
        db.add(owner)
        db.flush()
        db.add(
            UserSettings(
                user_id=2,
                show_shop_public=True,
                show_whatsapp_public=False,
                show_phone_public=False,
                show_telegram_public=False,
            )
        )
        db.add(
            MarketplaceShop(
                id=2,
                clan_id=1,
                owner_user_id=2,
                name="Second Shop",
                description="Independent public shop",
                is_active=True,
            )
        )
        db.add(
            MarketplaceProduct(
                id=7,
                clan_id=1,
                shop_id=2,
                seller_user_id=2,
                name="Tailoring service",
                description="Clothing alterations",
                visibility_mode="community_visible",
                is_active=True,
            )
        )
        db.flush()
        db.add(
            MarketplacePublicDiscoveryPublication(
                public_id="pd_second_shop",
                shop_id=2,
                product_id=7,
                owner_user_id=2,
                state="published",
                published_at=now,
            )
        )
        db.commit()

    first = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "shop_id": 1,
            "query": "industrial packaging",
            "category": "manufacturing",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "2 units",
            "buyer_area": "Lagos, Nigeria",
        },
    )
    assert first.status_code == 409, first.text
    assert first.json()["code"] == "PUBLIC_DEMAND_NO_RECIPIENT"
    assert first.json().get("recipient_shops", []) == []

    second = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "shop_id": 2,
            "query": "industrial packaging",
            "category": "manufacturing",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "2 units",
            "buyer_area": "Lagos, Nigeria",
        },
    )
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "PUBLIC_DEMAND_NO_RECIPIENT"
    assert second.json().get("recipient_shops", []) == []

    with SessionLocal() as db:
        enquiries = db.query(MarketplacePublicDiscoveryEnquiry).order_by(
            MarketplacePublicDiscoveryEnquiry.id.asc()
        ).all()
        assert enquiries == []


def test_unmatched_guest_demand_fails_without_an_authorised_recipient(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    response = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "query": "beans",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "2 bags",
            "buyer_area": "New Haven, Enugu",
        },
    )

    assert response.status_code == 409, response.text
    assert response.json()["code"] == "PUBLIC_DEMAND_NO_RECIPIENT"
    with SessionLocal() as db:
        assert db.query(MarketplacePublicDiscoveryEnquiry).count() == 0
        assert db.query(Notification).count() == 0


def test_guest_demand_matches_compound_area_against_region_coverage(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    response = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "query": "repair",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "1 service",
            "buyer_area": "New Haven, Scotland",
        },
    )

    assert response.status_code == 201, response.text
    assert response.json()["recipient_count"] == 1


def test_guest_demand_does_not_match_distinct_compound_locations_with_shared_locality(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(DISCOVERY_FLAG, "true")
    monkeypatch.setenv(PRIVACY_FLAG, "true")
    _seed_discovery_case()

    with SessionLocal() as db:
        coverage = db.query(MarketplaceShopCapabilityCoverage).one()
        coverage.country_code = "US"
        coverage.region_name = "New Haven"
        db.commit()

    response = client.post(
        "/marketplace/public-discovery/demands",
        json={
            "query": "repair",
            "buyer_name": "Ada Buyer",
            "buyer_contact": "+447900000000",
            "quantity": "1 service",
            "buyer_area": "New Haven, Enugu",
        },
    )

    assert response.status_code == 409, response.text
    assert response.json()["code"] == "PUBLIC_DEMAND_NO_RECIPIENT"
