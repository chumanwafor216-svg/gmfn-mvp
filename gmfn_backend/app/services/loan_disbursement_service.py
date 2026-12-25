from __future__ import annotations

import json
from decimal import Decimal

from sqlalchemy.orm import Session

from app.db.bank_models import BankEvent
from app.db.models import Loan


def _safe_meta(raw: object) -> dict:
    if not raw:
        return {}
    try:
        value = json.loads(str(raw))
    except (TypeError, ValueError):
        return {}
    return value if isinstance(value, dict) else {}


def loan_disbursement_state(db: Session, *, loan: Loan) -> dict:
    transaction_id = str(getattr(loan, "disbursement_transaction_id", None) or "").strip()
    bank_event_id = int(getattr(loan, "disbursement_bank_event_id", None) or 0)
    evidence = _safe_meta(getattr(loan, "disbursement_evidence_json", None))
    approved_net_amount = Decimal(str(getattr(loan, "net_disbursed_amount", 0) or 0))
    state = {
        "approved_net_amount": approved_net_amount,
        "disbursed_amount": Decimal("0.00"),
        "disbursement_status": "awaiting_disbursement",
        "disbursement_message": "Approved — awaiting disbursement",
        "repayment_clock_started": False,
    }
    if not transaction_id or bank_event_id <= 0 or not evidence:
        return state

    bank_event = db.get(BankEvent, bank_event_id)
    event_meta = _safe_meta(getattr(bank_event, "meta_json", None)) if bank_event else {}
    valid = bool(
        bank_event
        and bool(getattr(bank_event, "canonical", False))
        and str(getattr(bank_event, "source_type", "") or "").lower() in {"webhook_api", "statement_csv"}
        and str(getattr(bank_event, "direction", "") or "").lower() == "debit"
        and str(getattr(bank_event, "bank_txn_id", "") or "").strip() == transaction_id
        and Decimal(str(getattr(bank_event, "amount", 0) or 0)) == approved_net_amount
        and str(getattr(bank_event, "currency", "") or "").upper() == str(getattr(loan, "currency", "") or "").upper()
        and int(event_meta.get("loan_id") or 0) == int(loan.id)
        and int(event_meta.get("recipient_user_id", event_meta.get("borrower_user_id")) or 0)
        == int(loan.borrower_user_id)
        and str(evidence.get("transaction_id") or "").strip() == transaction_id
    )
    if not valid:
        state["disbursement_status"] = "disbursement_review"
        state["disbursement_message"] = "Approved — disbursement evidence requires review"
        return state

    state.update(
        {
            "disbursed_amount": approved_net_amount,
            "disbursement_status": "disbursed",
            "disbursement_message": "Money disbursed — repayment clock is active",
            "repayment_clock_started": True,
        }
    )
    return state
