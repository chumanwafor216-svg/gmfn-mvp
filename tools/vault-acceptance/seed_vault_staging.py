from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from app.core.security import get_password_hash
from app.db.database import SessionLocal
from app.db.models import (
    Clan,
    ClanMembership,
    MarketplaceProduct,
    MarketplaceShop,
    TrustEvent,
    User,
    UserSettings,
    VaultBlock,
    VaultContainer,
    VaultPrivateOffer,
)
from app.services.pipeline_credit_commerce_service import (
    set_commercial_control,
    set_service_price,
)
from app.services.pipeline_credit_service import (
    ACCOUNT_PURPOSE_CUSTOMER,
    allocate_pipeline_credits,
)
from app.services.storage_retention_service import VAULT_PREVIEW_SERVICE_CODE


NOW = datetime.now(timezone.utc)
CREATOR_EMAIL = "gsn-vault-staging-creator@example.test"
VISITOR_EMAIL = "gsn-vault-staging-visitor@example.test"
CREATOR_PASSWORD = "VaultStagingCreator-20261222!"
VISITOR_PASSWORD = "VaultStagingVisitor-20261222!"
COMMUNITY_CODE = "GSN-VH-01-STAGING"
CREATOR_GMFN_ID = "GSN-VH-STAGING-CREATOR"
VISITOR_GMFN_ID = "GSN-VH-STAGING-VISITOR"
GLOBAL_TEST_CREDIT_LABEL = "GLOBAL TEST CREDITS — STAGING ONLY — NOT CASHABLE"


def ensure_user(db, *, email: str, password: str, display_name: str, gmfn_id: str, phone: str) -> User:
    user = db.query(User).filter(User.email == email).one_or_none()
    if user is None:
        user = User(
            email=email,
            hashed_password=get_password_hash(password),
            display_name=display_name,
            gmfn_id=gmfn_id,
            phone_e164=phone,
            phone_verified_at=NOW,
            role="user",
            personal_pool_balance=Decimal("0.00"),
            merchant_visibility_level="standard",
        )
        db.add(user)
        db.flush()
    else:
        user.hashed_password = get_password_hash(password)
        user.display_name = display_name
        user.gmfn_id = gmfn_id
        user.phone_e164 = phone
        user.phone_verified_at = user.phone_verified_at or NOW
    return user


def ensure_community(db, creator: User) -> Clan:
    community = db.query(Clan).filter(Clan.community_code == COMMUNITY_CODE).one_or_none()
    if community is None:
        community = Clan(
            name="GSN Vault Staging Circle",
            description="Synthetic GSN-VH-01 staging records only.",
            marketplace_name="GSN Vault Staging Market",
            marketplace_description="Synthetic Vault visitor acceptance surface.",
            community_code=COMMUNITY_CODE,
            created_by_user_id=creator.id,
            status="active",
            invite_code=f"{COMMUNITY_CODE}-INVITE",
            invite_created_at=NOW,
            invite_max_uses=20,
            invite_uses=0,
        )
        db.add(community)
        db.flush()
    return community


def ensure_membership(db, community: Clan, user: User, role: str) -> None:
    membership = (
        db.query(ClanMembership)
        .filter(ClanMembership.clan_id == community.id, ClanMembership.user_id == user.id)
        .one_or_none()
    )
    if membership is None:
        db.add(ClanMembership(clan_id=community.id, user_id=user.id, role=role))


def ensure_shop(db, community: Clan, creator: User) -> MarketplaceShop:
    shop = db.query(MarketplaceShop).filter(MarketplaceShop.owner_user_id == creator.id).one_or_none()
    if shop is None:
        shop = MarketplaceShop(
            clan_id=community.id,
            owner_user_id=creator.id,
            name="GSN Vault Synthetic Creator Shop",
            description="Two synthetic public lesson previews for phone acceptance.",
            is_active=True,
        )
        db.add(shop)
        db.flush()
    else:
        shop.clan_id = community.id
        shop.name = "GSN Vault Synthetic Creator Shop"
        shop.description = "Two synthetic public lesson previews for phone acceptance."
        shop.is_active = True
    settings = db.query(UserSettings).filter(UserSettings.user_id == creator.id).one_or_none()
    if settings is None:
        settings = UserSettings(user_id=creator.id, preferred_community_id=community.id, show_shop_public=True)
        db.add(settings)
    else:
        settings.preferred_community_id = community.id
        settings.show_shop_public = True
    return shop


def ensure_lesson(db, *, shop: MarketplaceShop, community: Clan, creator: User, slot: int, title: str, description: str) -> MarketplaceProduct:
    product = (
        db.query(MarketplaceProduct)
        .filter(MarketplaceProduct.shop_id == shop.id, MarketplaceProduct.name == title)
        .one_or_none()
    )
    if product is None:
        product = MarketplaceProduct(
            clan_id=community.id,
            shop_id=shop.id,
            seller_user_id=creator.id,
            name=title,
            description=description,
            price="25.00",
            currency="PC",
            pipeline_credit_price="25.00",
            visibility_mode="community_visible",
            is_active=True,
        )
        db.add(product)
        db.flush()
    else:
        product.description = description
        product.price = "25.00"
        product.currency = "PC"
        product.pipeline_credit_price = "25.00"
        product.visibility_mode = "community_visible"
        product.is_active = True

    block = (
        db.query(VaultBlock)
        .filter(VaultBlock.shop_id == shop.id, VaultBlock.slot_number == slot)
        .one_or_none()
    )
    container = db.query(VaultContainer).filter(VaultContainer.shop_id == shop.id).one_or_none()
    if container is None:
        container = VaultContainer(shop_id=shop.id, designed_positions=5, released_pilot_positions=5, state="active")
        db.add(container)
        db.flush()
    if block is None:
        block = VaultBlock(
            shop_id=shop.id,
            container_id=container.id,
            slot_number=slot,
            state="active",
            product_id=product.id,
            activated_at=NOW,
        )
        db.add(block)
        db.flush()
    else:
        block.container_id = container.id
        block.state = "active"
        block.product_id = product.id
        block.activated_at = block.activated_at or NOW

    offer = (
        db.query(VaultPrivateOffer)
        .filter(VaultPrivateOffer.block_id == block.id, VaultPrivateOffer.product_id == product.id)
        .one_or_none()
    )
    if offer is None:
        db.add(
            VaultPrivateOffer(
                block_id=block.id,
                shop_id=shop.id,
                product_id=product.id,
                media_type="video",
                caption="Free synthetic public preview; full lesson remains a direct creator sale.",
                owner_note="GSN-VH-01 staging fixture",
                status="published",
            )
        )
    else:
        offer.status = "published"
        offer.media_type = "video"
        offer.caption = "Free synthetic public preview; full lesson remains a direct creator sale."
    return product


def ensure_live_event(db, *, community: Clan, shop: MarketplaceShop, block: VaultBlock, creator: User) -> None:
    meeting_id = "gsn-vh-01-staging-live-20261222"
    event = db.query(TrustEvent).filter(TrustEvent.dedupe_key == f"community-meeting-reminder:{meeting_id}").one_or_none()
    meta = {
        "engine_version": "community_meeting_evidence_engine_v1",
        "source": "community.meeting_pack",
        "reason": "community_meeting_reminder_created",
        "meeting_id": meeting_id,
        "title": "Synthetic live production demonstration",
        "purpose": "Upcoming phone acceptance session for production, services and practical teaching.",
        "scheduled_at": (NOW + timedelta(days=2)).isoformat(),
        "meeting_provider": "synthetic-staging",
        "external_meeting_url": "https://example.com/gsn-vh-01-staging-live",
        "source_context": "vault_creator",
        "vault_shop_id": int(shop.id),
        "vault_block_id": int(block.id),
        "meeting_status": "scheduled",
        "status": "reminder_created",
        "package_feature_code": "community.meeting.pack",
        "package_consumed": True,
        "note": "Synthetic GSN-VH-01 staging event; no external session is active.",
    }
    if event is None:
        db.add(
            TrustEvent(
                event_type="community.meeting.reminder_created",
                clan_id=community.id,
                actor_user_id=creator.id,
                subject_user_id=creator.id,
                meta_json=json.dumps(meta, sort_keys=True),
                dedupe_key=f"community-meeting-reminder:{meeting_id}",
            )
        )
    else:
        event.meta_json = json.dumps(meta, sort_keys=True)


def seed() -> None:
    with SessionLocal() as db:
        creator = ensure_user(
            db,
            email=CREATOR_EMAIL,
            password=CREATOR_PASSWORD,
            display_name="Vault Staging Creator",
            gmfn_id=CREATOR_GMFN_ID,
            phone="+447700901201",
        )
        visitor = ensure_user(
            db,
            email=VISITOR_EMAIL,
            password=VISITOR_PASSWORD,
            display_name="Vault Staging Visitor",
            gmfn_id=VISITOR_GMFN_ID,
            phone="+447700901202",
        )
        community = ensure_community(db, creator)
        ensure_membership(db, community, creator, "admin")
        ensure_membership(db, community, visitor, "user")
        shop = ensure_shop(db, community, creator)
        first = ensure_lesson(
            db,
            shop=shop,
            community=community,
            creator=creator,
            slot=1,
            title="Production: package a plantain snack",
            description="Synthetic preview for the production category. The free clip is only an advert; the full lesson is arranged directly with the creator.",
        )
        second = ensure_lesson(
            db,
            shop=shop,
            community=community,
            creator=creator,
            slot=2,
            title="Technical service: repair a small mixer",
            description="Synthetic preview for the technical-services category. Full lesson sale remains outside GSN commission and custody.",
        )
        first_block = db.query(VaultBlock).filter(VaultBlock.product_id == first.id).one()
        ensure_live_event(db, community=community, shop=shop, block=first_block, creator=creator)
        set_service_price(
            db,
            service_code=VAULT_PREVIEW_SERVICE_CODE,
            region_code="global",
            pricing_mode="storage_byte_retention",
            duration_days=1,
            unit_label="preview lease",
            credit_market="global",
            terms={
                "storage_rate_per_gib_day": "0.02101044",
                "provider_operation_cost": "0.000205",
                "gsn_hosting_cost": "0.00",
                "margin_percent": "0.00",
                "minimum_credit_cost": "0.00",
                "storage_rate_schedule": [
                    {"effective_date": "2026-12-22", "storage_rate_per_gib_day": "0.02101044"},
                    {"effective_date": "2027-03-15", "storage_rate_per_gib_day": "0.02591355"},
                ],
                "fixture_label": GLOBAL_TEST_CREDIT_LABEL,
            },
            actor_user_id=creator.id,
        )
        set_commercial_control(
            db,
            lifecycle_status="enforced",
            decision_note="GSN-VH-01 isolated Vault staging only; no production charging authority.",
            actor_user_id=creator.id,
        )
        allocate_pipeline_credits(
            db,
            amount="100.00",
            owner_type="user",
            owner_user_id=creator.id,
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            currency="PC",
            pricing_region="global",
            credit_market="global",
            workflow_key="gsn_vh_01.staging.test_funding",
            idempotency_key="gsn-vh-01-global-test-credits-v1",
            reference_type="staging_fixture",
            reference_id="GSN-VH-01",
            note=GLOBAL_TEST_CREDIT_LABEL,
            created_by_user_id=creator.id,
            meta={"fixture": "GSN-VH-01", "label": GLOBAL_TEST_CREDIT_LABEL, "production_value": False},
        )
        db.commit()
        print(f"creator_gmfn_id={CREATOR_GMFN_ID}")
        print(f"visitor_gmfn_id={VISITOR_GMFN_ID}")
        print(f"creator_product_ids={first.id},{second.id}")
        print(f"shop_id={shop.id}")
        print(f"fixture_label={GLOBAL_TEST_CREDIT_LABEL}")
        print(f"synthetic_sha256={hashlib.sha256(b'GSN-VH-01 synthetic fixture').hexdigest()}")


if __name__ == "__main__":
    os.environ.setdefault("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    os.environ.setdefault("GSN_VAULT_PAYMENT_OPERATIONS_ENABLED", "1")
    seed()
