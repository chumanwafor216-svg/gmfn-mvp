from __future__ import annotations

import json
import os
from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Mapping, Optional

from sqlalchemy.orm import Session

from app.db.bank_models import BankEvent, ExpectedPayment
from app.services.reconciliation_service import normalize_reference
from app.services.revolut_sandbox_service import (
    RevolutSandboxClient,
    RevolutSandboxError,
    _parse_time,
    _text,
    _transaction_account_id,
    _transaction_amount,
    _transaction_currency,
    _transaction_id,
    _transaction_reference,
    apply_verified_revolut_sandbox_topup,
    find_matching_revolut_sandbox_transaction,
)


REVOLUT_TRANSACTION_EVENTS = frozenset({"TransactionCreated", "TransactionStateChanged"})
PIPELINE_CREDIT_EXPECTED_TYPE = "pipeline_credit_acquisition"


def sandbox_webhook_enabled() -> bool:
    return _truthy(os.getenv("GSN_REVOLUT_SANDBOX_ENABLED")) and _truthy(
        os.getenv("GSN_PAYMENT_OPERATIONS_ENABLED")
    )


def _truthy(value: Optional[str]) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def _binding(row: ExpectedPayment) -> dict[str, Any]:
    try:
        meta = json.loads(row.meta_json or "{}")
    except (TypeError, ValueError):
        meta = {}
    binding = meta.get("revolut_sandbox_binding") if isinstance(meta, dict) else None
    return binding if isinstance(binding, dict) else {}


def _credit_latency_ms(transaction: Mapping[str, Any]) -> Optional[float]:
    completed_at = _parse_time(transaction.get("completed_at") or transaction.get("created_at"))
    if completed_at is None:
        return None
    now = datetime.now(timezone.utc)
    return round(max(0.0, (now - completed_at).total_seconds() * 1000.0), 1)


def _record_credit_latency(db: Session, *, bank_event_id: int, latency_ms: Optional[float]) -> None:
    if latency_ms is None:
        return
    event = db.get(BankEvent, int(bank_event_id))
    if event is None:
        return
    try:
        meta = json.loads(event.meta_json or "{}")
    except (TypeError, ValueError):
        meta = {}
    if not isinstance(meta, dict):
        meta = {}
    meta["confirmed_to_wallet_credit_ms"] = latency_ms
    event.meta_json = json.dumps(meta, sort_keys=True)
    db.add(event)
    db.commit()


def _candidate_expected_payments(
    db: Session,
    *,
    transaction: Mapping[str, Any],
) -> list[ExpectedPayment]:
    reference = normalize_reference(_transaction_reference(transaction))
    currency = _transaction_currency(transaction)
    if not reference or not currency:
        return []
    return (
        db.query(ExpectedPayment)
        .filter(ExpectedPayment.expected_type == PIPELINE_CREDIT_EXPECTED_TYPE)
        .filter(ExpectedPayment.reference_normalized == reference)
        .filter(ExpectedPayment.currency == currency)
        .order_by(ExpectedPayment.id.asc())
        .all()
    )


def _apply_transaction_for_expected(
    db: Session,
    *,
    expected: ExpectedPayment,
    transaction: Mapping[str, Any],
) -> dict[str, Any]:
    binding = _binding(expected)
    designated_account_id = _text(binding.get("account_id"))
    if not designated_account_id:
        return {"status": "rejected", "reason": "sandbox_account_binding_missing"}
    latency_ms = _credit_latency_ms(transaction)
    result = apply_verified_revolut_sandbox_topup(
        db,
        expected_payment_id=int(expected.id),
        transaction=transaction,
        designated_account_id=designated_account_id,
    )
    if result.get("bank_event_id"):
        _record_credit_latency(
            db,
            bank_event_id=int(result["bank_event_id"]),
            latency_ms=latency_ms,
        )
    result["status"] = "credited" if result.get("applied") else "not_credited"
    if latency_ms is not None:
        result["confirmed_to_wallet_credit_ms"] = latency_ms
    return result


def process_revolut_sandbox_webhook_event(
    db: Session,
    *,
    payload: Mapping[str, Any],
    client: RevolutSandboxClient,
) -> dict[str, Any]:
    """Retrieve and settle one signed Revolut event through canonical reconciliation."""
    event_name = _text(payload.get("event"))
    if event_name not in REVOLUT_TRANSACTION_EVENTS:
        return {"status": "ignored", "reason": "unsupported_event"}
    data = payload.get("data")
    if not isinstance(data, Mapping):
        raise RevolutSandboxError("Revolut webhook data is malformed")
    transaction_id = _text(data.get("id"))
    if not transaction_id:
        raise RevolutSandboxError("Revolut webhook transaction ID is missing")

    transaction = client.retrieve_transaction(transaction_id)
    candidates = _candidate_expected_payments(db, transaction=transaction)
    if not candidates:
        return {
            "status": "ignored",
            "reason": "no_matching_pipeline_credit_payment",
            "transaction_id": transaction_id,
        }
    if len(candidates) != 1:
        return {
            "status": "rejected",
            "reason": "ambiguous_pipeline_credit_payment",
            "transaction_id": transaction_id,
        }

    result = _apply_transaction_for_expected(
        db,
        expected=candidates[0],
        transaction=transaction,
    )
    result.update(
        {
            "transaction_id": transaction_id,
            "event": event_name,
            "provider_state": _text(transaction.get("state")).lower(),
        }
    )
    if result.get("reason") == "provider_transaction_not_completed":
        result["status"] = "pending"
    return result


def recover_revolut_sandbox_pipeline_credit_payments(
    db: Session,
    *,
    client: RevolutSandboxClient,
    limit: int = 100,
) -> dict[str, Any]:
    """Recover missed/out-of-order events by reading the provider transaction list."""
    expected_rows = (
        db.query(ExpectedPayment)
        .filter(ExpectedPayment.expected_type == PIPELINE_CREDIT_EXPECTED_TYPE)
        .filter(ExpectedPayment.status.in_(["expected", "partial"]))
        .order_by(ExpectedPayment.id.asc())
        .limit(max(1, min(int(limit), 500)))
        .all()
    )
    by_account: dict[str, list[ExpectedPayment]] = defaultdict(list)
    for row in expected_rows:
        account_id = _text(_binding(row).get("account_id"))
        if account_id:
            by_account[account_id].append(row)

    recovered: list[dict[str, Any]] = []
    accounts_scanned = 0
    for account_id, rows in by_account.items():
        accounts_scanned += 1
        transactions = client.list_transactions(
            account_id=account_id,
            transaction_type=None,
            count=500,
        )
        for expected in rows:
            match = find_matching_revolut_sandbox_transaction(
                transactions,
                account_id=account_id,
                amount=expected.amount,
                currency=expected.currency,
                reference=expected.reference_display,
            )
            if match is None:
                continue
            transaction_id = _transaction_id(match)
            if not transaction_id:
                continue
            transaction = client.retrieve_transaction(transaction_id)
            result = _apply_transaction_for_expected(
                db,
                expected=expected,
                transaction=transaction,
            )
            result.update(
                {
                    "transaction_id": transaction_id,
                    "expected_payment_id": int(expected.id),
                    "provider_state": _text(transaction.get("state")).lower(),
                }
            )
            recovered.append(result)
    return {
        "expected_payments_scanned": len(expected_rows),
        "accounts_scanned": accounts_scanned,
        "receipts_recovered": len(recovered),
        "results": recovered,
    }
