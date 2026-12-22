from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace

import pytest
from sqlalchemy import text

from app.core.auth import get_current_user
from app.db.database import engine
from app.db.database import SessionLocal
from app.db.pipeline_credit_models import PipelineCreditAccount, PipelineCreditLedgerEntry
from app.db.models import (
    CommunityDomain,
    CommunityDomainPolicy,
    FeatureEntitlement,
    MarketplaceProduct,
    MarketplaceShop,
    ProtectedTradeRecord,
    VaultAccessLink,
    VaultAccessLog,
    VaultBlock,
    VaultContainer,
    VaultOrder,
    VaultPrivateOffer,
    VaultVideoEntitlement,
)
from app.main import app
from app.services.vault_domain_service import vault_media_replacement_obligations
from app.services.vault_video_entitlement_service import (
    create_entitlement_delivery_url,
    refund_vault_video_for_fault,
    purchase_vault_video_with_pipeline_credits,
    refund_vault_video_before_delivery,
)


def _future(days: int = 30) -> datetime:
    return datetime.now(timezone.utc) + timedelta(days=days)


def test_vault_media_replacement_uses_existing_access_and_trade_obligations():
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()

    with SessionLocal() as db:
        assert vault_media_replacement_obligations(db, product_id=1) == []
        db.add(VaultAccessLink(
            shop_id=1,
            product_id=1,
            block_id=1,
            owner_user_id=1,
            token="vault-replacement-active-link",
            status="active",
            expires_at=_future(),
        ))
        db.commit()
        assert vault_media_replacement_obligations(db, product_id=1) == ["active_access_link"]

        link = db.query(VaultAccessLink).filter(VaultAccessLink.product_id == 1).one()
        link.max_views = 1
        link.views_used = 1
        db.commit()
        assert vault_media_replacement_obligations(db, product_id=1) == []

        link.max_views = None
        link.views_used = 0
        link.revoked_at = datetime.now(timezone.utc)
        db.commit()
        assert vault_media_replacement_obligations(db, product_id=1) == []

        link.revoked_at = None
        link.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.add(ProtectedTradeRecord(
            trade_code="VAULT-REPLACEMENT-TRADE",
            clan_id=1,
            creator_user_id=1,
            seller_user_id=1,
            buyer_user_id=1,
            shop_id=1,
            product_id=1,
            status="awaiting_buyer_acceptance",
            payment_status="not_started",
            release_status="not_requested",
            receipt_status="not_confirmed",
            dispute_status="none",
        ))
        db.commit()
        assert vault_media_replacement_obligations(db, product_id=1) == ["protected_trade"]

        trade = db.query(ProtectedTradeRecord).filter(ProtectedTradeRecord.product_id == 1).one()
        trade.status = "closed"
        trade.closed_at = datetime.now(timezone.utc)
        db.commit()
        assert vault_media_replacement_obligations(db, product_id=1) == []


def _ensure_vault_tables() -> None:
    CommunityDomain.__table__.create(bind=engine, checkfirst=True)
    CommunityDomainPolicy.__table__.create(bind=engine, checkfirst=True)
    MarketplaceShop.__table__.create(bind=engine, checkfirst=True)
    MarketplaceProduct.__table__.create(bind=engine, checkfirst=True)
    FeatureEntitlement.__table__.create(bind=engine, checkfirst=True)
    VaultOrder.__table__.create(bind=engine, checkfirst=True)
    VaultContainer.__table__.create(bind=engine, checkfirst=True)
    VaultBlock.__table__.create(bind=engine, checkfirst=True)
    VaultPrivateOffer.__table__.create(bind=engine, checkfirst=True)
    VaultAccessLink.__table__.create(bind=engine, checkfirst=True)
    VaultAccessLog.__table__.create(bind=engine, checkfirst=True)


def _seed_vault_owner(*, entitlement_quantity: int = 2) -> None:
    _ensure_vault_tables()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (
                    id, email, hashed_password, display_name, role, gmfn_id
                ) VALUES (
                    1, 'vault-owner@example.com', 'hashed', 'Vault Owner', 'user', 'GMFN-U-VAULT'
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clans (id, name, marketplace_name, invite_code)
                VALUES (1, 'Vault Clan', 'Vault Clan Marketplace', 'VAULTTEST1')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (1, 1, 1, 'member', 0)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, description, is_active
                ) VALUES (
                    1, 1, 1, 'Vault Owner Shop', 'Private offer shop', 1
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO feature_entitlements (
                    id, owner_user_id, clan_id, shop_id, feature_code, plan_code,
                    quantity_total, quantity_used, status, starts_at, expires_at,
                    payment_reference
                ) VALUES (
                    1, 1, 1, 1, 'vault_slot', 'PLAN_VAULT_SLOT_1_PERIOD',
                    :quantity_total, 0, 'active', :starts_at, :expires_at,
                    'VAULT-TEST-ENTITLEMENT'
                )
                """
            ),
            {
                "quantity_total": int(entitlement_quantity),
                "starts_at": datetime.now(timezone.utc),
                "expires_at": _future(),
            },
        )


def _seed_community_domain_vault_policy(*, mode: str = "off") -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO community_domains (
                    id,
                    domain_name,
                    display_name,
                    domain_type,
                    template_key,
                    owner_user_id,
                    clan_id,
                    status,
                    verification_status,
                    created_at,
                    updated_at
                )
                VALUES (
                    1,
                    'vault-feature-policy-domain',
                    'Vault Feature Policy Domain',
                    'ngo_project_network',
                    'ngo_project_network',
                    1,
                    1,
                    'active',
                    'unverified',
                    CURRENT_TIMESTAMP,
                    CURRENT_TIMESTAMP
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO community_domain_policies (
                    id,
                    community_domain_id,
                    policy_key,
                    action_key,
                    scope_type,
                    review_mode,
                    required_role,
                    status,
                    policy_summary,
                    config_json,
                    created_by_user_id,
                    created_at,
                    updated_at
                )
                VALUES (
                    1,
                    1,
                    'domain.feature_policy',
                    'domain.features.configure',
                    'domain',
                    'domain_admin_review',
                    'owner_admin',
                    'active',
                    'Vault route feature policy test',
                    :config_json,
                    1,
                    CURRENT_TIMESTAMP,
                    CURRENT_TIMESTAMP
                )
                """
            ),
            {"config_json": json.dumps({"features": {"vault": mode}})},
        )


def _seed_private_vault_product() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_products (
                    id, clan_id, shop_id, seller_user_id, title, description,
                    price, currency, image_url, video_url, visibility_mode, is_active
                ) VALUES (
                    1, 1, 1, 1, 'Private Vault Offer', 'Only visible through one Vault link',
                    '20', 'GBP', '/uploads/vault/private.jpg', NULL, 'vault_private', 1
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO vault_blocks (
                    id, shop_id, slot_number, state, product_id, activated_at, expires_at
                ) VALUES (
                    1, 1, 1, 'active', 1, :activated_at, :expires_at
                )
                """
            ),
            {"activated_at": datetime.now(timezone.utc), "expires_at": _future()},
        )
        conn.execute(
            text(
                """
                INSERT INTO vault_private_offers (
                    id, block_id, shop_id, product_id, media_type, media_url,
                    thumbnail_url, caption, status
                ) VALUES (
                    1, 1, 1, 1, 'image', '/uploads/vault/private.jpg',
                    '/uploads/vault/private.jpg', 'Only visible through one Vault link', 'published'
                )
                """
            )
        )


def _seed_vault_buyers() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (
                    id, email, hashed_password, display_name, role, gmfn_id
                ) VALUES
                    (2, 'vault-buyer@example.com', 'hashed', 'Vault Buyer', 'user', 'GSN-U-VAULTBUYER'),
                    (3, 'vault-other@example.com', 'hashed', 'Other Buyer', 'user', 'GSN-U-VAULTOTHER')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (
                    clan_id, user_id, role, personal_pool_balance
                ) VALUES
                    (1, 2, 'member', 0),
                    (1, 3, 'member', 0)
                """
            )
        )


def test_vault_video_pipeline_credit_purchase_is_idempotent(monkeypatch):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()
    _seed_vault_buyers()
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setattr(
        "app.services.vault_video_entitlement_service.verify_full_video_storage_ref",
        lambda value: {
            "storage_ref": value,
            "content_type": "video/mp4",
            "byte_size": 1200,
        },
    )

    with SessionLocal() as db:
        product = db.get(MarketplaceProduct, 1)
        product.pipeline_credit_price = "3.50"
        product.full_video_storage_ref = "r2://private/vault/product-1/full.mp4"
        db.add(
            PipelineCreditAccount(
                account_key="customer_service:user:2",
                account_purpose="customer_service",
                owner_type="user",
                owner_user_id=2,
                currency="PC",
                pricing_region="global",
                balance=Decimal("10.00"),
                version=0,
                status="active",
            )
        )
        db.flush()
        account = db.query(PipelineCreditAccount).filter_by(account_key="customer_service:user:2").one()
        db.add(
            PipelineCreditLedgerEntry(
                account_id=account.id,
                user_id=2,
                entry_type="allocation",
                credit_amount=Decimal("10.00"),
                balance_after=Decimal("10.00"),
                workflow_key="pytest.seed",
                idempotency_key="pytest-vault-video-seed",
                created_by_user_id=1,
            )
        )
        db.commit()

        first = purchase_vault_video_with_pipeline_credits(
            db,
            product=product,
            buyer_user_id=2,
            idempotency_key="vault-video-purchase-test-1",
        )
        second = purchase_vault_video_with_pipeline_credits(
            db,
            product=product,
            buyer_user_id=2,
            idempotency_key="vault-video-purchase-test-1",
        )

        assert first.id == second.id
        assert first.protected_trade_id is None
        assert first.purchase_currency == "PC"
        assert Decimal(str(first.purchase_amount)) == Decimal("3.50")
        assert first.status == "paid_pending_delivery"
        db.refresh(account)
        assert Decimal(str(account.balance)) == Decimal("6.50")
        assert db.query(VaultVideoEntitlement).count() == 1
        assert db.query(PipelineCreditLedgerEntry).filter(
            PipelineCreditLedgerEntry.workflow_key == "marketplace.vault_video.purchase"
        ).count() == 1

        refunded = refund_vault_video_before_delivery(
            db,
            entitlement=first,
            reason="bought_by_mistake",
            actor_user_id=2,
        )
        repeated_refund = refund_vault_video_before_delivery(
            db,
            entitlement=first,
            reason="bought_by_mistake",
            actor_user_id=2,
        )
        assert refunded.id == repeated_refund.id
        assert refunded.status == "refunded"
        assert refunded.refund_ledger_entry_id is not None
        db.refresh(account)
        assert Decimal(str(account.balance)) == Decimal("10.00")
        assert db.query(PipelineCreditLedgerEntry).filter(
            PipelineCreditLedgerEntry.workflow_key == "marketplace.vault_video.refund"
        ).count() == 1

        account_three = PipelineCreditAccount(
            account_key="customer_service:user:3",
            account_purpose="customer_service",
            owner_type="user",
            owner_user_id=3,
            currency="PC",
            pricing_region="global",
            balance=Decimal("10.00"),
            version=0,
            status="active",
        )
        db.add(account_three)
        db.flush()
        db.add(
            PipelineCreditLedgerEntry(
                account_id=account_three.id,
                user_id=3,
                entry_type="allocation",
                credit_amount=Decimal("10.00"),
                balance_after=Decimal("10.00"),
                workflow_key="pytest.seed",
                idempotency_key="pytest-vault-video-seed-three",
                created_by_user_id=1,
            )
        )
        db.commit()
        third_purchase = purchase_vault_video_with_pipeline_credits(
            db,
            product=product,
            buyer_user_id=3,
            idempotency_key="vault-video-purchase-test-3",
        )
        monkeypatch.setattr(
            "app.services.vault_video_entitlement_service.create_presigned_download",
            lambda storage_ref, expires: "https://downloads.example.test/full.mp4",
        )
        delivery_url = create_entitlement_delivery_url(db, entitlement=third_purchase)
        assert delivery_url.endswith("full.mp4")
        assert third_purchase.status == "active"
        assert third_purchase.delivery_started_at is not None
        assert third_purchase.download_count == 1
        with pytest.raises(ValueError, match="no longer eligible"):
            refund_vault_video_before_delivery(
                db,
                entitlement=third_purchase,
                reason="bought_by_mistake",
                actor_user_id=3,
            )
        fault_refund = refund_vault_video_for_fault(
            db,
            entitlement=third_purchase,
            reason="content_fault",
            actor_user_id=1,
        )
        assert fault_refund.status == "refunded"
        account_three = db.get(PipelineCreditAccount, account_three.id)
        assert Decimal(str(account_three.balance)) == Decimal("10.00")


def test_vault_status_creates_blocks_and_syncs_legacy_entitlement(
    client,
    override_current_user_user,
):
    _seed_vault_owner(entitlement_quantity=2)

    res = client.get("/marketplace/shops/1/vault-status")

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["shop_id"] == 1
    assert body["container_count"] == 1
    assert body["position_count"] == 6
    assert body["container_id"] > 0
    assert body["max_slots"] == 6
    assert body["designed_positions"] == 6
    assert body["released_pilot_positions"] == 1
    assert body["locked_positions"] == [2, 3, 4, 5, 6]
    assert body["active_paid_slots"] == 2
    assert len(body["blocks"]) == 6
    assert [block["slot_number"] for block in body["blocks"]] == [1, 2, 3, 4, 5, 6]
    assert [block["state"] for block in body["blocks"][:2]] == ["active", "active"]
    assert [block["state"] for block in body["blocks"][2:]] == ["inactive", "inactive", "inactive", "inactive"]
    assert {block["container_id"] for block in body["blocks"]} == {body["container_id"]}


def test_vault_access_link_requires_and_returns_one_active_block_scope(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GMFN_SECRET_KEY", "pytest-vault-commerce-secret")
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()

    missing_scope = client.post("/marketplace/shops/1/vault-access-links", json={})
    assert missing_scope.status_code == 400
    assert "one selected private block" in missing_scope.json()["detail"]

    created = client.post(
        "/marketplace/shops/1/vault-access-links",
        json={"product_id": 1, "max_views": 2},
    )
    assert created.status_code == 200, created.text
    first_link = created.json()["item"]
    assert first_link["product_id"] == 1
    assert first_link["block_id"] == 1
    assert first_link["status"] == "active"

    replacement = client.post(
        "/marketplace/shops/1/vault-access-links",
        json={"product_id": 1, "max_views": 2},
    )
    assert replacement.status_code == 200, replacement.text
    second_link = replacement.json()["item"]
    assert second_link["product_id"] == 1
    assert second_link["block_id"] == 1
    assert second_link["id"] != first_link["id"]

    listed = client.get("/marketplace/shops/1/vault-access-links")
    assert listed.status_code == 200, listed.text
    items = listed.json()["items"]
    assert {item["id"]: item["status"] for item in items} == {
        first_link["id"]: "revoked",
        second_link["id"]: "active",
    }

    viewed = client.get(f"/marketplace/vault-access/{second_link['token']}")
    assert viewed.status_code == 200, viewed.text
    view_body = viewed.json()
    assert view_body["ok"] is True
    assert view_body["product_id"] == 1
    assert view_body["block_id"] == 1
    assert "products" not in view_body
    assert view_body["views_used"] == 0

    opened = client.post(f"/marketplace/vault-access/{second_link['token']}/open")
    assert opened.status_code == 200, opened.text
    assert [product["id"] for product in opened.json()["products"]] == [1]
    assert opened.json()["views_used"] == 1

    opened_again = client.post(f"/marketplace/vault-access/{second_link['token']}/open")
    assert opened_again.status_code == 200, opened_again.text
    assert opened_again.json()["views_used"] == 2

    exhausted = client.post(f"/marketplace/vault-access/{second_link['token']}/open")
    assert exhausted.status_code == 200, exhausted.text
    assert exhausted.json()["ok"] is False
    assert exhausted.json()["status"] == "exhausted"
    assert "products" not in exhausted.json()

    with engine.begin() as conn:
        log_count = conn.execute(text("SELECT COUNT(*) FROM vault_access_logs")).scalar_one()
    assert log_count == 3


def test_vault_purchase_continuation_is_exact_buyer_bound_and_idempotent(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GMFN_SECRET_KEY", "pytest-vault-commerce-secret")
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()
    _seed_vault_buyers()

    created = client.post(
        "/marketplace/shops/1/vault-access-links",
        json={"product_id": 1, "max_views": 1},
    )
    assert created.status_code == 200, created.text
    link = created.json()["item"]

    opened = client.post(f"/marketplace/vault-access/{link['token']}/open")
    assert opened.status_code == 200, opened.text
    opened_body = opened.json()
    assert opened_body["status"] == "active"
    assert opened_body["views_used"] == 1
    continuation_token = opened_body["transaction_continuation_token"]
    assert continuation_token

    exhausted = client.post(f"/marketplace/vault-access/{link['token']}/open")
    assert exhausted.status_code == 200, exhausted.text
    assert exhausted.json()["status"] == "exhausted"

    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
        id=2,
        email="vault-buyer@example.com",
        role="user",
        gmfn_id="GSN-U-VAULTBUYER",
    )
    resumed = client.post(
        f"/marketplace/vault-access/{link['token']}/resume",
        json={"continuation_token": continuation_token},
    )
    assert resumed.status_code == 200, resumed.text
    purchase_token = resumed.json()["purchase_access_token"]
    assert purchase_token

    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
        id=3,
        email="vault-other@example.com",
        role="user",
        gmfn_id="GSN-U-VAULTOTHER",
    )
    wrong_buyer = client.post(
        "/marketplace/requests/product-purchase-intentions",
        json={
            "product_id": 1,
            "shop_id": 1,
            "clan_id": 1,
            "client_request_id": "vault-purchase-wrong-buyer",
            "intent_type": "buy_now",
            "quantity": 1,
            "fulfilment_method": "collection",
            "origin_source": "vault",
            "vault_purchase_access_token": purchase_token,
        },
    )
    assert wrong_buyer.status_code == 403, wrong_buyer.text
    assert "another member" in wrong_buyer.json()["detail"]

    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(
        id=2,
        email="vault-buyer@example.com",
        role="user",
        gmfn_id="GSN-U-VAULTBUYER",
    )
    purchase_payload = {
        "product_id": 1,
        "shop_id": 1,
        "clan_id": 1,
        "client_request_id": "vault-purchase-exact-1001",
        "intent_type": "buy_now",
        "quantity": 2,
        "fulfilment_method": "collection",
        "origin_source": "vault",
        "vault_purchase_access_token": purchase_token,
    }
    purchased = client.post(
        "/marketplace/requests/product-purchase-intentions",
        json=purchase_payload,
    )
    assert purchased.status_code == 200, purchased.text
    replayed = client.post(
        "/marketplace/requests/product-purchase-intentions",
        json=purchase_payload,
    )
    assert replayed.status_code == 200, replayed.text
    assert replayed.json()["id"] == purchased.json()["id"]
    assert replayed.json()["purchase_continuation"]["reused_existing"] is True
    assert purchased.json()["commercial_intent"]["origin_source"] == "vault"

    request_id = int(purchased.json()["id"])
    with engine.begin() as conn:
        request_count = conn.execute(
            text(
                """
                SELECT COUNT(*) FROM marketplace_requests
                WHERE user_id = 2
                  AND client_request_id = 'vault-purchase-exact-1001'
                """
            )
        ).scalar_one()
        response_count = conn.execute(
            text(
                """
                SELECT COUNT(*) FROM marketplace_request_responses
                WHERE marketplace_request_id = :request_id
                """
            ),
            {"request_id": request_id},
        ).scalar_one()
        notification_count = conn.execute(
            text(
                """
                SELECT COUNT(*) FROM notifications
                WHERE user_id = 1
                  AND title = 'Private request for you'
                  AND action_url LIKE '%focus=conversation'
                """
            )
        ).scalar_one()
        activity_detail = conn.execute(
            text(
                """
                SELECT detail FROM marketplace_request_activities
                WHERE marketplace_request_id = :request_id
                  AND event_type = 'purchase_intention_created'
                """
            ),
            {"request_id": request_id},
        ).scalar_one()
        conn.execute(
            text(
                """
                UPDATE vault_access_links
                SET status = 'revoked', revoked_at = CURRENT_TIMESTAMP
                WHERE id = :link_id
                """
            ),
            {"link_id": int(link["id"])},
        )

    assert request_count == 1
    assert response_count == 1
    assert notification_count == 1
    assert '"origin_source":"vault"' in activity_detail
    assert continuation_token not in activity_detail
    assert purchase_token not in activity_detail

    revoked_purchase = client.post(
        "/marketplace/requests/product-purchase-intentions",
        json={
            **purchase_payload,
            "client_request_id": "vault-purchase-after-revoke",
        },
    )
    assert revoked_purchase.status_code == 403, revoked_purchase.text
    assert "revoked" in revoked_purchase.json()["detail"]


def test_vault_access_link_with_missing_product_scope_fails_closed(
    client,
    override_current_user_user,
):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()
    created = client.post(
        "/marketplace/shops/1/vault-access-links",
        json={"product_id": 1},
    )
    assert created.status_code == 200, created.text
    token = created.json()["item"]["token"]

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                UPDATE vault_access_links
                SET product_id = NULL, status = 'active'
                WHERE token = :token
                """
            ),
            {"token": token},
        )

    viewed = client.get(f"/marketplace/vault-access/{token}")

    assert viewed.status_code == 200, viewed.text
    assert viewed.json()["ok"] is False
    assert viewed.json()["status"] == "product_inactive"
    assert "products" not in viewed.json()


def test_vault_access_link_create_respects_disabled_community_domain_vault_policy(
    client,
    override_current_user_user,
):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()
    _seed_community_domain_vault_policy(mode="off")

    response = client.post(
        "/marketplace/shops/1/vault-access-links",
        json={"product_id": 1},
    )

    assert response.status_code == 403, response.text
    detail = response.json()["detail"]
    assert detail["code"] == "community_domain_feature_disabled"
    assert detail["feature_key"] == "vault"
    assert "private Vault content" in detail["message"]
    with engine.begin() as conn:
        link_count = conn.execute(text("SELECT COUNT(*) FROM vault_access_links")).scalar_one()
    assert link_count == 0


def test_vault_access_link_create_respects_admin_only_domain_mode(
    client,
    override_current_user_user,
):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (
                    id, email, hashed_password, display_name, role, gmfn_id
                ) VALUES (
                    2, 'domain-owner@example.com', 'hashed', 'Domain Owner',
                    'user', 'GMFN-U-DOMAIN'
                )
                """
            )
        )
    _seed_community_domain_vault_policy(mode="admin_only")
    with engine.begin() as conn:
        conn.execute(
            text("UPDATE community_domains SET owner_user_id = 2 WHERE id = 1")
        )

    response = client.post(
        "/marketplace/shops/1/vault-access-links",
        json={"product_id": 1},
    )

    assert response.status_code == 403, response.text
    detail = response.json()["detail"]
    assert detail["code"] == "community_domain_feature_admin_required"
    assert detail["feature_mode"] == "admin_only"
    assert "limited to Community Domain owners and admins" in detail["message"]
    with engine.begin() as conn:
        link_count = conn.execute(text("SELECT COUNT(*) FROM vault_access_links")).scalar_one()
    assert link_count == 0


def test_vault_access_view_stops_when_community_domain_vault_policy_is_disabled(
    client,
    override_current_user_user,
):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()

    created = client.post(
        "/marketplace/shops/1/vault-access-links",
        json={"product_id": 1, "max_views": 2},
    )
    assert created.status_code == 200, created.text
    token = created.json()["item"]["token"]

    _seed_community_domain_vault_policy(mode="off")

    viewed = client.get(f"/marketplace/vault-access/{token}")

    assert viewed.status_code == 200, viewed.text
    body = viewed.json()
    assert body["ok"] is False
    assert body["status"] == "domain_vault_disabled"
    assert body["detail"] == "Vault is not enabled for this Community Domain."
    with engine.begin() as conn:
        log_count = conn.execute(text("SELECT COUNT(*) FROM vault_access_logs")).scalar_one()
    assert log_count == 1


def test_vault_access_link_rejects_malformed_integer_controls(
    client,
    override_current_user_user,
):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()

    base_payload = {"product_id": 1, "max_views": 2}

    for field_name in ("product_id", "max_views"):
        payload = dict(base_payload)
        payload[field_name] = False
        rejected_bool = client.post("/marketplace/shops/1/vault-access-links", json=payload)
        assert rejected_bool.status_code == 422, (field_name, rejected_bool.text)
        assert f"{field_name} must be an integer, not a boolean" in rejected_bool.text

        payload[field_name] = 1.0
        rejected_float = client.post("/marketplace/shops/1/vault-access-links", json=payload)
        assert rejected_float.status_code == 422, (field_name, rejected_float.text)
        assert f"{field_name} must be an integer, not a float" in rejected_float.text


def test_vault_access_link_rejects_malformed_boolean_controls_before_link_write(
    client,
    override_current_user_user,
):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()

    base_payload = {
        "product_id": 1,
        "max_views": 2,
        "allow_download": False,
        "allow_print": False,
        "allow_reshare": False,
        "watermark_enabled": True,
    }

    for field_name in ("allow_download", "allow_print", "allow_reshare", "watermark_enabled"):
        payload = dict(base_payload)
        payload[field_name] = "yes"
        response = client.post("/marketplace/shops/1/vault-access-links", json=payload)
        assert response.status_code == 422, (field_name, response.text)
        assert f"{field_name} must be boolean" in response.text

    with engine.begin() as conn:
        link_count = conn.execute(text("SELECT COUNT(*) FROM vault_access_links")).scalar_one()
    assert link_count == 0


def test_vault_access_link_rejects_malformed_expiry_controls_before_mutation(
    client,
    override_current_user_user,
):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()

    create_response = client.post(
        "/marketplace/shops/1/vault-access-links",
        json={"product_id": 1, "expires_at": _future(2).isoformat()},
    )
    assert create_response.status_code == 200, create_response.text
    link = create_response.json()["item"]
    original_expires_at = link["expires_at"]

    create_bad_expiry = client.post(
        "/marketplace/shops/1/vault-access-links",
        json={"product_id": 1, "expires_at": 12345},
    )
    assert create_bad_expiry.status_code == 422, create_bad_expiry.text
    assert "expires_at must be an ISO datetime string" in create_bad_expiry.text

    extend_bad_expiry = client.post(
        f"/marketplace/vault-access-links/{link['id']}/extend",
        json={"expires_at": True},
    )
    assert extend_bad_expiry.status_code == 422, extend_bad_expiry.text
    assert "expires_at must be an ISO datetime string" in extend_bad_expiry.text

    listed = client.get("/marketplace/shops/1/vault-access-links")
    assert listed.status_code == 200, listed.text
    items = listed.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == link["id"]
    assert items[0]["expires_at"] == original_expires_at
