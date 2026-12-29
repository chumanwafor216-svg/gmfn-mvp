from __future__ import annotations

from decimal import Decimal

import pytest

from app.db.database import SessionLocal
from app.db.merchant_checkout_models import MerchantStripeAccount, ProtectedTradePaymentAttempt
from app.db.pipeline_credit_acquisition_payment_models import PipelineCreditAcquisitionPaymentAttempt
from app.db.models import (
    Clan,
    MarketplacePrivateConversation,
    MarketplaceProduct,
    MarketplaceShop,
    ProtectedTradeRecord,
    User,
)
from app.db.pipeline_credit_models import PipelineCreditAcquisitionOrder, PipelineCreditAcquisitionPackVersion
from app.schemas.merchant_checkout import MerchantCheckoutCreateIn
from app.services.merchant_checkout_service import (
    MerchantCheckoutError,
    create_checkout,
    process_stripe_event,
)
from app.services.pipeline_credit_uk_policy import uk_pipeline_credit_catalogue
from app.services.pipeline_credit_acquisition_service import create_acquisition_instruction
from app.services.pipeline_credit_stripe_service import (
    ensure_pipeline_credit_stripe_session,
    process_pipeline_credit_stripe_event,
)


class FakeMerchantStripeAdapter:
    provider_key = "stripe-connect-direct-charge"

    def __init__(self):
        self.session_calls = 0
        self.accounts = []

    def create_session(self, *, account, attempt, trade, success_url, cancel_url):
        self.session_calls += 1
        self.accounts.append(account.connected_account_id)
        return {
            "id": f"cs_test_{self.session_calls}",
            "url": f"https://checkout.example/{self.session_calls}",
            "livemode": False,
        }


class FakePipelineCreditStripeAdapter:
    provider_key = "stripe-pipeline-credit"
    merchant_key = "acct_test_gsn"

    def __init__(self):
        self.session_calls = 0

    def create_session(self, **kwargs):
        self.session_calls += 1
        return {
            "id": f"cs_pc_test_{self.session_calls}",
            "url": f"https://checkout.example/pc/{self.session_calls}",
            "livemode": False,
        }

    def create_onboarding_link(self, *, merchant, country, return_url, refresh_url):
        return {
            "connected_account_id": "acct_test_new",
            "url": "https://connect.example/onboard",
            "stripe_mode": "test",
            "livemode": False,
            "country": country,
            "default_currency": "GBP",
        }


def _seed_checkout_case() -> None:
    with SessionLocal() as db:
        db.add_all(
            [
                User(id=1, email="seller@example.test", hashed_password="hashed", role="user"),
                User(id=2, email="buyer@example.test", hashed_password="hashed", role="user"),
                Clan(id=1, name="Checkout Clan", invite_code="checkout-invite", status="active"),
            ]
        )
        db.flush()
        db.add(
            MarketplaceShop(
                id=10, clan_id=1, owner_user_id=1, name="Seller Shop", is_active=True,
            )
        )
        db.add(
            MarketplaceProduct(
                id=20, clan_id=1, shop_id=10, seller_user_id=1, name="Blue bag",
                price="12.50", currency="GBP", visibility_mode="community_visible", is_active=True,
            )
        )
        db.add(
            MerchantStripeAccount(
                merchant_user_id=1, connected_account_id="acct_test_seller", country="GB",
                default_currency="GBP", stripe_mode="test", onboarding_status="complete",
                details_submitted=True, charges_enabled=True, payouts_enabled=True,
                livemode=False,
            )
        )
        db.add(
            MarketplacePrivateConversation(
                id=30,
                participant_low_user_id=1,
                participant_high_user_id=2,
                clan_id=1,
                scope_key="clan:1",
                status="active",
            )
        )
        db.commit()


def _payload(key: str, *, channel: str = "shop", method: str = "stripe") -> MerchantCheckoutCreateIn:
    return MerchantCheckoutCreateIn(
        product_id=20,
        shop_id=10,
        quantity=2,
        checkout_channel=channel,
        payment_method=method,
        fulfilment_method="delivery",
        idempotency_key=key,
    )


def _stripe_event(*, attempt: ProtectedTradePaymentAttempt, trade: ProtectedTradeRecord, event_id: str, account: str):
    return {
        "id": event_id,
        "type": "checkout.session.completed",
        "account": account,
        "livemode": False,
        "data": {
            "object": {
                "object": "checkout.session",
                "id": attempt.provider_session_id,
                "payment_status": "paid",
                "amount_total": attempt.amount_minor,
                "currency": attempt.currency.lower(),
                "payment_intent": f"pi_{event_id}",
                "metadata": {
                    "gsn_purpose": "gsn_merchant_marketplace_checkout",
                    "gsn_payment_attempt_id": str(attempt.id),
                    "gsn_trade_id": str(trade.id),
                    "gsn_trade_code": trade.trade_code,
                    "gsn_buyer_user_id": str(trade.buyer_user_id),
                    "gsn_seller_user_id": str(trade.seller_user_id),
                    "gsn_amount_minor": str(attempt.amount_minor),
                    "gsn_currency": attempt.currency,
                },
            }
        },
    }


def test_merchant_checkout_binds_seller_and_replays_without_second_session(monkeypatch):
    _seed_checkout_case()
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_ENABLED", "1")
    monkeypatch.setenv("GSN_MERCHANT_STRIPE_CONNECT_ENABLED", "1")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setenv("GSN_STRIPE_MODE", "test")
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_SUCCESS_URL", "https://example.test/success")
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_CANCEL_URL", "https://example.test/cancel")
    adapter = FakeMerchantStripeAdapter()

    with SessionLocal() as db:
        buyer = db.get(User, 2)
        first = create_checkout(db, current_user=buyer, payload=_payload("checkout-001"), adapter=adapter)
        replay = create_checkout(db, current_user=buyer, payload=_payload("checkout-001"), adapter=adapter)
        assert first["trade_id"] == replay["trade_id"]
        assert first["attempt_id"] == replay["attempt_id"]
        assert first["status"] == "pending"
        assert adapter.session_calls == 1
        assert adapter.accounts == ["acct_test_seller"]
        trade = db.get(ProtectedTradeRecord, first["trade_id"])
        assert trade is not None
        assert trade.seller_user_id == 1
        assert trade.buyer_user_id == 2
        assert trade.amount == Decimal("25.00")
        assert trade.currency == "GBP"
        assert trade.release_status == "not_requested"


def test_verified_stripe_event_is_exactly_once_and_does_not_settlement_complete(monkeypatch):
    _seed_checkout_case()
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_ENABLED", "1")
    monkeypatch.setenv("GSN_MERCHANT_STRIPE_CONNECT_ENABLED", "1")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setenv("GSN_STRIPE_MODE", "test")
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_SUCCESS_URL", "https://example.test/success")
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_CANCEL_URL", "https://example.test/cancel")
    adapter = FakeMerchantStripeAdapter()

    with SessionLocal() as db:
        buyer = db.get(User, 2)
        created = create_checkout(db, current_user=buyer, payload=_payload("checkout-002"), adapter=adapter)
        attempt = db.get(ProtectedTradePaymentAttempt, created["attempt_id"])
        trade = db.get(ProtectedTradeRecord, created["trade_id"])
        outcome = process_stripe_event(
            db, event=_stripe_event(attempt=attempt, trade=trade, event_id="evt_002", account="acct_test_seller")
        )
        replay = process_stripe_event(
            db, event=_stripe_event(attempt=attempt, trade=trade, event_id="evt_002", account="acct_test_seller")
        )
        db.refresh(attempt)
        db.refresh(trade)
        assert outcome["verified"] is True
        assert replay["reason"] == "already_verified"
        assert attempt.status == "paid"
        assert trade.payment_status == "provider_verified"
        assert trade.release_status == "not_requested"
        assert trade.receipt_status == "not_confirmed"


def test_conversation_checkout_reuses_private_participants_and_exact_product_binding(monkeypatch):
    _seed_checkout_case()
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_ENABLED", "1")
    monkeypatch.setenv("GSN_MERCHANT_STRIPE_CONNECT_ENABLED", "1")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setenv("GSN_STRIPE_MODE", "test")
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_SUCCESS_URL", "https://example.test/success")
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_CANCEL_URL", "https://example.test/cancel")
    adapter = FakeMerchantStripeAdapter()

    with SessionLocal() as db:
        buyer = db.get(User, 2)
        payload = _payload("checkout-conversation-1", channel="conversation").model_copy(
            update={"conversation_id": 30}
        )
        result = create_checkout(db, current_user=buyer, payload=payload, adapter=adapter)
        trade = db.get(ProtectedTradeRecord, result["trade_id"])
        assert trade.meta["source"] == "merchant_checkout"
        assert trade.meta["checkout_channel"] == "conversation"
        assert trade.meta["private_conversation_id"] == 30
        assert trade.seller_user_id == 1
        assert trade.product_id == 20


def test_failed_stripe_attempt_retries_same_trade_and_rejects_wrong_account(monkeypatch):
    _seed_checkout_case()
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_ENABLED", "1")
    monkeypatch.setenv("GSN_MERCHANT_STRIPE_CONNECT_ENABLED", "1")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setenv("GSN_STRIPE_MODE", "test")
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_SUCCESS_URL", "https://example.test/success")
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_CANCEL_URL", "https://example.test/cancel")
    adapter = FakeMerchantStripeAdapter()

    with SessionLocal() as db:
        buyer = db.get(User, 2)
        created = create_checkout(db, current_user=buyer, payload=_payload("checkout-003"), adapter=adapter)
        attempt = db.get(ProtectedTradePaymentAttempt, created["attempt_id"])
        trade = db.get(ProtectedTradeRecord, created["trade_id"])
        attempt.status = "failed"
        db.commit()
        retry = create_checkout(db, current_user=buyer, payload=_payload("checkout-003"), adapter=adapter)
        assert retry["trade_id"] == created["trade_id"]
        assert retry["attempt_id"] == created["attempt_id"]
        assert adapter.session_calls == 2
        db.refresh(attempt)
        with pytest.raises(MerchantCheckoutError, match="does not match the seller"):
            process_stripe_event(
                db,
                event=_stripe_event(attempt=attempt, trade=trade, event_id="evt_wrong", account="acct_other"),
            )


def test_bank_transfer_uses_same_trade_contract_without_claiming_payment(monkeypatch):
    _seed_checkout_case()
    monkeypatch.setenv("GSN_MERCHANT_CHECKOUT_ENABLED", "1")
    with SessionLocal() as db:
        buyer = db.get(User, 2)
        result = create_checkout(db, current_user=buyer, payload=_payload("checkout-bank-1", method="bank_transfer"))
        attempt = db.get(ProtectedTradePaymentAttempt, result["attempt_id"])
        trade = db.get(ProtectedTradeRecord, result["trade_id"])
        assert result["status"] == "instruction_pending_seller"
        assert result["bank_transfer_next_step"]
        assert attempt.status == "instruction_pending_seller"
        assert trade.payment_status == "not_started"
        assert trade.release_status == "not_requested"


def test_uk_pipeline_credit_catalogue_exposes_only_approved_rate_and_methods():
    with SessionLocal() as db:
        db.add_all(
            [
                PipelineCreditAcquisitionPackVersion(
                    id=1, profile_code="gb-pilot", profile_label="UK pilot", country_codes_json='["GB"]',
                    currency="GBP", pack_code="uk-1", version=1, credit_quantity=Decimal("50"),
                    cash_amount=Decimal("1"), lifecycle_status="pilot", created_by_user_id=1,
                ),
                PipelineCreditAcquisitionPackVersion(
                    id=2, profile_code="gb-pilot", profile_label="UK pilot", country_codes_json='["GB"]',
                    currency="GBP", pack_code="uk-10", version=1, credit_quantity=Decimal("500"),
                    cash_amount=Decimal("10"), lifecycle_status="pilot", created_by_user_id=1,
                ),
                PipelineCreditAcquisitionPackVersion(
                    id=3, profile_code="gb-pilot", profile_label="UK pilot", country_codes_json='["GB"]',
                    currency="GBP", pack_code="wrong", version=1, credit_quantity=Decimal("60"),
                    cash_amount=Decimal("1"), lifecycle_status="pilot", created_by_user_id=1,
                ),
            ]
        )
        db.commit()
        catalogue = uk_pipeline_credit_catalogue(db)
        assert catalogue["configured"] is True
        assert [(item["cash_amount"], item["credit_quantity"]) for item in catalogue["items"]] == [
            ("1.00", "50.00"), ("10.00", "500.00")
        ]
        assert catalogue["items"][0]["payment_methods"] == {"bank_transfer": True, "stripe": False}
        assert catalogue["items"][1]["payment_methods"] == {"bank_transfer": True, "stripe": True}


def test_uk_stripe_pipeline_credit_is_verified_and_awarded_once(monkeypatch):
    _seed_checkout_case()
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setenv("GSN_PIPELINE_CREDIT_STRIPE_ENABLED", "1")
    monkeypatch.setenv("GSN_STRIPE_MODE", "test")
    monkeypatch.setenv("GSN_STRIPE_MERCHANT_KEY", "acct_test_gsn")
    import app.services.pipeline_credit_acquisition_service as acquisition_service
    monkeypatch.setattr(acquisition_service, "get_settlement_config", lambda country: {
        "configured": True, "country": "GB", "account_number": "12345678", "sort_code": "12-34-56",
    })
    monkeypatch.setattr(acquisition_service, "settlement_is_usable_for_customer", lambda config: True)
    monkeypatch.setattr(acquisition_service, "acquisition_pack_price_metrics", lambda *args, **kwargs: {
        "cash_amount": Decimal("10.00"), "credit_quantity": Decimal("500.00"), "rate": Decimal("50"),
    })
    with SessionLocal() as db:
        db.add(PipelineCreditAcquisitionPackVersion(
            id=40, profile_code="gb-pilot", profile_label="UK pilot", country_codes_json='["GB"]',
            currency="GBP", pack_code="uk-10", version=1, credit_quantity=Decimal("500"),
            cash_amount=Decimal("10"), lifecycle_status="pilot", created_by_user_id=1,
        ))
        db.commit()
        order = create_acquisition_instruction(
            db, purchaser_user_id=2, beneficiary_user_id=2, clan_id=1, pack_version_id=40,
            funding_classification="customer_paid", idempotency_key="pc-stripe-001",
            country_code="GB", payment_method="stripe",
        )
        adapter = FakePipelineCreditStripeAdapter()
        attempt = ensure_pipeline_credit_stripe_session(
            db, order=order, idempotency_key="pc-stripe-001", adapter=adapter,
        )
        event = {
            "id": "evt_pc_001", "type": "checkout.session.completed", "account": "acct_test_gsn",
            "livemode": False, "data": {"object": {
                "id": attempt.provider_session_id, "payment_status": "paid",
                "amount_total": attempt.amount_minor, "currency": "gbp",
                "payment_intent": "pi_pc_001", "client_reference_id": order.acquisition_key,
                "metadata": {
                    "gsn_purpose": "gsn_pipeline_credit_acquisition",
                    "gsn_merchant_key": "acct_test_gsn",
                    "gsn_acquisition_key": order.acquisition_key,
                    "gsn_purchaser_user_id": "2", "gsn_beneficiary_user_id": "2",
                    "gsn_credit_quantity": "500.00", "gsn_amount_minor": "1000", "gsn_currency": "GBP",
                },
            }},
        }
        first = process_pipeline_credit_stripe_event(db, event=event)
        replay = process_pipeline_credit_stripe_event(db, event=event)
        db.refresh(order)
        attempts = db.query(PipelineCreditAcquisitionPaymentAttempt).filter_by(acquisition_order_id=order.id).all()
        assert first["awarded"] is True
        assert replay["reason"] == "already_verified"
        assert order.status == "allocated"
        assert order.allocated_credit_amount == Decimal("500.00")
        assert len(attempts) == 1


def test_uk_stripe_pipeline_credit_rejects_provider_amount_mismatch(monkeypatch):
    _seed_checkout_case()
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setenv("GSN_PIPELINE_CREDIT_STRIPE_ENABLED", "1")
    monkeypatch.setenv("GSN_STRIPE_MODE", "test")
    monkeypatch.setenv("GSN_STRIPE_MERCHANT_KEY", "acct_test_gsn")
    import app.services.pipeline_credit_acquisition_service as acquisition_service
    monkeypatch.setattr(acquisition_service, "get_settlement_config", lambda country: {
        "configured": True, "country": "GB", "account_number": "12345678", "sort_code": "12-34-56",
    })
    monkeypatch.setattr(acquisition_service, "settlement_is_usable_for_customer", lambda config: True)
    monkeypatch.setattr(acquisition_service, "acquisition_pack_price_metrics", lambda *args, **kwargs: {
        "cash_amount": Decimal("10.00"), "credit_quantity": Decimal("500.00"), "rate": Decimal("50"),
    })
    with SessionLocal() as db:
        db.add(PipelineCreditAcquisitionPackVersion(
            id=41, profile_code="gb-pilot", profile_label="UK pilot", country_codes_json='["GB"]',
            currency="GBP", pack_code="uk-10", version=1, credit_quantity=Decimal("500"),
            cash_amount=Decimal("10"), lifecycle_status="pilot", created_by_user_id=1,
        ))
        db.commit()
        order = create_acquisition_instruction(
            db, purchaser_user_id=2, beneficiary_user_id=2, clan_id=1, pack_version_id=41,
            funding_classification="customer_paid", idempotency_key="pc-stripe-002",
            country_code="GB", payment_method="stripe",
        )
        attempt = ensure_pipeline_credit_stripe_session(
            db, order=order, idempotency_key="pc-stripe-002", adapter=FakePipelineCreditStripeAdapter(),
        )
        with pytest.raises(Exception, match="amount or currency"):
            process_pipeline_credit_stripe_event(db, event={
                "id": "evt_pc_002", "type": "checkout.session.completed", "account": "acct_test_gsn",
                "livemode": False, "data": {"object": {
                    "id": attempt.provider_session_id, "payment_status": "paid", "amount_total": 999,
                    "currency": "gbp", "payment_intent": "pi_pc_002", "client_reference_id": order.acquisition_key,
                    "metadata": {"gsn_purpose": "gsn_pipeline_credit_acquisition", "gsn_merchant_key": "acct_test_gsn",
                                 "gsn_acquisition_key": order.acquisition_key, "gsn_purchaser_user_id": "2",
                                 "gsn_beneficiary_user_id": "2", "gsn_credit_quantity": "500.00",
                                 "gsn_amount_minor": "1000", "gsn_currency": "GBP"},
                }},
            })
