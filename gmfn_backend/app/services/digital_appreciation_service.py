from __future__ import annotations

import os
import secrets
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.db.digital_appreciation_models import (
    CreatorGiftAccount,
    CreatorGiftLedgerEntry,
    DigitalAppreciationEmblem,
    DigitalGiftTransaction,
    DigitalPracticeCreditAccount,
    DigitalPracticeCreditLedgerEntry,
)
PRACTICE_EMBLEMS = (
    {"code": "rose", "label": "Rose", "icon_key": "rose", "grade": 1, "category": "Appreciation", "credit_price": Decimal("0.50")},
    {"code": "yam", "label": "Yam", "icon_key": "yam", "grade": 1, "category": "Appreciation", "credit_price": Decimal("0.50")},
    {"code": "calabash", "label": "Calabash", "icon_key": "calabash", "grade": 1, "category": "Appreciation", "credit_price": Decimal("0.50")},
    {"code": "heart", "label": "Heart", "icon_key": "heart", "grade": 1, "category": "Appreciation", "credit_price": Decimal("0.50")},
    {"code": "palm_wine", "label": "Palm Wine", "icon_key": "palm_wine", "grade": 2, "category": "Recognition", "credit_price": Decimal("1.00")},
    {"code": "celebration_cake", "label": "Celebration Cake", "icon_key": "celebration_cake", "grade": 2, "category": "Recognition", "credit_price": Decimal("1.00")},
    {"code": "african_wrapper", "label": "African Wrapper", "icon_key": "african_wrapper", "grade": 2, "category": "Recognition", "credit_price": Decimal("1.00")},
    {"code": "wine_bottle", "label": "Wine Bottle", "icon_key": "wine_bottle", "grade": 2, "category": "Recognition", "credit_price": Decimal("1.00")},
    {"code": "goat", "label": "Goat", "icon_key": "goat", "grade": 3, "category": "Support", "credit_price": Decimal("1.50")},
    {"code": "fruit_basket", "label": "Fruit Basket", "icon_key": "fruit_basket", "grade": 3, "category": "Support", "credit_price": Decimal("1.50")},
    {"code": "drinks_crate", "label": "Drinks Crate", "icon_key": "drinks_crate", "grade": 3, "category": "Support", "credit_price": Decimal("1.50")},
    {"code": "rose_gold", "label": "Rose Gold", "icon_key": "rose_gold", "grade": 3, "category": "Support", "credit_price": Decimal("1.50")},
    {"code": "cattle", "label": "Cattle", "icon_key": "cattle", "grade": 4, "category": "Honour", "credit_price": Decimal("2.00")},
    {"code": "horse", "label": "Horse", "icon_key": "horse", "grade": 4, "category": "Honour", "credit_price": Decimal("2.00")},
    {"code": "crown", "label": "Crown", "icon_key": "crown", "grade": 4, "category": "Honour", "credit_price": Decimal("2.00")},
    {"code": "golden_trophy", "label": "Golden Trophy", "icon_key": "golden_trophy", "grade": 5, "category": "Excellence", "credit_price": Decimal("2.50")},
    {"code": "house", "label": "House", "icon_key": "house", "grade": 5, "category": "Excellence", "credit_price": Decimal("2.50")},
    {"code": "diamond", "label": "Diamond", "icon_key": "diamond", "grade": 6, "category": "Legacy", "credit_price": Decimal("3.00")},
    {"code": "lion", "label": "Lion", "icon_key": "lion", "grade": 6, "category": "Legacy", "credit_price": Decimal("3.00")},
    {"code": "elephant", "label": "Elephant", "icon_key": "elephant", "grade": 6, "category": "Legacy", "credit_price": Decimal("3.00")},
)
ALLOWED_CONTEXT_TYPES = frozenset({"vault"})


class DigitalAppreciationError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _clean(value: Any, default: str = "") -> str:
    text = str(value or "").strip()
    return text or default


def practice_enabled() -> bool:
    return _clean(os.getenv("GSN_DIGITAL_APPRECIATION_PRACTICE_ENABLED")).lower() in {"1", "true", "yes", "on"}


def seed_practice_emblems(db: Session) -> None:
    for definition in PRACTICE_EMBLEMS:
        row = db.query(DigitalAppreciationEmblem).filter(DigitalAppreciationEmblem.code == definition["code"]).first()
        if row is None:
            row = DigitalAppreciationEmblem(
                code=definition["code"],
                label=definition["label"],
                icon_key=definition["icon_key"],
                credit_price=definition["credit_price"],
                status="practice",
            )
            db.add(row)
        else:
            row.label = definition["label"]
            row.icon_key = definition["icon_key"]
            row.credit_price = definition["credit_price"]
            row.status = "practice"
    db.flush()


def list_emblems(db: Session) -> list[dict[str, Any]]:
    seed_practice_emblems(db)
    db.commit()
    rows = {
        row.code: row
        for row in db.query(DigitalAppreciationEmblem)
        .filter(DigitalAppreciationEmblem.status == "practice")
        .all()
    }
    return [
        {
            "code": row.code,
            "label": row.label,
            "icon_key": row.icon_key,
            "grade": definition["grade"],
            "category": definition["category"],
            "credit_price": f"{Decimal(str(row.credit_price)).quantize(Decimal('0.01')):.2f}",
            "status": row.status,
            "cash_redemption_enabled": False,
        }
        for definition in PRACTICE_EMBLEMS
        if (row := rows.get(definition["code"])) is not None
    ]


def _account(db: Session, *, user_id: int) -> CreatorGiftAccount:
    row = db.query(CreatorGiftAccount).filter(CreatorGiftAccount.owner_user_id == int(user_id)).first()
    if row is None:
        row = CreatorGiftAccount(owner_user_id=int(user_id), status="non_cashable")
        db.add(row)
        db.flush()
    return row


def _practice_account(db: Session, *, user_id: int) -> DigitalPracticeCreditAccount:
    row = (
        db.query(DigitalPracticeCreditAccount)
        .filter(DigitalPracticeCreditAccount.owner_user_id == int(user_id))
        .with_for_update()
        .first()
    )
    if row is None:
        row = DigitalPracticeCreditAccount(owner_user_id=int(user_id), balance=Decimal("0.00"), status="practice_only")
        db.add(row)
        db.flush()
    return row


def allocate_practice_credits(
    db: Session,
    *,
    owner_user_id: int,
    amount: Decimal | str,
    idempotency_key: str,
    reference_id: Optional[str] = None,
) -> dict[str, Any]:
    if not practice_enabled():
        raise DigitalAppreciationError("practice_disabled", "Digital appreciation practice is not enabled.")
    value = Decimal(str(amount)).quantize(Decimal("0.01"))
    if value <= 0:
        raise DigitalAppreciationError("invalid_practice_funding", "Practice funding must be positive.")
    idem = _clean(idempotency_key)
    existing = db.query(DigitalPracticeCreditLedgerEntry).filter(DigitalPracticeCreditLedgerEntry.idempotency_key == idem).first()
    if existing:
        return {"balance": f"{Decimal(str(existing.balance_after)).quantize(Decimal('0.01')):.2f}", "practice_only": True}
    account = _practice_account(db, user_id=int(owner_user_id))
    balance = (Decimal(str(account.balance)) + value).quantize(Decimal("0.01"))
    account.balance = balance
    account.version = int(account.version or 0) + 1
    entry = DigitalPracticeCreditLedgerEntry(
        account_id=int(account.id),
        amount=value,
        balance_after=balance,
        entry_type="allocation",
        workflow_key="digital_appreciation.practice.funding",
        idempotency_key=idem,
        reference_type="practice_fixture",
        reference_id=_clean(reference_id) or None,
        created_at=_now(),
    )
    db.add(entry)
    db.commit()
    return {"balance": f"{balance:.2f}", "practice_only": True}


def practice_credit_balance(db: Session, *, owner_user_id: int) -> str:
    account = db.query(DigitalPracticeCreditAccount).filter(DigitalPracticeCreditAccount.owner_user_id == int(owner_user_id)).first()
    return f"{Decimal(str(account.balance if account else 0)).quantize(Decimal('0.01')):.2f}"


def _debit_practice_credits(
    db: Session,
    *,
    owner_user_id: int,
    amount: Decimal,
    idempotency_key: str,
    reference_id: str,
) -> DigitalPracticeCreditLedgerEntry:
    existing = db.query(DigitalPracticeCreditLedgerEntry).filter(DigitalPracticeCreditLedgerEntry.idempotency_key == idempotency_key).first()
    if existing:
        return existing
    account = _practice_account(db, user_id=int(owner_user_id))
    balance = Decimal(str(account.balance)).quantize(Decimal("0.01"))
    if balance < amount:
        raise DigitalAppreciationError("insufficient_credits", "You do not have enough practice credits for this appreciation.")
    next_balance = (balance - amount).quantize(Decimal("0.01"))
    account.balance = next_balance
    account.version = int(account.version or 0) + 1
    entry = DigitalPracticeCreditLedgerEntry(
        account_id=int(account.id),
        amount=-amount,
        balance_after=next_balance,
        entry_type="gift_debit",
        workflow_key="digital_appreciation.gift.practice",
        idempotency_key=idempotency_key,
        reference_type="digital_gift_transaction",
        reference_id=reference_id,
        created_at=_now(),
    )
    db.add(entry)
    db.flush()
    return entry


def send_premium_gift(
    db: Session,
    *,
    sender_user_id: int,
    recipient_user_id: int,
    emblem_code: str,
    quantity: int,
    context_type: str,
    context_id: Optional[str],
    session_key: Optional[str],
    idempotency_key: str,
) -> dict[str, Any]:
    if not practice_enabled():
        raise DigitalAppreciationError("practice_disabled", "Digital appreciation practice is not enabled.")
    if int(sender_user_id) == int(recipient_user_id):
        raise DigitalAppreciationError("self_gifting_disabled", "You cannot send appreciation to yourself.")
    if int(quantity) < 1 or int(quantity) > 20:
        raise DigitalAppreciationError("invalid_quantity", "Choose between 1 and 20 emblems.")
    safe_context = _clean(context_type).lower()
    if safe_context not in ALLOWED_CONTEXT_TYPES:
        raise DigitalAppreciationError("invalid_context", "This appreciation surface is not enabled.")
    idem = _clean(idempotency_key)
    if len(idem) < 8:
        raise DigitalAppreciationError("idempotency_required", "A unique appreciation request is required.")

    existing = db.query(DigitalGiftTransaction).filter(DigitalGiftTransaction.idempotency_key == idem).first()
    if existing:
        if int(existing.sender_user_id) != int(sender_user_id) or existing.status != "completed":
            raise DigitalAppreciationError("idempotency_conflict", "This appreciation request cannot be reused.")
        return gift_transaction_out(db, existing)

    seed_practice_emblems(db)
    emblem = (
        db.query(DigitalAppreciationEmblem)
        .filter(DigitalAppreciationEmblem.code == _clean(emblem_code).lower())
        .filter(DigitalAppreciationEmblem.status == "practice")
        .first()
    )
    if emblem is None:
        raise DigitalAppreciationError("emblem_not_found", "That appreciation emblem is not available.")

    unit_price = Decimal(str(emblem.credit_price)).quantize(Decimal("0.01"))
    total_price = (unit_price * int(quantity)).quantize(Decimal("0.01"))
    transaction = DigitalGiftTransaction(
        transaction_reference=f"GIFT-{secrets.token_urlsafe(12)}",
        idempotency_key=idem,
        sender_user_id=int(sender_user_id),
        recipient_user_id=int(recipient_user_id),
        emblem_id=int(emblem.id),
        quantity=int(quantity),
        unit_credit_price=unit_price,
        total_credit_price=total_price,
        context_type=safe_context,
        context_id=_clean(context_id) or None,
        session_key=_clean(session_key) or None,
        status="pending",
        valuation_version="practice-v1",
        created_at=_now(),
    )
    db.add(transaction)
    db.flush()
    try:
        ledger = _debit_practice_credits(
            db,
            owner_user_id=int(sender_user_id),
            amount=total_price,
            idempotency_key=f"digital-gift-debit:{transaction.transaction_reference}",
            reference_id=str(transaction.id),
        )
    except DigitalAppreciationError:
        db.rollback()
        raise

    account = _account(db, user_id=int(recipient_user_id))
    entry = CreatorGiftLedgerEntry(
        gift_account_id=int(account.id),
        gift_transaction_id=int(transaction.id),
        recipient_user_id=int(recipient_user_id),
        emblem_id=int(emblem.id),
        quantity=int(quantity),
        historical_value=total_price,
        reconciliation_status="pending",
        session_key=_clean(session_key) or None,
        created_at=_now(),
    )
    transaction.practice_credit_ledger_entry_id = int(ledger.id)
    transaction.status = "completed"
    transaction.completed_at = _now()
    db.add(entry)
    db.add(transaction)
    db.commit()
    db.refresh(transaction)
    return gift_transaction_out(db, transaction)


def gift_transaction_out(db: Session, transaction: DigitalGiftTransaction) -> dict[str, Any]:
    emblem = db.get(DigitalAppreciationEmblem, int(transaction.emblem_id))
    return {
        "transaction_reference": transaction.transaction_reference,
        "status": transaction.status,
        "sender_user_id": int(transaction.sender_user_id),
        "recipient_user_id": int(transaction.recipient_user_id),
        "emblem_code": emblem.code if emblem else None,
        "quantity": int(transaction.quantity),
        "total_credit_price": f"{Decimal(str(transaction.total_credit_price)).quantize(Decimal('0.01')):.2f}",
        "context_type": transaction.context_type,
        "context_id": transaction.context_id,
        "session_key": transaction.session_key,
        "cash_redemption_enabled": False,
        "credit_source": "synthetic_practice",
        "practice_balance": practice_credit_balance(db, owner_user_id=int(transaction.sender_user_id)),
        "created_at": transaction.created_at.isoformat() if transaction.created_at else None,
    }


def gift_account_out(db: Session, *, owner_user_id: int, session_key: Optional[str] = None) -> dict[str, Any]:
    account = db.query(CreatorGiftAccount).filter(CreatorGiftAccount.owner_user_id == int(owner_user_id)).first()
    if account is None:
        return {"owner_user_id": int(owner_user_id), "status": "non_cashable", "gifts": [], "total_gifts": 0, "cash_redemption_enabled": False}
    query = (
        db.query(CreatorGiftLedgerEntry, DigitalAppreciationEmblem)
        .join(DigitalAppreciationEmblem, DigitalAppreciationEmblem.id == CreatorGiftLedgerEntry.emblem_id)
        .filter(CreatorGiftLedgerEntry.gift_account_id == int(account.id))
    )
    if _clean(session_key):
        query = query.filter(CreatorGiftLedgerEntry.session_key == _clean(session_key))
    rows = query.order_by(CreatorGiftLedgerEntry.created_at.asc(), CreatorGiftLedgerEntry.id.asc()).all()
    totals: dict[str, int] = {}
    for entry, emblem in rows:
        totals[emblem.code] = totals.get(emblem.code, 0) + int(entry.quantity)
    statuses = {str(entry.reconciliation_status or "pending") for entry, _ in rows}
    if not rows:
        reconciliation_status = "empty"
    elif statuses == {"reconciled"}:
        reconciliation_status = "reconciled"
    elif statuses == {"settled"}:
        reconciliation_status = "settled"
    else:
        reconciliation_status = "pending"
    history = []
    for entry, emblem in rows:
        transaction = db.get(DigitalGiftTransaction, int(entry.gift_transaction_id))
        history.append(
            {
                "emblem_code": emblem.code,
                "quantity": int(entry.quantity),
                "context_id": transaction.context_id if transaction else None,
                "session_key": entry.session_key,
                "historical_value": f"{Decimal(str(entry.historical_value)).quantize(Decimal('0.01')):.2f}",
                "reconciled_value": f"{Decimal(str(entry.reconciled_value or 0)).quantize(Decimal('0.01')):.2f}" if entry.reconciled_value is not None else None,
                "reconciliation_status": entry.reconciliation_status,
                "created_at": entry.created_at.isoformat() if entry.created_at else None,
            }
        )
    return {
        "owner_user_id": int(owner_user_id),
        "status": account.status,
        "cash_redemption_enabled": False,
        "total_gifts": sum(totals.values()),
        "gifts": [{"emblem_code": code, "quantity": quantity} for code, quantity in sorted(totals.items())],
        "reconciliation_status": reconciliation_status,
        "reconciled_value": f"{sum((Decimal(str(entry.reconciled_value or 0)) for entry, _ in rows), Decimal('0.00')):.2f}",
        "historical_values_are_not_cash": True,
        "history": history,
    }


def reconcile_practice_gifts(db: Session, *, owner_user_id: int, session_key: Optional[str] = None) -> dict[str, Any]:
    if not practice_enabled():
        raise DigitalAppreciationError("practice_disabled", "Digital appreciation practice is not enabled.")
    account = db.query(CreatorGiftAccount).filter(CreatorGiftAccount.owner_user_id == int(owner_user_id)).first()
    if account is None:
        return {"updated": 0, "status": "empty", "cash_redemption_enabled": False}
    query = db.query(CreatorGiftLedgerEntry).filter(CreatorGiftLedgerEntry.gift_account_id == int(account.id)).filter(CreatorGiftLedgerEntry.reconciliation_status == "pending")
    if _clean(session_key):
        query = query.filter(CreatorGiftLedgerEntry.session_key == _clean(session_key))
    rows = query.all()
    for row in rows:
        row.reconciled_value = row.historical_value
        row.reconciliation_status = "reconciled"
        db.add(row)
    db.commit()
    return {
        "updated": len(rows),
        "status": "reconciled" if rows else "empty",
        "cash_redemption_enabled": False,
        "settlement_created": False,
    }


def record_free_reaction(
    db: Session,
    *,
    sender_user_id: int,
    recipient_user_id: int,
    reaction_code: str,
    context_type: str,
    context_id: Optional[str],
    session_key: Optional[str],
    idempotency_key: str,
) -> dict[str, Any]:
    from app.db.digital_appreciation_models import DigitalFreeReaction

    if int(sender_user_id) == int(recipient_user_id):
        raise DigitalAppreciationError("self_reaction_disabled", "You cannot react to your own content.")
    idem = _clean(idempotency_key)
    if len(idem) < 8:
        raise DigitalAppreciationError("idempotency_required", "A unique reaction request is required.")
    existing = db.query(DigitalFreeReaction).filter(DigitalFreeReaction.idempotency_key == idem).first()
    if existing:
        return {"reaction_reference": existing.reaction_reference, "status": existing.status, "credit_cost": "0.00"}
    row = DigitalFreeReaction(
        reaction_reference=f"REACTION-{secrets.token_urlsafe(12)}",
        idempotency_key=idem,
        sender_user_id=int(sender_user_id),
        recipient_user_id=int(recipient_user_id),
        reaction_code=_clean(reaction_code, "appreciation").lower(),
        context_type=_clean(context_type, "test_session").lower(),
        context_id=_clean(context_id) or None,
        session_key=_clean(session_key) or None,
        status="recorded",
        created_at=_now(),
    )
    db.add(row)
    db.commit()
    return {"reaction_reference": row.reaction_reference, "status": row.status, "credit_cost": "0.00"}
