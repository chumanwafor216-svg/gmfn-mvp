from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import text

from app.core.security import get_password_hash
from app.db.database import SessionLocal
from app.services.digital_appreciation_service import allocate_practice_credits
from app.db.models import (
    Clan,
    ClanMembership,
    CommerceTaxonomyConcept,
    CommerceTaxonomyRelease,
    FeatureEntitlement,
    MarketplaceBroadcast,
    MarketplaceProductCapability,
    MarketplaceRequest,
    MarketplaceProduct,
    MarketplacePublicDiscoveryPublication,
    MarketplaceShop,
    SpotlightCampaign,
    User,
    UserSettings,
    VaultAccessLink,
    VaultBlock,
    VaultContainer,
)
from app.services.vault_access_service import create_vault_access_link


COMMUNITY_CODE = "GSN-LOCAL-ACCEPT"
COMMUNITY_NAME = "GSN Local Acceptance Circle"
PUBLIC_OFFER_NAME = "Acceptance grain supply"
PUBLIC_OFFER_ID = "pd_gsn_local_acceptance_grain"
TRADE_REQUEST_CLIENT_ID = "local-trade-nails-v1"
TRADE_RELEASE_VERSION = 3


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _required(name: str) -> str:
    value = str(os.getenv(name, "") or "").strip()
    if not value:
        raise RuntimeError(f"Missing seed environment variable: {name}")
    return value


def _synchronize_identity_sequences(db) -> None:
    for table_name in (
        "users",
        "clans",
        "clan_memberships",
        "user_settings",
        "marketplace_shops",
        "marketplace_products",
        "marketplace_public_discovery_publications",
    ):
        db.execute(
            text(
                f"""
                SELECT setval(
                    pg_get_serial_sequence('public.{table_name}', 'id'),
                    COALESCE((SELECT MAX(id) FROM public.{table_name}), 1),
                    (SELECT MAX(id) FROM public.{table_name}) IS NOT NULL
                )
                """
            )
        )


def _account_specs() -> list[dict[str, str]]:
    return [
        {
            "key": "buyer",
            "email": _required("GSN_ACCEPTANCE_BUYER_EMAIL"),
            "password": _required("GSN_ACCEPTANCE_BUYER_PASSWORD"),
            "display_name": "Acceptance Buyer",
            "gmfn_id": "GSN-U-ACCEPT-BUYER",
            "phone": "+447700900601",
        },
        {
            "key": "seller",
            "email": _required("GSN_ACCEPTANCE_SELLER_EMAIL"),
            "password": _required("GSN_ACCEPTANCE_SELLER_PASSWORD"),
            "display_name": "Acceptance Seller",
            "gmfn_id": "GSN-U-ACCEPT-SELLER",
            "phone": "+447700900602",
        },
        {
            "key": "observer",
            "email": _required("GSN_ACCEPTANCE_OBSERVER_EMAIL"),
            "password": _required("GSN_ACCEPTANCE_OBSERVER_PASSWORD"),
            "display_name": "Acceptance Observer",
            "gmfn_id": "GSN-U-ACCEPT-OBSERVER",
            "phone": "+447700900603",
        },
    ]


def _ensure_user(db, spec: dict[str, str]) -> User:
    user = db.query(User).filter(User.email == spec["email"]).one_or_none()
    if user is None:
        conflicts = (
            db.query(User)
            .filter(
                (User.gmfn_id == spec["gmfn_id"])
                | (User.phone_e164 == spec["phone"])
            )
            .first()
        )
        if conflicts is not None:
            raise RuntimeError(f"Synthetic account identity conflict for {spec['key']}")
        user = User(
            email=spec["email"],
            hashed_password=get_password_hash(spec["password"]),
            display_name=spec["display_name"],
            gmfn_id=spec["gmfn_id"],
            phone_e164=spec["phone"],
            phone_verified_at=_now(),
            role="user",
            personal_pool_balance=Decimal("0.00"),
            merchant_visibility_level="standard",
        )
        db.add(user)
        db.flush()
    else:
        if user.gmfn_id not in (None, spec["gmfn_id"]) or user.phone_e164 not in (None, spec["phone"]):
            raise RuntimeError(f"Existing account {spec['email']} does not match the synthetic identity")
        user.hashed_password = get_password_hash(spec["password"])
        user.display_name = spec["display_name"]
        user.gmfn_id = spec["gmfn_id"]
        user.phone_e164 = spec["phone"]
        user.phone_verified_at = user.phone_verified_at or _now()
    return user


def _ensure_community(db, owner_id: int) -> Clan:
    community = db.query(Clan).filter(Clan.community_code == COMMUNITY_CODE).one_or_none()
    if community is None:
        community = Clan(
            name=COMMUNITY_NAME,
            description="Synthetic local acceptance community. No production members or records.",
            marketplace_name="GSN Local Acceptance Market",
            marketplace_description="Synthetic local acceptance data only.",
            community_code=COMMUNITY_CODE,
            created_by_user_id=owner_id,
            status="active",
            invite_code=f"{COMMUNITY_CODE}-INVITE",
            invite_created_at=_now(),
            invite_max_uses=10,
            invite_uses=0,
        )
        db.add(community)
        db.flush()
    elif community.status != "active":
        raise RuntimeError("Synthetic acceptance community is not active; reset the local environment if it is stale")
    return community


def _ensure_membership(db, community_id: int, user_id: int, role: str) -> None:
    membership = (
        db.query(ClanMembership)
        .filter(ClanMembership.clan_id == community_id, ClanMembership.user_id == user_id)
        .one_or_none()
    )
    if membership is None:
        db.add(
            ClanMembership(
                clan_id=community_id,
                user_id=user_id,
                role=role,
                personal_pool_balance=Decimal("0.00"),
            )
        )
    elif membership.left_at is not None:
        raise RuntimeError(f"Synthetic member {user_id} has left the test community; reset is required")


def _ensure_settings(db, user: User, community_id: int) -> None:
    settings = db.query(UserSettings).filter(UserSettings.user_id == user.id).one_or_none()
    if settings is None:
        db.add(UserSettings(user_id=user.id, preferred_community_id=community_id))
    elif settings.preferred_community_id is None:
        settings.preferred_community_id = community_id


def _ensure_practice_credit_fixture(user: User) -> None:
    with SessionLocal() as db:
        os.environ.setdefault("GSN_DIGITAL_APPRECIATION_PRACTICE_ENABLED", "1")
        allocate_practice_credits(
            db,
            owner_user_id=user.id,
            amount="10.00",
            idempotency_key="local-acceptance-digital-appreciation-buyer-v1",
            reference_id="GSN-LOCAL-ACCEPT-buyer",
        )


def _ensure_public_shop_fixture(db, seller: User, community: Clan) -> None:
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.owner_user_id == seller.id)
        .one_or_none()
    )
    if shop is None:
        shop = MarketplaceShop(
            clan_id=community.id,
            owner_user_id=seller.id,
            name="GSN Acceptance Seller Shop",
            description="Synthetic public shop for local browser and phone acceptance only.",
            is_active=True,
        )
        db.add(shop)
        db.flush()
    else:
        shop.clan_id = community.id
        shop.name = "GSN Acceptance Seller Shop"
        shop.description = "Synthetic public shop for local browser and phone acceptance only."
        shop.is_active = True

    product = (
        db.query(MarketplaceProduct)
        .filter(
            MarketplaceProduct.shop_id == shop.id,
            MarketplaceProduct.seller_user_id == seller.id,
            MarketplaceProduct.name == PUBLIC_OFFER_NAME,
        )
        .one_or_none()
    )
    if product is None:
        product = MarketplaceProduct(
            clan_id=community.id,
            shop_id=shop.id,
            seller_user_id=seller.id,
            name=PUBLIC_OFFER_NAME,
            description="Synthetic published offer for guest discovery, enquiry, and protected-flow handoff testing.",
            price="25000",
            currency="NGN",
            visibility_mode="community_visible",
            is_active=True,
        )
        db.add(product)
        db.flush()
    else:
        product.clan_id = community.id
        product.description = "Synthetic published offer for guest discovery, enquiry, and protected-flow handoff testing."
        product.price = "25000"
        product.currency = "NGN"
        product.visibility_mode = "community_visible"
        product.is_active = True

    publication = (
        db.query(MarketplacePublicDiscoveryPublication)
        .filter(MarketplacePublicDiscoveryPublication.product_id == product.id)
        .one_or_none()
    )
    if publication is None:
        db.add(
            MarketplacePublicDiscoveryPublication(
                public_id=PUBLIC_OFFER_ID,
                shop_id=shop.id,
                product_id=product.id,
                owner_user_id=seller.id,
                state="published",
                authority_version="public-discovery-v1",
                authority_source="owner_confirmed",
                notice_version="legacy-confirmation-v1",
                published_at=_now(),
                state_changed_at=_now(),
            )
        )
    else:
        publication.public_id = PUBLIC_OFFER_ID
        publication.shop_id = shop.id
        publication.owner_user_id = seller.id
        publication.state = "published"
        publication.authority_version = "public-discovery-v1"
        publication.authority_source = "owner_confirmed"
        publication.notice_version = "legacy-confirmation-v1"
        publication.published_at = publication.published_at or _now()
        publication.state_changed_at = _now()

    seller_settings = (
        db.query(UserSettings).filter(UserSettings.user_id == seller.id).one()
    )
    seller_settings.show_shop_public = True


def _ensure_trade_fixture(
    db,
    *,
    buyer: User,
    seller: User,
    observer: User,
    community: Clan,
) -> None:
    release = (
        db.query(CommerceTaxonomyRelease)
        .filter(CommerceTaxonomyRelease.version_number == TRADE_RELEASE_VERSION)
        .filter(CommerceTaxonomyRelease.status == "published")
        .one_or_none()
    )
    if release is None:
        raise RuntimeError(
            "The governed trade taxonomy release is not published in this disposable database"
        )

    observer_shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.owner_user_id == observer.id)
        .one_or_none()
    )
    if observer_shop is None:
        observer_shop = MarketplaceShop(
            clan_id=community.id,
            owner_user_id=observer.id,
            name="GSN Acceptance Tools Shop",
            description="Synthetic second merchant for trade matching acceptance only.",
            is_active=True,
        )
        db.add(observer_shop)
        db.flush()
    else:
        observer_shop.clan_id = community.id
        observer_shop.is_active = True

    seller_shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.owner_user_id == seller.id)
        .one()
    )
    concept_ids = {
        row.public_id: int(row.id)
        for row in db.query(CommerceTaxonomyConcept)
        .filter(
            CommerceTaxonomyConcept.public_id.in_(
                ("GSN-TAX-C-NAILS", "GSN-TAX-C-HAMMER", "GSN-TAX-C-PLIERS")
            )
        )
        .all()
    }
    if len(concept_ids) != 3:
        raise RuntimeError("The governed trade taxonomy concepts are incomplete")

    product_specs = (
        ("Steel nails", seller_shop, seller, "Available exact nails supplied by the first synthetic merchant.", "1800", "GSN-TAX-C-NAILS"),
        ("Claw hammer", observer_shop, observer, "Available complementary hammer supplied by a different synthetic merchant.", "8500", "GSN-TAX-C-HAMMER"),
        ("Combination pliers", observer_shop, observer, "Available complementary pliers supplied by a different synthetic merchant.", "4200", "GSN-TAX-C-PLIERS"),
    )
    for name, shop, owner, description, price, concept_public_id in product_specs:
        product = (
            db.query(MarketplaceProduct)
            .filter(MarketplaceProduct.shop_id == shop.id)
            .filter(MarketplaceProduct.name == name)
            .one_or_none()
        )
        if product is None:
            product = MarketplaceProduct(
                clan_id=community.id,
                shop_id=shop.id,
                seller_user_id=owner.id,
                name=name,
                description=description,
                price=price,
                currency="NGN",
                visibility_mode="community_visible",
                is_active=True,
            )
            db.add(product)
            db.flush()
        else:
            product.clan_id = community.id
            product.seller_user_id = owner.id
            product.description = description
            product.price = price
            product.currency = "NGN"
            product.visibility_mode = "community_visible"
            product.is_active = True
        capability = (
            db.query(MarketplaceProductCapability)
            .filter(MarketplaceProductCapability.product_id == product.id)
            .filter(MarketplaceProductCapability.concept_id == concept_ids[concept_public_id])
            .one_or_none()
        )
        if capability is None:
            db.add(
                MarketplaceProductCapability(
                    product_id=product.id,
                    concept_id=concept_ids[concept_public_id],
                    taxonomy_release_id=release.id,
                    mapping_status="owner_selected",
                    mapped_by_user_id=owner.id,
                )
            )
        else:
            capability.taxonomy_release_id = release.id
            capability.mapping_status = "owner_selected"
            capability.mapped_by_user_id = owner.id

    request = (
        db.query(MarketplaceRequest)
        .filter(MarketplaceRequest.user_id == buyer.id)
        .filter(MarketplaceRequest.client_request_id == TRADE_REQUEST_CLIENT_ID)
        .one_or_none()
    )
    if request is None:
        request = MarketplaceRequest(
            clan_id=community.id,
            user_id=buyer.id,
            client_request_id=TRADE_REQUEST_CLIENT_ID,
            title="Need nails",
            description="Looking for nails for a small repair.",
            visibility_scope="community_visible",
            category="nails",
            urgency="medium",
            area="local acceptance",
            status="open",
            created_at=_now(),
            expires_at=_now() + timedelta(days=1),
        )
        db.add(request)
    else:
        request.clan_id = community.id
        request.title = "Need nails"
        request.description = "Looking for nails for a small repair."
        request.visibility_scope = "community_visible"
        request.category = "nails"
        request.status = "open"
        request.expires_at = _now() + timedelta(days=1)


def _ensure_surface_fixture(
    db,
    *,
    buyer: User,
    seller: User,
    community: Clan,
) -> dict[str, int | str]:
    seller_shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.owner_user_id == seller.id)
        .one()
    )
    nails = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id == seller_shop.id)
        .filter(MarketplaceProduct.name == "Steel nails")
        .one()
    )
    now = _now()

    campaign = (
        db.query(SpotlightCampaign)
        .filter(SpotlightCampaign.owner_user_id == seller.id)
        .filter(SpotlightCampaign.source_kind == "direct_broadcast")
        .order_by(SpotlightCampaign.id.desc())
        .first()
    )
    if campaign is None:
        campaign = SpotlightCampaign(
            owner_user_id=seller.id,
            shop_id=seller_shop.id,
            origin_clan_id=community.id,
            source_product_id=nails.id,
            content_kind="product",
            content_fingerprint="local-acceptance-spotlight-nails-v1",
            status="active",
            serving_status="serving",
            source_kind="direct_broadcast",
            commercial_mode="free",
            distribution_scope="direct_communities",
            opportunity_intent="offer",
            opportunity_category="product",
            opportunity_geo_scope="community",
            opportunity_availability="available",
            activated_at=now,
            expires_at=now + timedelta(days=2),
        )
        db.add(campaign)
        db.flush()
    else:
        campaign.shop_id = seller_shop.id
        campaign.origin_clan_id = community.id
        campaign.source_product_id = nails.id
        campaign.status = "active"
        campaign.serving_status = "serving"
        campaign.commercial_mode = "free"
        campaign.distribution_scope = "direct_communities"
        campaign.expires_at = now + timedelta(days=2)

    broadcast = (
        db.query(MarketplaceBroadcast)
        .filter(MarketplaceBroadcast.spotlight_campaign_id == campaign.id)
        .filter(MarketplaceBroadcast.clan_id == community.id)
        .order_by(MarketplaceBroadcast.id.desc())
        .first()
    )
    if broadcast is None:
        db.add(
            MarketplaceBroadcast(
                publication_key="local-acceptance-spotlight-nails-v1",
                spotlight_campaign_id=campaign.id,
                serving_status="serving",
                content_version=1,
                clan_id=community.id,
                author_user_id=seller.id,
                shop_id=seller_shop.id,
                message="Steel nails available from the acceptance shop.",
                image_url="https://placehold.co/640x360/png?text=Steel+nails",
                priority_mode="free",
                visibility_scope="direct_communities",
                expires_at=campaign.expires_at,
                authorized_expires_at=campaign.expires_at,
                serving_status_changed_at=now,
                created_at=now,
            )
        )
    else:
        broadcast.serving_status = "serving"
        broadcast.visibility_scope = "direct_communities"
        broadcast.expires_at = campaign.expires_at
        broadcast.authorized_expires_at = campaign.expires_at
        broadcast.message = "Steel nails available from the acceptance shop."
        broadcast.image_url = "https://placehold.co/640x360/png?text=Steel+nails"

    direct = (
        db.query(MarketplaceRequest)
        .filter(MarketplaceRequest.user_id == buyer.id)
        .filter(MarketplaceRequest.client_request_id == "local-acceptance-direct-nails-v1")
        .one_or_none()
    )
    if direct is None:
        direct = MarketplaceRequest(
            clan_id=community.id,
            user_id=buyer.id,
            direct_recipient_user_id=seller.id,
            client_request_id="local-acceptance-direct-nails-v1",
            conversation_kind="general_chat",
            direct_status="accepted",
            title="Direct supply conversation",
            description="Synthetic participant-bound Direct context for matching acceptance.",
            visibility_scope="community_visible",
            status="open",
            created_at=now,
        )
        db.add(direct)
    else:
        direct.clan_id = community.id
        direct.direct_recipient_user_id = seller.id
        direct.conversation_kind = "general_chat"
        direct.direct_status = "accepted"
        direct.status = "open"
        direct.title = "Direct supply conversation"

    vault_product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id == seller_shop.id)
        .filter(MarketplaceProduct.name == "Vault steel nails")
        .one_or_none()
    )
    if vault_product is None:
        vault_product = MarketplaceProduct(
            clan_id=community.id,
            shop_id=seller_shop.id,
            seller_user_id=seller.id,
            name="Vault steel nails",
            description="Authorised private Vault offer for isolated acceptance only.",
            price="1800",
            currency="NGN",
            visibility_mode="vault_private",
            is_active=True,
        )
        db.add(vault_product)
        db.flush()
    else:
        vault_product.clan_id = community.id
        vault_product.visibility_mode = "vault_private"
        vault_product.is_active = True

    release = (
        db.query(CommerceTaxonomyRelease)
        .filter(CommerceTaxonomyRelease.version_number == TRADE_RELEASE_VERSION)
        .filter(CommerceTaxonomyRelease.status == "published")
        .one()
    )
    nails_concept = (
        db.query(CommerceTaxonomyConcept)
        .filter(CommerceTaxonomyConcept.public_id == "GSN-TAX-C-NAILS")
        .one()
    )
    capability = (
        db.query(MarketplaceProductCapability)
        .filter(MarketplaceProductCapability.product_id == vault_product.id)
        .filter(MarketplaceProductCapability.concept_id == nails_concept.id)
        .one_or_none()
    )
    if capability is None:
        db.add(
            MarketplaceProductCapability(
                product_id=vault_product.id,
                concept_id=nails_concept.id,
                taxonomy_release_id=release.id,
                mapping_status="owner_selected",
                mapped_by_user_id=seller.id,
            )
        )

    container = (
        db.query(VaultContainer)
        .filter(VaultContainer.shop_id == seller_shop.id)
        .one_or_none()
    )
    if container is None:
        container = VaultContainer(
            shop_id=seller_shop.id,
            designed_positions=6,
            released_pilot_positions=1,
            state="active",
        )
        db.add(container)
        db.flush()
    block = (
        db.query(VaultBlock)
        .filter(VaultBlock.shop_id == seller_shop.id)
        .filter(VaultBlock.slot_number == 1)
        .one_or_none()
    )
    if block is None:
        block = VaultBlock(
            shop_id=seller_shop.id,
            container_id=container.id,
            slot_number=1,
            state="active",
            product_id=vault_product.id,
            activated_at=now,
            expires_at=now + timedelta(days=2),
        )
        db.add(block)
        db.flush()
    else:
        block.container_id = container.id
        block.state = "active"
        block.product_id = vault_product.id
        block.activated_at = now
        block.expires_at = now + timedelta(days=2)

    entitlement = (
        db.query(FeatureEntitlement)
        .filter(FeatureEntitlement.owner_user_id == seller.id)
        .filter(FeatureEntitlement.shop_id == seller_shop.id)
        .filter(FeatureEntitlement.feature_code == "vault_slot")
        .filter(FeatureEntitlement.payment_reference == "LOCAL-ACCEPTANCE-VAULT-SLOT")
        .one_or_none()
    )
    if entitlement is None:
        db.add(
            FeatureEntitlement(
                owner_user_id=seller.id,
                clan_id=community.id,
                shop_id=seller_shop.id,
                feature_code="vault_slot",
                plan_code="LOCAL_ACCEPTANCE",
                quantity_total=1,
                quantity_used=0,
                status="active",
                starts_at=now,
                expires_at=now + timedelta(days=2),
                payment_reference="LOCAL-ACCEPTANCE-VAULT-SLOT",
            )
        )
    else:
        entitlement.status = "active"
        entitlement.starts_at = now
        entitlement.expires_at = now + timedelta(days=2)
        entitlement.quantity_used = 0

    db.flush()
    link = (
        db.query(VaultAccessLink)
        .filter(VaultAccessLink.shop_id == seller_shop.id)
        .filter(VaultAccessLink.product_id == vault_product.id)
        .filter(VaultAccessLink.status == "active")
        .order_by(VaultAccessLink.id.desc())
        .first()
    )
    if link is None:
        link = create_vault_access_link(
            db,
            shop_id=seller_shop.id,
            owner_user_id=seller.id,
            product_id=vault_product.id,
            expires_at=now + timedelta(days=2),
            commit=False,
        )
    return {
        "spotlight_campaign_id": int(campaign.id),
        "direct_context_id": int(direct.id),
        "vault_access_token": str(link.token),
        "vault_product_id": int(vault_product.id),
    }


def main() -> None:
    with SessionLocal() as db:
        _synchronize_identity_sequences(db)
        users = {spec["key"]: _ensure_user(db, spec) for spec in _account_specs()}
        community = _ensure_community(db, users["buyer"].id)
        _ensure_membership(db, community.id, users["buyer"].id, "admin")
        _ensure_membership(db, community.id, users["seller"].id, "user")
        _ensure_membership(db, community.id, users["observer"].id, "user")
        for user in users.values():
            _ensure_settings(db, user, community.id)
        _ensure_public_shop_fixture(db, users["seller"], community)
        surface = {}
        if str(os.getenv("GSN_ACCEPTANCE_TRADE_FIXTURE", "")).strip().lower() in {"1", "true", "yes", "on"}:
            _ensure_trade_fixture(
                db,
                buyer=users["buyer"],
                seller=users["seller"],
                observer=users["observer"],
                community=community,
            )
            surface = _ensure_surface_fixture(
                db,
                buyer=users["buyer"],
                seller=users["seller"],
                community=community,
            )
        db.commit()
        _ensure_practice_credit_fixture(users["buyer"])
        print(
            "SEED_OK "
            f"community_id={community.id} "
            f"buyer_id={users['buyer'].id} "
            f"seller_id={users['seller'].id} "
            f"observer_id={users['observer'].id} "
            + " ".join(f"{key}={value}" for key, value in surface.items())
        )


if __name__ == "__main__":
    main()
