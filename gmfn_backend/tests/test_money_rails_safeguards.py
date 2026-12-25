from __future__ import annotations

import json
from decimal import Decimal

import pytest
from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.db.bank_models import BankCredit, BankEvent
from app.db.models import PoolEvent, UserPayoutDestination
from app.services.pool_service import (
    approve_withdrawal,
    cancel_withdrawal,
    compute_pool_balances,
    confirm_pool_event,
    record_withdrawal_paid,
    request_withdrawal,
)
from app.services.reconciliation_service import create_bank_event, reconcile_batch


@pytest.fixture(autouse=True)
def _enable_payment_operations(monkeypatch):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")


def _mark_verified() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                UPDATE community_pay_in_accounts
                SET status = 'verified'
                WHERE clan_id = 1
                """
            )
        )


def _account_payload() -> dict:
    return {
        "account_name": "Safeguard GBP Account",
        "bank_name": "Synthetic Bank",
        "account_number": "12345678",
        "sort_code": "12-34-56",
        "country": "GB",
        "currency": "GBP",
    }


def test_unverified_community_account_blocks_instruction_then_snapshots_destination(
    client,
    seed_clan_admin_membership,
    override_current_user,
):
    saved = client.put("/community-pay-in-accounts/1", json=_account_payload())
    assert saved.status_code == 200

    blocked = client.post(
        "/payment-instructions/pool",
        json={"clan_id": 1, "amount": "20.00", "currency": "GBP"},
    )
    assert blocked.status_code == 409
    assert blocked.json()["detail"]["code"] == "community_pay_in_account_unverified"

    _mark_verified()
    created = client.post(
        "/payment-instructions/pool",
        json={"clan_id": 1, "amount": "20.00", "currency": "GBP"},
    )
    assert created.status_code == 200, created.text
    expected_id = int(created.json()["expected_payment_id"])
    with engine.begin() as conn:
        row = conn.execute(
            text("SELECT meta_json FROM expected_payments WHERE id = :id"),
            {"id": expected_id},
        ).scalar_one()
    meta = json.loads(row)
    assert meta["settlement_binding_required"] is True
    assert meta["settlement_snapshot"]["account_id"] == 1
    assert meta["settlement_snapshot"]["destination_fingerprint"]


def test_wrong_account_and_manual_receipt_never_award_bound_pool_payment(
    client,
    seed_clan_admin_membership,
    override_current_user,
):
    assert client.put("/community-pay-in-accounts/1", json=_account_payload()).status_code == 200
    _mark_verified()
    created = client.post(
        "/payment-instructions/pool",
        json={"clan_id": 1, "amount": "20.00", "currency": "GBP"},
    )
    assert created.status_code == 200, created.text
    body = created.json()

    with SessionLocal() as db:
        wrong = create_bank_event(
            db,
            clan_id=1,
            source_type="webhook_api",
            source_id="wrong-account",
            direction="credit",
            amount=Decimal("20.00"),
            currency="GBP",
            reference_raw=body["reference_display"],
            description_raw="wrong account",
            bank_txn_id="WRONG-1",
            meta={"destination": {"country": "GB", "account_number": "99999999", "sort_code": "12-34-56"}},
        )
        reconcile_batch(db, clan_id=1)
        assert wrong.status == "mismatch_flagged"
        assert wrong.status_reason == "receiving_account_mismatch"

        manual = create_bank_event(
            db,
            clan_id=1,
            source_type="manual_api",
            source_id="receipt-upload",
            direction="credit",
            amount=Decimal("20.00"),
            currency="GBP",
            reference_raw=body["reference_display"],
            description_raw="manual receipt",
            bank_txn_id="MANUAL-1",
            meta={"destination": {"country": "GB", "account_number": "12345678", "sort_code": "12-34-56"}},
        )
        reconcile_batch(db, clan_id=1)
        assert manual.status == "matched_unconfirmed"

        expected = db.execute(
            text("SELECT status, paid_amount FROM expected_payments WHERE id = :id"),
            {"id": int(body["expected_payment_id"])},
        ).mappings().one()
        pool_event = db.get(PoolEvent, int(body["pool_event_id"]))
        assert expected["status"] == "expected"
        assert Decimal(str(expected["paid_amount"])) == Decimal("0.00")
        assert pool_event.event_type == "deposit.requested"


def test_bound_payment_handles_partial_duplicate_excess_and_account_rotation_safely(
    client,
    seed_clan_admin_membership,
    override_current_user,
):
    assert client.put("/community-pay-in-accounts/1", json=_account_payload()).status_code == 200
    _mark_verified()
    created = client.post(
        "/payment-instructions/pool",
        json={"clan_id": 1, "amount": "100.00", "currency": "GBP"},
    )
    assert created.status_code == 200, created.text
    body = created.json()

    with SessionLocal() as db:
        partial = create_bank_event(
            db,
            clan_id=1,
            source_type="webhook_api",
            source_id="partial-1",
            direction="credit",
            amount=Decimal("40.00"),
            currency="GBP",
            reference_raw=body["reference_display"],
            description_raw="partial payment",
            bank_txn_id="TXN-PARTIAL-1",
            meta={"destination": {"country": "GB", "account_number": "12345678", "sort_code": "12-34-56"}},
        )
        reconcile_batch(db, clan_id=1)
        assert partial.status == "partial"

        duplicate = create_bank_event(
            db,
            clan_id=1,
            source_type="webhook_api",
            source_id="partial-1",
            direction="credit",
            amount=Decimal("40.00"),
            currency="GBP",
            reference_raw=body["reference_display"],
            description_raw="partial payment",
            bank_txn_id="TXN-PARTIAL-1",
            meta={"destination": {"country": "GB", "account_number": "12345678", "sort_code": "12-34-56"}},
        )
        assert duplicate.id == partial.id

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                UPDATE community_pay_in_accounts
                SET account_number = '87654321', status = 'verified'
                WHERE clan_id = 1
                """
            )
        )

    with SessionLocal() as db:
        wrong_after_rotation = create_bank_event(
            db,
            clan_id=1,
            source_type="webhook_api",
            source_id="rotation-1",
            direction="credit",
            amount=Decimal("60.00"),
            currency="GBP",
            reference_raw=body["reference_display"],
            description_raw="late remainder to changed account",
            bank_txn_id="TXN-ROTATED-1",
            meta={"destination": {"country": "GB", "account_number": "87654321", "sort_code": "12-34-56"}},
        )
        reconcile_batch(db, clan_id=1)
        assert wrong_after_rotation.status == "mismatch_flagged"
        assert wrong_after_rotation.status_reason == "receiving_account_mismatch"
        expected = db.execute(
            text("SELECT status, paid_amount FROM expected_payments WHERE id = :id"),
            {"id": int(body["expected_payment_id"])},
        ).mappings().one()
        assert expected["status"] == "partial"
        assert Decimal(str(expected["paid_amount"])) == Decimal("40.00")

    created_excess = client.post(
        "/payment-instructions/pool",
        json={"clan_id": 1, "amount": "50.00", "currency": "GBP"},
    )
    assert created_excess.status_code == 200, created_excess.text
    excess_body = created_excess.json()
    with SessionLocal() as db:
        excess = create_bank_event(
            db,
            clan_id=1,
            source_type="webhook_api",
            source_id="excess-1",
            direction="credit",
            amount=Decimal("75.00"),
            currency="GBP",
            reference_raw=excess_body["reference_display"],
            description_raw="excess payment",
            bank_txn_id="TXN-EXCESS-1",
            meta={"destination": {"country": "GB", "account_number": "87654321", "sort_code": "12-34-56"}},
        )
        reconcile_batch(db, clan_id=1)
        assert excess.status == "confirmed"
        credit = db.query(BankCredit).filter(BankCredit.source_bank_event_id == excess.id).one()
        assert credit.amount == Decimal("25.00")


def _seed_verified_pool_destination() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role)
                VALUES (1, 'money-out@example.test', 'hashed', 'user')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clans (id, name, invite_code, community_code)
                VALUES (1, 'Money Out Clan', 'money-out', 'GMFN-C-000001')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (clan_id, user_id, role, personal_pool_balance)
                VALUES (1, 1, 'admin', 0)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO user_payout_destinations
                    (user_id, destination_name, bank_name, account_number, country, currency,
                     verification_status, verified_at, note)
                VALUES
                    (1, 'Verified Member', 'Synthetic Bank', '12345678', 'GB', 'GBP',
                     'bank_verified', CURRENT_TIMESTAMP, 'UK Sort code: 12-34-56')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO pool_events (clan_id, user_id, event_type, amount, currency, reference)
                VALUES (1, 1, 'deposit.confirmed', 100, 'GBP', 'POOL-SEED-1')
                """
            )
        )


def test_withdrawal_note_cannot_settle_and_paid_evidence_is_exact_and_idempotent():
    _seed_verified_pool_destination()
    with SessionLocal() as db:
        requested = request_withdrawal(
            db, clan_id=1, user_id=1, amount="40.00", currency="GBP", note="member request"
        )
        db.commit()
        with pytest.raises(ValueError, match="authoritative disbursement evidence"):
            confirm_pool_event(
                db,
                clan_id=1,
                event_id=requested.id,
                confirmed_by_user_id=1,
                note="paid by admin note",
            )
        assert requested.event_type == "withdrawal.requested"

        approved = approve_withdrawal(
            db, clan_id=1, event_id=requested.id, approved_by_user_id=1
        )
        with pytest.raises(ValueError, match="trusted bank event"):
            record_withdrawal_paid(
                db,
                clan_id=1,
                event_id=approved.id,
                recorded_by_user_id=1,
                bank_event_id=0,
                external_transaction_id="BANK-TXN-1",
                amount="40.00",
                currency="GBP",
                recipient_account_number="12345678",
                evidence_source="provider_api",
            )
        bank_event = BankEvent(
            clan_id=1,
            source_type="webhook_api",
            source_id="payout-provider-event-1",
            bank_txn_id="BANK-TXN-1",
            direction="debit",
            amount=Decimal("40.00"),
            currency="GBP",
            reference_raw="POOL-SEED-1",
            reference_normalized="POOL-SEED-1",
            description_raw="Synthetic provider payout",
            match_key="payout-match-1",
            status="mismatch_flagged",
            status_reason="non_credit_event_skipped",
            confidence=10,
            canonical=True,
            meta_json=json.dumps(
                {
                    "withdrawal_event_id": int(approved.id),
                    "recipient_account_number": "12345678",
                    "recipient_sort_code": "12-34-56",
                }
            ),
            hash="payout-bank-event-hash-1",
        )
        db.add(bank_event)
        db.commit()
        db.refresh(bank_event)
        paid = record_withdrawal_paid(
            db,
            clan_id=1,
            event_id=approved.id,
            recorded_by_user_id=1,
            bank_event_id=bank_event.id,
            external_transaction_id="BANK-TXN-1",
            amount="40.00",
            currency="GBP",
            recipient_account_number="12345678",
            evidence_source="provider_api",
            recipient_sort_code="12-34-56",
            provider_event_id="PROVIDER-EVENT-1",
        )
        db.commit()
        duplicate = record_withdrawal_paid(
            db,
            clan_id=1,
            event_id=paid.id,
            recorded_by_user_id=1,
            bank_event_id=bank_event.id,
            external_transaction_id="BANK-TXN-1",
            amount="40.00",
            currency="GBP",
            recipient_account_number="12345678",
            evidence_source="provider_api",
            recipient_sort_code="12-34-56",
        )
        assert duplicate.id == paid.id
        assert paid.event_type == "withdrawal.paid"
        assert paid.disbursement_bank_event_id == bank_event.id
        assert compute_pool_balances(db, clan_id=1, user_id=1, currency="GBP")["available"] == Decimal("60")


def test_noncanonical_bank_event_cannot_settle_withdrawal():
    _seed_verified_pool_destination()
    with SessionLocal() as db:
        requested = request_withdrawal(
            db, clan_id=1, user_id=1, amount="40.00", currency="GBP"
        )
        db.commit()
        approved = approve_withdrawal(
            db, clan_id=1, event_id=requested.id, approved_by_user_id=1
        )
        bank_event = BankEvent(
            clan_id=1,
            source_type="manual_api",
            source_id="receipt-label-only",
            bank_txn_id="MANUAL-PAYOUT-1",
            direction="debit",
            amount=Decimal("40.00"),
            currency="GBP",
            reference_raw="POOL-SEED-1",
            reference_normalized="POOL-SEED-1",
            description_raw="Manual receipt label",
            match_key="manual-payout-match-1",
            status="detected",
            confidence=0,
            canonical=False,
            meta_json=json.dumps(
                {
                    "withdrawal_event_id": int(approved.id),
                    "recipient_account_number": "12345678",
                }
            ),
            hash="manual-payout-bank-event-hash-1",
        )
        db.add(bank_event)
        db.commit()
        db.refresh(bank_event)
        with pytest.raises(ValueError, match="trusted bank event"):
            record_withdrawal_paid(
                db,
                clan_id=1,
                event_id=approved.id,
                recorded_by_user_id=1,
                bank_event_id=bank_event.id,
                external_transaction_id="MANUAL-PAYOUT-1",
                amount="40.00",
                currency="GBP",
                recipient_account_number="12345678",
                evidence_source="provider_webhook",
            )
        assert approved.event_type == "withdrawal.approved"


def test_bound_withdrawal_rejects_destination_edit_instead_of_redirecting():
    _seed_verified_pool_destination()
    with SessionLocal() as db:
        requested = request_withdrawal(
            db, clan_id=1, user_id=1, amount="40.00", currency="GBP"
        )
        db.commit()
        snapshot = json.loads(requested.payout_destination_snapshot_json or "{}")
        assert snapshot["account_number"] == "12345678"
        destination = db.query(UserPayoutDestination).filter(UserPayoutDestination.user_id == 1).one()
        destination.account_number = "87654321"
        destination.verification_status = "bank_verified"
        db.flush()
        with pytest.raises(ValueError, match="payout destination changed"):
            approve_withdrawal(
                db, clan_id=1, event_id=requested.id, approved_by_user_id=1
            )
        assert requested.event_type == "withdrawal.requested"


def test_cancelled_withdrawal_releases_reservation_once():
    _seed_verified_pool_destination()
    with SessionLocal() as db:
        requested = request_withdrawal(
            db, clan_id=1, user_id=1, amount="40.00", currency="GBP"
        )
        db.commit()
        assert compute_pool_balances(db, clan_id=1, user_id=1, currency="GBP")["withdrawable_now"] == Decimal("60")
        cancelled = cancel_withdrawal(
            db,
            clan_id=1,
            event_id=requested.id,
            cancelled_by_user_id=1,
            reason="provider rejected payout",
        )
        db.commit()
        assert cancelled.event_type == "withdrawal.cancelled"
        assert compute_pool_balances(db, clan_id=1, user_id=1, currency="GBP")["withdrawable_now"] == Decimal("100")
        with pytest.raises(ValueError, match="can be cancelled"):
            cancel_withdrawal(
                db,
                clan_id=1,
                event_id=requested.id,
                cancelled_by_user_id=1,
                reason="repeat cancellation",
            )


def test_gbp_payout_requires_the_snapshot_sort_code_in_request_and_evidence():
    _seed_verified_pool_destination()
    with SessionLocal() as db:
        requested = request_withdrawal(db, clan_id=1, user_id=1, amount="40.00", currency="GBP")
        db.commit()
        approved = approve_withdrawal(db, clan_id=1, event_id=requested.id, approved_by_user_id=1)
        bank_event = BankEvent(
            clan_id=1,
            source_type="webhook_api",
            source_id="payout-provider-event-sort-code",
            bank_txn_id="BANK-TXN-SORT-CODE",
            direction="debit",
            amount=Decimal("40.00"),
            currency="GBP",
            reference_raw="POOL-SEED-1",
            reference_normalized="POOL-SEED-1",
            description_raw="Synthetic provider payout",
            match_key="payout-match-sort-code",
            status="confirmed",
            confidence=10,
            canonical=True,
            meta_json=json.dumps(
                {
                    "withdrawal_event_id": approved.id,
                    "destination": {"account_number": "12345678", "sort_code": "12-34-56"},
                }
            ),
            hash="payout-bank-event-hash-sort-code",
        )
        db.add(bank_event)
        db.commit()
        db.refresh(bank_event)
        for sort_code in (None, "65-43-21"):
            with pytest.raises(ValueError, match="bank destination"):
                record_withdrawal_paid(
                    db,
                    clan_id=1,
                    event_id=approved.id,
                    recorded_by_user_id=1,
                    bank_event_id=bank_event.id,
                    external_transaction_id="BANK-TXN-SORT-CODE",
                    amount="40.00",
                    currency="GBP",
                    recipient_account_number="12345678",
                    evidence_source="provider_api",
                    recipient_sort_code=sort_code,
                )
        paid = record_withdrawal_paid(
            db,
            clan_id=1,
            event_id=approved.id,
            recorded_by_user_id=1,
            bank_event_id=bank_event.id,
            external_transaction_id="BANK-TXN-SORT-CODE",
            amount="40.00",
            currency="GBP",
            recipient_account_number="12345678",
            evidence_source="provider_api",
            recipient_sort_code="12-34-56",
        )
        assert paid.event_type == "withdrawal.paid"


def test_ngn_payout_requires_the_snapshot_routing_number():
    _seed_verified_pool_destination()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                UPDATE user_payout_destinations
                SET country = 'NG', currency = 'NGN', note = 'Routing number: 044'
                WHERE user_id = 1
                """
            )
        )
        conn.execute(
            text(
                """
                UPDATE pool_events
                SET currency = 'NGN'
                WHERE clan_id = 1 AND user_id = 1 AND event_type = 'deposit.confirmed'
                """
            )
        )
    with SessionLocal() as db:
        requested = request_withdrawal(db, clan_id=1, user_id=1, amount="40.00", currency="NGN")
        db.commit()
        approved = approve_withdrawal(db, clan_id=1, event_id=requested.id, approved_by_user_id=1)
        bank_event = BankEvent(
            clan_id=1,
            source_type="webhook_api",
            source_id="payout-provider-event-ngn-code",
            bank_txn_id="BANK-TXN-NGN-CODE",
            direction="debit",
            amount=Decimal("40.00"),
            currency="NGN",
            reference_raw="POOL-SEED-1",
            reference_normalized="POOL-SEED-1",
            description_raw="Synthetic provider payout",
            match_key="payout-match-ngn-code",
            status="confirmed",
            confidence=10,
            canonical=True,
            meta_json=json.dumps(
                {
                    "withdrawal_event_id": approved.id,
                    "destination": {"account_number": "12345678", "routing_number": "044"},
                }
            ),
            hash="payout-bank-event-hash-ngn-code",
        )
        db.add(bank_event)
        db.commit()
        db.refresh(bank_event)
        with pytest.raises(ValueError, match="bank destination"):
            record_withdrawal_paid(
                db,
                clan_id=1,
                event_id=approved.id,
                recorded_by_user_id=1,
                bank_event_id=bank_event.id,
                external_transaction_id="BANK-TXN-NGN-CODE",
                amount="40.00",
                currency="NGN",
                recipient_account_number="12345678",
                evidence_source="provider_api",
                recipient_routing_number="999",
            )
