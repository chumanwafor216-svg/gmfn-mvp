from __future__ import annotations

from decimal import Decimal

import pytest
from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.services.pipeline_credit_commerce_service import (
    PipelineCreditCommerceError,
    set_acquisition_pack,
    set_commercial_control,
    set_pricing_policy,
    set_service_price,
)
from app.services.pipeline_credit_service import (
    ACCOUNT_PURPOSE_CUSTOMER,
    allocate_pipeline_credits,
)
from app.services.shop_subscription_service import shop_is_discoverable


def _seed_vault_owner() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, display_name, role, gmfn_id)
                VALUES (1, 'vault-credit-owner@example.com', 'hashed', 'Vault Credit Owner', 'user', 'GMFN-U-PCV')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clans (id, name, marketplace_name, invite_code)
                VALUES (1, 'Pipeline Credit Clan', 'Pipeline Credit Marketplace', 'PCVAULT1')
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
                    1, 1, 1, 'Pipeline Credit Vault Shop', 'Vault debit test shop', 1
                )
                """
            )
        )


def _configure_vault_price(*, credit_cost: str = "20.00", duration_days: int = 30) -> None:
    with SessionLocal() as db:
        set_service_price(
            db,
            service_code="vault.slot",
            region_code="global",
            pricing_mode="fixed_credits",
            credit_cost=credit_cost,
            duration_days=duration_days,
            unit_label="block",
            actor_user_id=1,
        )


def _set_commercial_status(status: str = "enforced") -> None:
    with SessionLocal() as db:
        set_commercial_control(
            db,
            lifecycle_status=status,
            decision_note=f"Test commercial status configured as {status}",
            actor_user_id=1,
        )


def _fund_customer(amount: str) -> None:
    with SessionLocal() as db:
        allocate_pipeline_credits(
            db,
            owner_type="user",
            owner_user_id=1,
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            pricing_region="global",
            currency="PC",
            amount=amount,
            workflow_key="test.customer_service_funding",
            idempotency_key=f"test-customer-funding-{amount}",
            created_by_user_id=1,
        )


def _quote(client, *, quantity: int, key: str):
    return client.post(
        "/pipeline-credits/service-quotes",
        json={
            "service_code": "vault.slot",
            "quantity": quantity,
            "region_code": "global",
            "context": {"shop_id": 1, "clan_id": 1},
            "idempotency_key": key,
        },
    )


def test_operator_catalogue_starts_vacant_and_requires_admin(
    client,
    override_current_user_user,
):
    denied = client.get("/pipeline-credits/admin/pricing-catalogue")
    assert denied.status_code == 403

    catalogue = client.get("/pipeline-credits/service-catalogue")
    assert catalogue.status_code == 200, catalogue.text
    body = catalogue.json()
    assert body["pricing_policy"] is None
    vault = next(item for item in body["services"] if item["service_code"] == "vault.slot")
    assert vault["configured"] is False
    assert vault["credit_cost"] is None


def test_shop_subscription_uses_onboarding_grant_and_debits_pipeline_credit(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_SHOP_SUBSCRIPTION_REQUIRED", "1")
    monkeypatch.setenv("GSN_SHOP_SUBSCRIPTION_PILOT_ENABLED", "1")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    _seed_vault_owner()

    with SessionLocal() as db:
        set_service_price(
            db,
            service_code="shop.subscription",
            region_code="global",
            pricing_mode="fixed_credits",
            credit_cost="10.00",
            duration_days=30,
            unit_label="30-day shop subscription",
            terms={
                "pilot_only": True,
                "pilot_charge_mode": "credit_debit",
                "internal_credit_only": True,
            },
            actor_user_id=1,
        )
    _set_commercial_status("pilot")

    balance = client.get("/pipeline-credits/me-service-balance")
    assert balance.status_code == 200, balance.text
    assert balance.json()["account"]["balance"] == "150.00"
    assert balance.json()["onboarding_grant"]["granted"] is True

    quoted = client.post(
        "/pipeline-credits/service-quotes",
        json={
            "service_code": "shop.subscription",
            "quantity": 1,
            "region_code": "global",
            "context": {"shop_id": 1, "clan_id": 1},
            "idempotency_key": "shop-subscription-quote-test",
        },
    )
    assert quoted.status_code == 201, quoted.text
    quote = quoted.json()["quote"]
    assert quote["charge_mode"] == "credit_debit"
    assert quote["charged_credit_cost"] == "10.00"
    assert quote["resulting_balance"] == "140.00"

    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": "shop-subscription-spend-test",
        },
    )
    assert spent.status_code == 201, spent.text
    assert spent.json()["spend"]["balance"] == "140.00"
    assert spent.json()["spend"]["result"]["feature_code"] == "shop_subscription"

    with SessionLocal() as db:
        shop = db.execute(text("SELECT is_active FROM marketplace_shops WHERE id = 1")).scalar_one()
        assert shop is True or shop == 1
        from app.db.models import MarketplaceShop

        assert shop_is_discoverable(db, shop=db.get(MarketplaceShop, 1)) is True


def test_spotlight_credit_uses_one_pipeline_credit_and_grants_priority_entitlement(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_SHOP_SUBSCRIPTION_PILOT_ENABLED", "1")
    monkeypatch.setenv("GSN_SPOTLIGHT_PC_PILOT_ENABLED", "1")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    _seed_vault_owner()

    with SessionLocal() as db:
        set_service_price(
            db,
            service_code="spotlight.credit",
            region_code="global",
            pricing_mode="fixed_credits",
            credit_cost="1.00",
            duration_days=1,
            unit_label="Spotlight campaign credit",
            terms={
                "pilot_only": True,
                "pilot_charge_mode": "credit_debit",
                "internal_credit_only": True,
            },
            actor_user_id=1,
        )
    _set_commercial_status("pilot")

    balance = client.get("/pipeline-credits/me-service-balance")
    assert balance.status_code == 200, balance.text
    assert balance.json()["account"]["balance"] == "150.00"

    quoted = client.post(
        "/pipeline-credits/service-quotes",
        json={
            "service_code": "spotlight.credit",
            "quantity": 1,
            "region_code": "global",
            "context": {"shop_id": 1, "clan_id": 1},
            "idempotency_key": "spotlight-credit-quote-test",
        },
    )
    assert quoted.status_code == 201, quoted.text
    quote = quoted.json()["quote"]
    assert quote["charge_mode"] == "credit_debit"
    assert quote["charged_credit_cost"] == "1.00"
    assert quote["resulting_balance"] == "149.00"

    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": "spotlight-credit-spend-test",
        },
    )
    assert spent.status_code == 201, spent.text
    assert spent.json()["spend"]["balance"] == "149.00"
    assert spent.json()["spend"]["result"]["feature_code"] == "spotlight_priority"


def test_pipeline_credit_catalogue_reports_connected_entitlement_services(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAID_SPOTLIGHT_V1_ENABLED", "1")

    catalogue = client.get("/pipeline-credits/service-catalogue")
    assert catalogue.status_code == 200, catalogue.text
    body = catalogue.json()
    assert body["acquisition_checkout_connected"] is False
    assert body["acquisition_instruction_connected"] is True
    services = {item["service_code"]: item for item in body["services"]}

    for service_code in (
        "vault.slot",
        "paid_spotlight.day",
        "paid_repost.reach",
        "merchant_verification.period",
        "community.member_capacity",
        "community_domain.period",
        "community.rosca_service",
        "community.meeting_pack",
    ):
        assert services[service_code]["connected"] is True

    assert services["shop.extra_space"]["connected"] is False


def test_conversion_change_versions_service_without_rewriting_old_quote(
    client,
    override_current_user,
):
    _seed_vault_owner()

    policy = client.put(
        "/pipeline-credits/admin/pricing-policy",
        json={
            "region_code": "global",
            "currency": "GBP",
            "credits_per_currency_unit": "5",
        },
    )
    assert policy.status_code == 200, policy.text

    service = client.put(
        "/pipeline-credits/admin/service-prices/vault.slot",
        json={
            "region_code": "global",
            "pricing_mode": "conversion",
            "cash_reference_amount": "4",
            "cash_reference_currency": "GBP",
            "duration_days": 30,
            "unit_label": "block",
        },
    )
    assert service.status_code == 200, service.text
    first_version = next(
        item for item in service.json()["services"] if item["service_code"] == "vault.slot"
    )
    assert first_version["credit_cost"] == "20.00"
    assert first_version["version"] == 1

    _set_commercial_status()

    old_quote = _quote(client, quantity=1, key="vault-conversion-quote-v1")
    assert old_quote.status_code == 201, old_quote.text
    assert old_quote.json()["quote"]["total_credit_cost"] == "20.00"
    assert old_quote.json()["quote"]["service_version"] == 1

    repriced = client.put(
        "/pipeline-credits/admin/pricing-policy",
        json={
            "region_code": "global",
            "currency": "GBP",
            "credits_per_currency_unit": "6",
        },
    )
    assert repriced.status_code == 200, repriced.text
    active = next(
        item for item in repriced.json()["services"] if item["service_code"] == "vault.slot"
    )
    assert active["credit_cost"] == "24.00"
    assert active["version"] == 2

    new_quote = _quote(client, quantity=1, key="vault-conversion-quote-v2")
    assert new_quote.status_code == 201, new_quote.text
    assert new_quote.json()["quote"]["total_credit_cost"] == "24.00"
    assert new_quote.json()["quote"]["service_version"] == 2

    with engine.begin() as conn:
        immutable_old_cost = conn.execute(
            text(
                """
                SELECT total_credit_cost
                FROM pipeline_credit_service_quotes
                WHERE idempotency_key = 'vault-conversion-quote-v1'
                """
            )
        ).scalar_one()
    assert Decimal(str(immutable_old_cost)) == Decimal("20.00")


def test_service_spend_is_blocked_while_payment_operations_are_suspended(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    _seed_vault_owner()
    _configure_vault_price(credit_cost="10.00")
    _fund_customer("20.00")
    _set_commercial_status()

    quoted = _quote(client, quantity=1, key="vault-suspended-spend-quote")
    assert quoted.status_code == 201, quoted.text
    quote = quoted.json()["quote"]

    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": f"spend-{quote['quote_key']}",
        },
    )
    assert spent.status_code == 409, spent.text
    assert spent.json()["detail"]["code"] == "payment_operations_suspended"

    with engine.begin() as conn:
        assert conn.execute(
            text("SELECT balance FROM pipeline_credit_accounts WHERE account_key = 'customer_service:user:1'")
        ).scalar_one() == 20
        assert conn.execute(
            text("SELECT COUNT(*) FROM pipeline_credit_ledger_entries WHERE entry_type = 'debit'")
        ).scalar_one() == 0
        assert conn.execute(text("SELECT COUNT(*) FROM vault_orders")).scalar_one() == 0


def test_vault_quote_spend_atomically_debits_and_unlocks_pilot_position(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    _seed_vault_owner()
    _configure_vault_price(credit_cost="10.00", duration_days=45)
    _set_commercial_status()

    untouched = client.get("/pipeline-credits/me-service-balance")
    assert untouched.status_code == 200, untouched.text
    assert untouched.json()["configured"] is False
    assert untouched.json()["account"]["balance"] == "0.00"
    assert untouched.json()["entries"] == []
    with engine.begin() as conn:
        assert conn.execute(text("SELECT COUNT(*) FROM pipeline_credit_accounts")).scalar_one() == 0

    _fund_customer("50.00")
    quoted = _quote(client, quantity=1, key="vault-pilot-position-quote")
    assert quoted.status_code == 201, quoted.text
    quote = quoted.json()["quote"]
    assert quote["total_credit_cost"] == "10.00"
    assert quote["balance"] == "50.00"
    assert quote["resulting_balance"] == "40.00"
    assert quote["has_sufficient_balance"] is True

    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": f"spend-{quote['quote_key']}",
        },
    )
    assert spent.status_code == 201, spent.text

    balance = client.get("/pipeline-credits/me-service-balance")
    assert balance.status_code == 200, balance.text
    assert balance.json()["entries"]
    assert balance.json()["entries"][0]["entry_type"] == "debit"
    spend = spent.json()["spend"]
    assert spend["status"] == "completed"
    assert spend["total_credit_cost"] == "10.00"
    assert spend["balance"] == "40.00"
    assert spend["result"]["activated"] == 1

    locked = _quote(client, quantity=1, key="vault-locked-position-quote")
    assert locked.status_code == 409, locked.text
    assert locked.json()["detail"]["code"] == "vault_capacity_unavailable"

    replay = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": f"spend-{quote['quote_key']}",
        },
    )
    assert replay.status_code == 201, replay.text
    assert replay.json()["spend"]["order_id"] == spend["order_id"]

    with engine.begin() as conn:
        account = conn.execute(
            text(
                """
                SELECT account_purpose, currency, balance
                FROM pipeline_credit_accounts
                WHERE account_key = 'customer_service:user:1'
                """
            )
        ).mappings().one()
        assert account["account_purpose"] == "customer_service"
        assert account["currency"] == "PC"
        assert Decimal(str(account["balance"])) == Decimal("40.00")
        assert conn.execute(
            text("SELECT COUNT(*) FROM pipeline_credit_ledger_entries WHERE entry_type = 'debit'")
        ).scalar_one() == 1
        assert conn.execute(
            text("SELECT COUNT(*) FROM vault_blocks WHERE state = 'active'")
        ).scalar_one() == 1
        assert conn.execute(
            text("SELECT slot_number FROM vault_blocks WHERE state = 'active'")
        ).scalar_one() == 1
        order = conn.execute(
            text("SELECT payment_method, currency, status FROM vault_orders")
        ).mappings().one()
        assert dict(order) == {
            "payment_method": "pipeline_credit",
            "currency": "PC",
            "status": "confirmed",
        }
        entitlement = conn.execute(
            text(
                """
                SELECT quantity_total, status
                FROM feature_entitlements
                WHERE feature_code = 'vault_slot'
                """
            )
        ).mappings().one()
        assert entitlement["quantity_total"] == 1
        assert entitlement["status"] == "active"


def test_pilot_waiver_activates_vault_without_debit(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    _seed_vault_owner()
    _configure_vault_price(credit_cost="20.00", duration_days=30)
    _set_commercial_status("pilot")

    quoted = _quote(client, quantity=1, key="vault-pilot-waiver-quote")
    assert quoted.status_code == 201, quoted.text
    quote = quoted.json()["quote"]
    assert quote["status"] == "issued"
    assert quote["commercial_status"] == "pilot"
    assert quote["spendable"] is True
    assert quote["charge_mode"] == "pilot_waived"
    assert quote["total_credit_cost"] == "20.00"
    assert quote["charged_credit_cost"] == "0.00"
    assert quote["has_sufficient_balance"] is True
    assert quote["resulting_balance"] == "0.00"

    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": f"spend-{quote['quote_key']}",
        },
    )
    assert spent.status_code == 201, spent.text
    spend = spent.json()["spend"]
    assert spend["status"] == "completed"
    assert spend["total_credit_cost"] == "0.00"
    assert spend["balance"] == "0.00"
    assert spend["result"]["activated"] == 1
    assert spend["result"]["charge_mode"] == "pilot_waived"
    assert spend["result"]["quoted_credit_cost"] == "20.00"
    assert spend["result"]["charged_credit_cost"] == "0.00"

    with engine.begin() as conn:
        assert conn.execute(
            text("SELECT COUNT(*) FROM pipeline_credit_ledger_entries WHERE entry_type = 'debit'")
        ).scalar_one() == 0
        assert conn.execute(
            text("SELECT COUNT(*) FROM vault_blocks WHERE state = 'active'")
        ).scalar_one() == 1
        order = conn.execute(
            text("SELECT amount_due, payment_method, pricing_rule, currency, status FROM vault_orders")
        ).mappings().one()
        assert Decimal(str(order["amount_due"])) == Decimal("0.00")
        assert order["payment_method"] == "pipeline_credit_pilot_waiver"
        assert order["pricing_rule"].endswith(".pilot_waived")
        assert order["currency"] == "PC"
        assert order["status"] == "confirmed"


def test_shop_scoped_vault_pilot_waives_without_global_commercial_control(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    monkeypatch.setenv("GSN_VAULT_PILOT_ENABLED", "1")
    monkeypatch.setenv("GSN_VAULT_PILOT_SHOP_IDS", "1")
    monkeypatch.setenv("GSN_VAULT_PILOT_OWNER_IDS", "1")
    _seed_vault_owner()

    quoted = _quote(client, quantity=1, key="vault-scoped-pilot-quote")
    assert quoted.status_code == 201, quoted.text
    quote = quoted.json()["quote"]
    assert quote["commercial_status"] == "pilot"
    assert quote["charge_mode"] == "pilot_waived"
    assert quote["total_credit_cost"] == "20.00"
    assert quote["charged_credit_cost"] == "0.00"

    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": f"spend-{quote['quote_key']}",
        },
    )
    assert spent.status_code == 201, spent.text
    assert spent.json()["spend"]["result"]["charge_mode"] == "pilot_waived"


def _configure_service(service_code: str, *, credit_cost: str = "5.00", duration_days: int = 365) -> None:
    with SessionLocal() as db:
        set_service_price(
            db,
            service_code=service_code,
            region_code="global",
            pricing_mode="fixed_credits",
            credit_cost=credit_cost,
            duration_days=duration_days,
            unit_label="test unit",
            actor_user_id=1,
        )


def _seed_pipeline_credit_admin_scope() -> None:
    with engine.begin() as conn:
        conn.execute(
            text("UPDATE clan_memberships SET role = 'admin' WHERE clan_id = 1 AND user_id = 1")
        )


def test_pipeline_credit_pilot_entitlement_delivery_waives_without_debit(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    _seed_vault_owner()
    _seed_pipeline_credit_admin_scope()
    _configure_service("community.meeting_pack")
    _set_commercial_status("pilot")

    quoted = client.post(
        "/pipeline-credits/service-quotes",
        json={
            "service_code": "community.meeting_pack",
            "quantity": 2,
            "region_code": "global",
            "context": {"clan_id": 1},
            "idempotency_key": "meeting-pack-pilot-quote",
        },
    )
    assert quoted.status_code == 201, quoted.text

    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quoted.json()["quote"]["quote_key"],
            "idempotency_key": "meeting-pack-pilot-spend",
        },
    )
    assert spent.status_code == 201, spent.text
    result = spent.json()["spend"]["result"]
    assert result["delivery_engine"] == "feature_entitlement"
    assert result["feature_code"] == "community_meeting_pack"
    assert result["charge_mode"] == "pilot_waived"
    assert spent.json()["spend"]["total_credit_cost"] == "0.00"

    with engine.begin() as conn:
        assert conn.execute(
            text("SELECT COUNT(*) FROM pipeline_credit_ledger_entries WHERE entry_type = 'debit'")
        ).scalar_one() == 0
        entitlement = conn.execute(
            text(
                """
                SELECT quantity_total, quantity_used, clan_id, status
                FROM feature_entitlements
                WHERE feature_code = 'community_meeting_pack'
                """
            )
        ).mappings().one()
        assert dict(entitlement) == {
            "quantity_total": 2,
            "quantity_used": 0,
            "clan_id": 1,
            "status": "active",
        }


def test_pipeline_credit_enforced_entitlement_delivery_debits_and_activates_domain(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    _seed_vault_owner()
    _seed_pipeline_credit_admin_scope()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO community_domains (
                    id, domain_name, display_name, domain_type, template_key,
                    owner_user_id, clan_id, status, verification_status,
                    created_at, updated_at
                ) VALUES (
                    99, 'pipeline-credit-domain', 'Pipeline Credit Domain',
                    'generic_association', 'generic_association', 1, 1,
                    'draft', 'unverified', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                )
                """
            )
        )
    _configure_service("community_domain.period", credit_cost="7.00")
    _fund_customer("10.00")
    _set_commercial_status("enforced")

    quoted = client.post(
        "/pipeline-credits/service-quotes",
        json={
            "service_code": "community_domain.period",
            "quantity": 1,
            "region_code": "global",
            "context": {"community_domain_id": 99, "clan_id": 1},
            "idempotency_key": "domain-period-enforced-quote",
        },
    )
    assert quoted.status_code == 201, quoted.text
    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quoted.json()["quote"]["quote_key"],
            "idempotency_key": "domain-period-enforced-spend",
        },
    )
    assert spent.status_code == 201, spent.text
    assert spent.json()["spend"]["balance"] == "3.00"
    assert spent.json()["spend"]["result"]["feature_code"] == "community_domain"

    with engine.begin() as conn:
        assert conn.execute(
            text("SELECT status FROM community_domains WHERE id = 99")
        ).scalar_one() == "active"
        assert conn.execute(
            text("SELECT COUNT(*) FROM pipeline_credit_ledger_entries WHERE entry_type = 'debit'")
        ).scalar_one() == 1


def test_pilot_waiver_cannot_unlock_a_second_position(
    client,
    override_current_user_user,
):
    _seed_vault_owner()
    _configure_vault_price()
    _set_commercial_status("pilot")

    rejected = _quote(client, quantity=2, key="vault-pilot-second-position")

    assert rejected.status_code == 422, rejected.text
    assert rejected.json()["detail"]["code"] == "vault_pilot_capacity_locked"


def test_vault_scoped_pilot_waives_only_configured_cohort_without_global_pilot(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    monkeypatch.setenv("GSN_VAULT_PILOT_ENABLED", "1")
    monkeypatch.setenv("GSN_VAULT_PILOT_SHOP_IDS", "1")
    monkeypatch.setenv("GSN_VAULT_PILOT_OWNER_IDS", "1")
    _seed_vault_owner()
    _configure_vault_price(credit_cost="20.00", duration_days=30)
    _set_commercial_status("research")

    quoted = _quote(client, quantity=1, key="vault-scoped-pilot-quote")
    assert quoted.status_code == 201, quoted.text
    quote = quoted.json()["quote"]
    assert quote["commercial_status"] == "vault_pilot"
    assert quote["charge_mode"] == "pilot_waived"
    assert quote["charged_credit_cost"] == "0.00"
    assert quote["spendable"] is True

    monkeypatch.setenv("GSN_VAULT_PILOT_SHOP_IDS", "999")
    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": f"spend-{quote['quote_key']}",
        },
    )
    assert spent.status_code == 409, spent.text
    assert spent.json()["detail"]["code"] == "commercial_enforcement_disabled"

    monkeypatch.setenv("GSN_VAULT_PILOT_SHOP_IDS", "1")
    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": f"spend-{quote['quote_key']}-retry",
        },
    )
    assert spent.status_code == 201, spent.text
    assert spent.json()["spend"]["total_credit_cost"] == "0.00"

    rejected = _quote(client, quantity=2, key="vault-scoped-pilot-second-position")
    assert rejected.status_code == 422, rejected.text
    assert rejected.json()["detail"]["code"] == "vault_pilot_capacity_locked"

def test_insufficient_balance_does_not_debit_or_unlock(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    _seed_vault_owner()
    _configure_vault_price(credit_cost="20.00")
    _fund_customer("10.00")
    _set_commercial_status()

    quoted = _quote(client, quantity=1, key="vault-insufficient-quote")
    assert quoted.status_code == 201, quoted.text
    quote = quoted.json()["quote"]
    assert quote["has_sufficient_balance"] is False

    spent = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": quote["quote_key"],
            "idempotency_key": f"spend-{quote['quote_key']}",
        },
    )
    assert spent.status_code == 409, spent.text
    assert spent.json()["detail"]["code"] == "insufficient_credits"

    with engine.begin() as conn:
        assert conn.execute(
            text("SELECT balance FROM pipeline_credit_accounts WHERE account_key = 'customer_service:user:1'")
        ).scalar_one() == 10
        assert conn.execute(
            text("SELECT COUNT(*) FROM pipeline_credit_ledger_entries WHERE entry_type = 'debit'")
        ).scalar_one() == 0
        assert conn.execute(text("SELECT COUNT(*) FROM vault_orders")).scalar_one() == 0
        assert conn.execute(
            text("SELECT COUNT(*) FROM vault_blocks WHERE state = 'active'")
        ).scalar_one() == 0


def test_direct_vault_bank_instruction_is_retired(
    client,
    override_current_user_user,
):
    _seed_vault_owner()

    response = client.post(
        "/payment-instructions/vault",
        json={
            "clan_id": 1,
            "shop_id": 1,
            "quantity_total": 1,
            "currency": "GBP",
        },
    )

    assert response.status_code == 409, response.text
    assert response.json()["detail"]["code"] == "vault_uses_pipeline_credits"
    with engine.begin() as conn:
        assert conn.execute(
            text("SELECT COUNT(*) FROM expected_payments WHERE expected_type = 'vault_subscription'")
        ).scalar_one() == 0


def test_control_lifecycle_keeps_research_dormant_and_regions_server_owned(
    client,
    override_current_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    _seed_vault_owner()
    _configure_vault_price(credit_cost="10.00")

    blocked = _quote(client, quantity=1, key="commercial-research-quote")
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["detail"]["code"] == "commercial_quotes_disabled"

    shadow = client.put(
        "/pipeline-credits/admin/commercial-control",
        json={"lifecycle_status": "shadow"},
    )
    assert shadow.status_code == 200, shadow.text
    shadow_quote = client.post(
        "/pipeline-credits/service-quotes",
        json={
            "service_code": "vault.slot",
            "quantity": 1,
            "region_code": "nigeria",
            "context": {"shop_id": 1, "clan_id": 1},
            "idempotency_key": "commercial-shadow-quote",
        },
    )
    assert shadow_quote.status_code == 201, shadow_quote.text
    shadow_body = shadow_quote.json()["quote"]
    assert shadow_body["status"] == "shadow"
    assert shadow_body["commercial_status"] == "shadow"
    assert shadow_body["spendable"] is False
    assert shadow_body["region_code"] == "global"

    shadow_spend = client.post(
        "/pipeline-credits/service-spends",
        json={
            "quote_key": shadow_body["quote_key"],
            "idempotency_key": "commercial-shadow-spend",
        },
    )
    assert shadow_spend.status_code == 409, shadow_spend.text
    assert shadow_spend.json()["detail"]["code"] == "commercial_enforcement_disabled"

    enforced = client.put(
        "/pipeline-credits/admin/commercial-control",
        json={"lifecycle_status": "enforced", "decision_note": "Pilot evidence accepted"},
    )
    assert enforced.status_code == 200, enforced.text
    fresh = client.post(
        "/pipeline-credits/service-quotes",
        json={
            "service_code": "vault.slot",
            "quantity": 1,
            "region_code": "united_kingdom",
            "context": {"shop_id": 1, "clan_id": 1},
            "idempotency_key": "commercial-enforced-quote",
        },
    )
    assert fresh.status_code == 201, fresh.text
    fresh_body = fresh.json()["quote"]
    assert fresh_body["status"] == "issued"
    assert fresh_body["commercial_status"] == "enforced"
    assert fresh_body["spendable"] is True
    assert fresh_body["region_code"] == "global"


def test_acquisition_pack_versions_are_immutable_and_catalogue_returns_latest(
    client,
    override_current_user,
):
    with SessionLocal() as db:
        first = set_acquisition_pack(
            db,
            profile_code="emerging-ng",
            profile_label="Nigeria discovery",
            country_codes=["ng", "NG"],
            currency="NGN",
            pack_code="starter",
            credit_quantity="5",
            cash_amount="500",
            lifecycle_status="draft",
            decision_note=None,
            actor_user_id=1,
        )
        second = set_acquisition_pack(
            db,
            profile_code="emerging-ng",
            profile_label="Nigeria discovery",
            country_codes=["ng", "NG"],
            currency="NGN",
            pack_code="starter",
            credit_quantity="5",
            cash_amount="450",
            lifecycle_status="shadow",
            decision_note="Shadow acquisition pack",
            actor_user_id=1,
        )
        first_version = int(first.version)
        second_version = int(second.version)

    assert first_version == 1
    assert second_version == 2

    catalogue_response = client.get(
        "/pipeline-credits/admin/pricing-catalogue",
        params={"currency": "NGN"},
    )
    assert catalogue_response.status_code == 200, catalogue_response.text
    catalogue = catalogue_response.json()
    packs = catalogue["acquisition_packs"]
    assert len(packs) == 1
    assert catalogue["region_code"] == "global"
    assert catalogue["currency"] == "NGN"
    assert packs[0]["profile_code"] == "emerging-ng"
    assert packs[0]["profile_label"] == "Nigeria discovery"
    assert packs[0]["pack_code"] == "starter"
    assert packs[0]["version"] == 2
    assert packs[0]["country_codes"] == ["NG"]
    assert packs[0]["currency"] == "NGN"
    assert packs[0]["credit_quantity"] == "5.00"
    assert packs[0]["cash_amount"] == "450.00"
    assert packs[0]["lifecycle_status"] == "shadow"
    assert packs[0]["credits_per_currency_unit"] == "0.0111"

    with engine.begin() as conn:
        assert conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM pipeline_credit_acquisition_pack_versions
                WHERE profile_code = 'emerging-ng' AND pack_code = 'starter'
                """
            )
        ).scalar_one() == 2


def test_live_acquisition_pack_uses_fifty_pc_base_and_ten_percent_floor(
    client,
    override_current_user,
):
    policy = client.put(
        "/pipeline-credits/admin/pricing-policy",
        json={
            "region_code": "global",
            "currency": "GBP",
            "credits_per_currency_unit": "50",
        },
    )
    assert policy.status_code == 200, policy.text
    assert policy.json()["pricing_policy"]["credits_per_currency_unit"] == "50.0000"

    with SessionLocal() as db:
        accepted = set_acquisition_pack(
            db,
            profile_code="regional-pilot",
            profile_label="Regional affordability pilot",
            country_codes=["NG"],
            currency="GBP",
            pack_code="starter",
            credit_quantity="50",
            cash_amount="0.10",
            lifecycle_status="pilot",
            decision_note="Ten percent affordability floor",
            actor_user_id=1,
        )
        assert accepted.cash_amount == Decimal("0.10")
        with pytest.raises(PipelineCreditCommerceError, match="between 0.10 and 1.00"):
            set_acquisition_pack(
                db,
                profile_code="regional-pilot",
                profile_label="Regional affordability pilot",
                country_codes=["NG"],
                currency="GBP",
                pack_code="below-floor",
                credit_quantity="50",
                cash_amount="0.09",
                lifecycle_status="enforced",
                decision_note="Invalid below-floor pack",
                actor_user_id=1,
            )
        with pytest.raises(PipelineCreditCommerceError, match="between 0.10 and 1.00"):
            set_acquisition_pack(
                db,
                profile_code="regional-pilot",
                profile_label="Regional affordability pilot",
                country_codes=["NG"],
                currency="GBP",
                pack_code="above-ceiling",
                credit_quantity="50",
                cash_amount="1.01",
                lifecycle_status="pilot",
                decision_note="Invalid above-ceiling pack",
                actor_user_id=1,
            )

    catalogue = client.get("/pipeline-credits/admin/pricing-catalogue", params={"currency": "GBP"})
    assert catalogue.status_code == 200, catalogue.text
    body = catalogue.json()
    assert body["acquisition_pricing_rules"]["minimum_price_percent_of_base"] == "10.00"
    pack = next(item for item in body["acquisition_packs"] if item["pack_code"] == "starter")
    assert pack["base_cash_amount"] == "1.00"
    assert pack["minimum_cash_amount"] == "0.10"
    assert pack["price_percent_of_base"] == "10.00"
