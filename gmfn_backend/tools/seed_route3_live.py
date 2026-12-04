from __future__ import annotations

import sys
from datetime import datetime, timezone

from app.core.security import hash_password
from app.db.database import SessionLocal
from app.db.models import (
    Clan,
    CommerceTaxonomyConcept,
    CommerceTaxonomyConceptVersion,
    CommerceTaxonomyRelease,
    MarketplaceProduct,
    MarketplaceProductCapability,
    MarketplacePublicDiscoveryPublication,
    MarketplaceShop,
    MarketplaceShopCapability,
    MarketplaceShopCapabilityAvailability,
    MarketplaceShopCapabilityCoverage,
    User,
    UserSettings,
)


def seed() -> None:
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        users = [
            User(id=1, email="route3.seller1@example.test", hashed_password=hash_password("route3-pass"), display_name="Route 3 Seller One", role="user", gmfn_id="GSN-ROUTE3-SELLER1"),
            User(id=2, email="route3.seller2@example.test", hashed_password=hash_password("route3-pass"), display_name="Route 3 Seller Two", role="user", gmfn_id="GSN-ROUTE3-SELLER2"),
            User(id=3, email="route3.seller3@example.test", hashed_password=hash_password("route3-pass"), display_name="Route 3 Seller Three", role="user", gmfn_id="GSN-ROUTE3-SELLER3"),
        ]
        clans = [
            Clan(id=1, name="Route 3 Test Community One", invite_code="ROUTE3-COMMUNITY-1"),
            Clan(id=2, name="Route 3 Test Community Two", invite_code="ROUTE3-COMMUNITY-2"),
            Clan(id=3, name="Route 3 Test Community Three", invite_code="ROUTE3-COMMUNITY-3"),
        ]
        db.add_all(users + clans)
        db.flush()

        for user_id in range(1, 4):
            db.add(UserSettings(user_id=user_id, show_shop_public=True, show_whatsapp_public=False, show_phone_public=False, show_telegram_public=False))

        shops = [
            MarketplaceShop(id=1, clan_id=1, owner_user_id=1, name="Route 3 Beans One", description="Beans seller in New Haven", whatsapp_number="+2348000000001", is_active=True),
            MarketplaceShop(id=2, clan_id=2, owner_user_id=2, name="Route 3 Beans Two", description="Beans seller in New Haven", whatsapp_number="+2348000000002", is_active=True),
            MarketplaceShop(id=3, clan_id=3, owner_user_id=3, name="Route 3 Beans Three", description="Beans seller in New Haven", whatsapp_number="+2348000000003", is_active=True),
        ]
        products = [
            MarketplaceProduct(id=1, clan_id=1, shop_id=1, seller_user_id=1, name="New Haven Honey Beans - Seller One", description="A synthetic beans offer for the Route 3 browser test.", price="42000", currency="NGN", visibility_mode="community_visible", is_active=True),
            MarketplaceProduct(id=2, clan_id=2, shop_id=2, seller_user_id=2, name="New Haven Brown Beans - Seller Two", description="A synthetic beans offer for the Route 3 browser test.", price="43500", currency="NGN", visibility_mode="community_visible", is_active=True),
            MarketplaceProduct(id=3, clan_id=3, shop_id=3, seller_user_id=3, name="New Haven White Beans - Seller Three", description="A synthetic beans offer for the Route 3 browser test.", price="45000", currency="NGN", visibility_mode="community_visible", is_active=True),
        ]
        db.add_all(shops + products)
        db.flush()

        db.add(CommerceTaxonomyRelease(id=1, public_id="route3-taxonomy-release", version_number=1, status="published", steward_user_id=1, published_by_user_id=1, published_at=now))
        db.add(CommerceTaxonomyConcept(id=1, public_id="route3-beans", created_by_user_id=1))
        db.flush()
        db.add(CommerceTaxonomyConceptVersion(release_id=1, concept_id=1, canonical_label="Beans", concept_kind="product", sensitivity="standard", lifecycle_status="active", created_by_user_id=1))
        db.flush()

        publications = []
        for index, owner_id in enumerate(range(1, 4), start=1):
            capability_id = index
            db.add(MarketplaceShopCapability(id=capability_id, public_id=f"route3-beans-capability-{index}", shop_id=index, concept_id=1, taxonomy_release_id=1, owner_description="Sells beans", normalized_description="sells beans", role_code="sells", mapping_status="owner_selected", created_by_user_id=owner_id))
            db.add(MarketplaceShopCapabilityAvailability(capability_id=capability_id, availability_status="available"))
            db.add(MarketplaceShopCapabilityCoverage(capability_id=capability_id, scope_type="region", country_code="NG", region_name="New Haven"))
            db.add(MarketplaceProductCapability(product_id=index, concept_id=1, taxonomy_release_id=1, mapping_status="owner_selected", mapped_by_user_id=owner_id))
            publications.append(MarketplacePublicDiscoveryPublication(public_id=f"route3-public-{index}", shop_id=index, product_id=index, owner_user_id=owner_id, state="published", authority_version="public-discovery-v1", authority_source="owner_confirmed", notice_version="legacy-confirmation-v1", published_at=now))
        db.add_all(publications)
        db.commit()


if __name__ == "__main__":
    seed()
    print("route3 live seed ready")
