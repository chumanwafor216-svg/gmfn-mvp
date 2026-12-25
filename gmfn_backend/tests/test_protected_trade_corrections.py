from __future__ import annotations

import json
from decimal import Decimal

import pytest

from app.db.database import SessionLocal
from app.db.bank_models import ExpectedPayment
from app.db.models import ProtectedTradeEvent, ProtectedTradeRecord, User, UserPayoutDestination
from app.schemas.protected_trades import ProtectedTradeEventIn
from app.services.protected_trade_service import (
    _agreement_version_for_trade,
    add_trade_event,
    create_or_get_seller_payment_reference,
    trade_to_dict,
)


def test_terms_agreed_rejects_outdated_agreement_version(client, override_current_user_user, seed_clan_member_membership, seed_user2_non_member):
    created = client.post(
        "/protected-trades",
        json={
            "clan_id": 1,
            "participant_role": "seller",
            "buyer_user_id": 2,
            "item_title": "Beans",
            "terms_summary": "Buyer collects after payment is confirmed.",
            "amount": "48000.00",
            "currency": "NGN",
            "meta": {"quantity": "one bag", "payment_timing": "pay_now"},
        },
    )
    assert created.status_code == 201, created.text
    trade_id = int(created.json()["id"])

    with SessionLocal() as db:
        trade = db.get(ProtectedTradeRecord, trade_id)
        buyer = db.get(User, 2)
        assert trade is not None and buyer is not None
        with pytest.raises(ValueError, match="Agreement has changed"):
            add_trade_event(
                db,
                trade=trade,
                payload=ProtectedTradeEventIn(
                    event_type="terms.agreed",
                    agreement_version="AGR-STALE-VERSION",
                    note="Buyer accepted an old card.",
                ),
                current_user=buyer,
            )
        db.refresh(trade)
        assert trade.status == "awaiting_buyer_acceptance"
        assert not db.query(ProtectedTradeEvent).filter(
            ProtectedTradeEvent.trade_id == trade_id,
            ProtectedTradeEvent.event_type == "protected_trade.terms.agreed",
        ).first()

        with pytest.raises(ValueError, match="Agreement version is required"):
            add_trade_event(
                db,
                trade=trade,
                payload=ProtectedTradeEventIn(
                    event_type="terms.agreed",
                    note="Buyer accepted without comparing the displayed card.",
                ),
                current_user=buyer,
            )
        db.refresh(trade)
        assert trade.status == "awaiting_buyer_acceptance"
        assert not db.query(ProtectedTradeEvent).filter(
            ProtectedTradeEvent.trade_id == trade_id,
            ProtectedTradeEvent.event_type == "protected_trade.terms.agreed",
        ).first()

        current_version = _agreement_version_for_trade(trade)
        accepted = add_trade_event(
            db,
            trade=trade,
            payload=ProtectedTradeEventIn(
                event_type="terms.agreed",
                agreement_version=current_version,
                note="Buyer accepted the current card.",
            ),
            current_user=buyer,
        )
        assert accepted.event_type == "protected_trade.terms.agreed"
        assert trade.status == "agreed"


def test_payment_preview_is_reversible_and_reference_stable(client, override_current_user_user, seed_clan_member_membership, seed_user2_non_member):
    with SessionLocal() as db:
        db.add(
            UserPayoutDestination(
                user_id=1,
                destination_name="Test seller",
                bank_name="Test Bank",
                account_number="1234567890",
                country="NG",
                currency="NGN",
                verification_status="recorded",
            )
        )
        db.commit()

    created = client.post(
        "/protected-trades",
        json={
            "clan_id": 1,
            "participant_role": "seller",
            "buyer_user_id": 2,
            "item_title": "Negotiated beans and rice bundle",
            "terms_summary": "Buyer collects the two-item bundle after payment.",
            "amount": "61500.00",
            "currency": "NGN",
            "meta": {"quantity": "2 items", "payment_timing": "pay_now"},
        },
    )
    assert created.status_code == 201, created.text
    trade_id = int(created.json()["id"])

    with SessionLocal() as db:
        trade = db.get(ProtectedTradeRecord, trade_id)
        buyer = db.get(User, 2)
        seller = db.get(User, 1)
        assert trade is not None and buyer is not None and seller is not None
        add_trade_event(
            db,
            trade=trade,
            payload=ProtectedTradeEventIn(
                event_type="terms.agreed",
                agreement_version=_agreement_version_for_trade(trade),
                note="Buyer accepted the negotiated bundle.",
            ),
            current_user=buyer,
        )

        preview = create_or_get_seller_payment_reference(
            db,
            trade=trade,
            current_user=seller,
            record_instruction=False,
        )
        assert Decimal(str(preview["amount"])) == Decimal("61500.00")
        assert preview["currency"] == "NGN"
        assert preview["payment_reference"].startswith("GSNTP")
        destination = db.query(UserPayoutDestination).filter(UserPayoutDestination.user_id == 1).one()
        destination.destination_name = "Edited seller B"
        destination.account_number = "9876543210"
        db.flush()
        refreshed_preview = create_or_get_seller_payment_reference(
            db,
            trade=trade,
            current_user=seller,
            record_instruction=False,
        )
        assert refreshed_preview["account_name"] == "Test seller"
        assert refreshed_preview["account_number"] == "1234567890"
        assert trade.status == "agreed"
        assert not db.query(ProtectedTradeEvent).filter(
            ProtectedTradeEvent.trade_id == trade_id,
            ProtectedTradeEvent.event_type == "protected_trade.payment.instruction_added",
        ).first()

        sent = create_or_get_seller_payment_reference(
            db,
            trade=trade,
            current_user=seller,
        )
        assert sent["expected_payment_id"] == preview["expected_payment_id"]
        assert sent["payment_reference"] == preview["payment_reference"]
        assert trade.status == "payment_instructed"
        assert db.query(ProtectedTradeEvent).filter(
            ProtectedTradeEvent.trade_id == trade_id,
            ProtectedTradeEvent.event_type == "protected_trade.payment.instruction_added",
        ).count() == 1

        retried_preview = create_or_get_seller_payment_reference(
            db,
            trade=trade,
            current_user=seller,
            record_instruction=False,
        )
        assert retried_preview["expected_payment_id"] == sent["expected_payment_id"]
        assert retried_preview["payment_reference"] == sent["payment_reference"]
        expected = db.get(ExpectedPayment, int(sent["expected_payment_id"]))
        expected_meta = json.loads(expected.meta_json or "{}")
        assert expected_meta["seller_payout_snapshot"]["account_number"] == "1234567890"


def test_proposed_trade_does_not_claim_dispatch_without_release_evidence(seed_clan_member_membership, seed_user2_non_member):
    with SessionLocal() as db:
        trade = ProtectedTradeRecord(
            trade_code="GSN-TRADE-PROPOSED-NO-DISPATCH",
            clan_id=1,
            creator_user_id=1,
            seller_user_id=1,
            buyer_user_id=2,
            item_title="Proposed beans offer",
            amount="12000.00",
            currency="NGN",
            terms_summary="Buyer reviews before accepting.",
            status="awaiting_buyer_acceptance",
            payment_status="not_started",
            release_status="not_requested",
            receipt_status="not_confirmed",
            dispute_status="none",
        )
        db.add(trade)
        db.commit()
        detail = trade_to_dict(trade)
        assert detail["status"] == "awaiting_buyer_acceptance"
        assert detail["release_status"] == "not_requested"
