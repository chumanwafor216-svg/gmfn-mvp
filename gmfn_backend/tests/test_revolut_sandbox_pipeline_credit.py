from __future__ import annotations

import asyncio
import json
from decimal import Decimal

import pytest
from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.db.bank_models import BankEvent, ExpectedPayment
from app.db.pipeline_credit_models import (
    PipelineCreditAccount,
    PipelineCreditAcquisitionPackVersion,
    PipelineCreditLedgerEntry,
    PipelineCreditPricingPolicy,
)
from app.services.pipeline_credit_commerce_service import (
    issue_service_quote,
    set_commercial_control,
    set_service_price,
    spend_service_quote,
)
from app.services.pipeline_credit_service import pipeline_credit_balance
from app.services.revolut_sandbox_service import (
    SANDBOX_BASE_URL,
    RevolutSandboxClient,
    RevolutSandboxError,
    apply_verified_revolut_sandbox_topup,
    create_revolut_sandbox_acquisition_instruction,
    find_matching_revolut_sandbox_transaction,
    verify_transaction_shape,
    verify_revolut_webhook_signature,
)
from app.services.revolut_sandbox_webhook_service import (
    process_revolut_sandbox_webhook_event,
    recover_revolut_sandbox_pipeline_credit_payments,
)


def _seed_order_fixture():
    with SessionLocal() as db:
        db.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role)
                VALUES (1, 'revolut-sandbox@example.com', 'hashed', 'admin')
                """
            )
        )
        db.execute(
            text(
                """
                INSERT INTO clans (id, name, invite_code, community_code, status, invite_uses, created_at)
                VALUES (1, 'Revolut Sandbox Community', 'revolut-sandbox', 'GMFN-C-REVOLUT', 'active', 0, CURRENT_TIMESTAMP)
                """
            )
        )
        db.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (1, 1, 1, 'admin', 0)
                """
            )
        )
        pack = PipelineCreditAcquisitionPackVersion(
            profile_code="gb-pilot",
            profile_label="United Kingdom pilot",
            country_codes_json='["GB"]',
            currency="GBP",
            pack_code="pilot-50-revolut",
            version=1,
            credit_quantity=Decimal("50.00"),
            cash_amount=Decimal("1.00"),
            lifecycle_status="pilot",
            decision_note="Disposable Revolut Business Sandbox acceptance pack",
            created_by_user_id=1,
        )
        db.add(pack)
        db.add(
            PipelineCreditPricingPolicy(
                region_code="global",
                currency="GBP",
                version=1,
                credits_per_currency_unit=Decimal("50.0000"),
                status="active",
                created_by_user_id=1,
            )
        )
        db.commit()
        db.refresh(pack)
        return int(pack.id)


def _transaction(*, transaction_id="rev-tx-1", account_id="sandbox-gbp-1", amount="1.00", currency="GBP", reference="", state="completed"):
    return {
        "id": transaction_id,
        "state": state,
        "account_id": account_id,
        "amount": {"value": amount, "currency": currency},
        "reference": reference,
        "created_at": "2026-12-31T12:00:00Z",
        "completed_at": "2026-12-31T12:00:01Z",
    }


def _list_transaction(*, transaction_id="rev-list-tx-1", account_id="sandbox-gbp-1", amount=1.00, currency="GBP", reference="", state="completed"):
    return {
        "id": transaction_id,
        "type": "topup",
        "state": state,
        "reference": reference,
        "created_at": "2026-12-31T12:00:00Z",
        "completed_at": "2026-12-31T12:00:01Z",
        "legs": [{"account_id": account_id, "amount": amount, "currency": currency}],
    }


def test_revolut_client_is_sandbox_only_and_reads_topup_back(monkeypatch):
    calls = []
    client = RevolutSandboxClient("not-a-real-secret")

    def fake_request(method, path, *, payload=None, query=None):
        calls.append((method, path, payload, query))
        if path == "/accounts":
            return {"accounts": [{"id": "sandbox-gbp-1", "currency": "GBP", "state": "active"}]}
        if path == "/sandbox/topup":
            return {"id": "rev-tx-1", "state": "completed"}
        if path == "/transaction/rev-tx-1":
            return _transaction(reference=payload["reference"] if payload else "GSNGBTEST")
        raise AssertionError(path)

    monkeypatch.setattr(client, "_request", fake_request)
    transaction = client.top_up_and_read_back(
        account_id="sandbox-gbp-1",
        amount=Decimal("1.00"),
        currency="GBP",
        reference="GSNGBTEST",
    )
    assert transaction["id"] == "rev-tx-1"
    assert calls[0][1] == "/accounts"
    assert calls[1][1] == "/sandbox/topup"
    assert calls[1][2]["reference"] == "GSNGBTEST"
    assert calls[2][1] == "/transaction/rev-tx-1"
    with pytest.raises(RevolutSandboxError, match="Sandbox host"):
        RevolutSandboxClient("key", base_url="https://b2b.revolut.com/api/1.0")


def test_retrieve_transaction_constructs_exact_singular_sandbox_url(monkeypatch):
    client = RevolutSandboxClient("not-a-real-secret")
    calls = []

    def fake_request_at_base(base_url, method, path, *, payload=None, query=None):
        calls.append((base_url, method, path, payload, query))
        return _transaction(transaction_id="rev/tx-2")

    monkeypatch.setattr(client, "_request_at_base", fake_request_at_base)

    transaction = client.retrieve_transaction("rev/tx-2")

    assert transaction["id"] == "rev/tx-2"
    assert calls == [
        (
            SANDBOX_BASE_URL,
            "GET",
            "/transaction/rev%2Ftx-2",
            None,
            None,
        )
    ]
    assert f"{calls[0][0]}{calls[0][2]}" == (
        "https://sandbox-b2b.revolut.com/api/1.0/transaction/rev%2Ftx-2"
    )


def test_verified_revolut_receipt_allocates_50_once_and_can_spend_existing_service(monkeypatch):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    pack_id = _seed_order_fixture()
    with SessionLocal() as db:
        order = create_revolut_sandbox_acquisition_instruction(
            db,
            purchaser_user_id=1,
            clan_id=1,
            pack_version_id=pack_id,
            account_id="sandbox-gbp-1",
            idempotency_key="revolut-sandbox-order-1",
        )
        expected = db.execute(
            text("SELECT reference_display FROM expected_payments WHERE id = :id"),
            {"id": int(order.expected_payment_id)},
        ).scalar_one()
        result = apply_verified_revolut_sandbox_topup(
            db,
            expected_payment_id=int(order.expected_payment_id),
            transaction=_transaction(reference=expected),
            designated_account_id="sandbox-gbp-1",
        )
        assert result["ok"] is True
        assert result["applied"] is True
        assert pipeline_credit_balance(
            db,
            account_id=db.query(PipelineCreditAccount).filter_by(account_key="customer_service:user:1").one().id,
        ) == Decimal("50.00")
        assert db.query(PipelineCreditLedgerEntry).count() == 1

        duplicate = apply_verified_revolut_sandbox_topup(
            db,
            expected_payment_id=int(order.expected_payment_id),
            transaction=_transaction(reference=expected),
            designated_account_id="sandbox-gbp-1",
        )
        assert duplicate["reason"] == "duplicate_provider_transaction"
        assert db.query(PipelineCreditLedgerEntry).count() == 1

        set_commercial_control(
            db,
            lifecycle_status="pilot",
            decision_note="Disposable service-spend proof",
            actor_user_id=1,
        )
        set_service_price(
            db,
            service_code="merchant_verification.period",
            region_code="global",
            pricing_mode="fixed_credits",
            credit_cost="5.00",
            duration_days=365,
            unit_label="period",
            terms={"pilot_charge_mode": "credit_debit", "credit_market": "gb-pilot"},
            actor_user_id=1,
        )
        quote = issue_service_quote(
            db,
            actor_user_id=1,
            service_code="merchant_verification.period",
            quantity=1,
            region_code="global",
            context={"clan_id": 1, "credit_market": "gb-pilot"},
            idempotency_key="revolut-service-quote-1",
        )
        spend = spend_service_quote(
            db,
            actor_user_id=1,
            quote_key=quote.quote_key,
            idempotency_key="revolut-service-spend-1",
        )
        assert spend.status == "completed"
        assert pipeline_credit_balance(
            db,
            account_id=db.query(PipelineCreditAccount).filter_by(account_key="customer_service:user:1").one().id,
        ) == Decimal("45.00")


def test_revolut_receipt_rejects_pending_wrong_account_currency_and_reference(monkeypatch):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    pack_id = _seed_order_fixture()
    with SessionLocal() as db:
        order = create_revolut_sandbox_acquisition_instruction(
            db,
            purchaser_user_id=1,
            clan_id=1,
            pack_version_id=pack_id,
            account_id="sandbox-gbp-1",
            idempotency_key="revolut-sandbox-order-2",
        )
        expected = db.get(ExpectedPayment, int(order.expected_payment_id))
        assert expected is not None
        cases = [
            (_transaction(reference=expected.reference_display, state="pending"), "provider_transaction_not_completed"),
            (_transaction(reference=expected.reference_display, account_id="other-account"), "receiving_account_mismatch"),
            (_transaction(reference=expected.reference_display, currency="EUR"), "currency_mismatch"),
            (_transaction(reference="WRONG-REFERENCE"), "reference_mismatch"),
        ]
        for transaction, reason in cases:
            result = apply_verified_revolut_sandbox_topup(
                db,
                expected_payment_id=int(expected.id),
                transaction=transaction,
                designated_account_id="sandbox-gbp-1",
            )
            assert result["ok"] is False
            assert result["reason"] == reason
        assert db.query(PipelineCreditLedgerEntry).count() == 0
        assert verify_transaction_shape(_transaction(reference=expected.reference_display))["amount"] == "1.00"


def test_transaction_recovery_requires_one_exact_receipt():
    matching = _transaction(reference="GSNGBTEST")
    assert find_matching_revolut_sandbox_transaction(
        [matching],
        account_id="sandbox-gbp-1",
        amount=Decimal("1.00"),
        currency="GBP",
        reference="GSNGBTEST",
    ) == matching
    assert find_matching_revolut_sandbox_transaction(
        [_transaction(reference="OTHER")],
        account_id="sandbox-gbp-1",
        amount=Decimal("1.00"),
        currency="GBP",
        reference="GSNGBTEST",
    ) is None
    with pytest.raises(RevolutSandboxError, match="Multiple exact"):
        find_matching_revolut_sandbox_transaction(
            [matching, matching],
            account_id="sandbox-gbp-1",
            amount=Decimal("1.00"),
            currency="GBP",
            reference="GSNGBTEST",
        )
    listed = _list_transaction(reference="GSNGBTEST")
    assert find_matching_revolut_sandbox_transaction(
        [listed],
        account_id="sandbox-gbp-1",
        amount=Decimal("1.00"),
        currency="GBP",
        reference="GSNGBTEST",
    ) == listed


def test_revolut_webhook_signature_rejects_replay_and_accepts_multiple_signatures():
    raw_body = b'{"event":"TransactionCreated","data":{"id":"rev-tx-1"}}'
    timestamp = "1798718400000"
    import hashlib
    import hmac

    payload_to_sign = b"v1." + timestamp.encode() + b"." + raw_body
    digest = hmac.new(b"sandbox-signing-secret", payload_to_sign, hashlib.sha256).hexdigest()
    assert verify_revolut_webhook_signature(
        raw_body=raw_body,
        provided_signature=f"v1=wrong,v1={digest}",
        request_timestamp=timestamp,
        signing_secret="sandbox-signing-secret",
        now_ms=1798718400000,
    ) is True
    assert verify_revolut_webhook_signature(
        raw_body=raw_body,
        provided_signature=f"v1={digest}",
        request_timestamp=timestamp,
        signing_secret="sandbox-signing-secret",
        now_ms=1798718400000 + 300_001,
    ) is False


def test_revolut_webhook_registration_is_https_and_exactly_scoped():
    client = RevolutSandboxClient("not-a-real-secret")
    calls = []
    responses = [
        {"webhooks": []},
        {"id": "sandbox-webhook-1", "url": "https://example.test/bank/revolut", "events": [
            "TransactionCreated",
            "TransactionStateChanged",
        ], "signing_secret": "not-returned-by-test-output"},
    ]

    def fake_webhook_request(method, path, *, payload=None, query=None):
        calls.append((method, path, payload, query))
        return responses.pop(0)

    client._webhook_request = fake_webhook_request
    created = client.ensure_transaction_webhook(webhook_url="https://example.test/bank/revolut")
    assert created["created"] is True
    assert calls[1][1] == "/webhooks"
    assert calls[1][2]["events"] == ["TransactionCreated", "TransactionStateChanged"]
    with pytest.raises(RevolutSandboxError, match="must be HTTPS"):
        client.create_transaction_webhook(webhook_url="http://example.test/bank/revolut")


def test_revolut_webhook_processes_out_of_order_pending_then_completed_once(monkeypatch):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    pack_id = _seed_order_fixture()

    class FakeClient:
        def __init__(self):
            self.transaction = None

        def retrieve_transaction(self, transaction_id):
            assert transaction_id == "rev-webhook-tx-1"
            return self.transaction

    client = FakeClient()
    with SessionLocal() as db:
        order = create_revolut_sandbox_acquisition_instruction(
            db,
            purchaser_user_id=1,
            clan_id=1,
            pack_version_id=pack_id,
            account_id="sandbox-gbp-1",
            idempotency_key="revolut-webhook-order-1",
        )
        expected = db.get(ExpectedPayment, int(order.expected_payment_id))
        assert expected is not None
        client.transaction = _transaction(
            transaction_id="rev-webhook-tx-1",
            reference=expected.reference_display,
            state="pending",
        )
        pending = process_revolut_sandbox_webhook_event(
            db,
            payload={"event": "TransactionStateChanged", "data": {"id": "rev-webhook-tx-1"}},
            client=client,
        )
        assert pending["status"] == "pending"
        assert db.query(PipelineCreditLedgerEntry).count() == 0

        client.transaction = _transaction(
            transaction_id="rev-webhook-tx-1",
            reference=expected.reference_display,
            state="completed",
        )
        completed = process_revolut_sandbox_webhook_event(
            db,
            payload={"event": "TransactionCreated", "data": {"id": "rev-webhook-tx-1"}},
            client=client,
        )
        assert completed["status"] == "credited"
        assert completed["confirmed_to_wallet_credit_ms"] >= 0
        duplicate = process_revolut_sandbox_webhook_event(
            db,
            payload={"event": "TransactionStateChanged", "data": {"id": "rev-webhook-tx-1"}},
            client=client,
        )
        assert duplicate["reason"] == "duplicate_provider_transaction"
        assert db.query(PipelineCreditLedgerEntry).count() == 1


def test_revolut_webhook_recovery_reads_missed_transaction_without_manual_confirmation(monkeypatch):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    pack_id = _seed_order_fixture()

    class FakeClient:
        def __init__(self):
            self.transaction = None

        def list_transactions(self, *, account_id, transaction_type=None, count=500):
            assert account_id == "sandbox-gbp-1"
            assert transaction_type is None
            return [self.transaction]

        def retrieve_transaction(self, transaction_id):
            return self.transaction

    client = FakeClient()
    with SessionLocal() as db:
        order = create_revolut_sandbox_acquisition_instruction(
            db,
            purchaser_user_id=1,
            clan_id=1,
            pack_version_id=pack_id,
            account_id="sandbox-gbp-1",
            idempotency_key="revolut-webhook-recovery-order-1",
        )
        expected = db.get(ExpectedPayment, int(order.expected_payment_id))
        assert expected is not None
        client.transaction = _list_transaction(
            transaction_id="rev-recovery-tx-1",
            reference=expected.reference_display,
            state="completed",
        )
        recovered = recover_revolut_sandbox_pipeline_credit_payments(
            db,
            client=client,
        )
        assert recovered["receipts_recovered"] == 1
        assert recovered["results"][0]["status"] == "credited"
        assert db.query(PipelineCreditLedgerEntry).count() == 1


def test_revolut_recovery_worker_ticks_twice_and_credits_existing_receipt_once(monkeypatch):
    monkeypatch.setenv("GSN_REVOLUT_SANDBOX_ENABLED", "1")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setenv("GSN_ENABLE_REVOLUT_SANDBOX_WEBHOOK_RECOVERY_LOOP", "1")
    monkeypatch.setenv("GSN_REVOLUT_SANDBOX_API_KEY", "isolated-test-key")
    pack_id = _seed_order_fixture()

    class FakeClient:
        def __init__(self):
            self.list_transactions_calls = 0
            self.retrieve_transaction_calls = 0

        def list_transactions(self, *, account_id, transaction_type=None, count=500):
            self.list_transactions_calls += 1
            assert account_id == "sandbox-gbp-1"
            assert transaction_type is None
            return [self.transaction]

        def retrieve_transaction(self, transaction_id):
            self.retrieve_transaction_calls += 1
            assert transaction_id == "rev-worker-tx-1"
            return self.transaction

        transaction = _list_transaction(
            transaction_id="rev-worker-tx-1",
            reference="GSNGBWORKER01",
            state="completed",
        )

    client = FakeClient()
    with SessionLocal() as db:
        order = create_revolut_sandbox_acquisition_instruction(
            db,
            purchaser_user_id=1,
            clan_id=1,
            pack_version_id=pack_id,
            account_id="sandbox-gbp-1",
            idempotency_key="revolut-worker-order-1",
        )
        expected = db.get(ExpectedPayment, int(order.expected_payment_id))
        assert expected is not None
        client.transaction["reference"] = expected.reference_display

    import app.main as main_module

    recovery_calls = []
    original_recovery = main_module.recover_revolut_sandbox_pipeline_credit_payments

    def tracked_recovery(db, *, client, limit):
        recovery_calls.append(limit)
        return original_recovery(db, client=client, limit=limit)

    monkeypatch.setattr(main_module, "recover_revolut_sandbox_pipeline_credit_payments", tracked_recovery)
    monkeypatch.setattr(main_module, "RevolutSandboxClient", lambda api_key: client)

    class StopAfterTwoTicks(RuntimeError):
        pass

    sleep_calls = 0

    async def controlled_sleep(_seconds):
        nonlocal sleep_calls
        sleep_calls += 1
        if sleep_calls == 3:
            raise StopAfterTwoTicks()

    async def run_worker():
        monkeypatch.setattr(main_module.asyncio, "sleep", controlled_sleep)
        task = asyncio.create_task(main_module._revolut_sandbox_webhook_recovery_loop())
        try:
            await task
        except StopAfterTwoTicks:
            return
        raise AssertionError("recovery worker unexpectedly stopped without the test sentinel")

    asyncio.run(run_worker())

    with SessionLocal() as db:
        account = db.query(PipelineCreditAccount).filter_by(account_key="customer_service:user:1").one()
        assert db.query(BankEvent).filter(BankEvent.bank_txn_id == "rev-worker-tx-1").count() == 1
        assert db.query(PipelineCreditLedgerEntry).count() == 1
        assert pipeline_credit_balance(db, account_id=int(account.id)) == Decimal("50.00")
        refreshed_order = db.get(type(order), int(order.id))
        assert refreshed_order is not None
        assert refreshed_order.status == "allocated"
        assert refreshed_order.allocation_ledger_entry_id is not None

    assert recovery_calls == [100, 100]
    assert client.list_transactions_calls == 1
    assert client.retrieve_transaction_calls == 1
