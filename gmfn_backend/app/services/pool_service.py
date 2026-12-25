from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from decimal import Decimal
from typing import Dict, List, Optional

from sqlalchemy import String, cast, func, inspect
from sqlalchemy.orm import Session

from app.db.bank_models import BankEvent
from app.db.models import Loan, PoolEvent, UserPayoutDestination
from app.services.notification_hooks import notify_pool_deposit_confirmed


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _d(x: object) -> Decimal:
    if isinstance(x, Decimal):
        return x
    if x is None:
        return Decimal("0")
    return Decimal(str(x))


def _ccy(currency: str | None) -> str:
    return (currency or "NGN").strip().upper() or "NGN"


def _safe_json(raw: Optional[str]) -> Dict[str, object]:
    if not raw:
        return {}
    try:
        value = json.loads(raw)
    except (TypeError, ValueError):
        return {}
    return value if isinstance(value, dict) else {}


def _destination_fingerprint(row: UserPayoutDestination) -> str:
    identity = {
        "user_id": int(row.user_id),
        "destination_id": int(row.id),
        "destination_name": str(row.destination_name or "").strip().upper(),
        "bank_name": str(row.bank_name or "").strip().upper(),
        "account_number": str(row.account_number or "").strip().replace(" ", "").upper(),
        "country": str(row.country or "").strip().upper(),
        "currency": _ccy(row.currency),
    }
    return hashlib.sha256(
        json.dumps(identity, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()


def _verified_payout_destination(
    db: Session,
    *,
    user_id: int,
    currency: str,
) -> UserPayoutDestination:
    row = (
        db.query(UserPayoutDestination)
        .filter(UserPayoutDestination.user_id == int(user_id))
        .first()
    )
    if not row:
        raise ValueError("verified payout destination required")
    status = str(getattr(row, "verification_status", "") or "").strip().lower()
    if status not in {"verified", "bank_verified", "provider_verified"} or not row.verified_at:
        raise ValueError("verified payout destination required")
    if _ccy(row.currency) != _ccy(currency):
        raise ValueError("payout destination currency mismatch")
    account_number = str(row.account_number or "").strip().replace(" ", "")
    if not account_number or account_number == "000000":
        raise ValueError("verified payout destination required")
    return row


def _snapshot_destination(row: UserPayoutDestination) -> Dict[str, object]:
    return {
        "id": int(row.id),
        "user_id": int(row.user_id),
        "destination_name": row.destination_name,
        "bank_name": row.bank_name,
        "account_number": row.account_number,
        "country": row.country,
        "currency": _ccy(row.currency),
        "fingerprint": _destination_fingerprint(row),
    }


def _table_has_columns(db: Session, table_name: str, column_names: set[str]) -> bool:
    try:
        inspector = inspect(db.get_bind())
        available = {column["name"] for column in inspector.get_columns(table_name)}
    except Exception:
        return False
    return column_names.issubset(available)


def build_reference(clan_id: int, user_id: int) -> str:
    return f"GMFN-CLAN-{int(clan_id)}-U{int(user_id)}"


def compute_pool_balances(db: Session, *, clan_id: int, user_id: int, currency: str) -> Dict[str, Decimal]:
    ccy = _ccy(currency)

    dep_confirmed = (
        db.query(func.coalesce(func.sum(PoolEvent.amount), 0))
        .filter(
            PoolEvent.clan_id == int(clan_id),
            cast(PoolEvent.user_id, String) == str(int(user_id)),
            PoolEvent.currency == ccy,
            PoolEvent.event_type == "deposit.confirmed",
        )
        .scalar()
    )

    wd_confirmed = (
        db.query(func.coalesce(func.sum(PoolEvent.amount), 0))
        .filter(
            PoolEvent.clan_id == int(clan_id),
            cast(PoolEvent.user_id, String) == str(int(user_id)),
            PoolEvent.currency == ccy,
            PoolEvent.event_type.in_(["withdrawal.confirmed", "withdrawal.paid"]),
        )
        .scalar()
    )

    dep_pending = (
        db.query(func.coalesce(func.sum(PoolEvent.amount), 0))
        .filter(
            PoolEvent.clan_id == int(clan_id),
            cast(PoolEvent.user_id, String) == str(int(user_id)),
            PoolEvent.currency == ccy,
            PoolEvent.event_type == "deposit.requested",
        )
        .scalar()
    )

    wd_pending = (
        db.query(func.coalesce(func.sum(PoolEvent.amount), 0))
        .filter(
            PoolEvent.clan_id == int(clan_id),
            cast(PoolEvent.user_id, String) == str(int(user_id)),
            PoolEvent.currency == ccy,
            PoolEvent.event_type.in_(["withdrawal.requested", "withdrawal.approved"]),
        )
        .scalar()
    )

    deposits_confirmed = _d(dep_confirmed)
    withdrawals_confirmed = _d(wd_confirmed)
    pending_deposits = _d(dep_pending)
    pending_withdrawals = _d(wd_pending)

    available = deposits_confirmed - withdrawals_confirmed
    if available < Decimal("0"):
        available = Decimal("0")

    if _table_has_columns(db, "loans", {"pool_used"}):
        reserved_raw = (
            db.query(func.coalesce(func.sum(Loan.pool_used), 0))
            .filter(
                Loan.clan_id == int(clan_id),
                cast(Loan.borrower_user_id, String) == str(int(user_id)),
                Loan.currency == ccy,
                Loan.status.in_(["pending", "approved"]),
            )
            .scalar()
        )
        reserved_pool = _d(reserved_raw)
    else:
        reserved_pool = Decimal("0")
    if reserved_pool < Decimal("0"):
        reserved_pool = Decimal("0")

    effective_available = available - reserved_pool
    if effective_available < Decimal("0"):
        effective_available = Decimal("0")

    withdrawable_now = effective_available - pending_withdrawals
    if withdrawable_now < Decimal("0"):
        withdrawable_now = Decimal("0")

    return {
        "available": available,
        "pending_deposits": pending_deposits,
        "pending_withdrawals": pending_withdrawals,
        "reserved_pool": reserved_pool,
        "effective_available": effective_available,
        "withdrawable_now": withdrawable_now,
    }


def request_deposit(
    db: Session,
    *,
    clan_id: int,
    user_id: int,
    amount: str,
    currency: str,
    note: Optional[str] = None,
) -> PoolEvent:
    amt = _d(amount)
    if amt <= Decimal("0"):
        raise ValueError("amount must be > 0")

    ccy = _ccy(currency)
    e = PoolEvent(
        clan_id=int(clan_id),
        user_id=int(user_id),
        event_type="deposit.requested",
        amount=amt,
        currency=ccy,
        reference=build_reference(clan_id=int(clan_id), user_id=int(user_id)),
        note=(note or None),
        created_at=_now_utc(),
        confirmed_at=None,
        confirmed_by_user_id=None,
    )
    db.add(e)
    db.flush()
    return e


def request_withdrawal(
    db: Session,
    *,
    clan_id: int,
    user_id: int,
    amount: str,
    currency: str,
    note: Optional[str] = None,
) -> PoolEvent:
    amt = _d(amount)
    if amt <= Decimal("0"):
        raise ValueError("amount must be > 0")

    ccy = _ccy(currency)
    destination = _verified_payout_destination(
        db,
        user_id=int(user_id),
        currency=ccy,
    )
    bal = compute_pool_balances(db, clan_id=int(clan_id), user_id=int(user_id), currency=ccy)
    withdrawable_now = _d(bal.get("withdrawable_now"))

    if amt > withdrawable_now:
        raise ValueError(f"insufficient withdrawable pool balance. Max={str(withdrawable_now)}")

    e = PoolEvent(
        clan_id=int(clan_id),
        user_id=int(user_id),
        event_type="withdrawal.requested",
        amount=amt,
        currency=ccy,
        reference=build_reference(clan_id=int(clan_id), user_id=int(user_id)),
        note=(note or None),
        created_at=_now_utc(),
        confirmed_at=None,
        confirmed_by_user_id=None,
        payout_destination_id=int(destination.id),
        payout_destination_snapshot_json=json.dumps(
            _snapshot_destination(destination),
            ensure_ascii=False,
        ),
    )
    db.add(e)
    db.flush()
    return e


def list_pending_pool_events(
    db: Session,
    *,
    clan_id: int,
    limit: int = 50,
    currency: Optional[str] = None,
) -> List[PoolEvent]:
    q = (
        db.query(PoolEvent)
        .filter(
            PoolEvent.clan_id == int(clan_id),
            PoolEvent.event_type.in_(["deposit.requested", "withdrawal.requested"]),
        )
        .order_by(PoolEvent.id.desc())
        .limit(int(max(1, min(limit, 200))))
    )
    if currency:
        q = q.filter(PoolEvent.currency == _ccy(currency))
    return q.all()


def confirm_pool_event(
    db: Session,
    *,
    clan_id: int,
    event_id: int,
    confirmed_by_user_id: int,
    note: Optional[str] = None,
) -> PoolEvent:
    e = db.get(PoolEvent, int(event_id))
    if not e:
        raise ValueError("Pool event not found")
    if int(e.clan_id) != int(clan_id):
        raise ValueError("Pool event clan mismatch")

    original_type = e.event_type

    if e.event_type == "withdrawal.requested":
        raise ValueError(
            "withdrawals require explicit approval and authoritative disbursement evidence; an admin note cannot settle them"
        )

    if e.event_type == "deposit.requested":
        e.event_type = "deposit.confirmed"
    elif e.event_type == "withdrawal.requested":
        e.event_type = "withdrawal.confirmed"
    else:
        raise ValueError("Pool event is not pending")

    e.confirmed_at = _now_utc()
    e.confirmed_by_user_id = int(confirmed_by_user_id)

    if note:
        if e.note:
            e.note = f"{e.note} | admin: {note}"
        else:
            e.note = f"admin: {note}"

    db.add(e)
    db.flush()

    if original_type == "deposit.requested":
        notify_pool_deposit_confirmed(
            db,
            user_id=int(e.user_id),
            amount=str(e.amount),
            currency=str(e.currency),
        )

    return e


def approve_withdrawal(
    db: Session,
    *,
    clan_id: int,
    event_id: int,
    approved_by_user_id: int,
) -> PoolEvent:
    e = db.get(PoolEvent, int(event_id))
    if not e or int(e.clan_id) != int(clan_id):
        raise ValueError("Pool event not found")
    if e.event_type != "withdrawal.requested":
        raise ValueError("Only a requested withdrawal can be approved")
    snapshot = _safe_json(e.payout_destination_snapshot_json)
    destination = _verified_payout_destination(
        db,
        user_id=int(e.user_id),
        currency=str(e.currency),
    )
    if int(destination.id) != int(e.payout_destination_id or 0):
        raise ValueError("payout destination changed; create a new withdrawal request")
    if str(snapshot.get("fingerprint") or "") != _destination_fingerprint(destination):
        raise ValueError("payout destination changed; create a new withdrawal request")
    e.event_type = "withdrawal.approved"
    e.approved_at = _now_utc()
    e.approved_by_user_id = int(approved_by_user_id)
    db.add(e)
    db.flush()
    return e


def record_withdrawal_paid(
    db: Session,
    *,
    clan_id: int,
    event_id: int,
    recorded_by_user_id: int,
    bank_event_id: int,
    external_transaction_id: str,
    amount: str,
    currency: str,
    recipient_account_number: str,
    evidence_source: str,
    provider_event_id: Optional[str] = None,
) -> PoolEvent:
    e = db.get(PoolEvent, int(event_id))
    if not e or int(e.clan_id) != int(clan_id):
        raise ValueError("Pool event not found")
    if e.event_type == "withdrawal.paid":
        if e.disbursement_transaction_id == str(external_transaction_id or "").strip():
            return e
        raise ValueError("Withdrawal is already paid")
    if e.event_type != "withdrawal.approved":
        raise ValueError("Only an approved withdrawal can be marked paid")

    txn_id = str(external_transaction_id or "").strip()
    source = str(evidence_source or "").strip().lower()
    bank_event = db.get(BankEvent, int(bank_event_id or 0))
    if bank_event is None:
        raise ValueError("trusted bank event evidence is required")
    if (
        not bool(bank_event.canonical)
        or str(bank_event.source_type or "").strip().lower() not in {"webhook_api", "statement_csv"}
        or str(bank_event.direction or "").strip().lower() != "debit"
        or not str(bank_event.bank_txn_id or "").strip()
    ):
        raise ValueError("trusted bank event evidence is required")
    if int(bank_event.clan_id) != int(e.clan_id):
        raise ValueError("bank event community does not match withdrawal")
    if txn_id != str(bank_event.bank_txn_id or "").strip():
        raise ValueError("disbursement transaction does not match bank event")
    if _d(bank_event.amount) != _d(e.amount) or _ccy(bank_event.currency) != _ccy(e.currency):
        raise ValueError("bank event amount or currency does not match withdrawal")
    event_meta = _safe_json(bank_event.meta_json)
    linked_event_id = event_meta.get("withdrawal_event_id", event_meta.get("pool_event_id"))
    try:
        linked_event_id = int(linked_event_id)
    except (TypeError, ValueError):
        linked_event_id = 0
    if linked_event_id != int(e.id):
        raise ValueError("bank event is not linked to this withdrawal")
    event_destination = event_meta.get("recipient_account_number")
    if event_destination is None and isinstance(event_meta.get("destination"), dict):
        event_destination = event_meta["destination"].get("account_number")
    if not str(event_destination or "").strip():
        raise ValueError("bank event recipient is required")
    allowed_sources = {
        "webhook_api": {"provider_api", "provider_webhook"},
        "statement_csv": {"bank_statement"},
    }.get(str(bank_event.source_type or "").strip().lower(), set())
    if source not in allowed_sources:
        raise ValueError("evidence source does not match trusted bank event")
    duplicate = (
        db.query(PoolEvent)
        .filter(PoolEvent.disbursement_transaction_id == txn_id)
        .filter(PoolEvent.id != int(e.id))
        .first()
    )
    if duplicate:
        raise ValueError("disbursement transaction has already been recorded")
    if _d(amount) != _d(e.amount) or _ccy(currency) != _ccy(e.currency):
        raise ValueError("disbursement amount or currency does not match withdrawal")

    snapshot = _safe_json(e.payout_destination_snapshot_json)
    expected_account = str(snapshot.get("account_number") or "").replace(" ", "").upper()
    supplied_account = str(recipient_account_number or "").replace(" ", "").upper()
    bank_event_account = str(event_destination or "").replace(" ", "").upper()
    if not expected_account or supplied_account != expected_account or bank_event_account != expected_account:
        raise ValueError("disbursement recipient does not match withdrawal destination")

    e.event_type = "withdrawal.paid"
    e.confirmed_at = _now_utc()
    e.confirmed_by_user_id = int(recorded_by_user_id)
    e.disbursement_transaction_id = txn_id
    e.disbursement_bank_event_id = int(bank_event.id)
    e.disbursement_evidence_json = json.dumps(
        {
            "evidence_source": source,
            "provider_event_id": str(provider_event_id or "").strip() or None,
            "transaction_id": txn_id,
            "amount": str(_d(amount)),
            "currency": _ccy(currency),
            "recipient_account_number": expected_account,
            "recipient_destination_id": int(e.payout_destination_id or 0),
            "recorded_by_user_id": int(recorded_by_user_id),
            "recorded_at": _now_utc().isoformat(),
        },
        ensure_ascii=False,
    )
    db.add(e)
    db.flush()
    return e


def cancel_withdrawal(
    db: Session,
    *,
    clan_id: int,
    event_id: int,
    cancelled_by_user_id: int,
    reason: str,
) -> PoolEvent:
    e = db.get(PoolEvent, int(event_id))
    if not e or int(e.clan_id) != int(clan_id):
        raise ValueError("Pool event not found")
    if e.event_type not in {"withdrawal.requested", "withdrawal.approved"}:
        raise ValueError("Only a requested or approved withdrawal can be cancelled")
    if not str(reason or "").strip():
        raise ValueError("cancellation reason is required")
    e.event_type = "withdrawal.cancelled"
    e.cancelled_at = _now_utc()
    e.cancelled_by_user_id = int(cancelled_by_user_id)
    e.note = f"cancelled: {str(reason).strip()[:480]}"
    db.add(e)
    db.flush()
    return e
