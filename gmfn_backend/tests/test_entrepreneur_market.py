from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.db.database import SessionLocal
from app.db.entrepreneur_market_models import (
    EntrepreneurMarketEntry,
    EntrepreneurMarketPublication,
    InstitutionProfile,
)
from app.db.models import Clan, MarketplaceProduct, MarketplaceShop, User
from app.services.entrepreneur_market_service import (
    FOUNDATION_FLAG,
    REFERENCE_PEPPER_FLAG,
    list_public_projections,
)


def _seed_user(*, role: str = "admin") -> None:
    with SessionLocal() as db:
        db.add(
            User(
                id=1,
                email="pytest@example.com",
                hashed_password="hashed",
                role=role,
                display_name="Registry Steward",
            )
        )
        db.commit()


def _create_entry(client, *, entry_type: str = "institution", name: str = "Hillview College") -> str:
    response = client.post(
        "/entrepreneur-market/entries",
        json={
            "entry_type": entry_type,
            "display_name": name,
            "summary": "A synthetic identity used for private foundation testing.",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["entry"]["public_id"]


def _create_publication_draft(client, *, entry_public_id: str) -> str:
    response = client.post(
        f"/entrepreneur-market/entries/{entry_public_id}/publications",
        json={
            "category_code": "education",
            "public_summary": "Synthetic education institution.",
            "geography_precision": "region",
            "country_code": "NG",
            "region_name": "Enugu",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["publication"]["public_id"]


def test_foundation_fails_closed_when_feature_is_disabled(client, override_current_user, monkeypatch) -> None:
    monkeypatch.delenv(FOUNDATION_FLAG, raising=False)

    response = client.get("/entrepreneur-market/entries")

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "entrepreneur_market_foundation_disabled"


def test_non_admin_cannot_manage_foundation(client, override_current_user_user, monkeypatch) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")

    response = client.get("/entrepreneur-market/entries")

    assert response.status_code == 403


def test_institution_profile_hashes_reference_and_does_not_imply_verification(
    client,
    override_current_user,
    monkeypatch,
) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    monkeypatch.setenv(REFERENCE_PEPPER_FLAG, "pytest-private-reference-pepper")
    _seed_user()
    entry_public_id = _create_entry(client)

    response = client.put(
        f"/entrepreneur-market/entries/{entry_public_id}/institution-profile",
        json={
            "legal_name": "Hillview College Limited",
            "public_display_name": "Hillview College",
            "institution_type": "college",
            "country_code": "ng",
            "registration_reference": "RC-SECRET-1234",
        },
    )

    assert response.status_code == 200, response.text
    profile = response.json()["institution_profile"]
    assert profile["status"] == "draft"
    assert profile["registration_reference_last4"] == "1234"
    assert profile["registration_reference_stored_as_hash"] is True
    assert "RC-SECRET-1234" not in response.text
    with SessionLocal() as db:
        stored = db.query(InstitutionProfile).one()
        assert stored.registration_reference_hash
        assert stored.registration_reference_hash != "RC-SECRET-1234"


def test_registration_reference_storage_fails_closed_without_a_secret(
    client,
    override_current_user,
    monkeypatch,
) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    monkeypatch.delenv(REFERENCE_PEPPER_FLAG, raising=False)
    monkeypatch.delenv("GMFN_SECRET_KEY", raising=False)
    monkeypatch.delenv("SECRET_KEY", raising=False)
    _seed_user()
    entry_public_id = _create_entry(client)

    response = client.put(
        f"/entrepreneur-market/entries/{entry_public_id}/institution-profile",
        json={
            "legal_name": "Hillview College Limited",
            "public_display_name": "Hillview College",
            "institution_type": "college",
            "country_code": "NG",
            "registration_reference": "RC-SECRET-1234",
        },
    )

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "entrepreneur_market_reference_secret_missing"
    with SessionLocal() as db:
        assert db.query(InstitutionProfile).count() == 0

def test_publication_requires_explicit_publish_and_preserves_source_freshness(
    client,
    override_current_user,
    monkeypatch,
) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    _seed_user()
    entry_public_id = _create_entry(client)
    publication_public_id = _create_publication_draft(client, entry_public_id=entry_public_id)

    with SessionLocal() as db:
        assert list_public_projections(db) == []

    observed_at = datetime.now(timezone.utc) - timedelta(hours=1)
    publish_response = client.post(
        f"/entrepreneur-market/publications/{publication_public_id}/publish",
        json={
            "authority_source_type": "platform_admin",
            "authority_source_reference": "synthetic-fixture-001",
            "authority_source_label": "GSN synthetic review fixture",
            "source_observed_at": observed_at.isoformat(),
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        },
    )

    assert publish_response.status_code == 200, publish_response.text
    with SessionLocal() as db:
        projections = list_public_projections(db)
        assert len(projections) == 1
        projection = projections[0]
        assert projection["entry_public_id"] == entry_public_id
        assert projection["authority"] == {
            "source_type": "platform_admin",
            "source_reference": "synthetic-fixture-001",
            "source_label": "GSN synthetic review fixture",
            "observed_at": projection["authority"]["observed_at"],
        }
        assert projection["authority"]["observed_at"] is not None
        assert projection["geography"] == {
            "precision": "region",
            "country_code": "NG",
            "region_name": "Enugu",
            "locality_name": None,
        }


def test_suspending_entry_removes_projection_without_deleting_history(
    client,
    override_current_user,
    monkeypatch,
) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    _seed_user()
    entry_public_id = _create_entry(client)
    publication_public_id = _create_publication_draft(client, entry_public_id=entry_public_id)
    response = client.post(
        f"/entrepreneur-market/publications/{publication_public_id}/publish",
        json={
            "authority_source_reference": "synthetic-fixture-002",
            "authority_source_label": "GSN synthetic review fixture",
            "source_observed_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    assert response.status_code == 200, response.text

    suspend_response = client.patch(
        f"/entrepreneur-market/entries/{entry_public_id}/status",
        json={"status": "suspended"},
    )

    assert suspend_response.status_code == 200, suspend_response.text
    with SessionLocal() as db:
        assert list_public_projections(db) == []
        entry = db.query(EntrepreneurMarketEntry).one()
        publication = db.query(EntrepreneurMarketPublication).one()
        assert entry.status == "suspended"
        assert publication.status == "suspended"
        assert publication.authority_source_reference == "synthetic-fixture-002"


def test_typed_link_points_to_existing_product_without_copying_offer_data(
    client,
    override_current_user,
    monkeypatch,
) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    _seed_user()
    with SessionLocal() as db:
        community = Clan(id=1, name="Synthetic Community", invite_code="SYNTHETIC-COMMUNITY")
        db.add(community)
        db.flush()
        shop = MarketplaceShop(
            id=1,
            clan_id=1,
            owner_user_id=1,
            name="Synthetic Shop",
            description="Original Shop description",
            is_active=True,
        )
        db.add(shop)
        db.flush()
        db.add(
            MarketplaceProduct(
                id=1,
                clan_id=1,
                shop_id=1,
                seller_user_id=1,
                name="Business advisory service",
                description="Original Marketplace description",
                visibility_mode="community_visible",
                is_active=True,
            )
        )
        db.commit()
    entry_public_id = _create_entry(client, entry_type="venture", name="Trusted Advisory")

    response = client.post(
        f"/entrepreneur-market/entries/{entry_public_id}/links",
        json={"link_type": "product_or_service", "product_id": 1},
    )

    assert response.status_code == 201, response.text
    link = response.json()["link"]
    assert link["product_id"] == 1
    assert "Business advisory service" not in response.text
    assert "Original Marketplace description" not in response.text


def test_venture_cannot_receive_institution_profile(client, override_current_user, monkeypatch) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    _seed_user()
    entry_public_id = _create_entry(client, entry_type="venture", name="Small Venture")

    response = client.put(
        f"/entrepreneur-market/entries/{entry_public_id}/institution-profile",
        json={
            "legal_name": "Small Venture Limited",
            "public_display_name": "Small Venture",
            "institution_type": "company",
            "country_code": "NG",
        },
    )

    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "institution_entry_required"


def test_expired_publication_is_retired_before_replacement_is_published(
    client,
    override_current_user,
    monkeypatch,
) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    _seed_user()
    entry_public_id = _create_entry(client)
    first_publication_id = _create_publication_draft(client, entry_public_id=entry_public_id)
    first_publish = client.post(
        f"/entrepreneur-market/publications/{first_publication_id}/publish",
        json={
            "authority_source_reference": "synthetic-fixture-expired",
            "authority_source_label": "GSN synthetic review fixture",
            "source_observed_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        },
    )
    assert first_publish.status_code == 200, first_publish.text

    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        first = (
            db.query(EntrepreneurMarketPublication)
            .filter(EntrepreneurMarketPublication.public_id == first_publication_id)
            .one()
        )
        first.published_at = now - timedelta(days=2)
        first.expires_at = now - timedelta(days=1)
        db.commit()

    replacement_id = _create_publication_draft(client, entry_public_id=entry_public_id)
    replacement_publish = client.post(
        f"/entrepreneur-market/publications/{replacement_id}/publish",
        json={
            "authority_source_reference": "synthetic-fixture-replacement",
            "authority_source_label": "GSN synthetic review fixture",
            "source_observed_at": now.isoformat(),
        },
    )

    assert replacement_publish.status_code == 200, replacement_publish.text
    with SessionLocal() as db:
        statuses = {
            item.public_id: item.status
            for item in db.query(EntrepreneurMarketPublication).all()
        }
        assert statuses[first_publication_id] == "expired"
        assert statuses[replacement_id] == "published"

def test_no_anonymous_directory_route_is_exposed(client, monkeypatch) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")

    response = client.get("/entrepreneur-market/public")

    assert response.status_code == 404
