from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.bank_models import BankEvent, ExpectedPayment
from app.db.models import (
    Base,
    Clan,
    ClanMembership,
    CommunityPayInAccount,
    Loan,
    LoanGuarantor,
    TrustEvent,
    User,
)
from app.services.expected_payments_service import (
    build_loan_repayment_reference,
    ensure_loan_repayment_expected_payment,
)
from app.services.guarantor_service import update_loan_guarantor_status
from app.services.loan_repayment_schedule_service import ensure_approved_loan_repayment_schedule
from app.services.loan_disbursement_service import loan_disbursement_state
from app.services.loan_overdue_service import inspect_overdue_loans
from app.services.payment_instruction_service import create_loan_repayment_instruction


@pytest.fixture()
def db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def _seed_loan(db, *, currency: str = "NGN", status: str = "approved"):
    clan = Clan(name=f"Loan Boundary {currency}")
    borrower = User(email=f"borrower-{currency.lower()}@example.com", hashed_password="x", role="user")
    guarantor = User(email=f"guarantor-{currency.lower()}@example.com", hashed_password="x", role="user")
    admin = User(email=f"admin-{currency.lower()}@example.com", hashed_password="x", role="admin")
    db.add_all([clan, borrower, guarantor, admin])
    db.commit()
    db.refresh(clan)
    db.refresh(borrower)
    db.refresh(guarantor)
    db.refresh(admin)
    db.add_all(
        [
            ClanMembership(clan_id=clan.id, user_id=borrower.id, role="user"),
            ClanMembership(clan_id=clan.id, user_id=guarantor.id, role="user"),
            ClanMembership(clan_id=clan.id, user_id=admin.id, role="admin"),
        ]
    )
    loan = Loan(
        clan_id=clan.id,
        borrower_user_id=borrower.id,
        amount=Decimal("100.00"),
        currency=currency,
        status=status,
        personal_pool_at_request=Decimal("0.00"),
        pool_used=Decimal("0.00"),
        guarantee_gap=Decimal("100.00"),
        guarantors_required=1,
        paid_total=Decimal("0.00"),
        remaining_amount=Decimal("100.00"),
        due_at=datetime.now(timezone.utc) + timedelta(days=30),
    )
    db.add(loan)
    db.commit()
    db.refresh(loan)
    db.add(
        TrustEvent(
            event_type="commitment.created",
            clan_id=clan.id,
            loan_id=loan.id,
            actor_user_id=borrower.id,
            subject_user_id=borrower.id,
            meta_json=json.dumps(
                {
                    "repayment_cadence": "monthly",
                    "duration_days": 30,
                    "due_date": loan.due_at.isoformat(),
                }
            ),
        )
    )
    account_country = "GB" if currency == "GBP" else "NG"
    db.add(
        CommunityPayInAccount(
            clan_id=clan.id,
            updated_by_user_id=admin.id,
            account_name="GSN Official Community Account",
            bank_name="GSN Test Bank",
            account_number="12345678",
            sort_code="12-34-56" if currency == "GBP" else None,
            country=account_country,
            currency=currency,
            status="verified",
        )
    )
    db.commit()
    guarantor_row = LoanGuarantor(
        loan_id=loan.id,
        clan_id=clan.id,
        guarantor_user_id=guarantor.id,
        pledge_amount=Decimal("100.00"),
        status="pending",
        is_locked=False,
        locked_amount=Decimal("0.00"),
        released_amount=Decimal("0.00"),
    )
    db.add(guarantor_row)
    db.commit()
    db.refresh(guarantor_row)
    return clan, borrower, guarantor, admin, loan, guarantor_row


def test_only_nominated_guarantor_can_accept_and_lock_commitment(db):
    _clan, _borrower, guarantor, admin, loan, guarantor_row = _seed_loan(
        db, status="pending"
    )

    with pytest.raises(PermissionError, match="nominated guarantor"):
        update_loan_guarantor_status(
            db,
            guarantor_id=int(guarantor_row.id),
            clan_id=int(loan.clan_id),
            status="approved",
            decided_by_user_id=int(admin.id),
        )

    db.refresh(guarantor_row)
    assert guarantor_row.status == "pending"
    assert guarantor_row.is_locked is False

    approved = update_loan_guarantor_status(
        db,
        guarantor_id=int(guarantor_row.id),
        clan_id=int(loan.clan_id),
        status="approved",
        decided_by_user_id=int(guarantor.id),
    )
    assert approved.status == "approved"
    assert approved.is_locked is True
    assert approved.locked_amount == Decimal("100.00")


def test_approval_and_borrower_instruction_share_immutable_settlement_binding(db):
    clan, borrower, _guarantor, _admin, loan, _guarantor_row = _seed_loan(db)

    approved_instruction = ensure_approved_loan_repayment_schedule(
        db, loan=loan, actor_user_id=int(loan.borrower_user_id), commit=True, refresh=True
    )
    borrower_instruction = create_loan_repayment_instruction(
        db,
        clan_id=int(clan.id),
        user_id=int(borrower.id),
        loan_id=int(loan.id),
        amount=Decimal("40.00"),
        currency="NGN",
    )
    account = db.query(CommunityPayInAccount).filter_by(clan_id=int(clan.id)).one()

    assert borrower_instruction["expected_payment_id"] == int(approved_instruction.id)
    assert borrower_instruction["currency"] == "NGN"
    assert borrower_instruction["settlement"]["account_id"] == int(account.id)
    schedule_meta = json.loads(approved_instruction.meta_json or "{}")
    assert schedule_meta["canonical_repayment_obligation"] == f"loan:{loan.id}"
    assert schedule_meta["settlement_account_id"] == borrower_instruction["settlement"]["account_id"]

    account.account_number = "87654321"
    db.commit()
    with pytest.raises(ValueError, match="receiving account changed"):
        create_loan_repayment_instruction(
            db,
            clan_id=int(clan.id),
            user_id=int(borrower.id),
            loan_id=int(loan.id),
            amount=Decimal("40.00"),
            currency="NGN",
        )


def test_missing_account_and_wrong_currency_fail_closed(db):
    clan, borrower, _guarantor, _admin, loan, _guarantor_row = _seed_loan(db)
    with pytest.raises(ValueError, match="must match the loan currency"):
        create_loan_repayment_instruction(
            db,
            clan_id=int(clan.id),
            user_id=int(borrower.id),
            loan_id=int(loan.id),
            amount=Decimal("20.00"),
            currency="GBP",
        )

    db.query(CommunityPayInAccount).filter_by(clan_id=int(clan.id)).delete()
    db.commit()

    with pytest.raises(ValueError, match="not configured"):
        create_loan_repayment_instruction(
            db,
            clan_id=int(clan.id),
            user_id=int(borrower.id),
            loan_id=int(loan.id),
            amount=Decimal("20.00"),
            currency="NGN",
        )

def test_gbp_repayment_reference_is_short_and_historical_reference_is_preserved(db):
    clan, borrower, _guarantor, _admin, loan, _guarantor_row = _seed_loan(db, currency="GBP")
    instruction = create_loan_repayment_instruction(
        db,
        clan_id=int(clan.id),
        user_id=int(borrower.id),
        loan_id=int(loan.id),
        amount=Decimal("20.00"),
        currency="GBP",
    )
    assert len(instruction["reference_display"]) <= 18
    assert instruction["reference_display"].startswith("GSNGB")

    historical_loan = Loan(
        clan_id=clan.id,
        borrower_user_id=borrower.id,
        amount=Decimal("50.00"),
        currency="GBP",
        status="approved",
        remaining_amount=Decimal("50.00"),
        paid_total=Decimal("0.00"),
    )
    db.add(historical_loan)
    db.commit()
    db.refresh(historical_loan)
    account = db.query(CommunityPayInAccount).filter_by(clan_id=int(clan.id)).one()
    snapshot = {
        "account_id": int(account.id),
        "destination_identity": {
            "country": "GB",
            "account_number": "12345678",
            "sort_code": "12-34-56",
        },
        "destination_fingerprint": "historical-gbp-destination",
    }
    old_reference = f"GMFN-REPAY-LOAN-{historical_loan.id}-U{borrower.id}"
    db.add(
        ExpectedPayment(
            clan_id=clan.id,
            user_id=borrower.id,
            expected_type="repayment",
            amount=Decimal("50.00"),
            currency="GBP",
            paid_amount=Decimal("0.00"),
            remaining_amount=Decimal("50.00"),
            reference_display=old_reference,
            reference_normalized=old_reference.replace("-", ""),
            status="expected",
            meta_json=json.dumps(
                {
                    "loan_id": historical_loan.id,
                    "borrower_user_id": borrower.id,
                    "settlement_binding_required": True,
                    "settlement_snapshot": snapshot,
                }
            ),
        )
    )
    db.commit()
    preserved = ensure_loan_repayment_expected_payment(
        db,
        clan_id=int(clan.id),
        loan_id=int(historical_loan.id),
        borrower_user_id=int(borrower.id),
        amount=Decimal("50.00"),
        currency="GBP",
        meta={
            "settlement_binding_required": True,
            "settlement_snapshot": snapshot,
        },
        commit=True,
        refresh=True,
    )
    assert preserved.reference_display == old_reference
    assert preserved.reference_display != build_loan_repayment_reference(
        loan_id=int(historical_loan.id),
        borrower_user_id=int(borrower.id),
        currency="GBP",
    )


def test_approval_keeps_disbursement_and_repayment_clock_separate(db):
    _clan, borrower, _guarantor, _admin, loan, _guarantor_row = _seed_loan(db)
    loan.service_fee = Decimal("5.00")
    loan.net_disbursed_amount = Decimal("95.00")
    loan.due_at = datetime.now(timezone.utc) - timedelta(days=30)
    db.commit()

    awaiting = loan_disbursement_state(db, loan=loan)
    assert awaiting["approved_net_amount"] == Decimal("95.00")
    assert awaiting["disbursed_amount"] == Decimal("0.00")
    assert awaiting["disbursement_status"] == "awaiting_disbursement"
    assert awaiting["repayment_clock_started"] is False
    decision = inspect_overdue_loans(db, clan_id=int(loan.clan_id))
    assert decision["items"][0]["reason"] == "awaiting_disbursement"
    assert decision["default_candidates"] == 0

    bank_event = BankEvent(
        clan_id=loan.clan_id,
        source_type="webhook_api",
        source_id="synthetic-disbursement-1",
        bank_txn_id="DISB-1",
        direction="debit",
        amount=Decimal("95.00"),
        currency="NGN",
        reference_raw=f"LOAN-{loan.id}",
        reference_normalized=f"LOAN-{loan.id}",
        description_raw="Synthetic verified loan disbursement",
        match_key=f"disbursement-{loan.id}",
        status="confirmed",
        confidence=10,
        canonical=True,
        meta_json=json.dumps({"loan_id": loan.id, "recipient_user_id": borrower.id}),
        hash="loan-disbursement-hash-1",
    )
    db.add(bank_event)
    db.flush()
    loan.disbursement_transaction_id = "DISB-1"
    loan.disbursement_bank_event_id = bank_event.id
    loan.disbursement_evidence_json = json.dumps({"transaction_id": "DISB-1"})
    db.commit()

    disbursed = loan_disbursement_state(db, loan=loan)
    assert disbursed["disbursement_status"] == "disbursed"
    assert disbursed["disbursed_amount"] == Decimal("95.00")
    assert disbursed["repayment_clock_started"] is True
