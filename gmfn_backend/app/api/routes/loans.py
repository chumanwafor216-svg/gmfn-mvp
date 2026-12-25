# app/api/routes/loans.py
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import String, cast, inspect, text
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.clan_auth import get_current_clan_membership
from app.db.database import get_db
from app.db.models import ClanMembership, Loan, LoanGuarantor, TrustEvent, User
from app.schemas.guarantor_suggestions import GuarantorSuggestionsResponse
from app.schemas.loans import (
    LoanCreate,
    LoanGuarantorCreate,
    LoanGuarantorOut,
    LoanGuarantorUpdate,
    LoanGuarantorsListResponse,
    LoanOut,
    LoanSummaryOut,
    LoansListResponse,
    LoanUpdate,
)
from app.schemas.repayments import RepaymentCreate, RepaymentOut, RepaymentsListResponse
from app.services.guarantor_suggestions_service import suggest_guarantors_for_loan
from app.services.guarantor_expiry_service import expire_stale_support_loans
from app.services.loan_overdue_service import run_overdue_default_scan
from app.services.loan_disbursement_service import loan_disbursement_state
from app.services.loan_tier_rules import compute_loan_snapshot
from app.services.loan_repayment_schedule_service import ensure_approved_loan_repayment_schedule
from app.services.loans_service import (
    add_loan_guarantor,
    cancel_loan,
    count_approved_guarantors,
    list_loan_guarantors,
    update_loan_guarantor_status,
)
from app.services.pool_service import compute_pool_balances
from app.services.community_pay_in_account_service import get_verified_community_pay_in_settlement
from app.services.repayments_service import list_repayments
from app.services.fees import calc_loan_financials
from app.services.trust_events_services import log_trust_event
from app.services.trust_score_service import loan_policy_for_band, trust_enforcement_enabled

router = APIRouter(prefix="/loans", tags=["loans"])

_LOAN_MODEL_COLUMNS = {
    "id",
    "borrower_user_id",
    "clan_id",
    "amount",
    "currency",
    "personal_pool_at_request",
    "pool_used",
    "guarantee_gap",
    "guarantors_required",
    "status",
    "decision_by_user_id",
    "decision_at",
    "service_fee",
    "net_disbursed_amount",
    "guarantor_pool",
    "platform_revenue",
    "paid_total",
    "remaining_amount",
    "repaid_at",
    "due_at",
    "created_at",
}

_LOAN_LIST_COLUMNS = [
    "id",
    "borrower_user_id",
    "clan_id",
    "amount",
    "currency",
    "status",
    "decision_by_user_id",
    "decision_at",
    "service_fee",
    "net_disbursed_amount",
    "guarantor_pool",
    "platform_revenue",
    "paid_total",
    "remaining_amount",
    "repaid_at",
    "due_at",
    "personal_pool_at_request",
    "pool_used",
    "guarantee_gap",
    "guarantors_required",
    "created_at",
]

_LOAN_DEFAULTS: dict[str, Any] = {
    "currency": "NGN",
    "status": "pending",
    "decision_by_user_id": None,
    "decision_at": None,
    "service_fee": Decimal("0"),
    "net_disbursed_amount": Decimal("0"),
    "guarantor_pool": Decimal("0"),
    "platform_revenue": Decimal("0"),
    "paid_total": Decimal("0"),
    "remaining_amount": Decimal("0"),
    "repaid_at": None,
    "due_at": None,
    "personal_pool_at_request": Decimal("0"),
    "pool_used": Decimal("0"),
    "guarantee_gap": Decimal("0"),
    "guarantors_required": 0,
    "created_at": None,
}


def _uid(user: User) -> int:
    return int(user.id)


def _loan_table_columns(db: Session) -> set[str]:
    try:
        inspector = inspect(db.get_bind())
        return {column["name"] for column in inspector.get_columns("loans")}
    except Exception:
        return set()


def _require_clan_admin(membership: ClanMembership) -> None:
    if (membership.role or "").lower() != "admin":
        raise HTTPException(
            status_code=403,
            detail="Community admin privileges required",
        )


def _require_same_clan(loan: Loan, clan_id: int) -> None:
    if int(loan.clan_id) != int(clan_id):
        raise HTTPException(
            status_code=403,
            detail="Not allowed (wrong community context)",
        )


def _safe_event_meta(event: TrustEvent | None) -> dict[str, Any]:
    if not event:
        return {}

    meta = getattr(event, "meta", None)
    if isinstance(meta, dict):
        return meta

    raw = getattr(event, "meta_json", None)
    if raw:
        try:
            loaded = json.loads(raw)
            return loaded if isinstance(loaded, dict) else {}
        except Exception:
            return {}

    return {}


def _loan_purpose_from_events(db: Session, loan_id: int) -> str | None:
    event = (
        db.query(TrustEvent)
        .filter(TrustEvent.loan_id == int(loan_id))
        .filter(TrustEvent.event_type == "loan.created")
        .order_by(TrustEvent.id.asc())
        .first()
    )
    purpose = str(_safe_event_meta(event).get("purpose") or "").strip()
    return purpose or None


def _loan_out(db: Session, loan: Loan, *, purpose: str | None = None) -> dict[str, Any]:
    payload = LoanOut.model_validate(loan).model_dump()
    payload["purpose"] = (purpose or _loan_purpose_from_events(db, int(loan.id)) or None)
    return payload


def _loan_row_out(db: Session, row: Any, *, purpose: str | None = None) -> dict[str, Any]:
    payload = dict(_LOAN_DEFAULTS)
    payload.update(dict(row))
    payload["id"] = int(payload["id"])
    payload["borrower_user_id"] = int(payload["borrower_user_id"])
    payload["clan_id"] = int(payload["clan_id"])
    payload["amount"] = Decimal(str(payload["amount"]))
    payload["currency"] = str(payload.get("currency") or "NGN")
    payload["status"] = str(payload.get("status") or "pending")
    payload["guarantors_required"] = int(payload.get("guarantors_required") or 0)
    payload["purpose"] = (
        purpose or _loan_purpose_from_events(db, int(payload["id"])) or None
    )
    return payload


def _list_my_loans_with_available_columns(
    db: Session,
    *,
    clan_id: int,
    user_id: int,
    limit: int,
    columns: set[str],
) -> list[dict[str, Any]]:
    selected = [column for column in _LOAN_LIST_COLUMNS if column in columns]
    minimum = {"id", "borrower_user_id", "clan_id", "amount"}
    if not minimum.issubset(set(selected)):
        return []

    sql = text(
        f"""
        SELECT {", ".join(selected)}
        FROM loans
        WHERE clan_id = :clan_id
          AND CAST(borrower_user_id AS TEXT) = :user_id
        ORDER BY id DESC
        LIMIT :limit
        """
    )
    rows = (
        db.execute(
            sql,
            {
                "clan_id": int(clan_id),
                "user_id": str(int(user_id)),
                "limit": int(limit),
            },
        )
        .mappings()
        .all()
    )
    return [_loan_row_out(db, row) for row in rows]


@router.get("", response_model=LoansListResponse)
def list_my_loans(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, current_user = clan_ctx

    loan_columns = _loan_table_columns(db)
    if loan_columns and not _LOAN_MODEL_COLUMNS.issubset(loan_columns):
        items = _list_my_loans_with_available_columns(
            db,
            clan_id=int(clan.id),
            user_id=_uid(current_user),
            limit=int(limit),
            columns=loan_columns,
        )
        return {"items": items, "total": len(items)}

    items = (
        db.query(Loan)
        .filter(Loan.clan_id == int(clan.id))
        .filter(cast(Loan.borrower_user_id, String) == str(_uid(current_user)))
        .order_by(Loan.id.desc())
        .limit(int(limit))
        .all()
    )

    return {"items": [_loan_out(db, loan) for loan in items], "total": len(items)}


@router.post("", response_model=LoanOut, status_code=201)
def create_loan(
    payload: LoanCreate,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx

    requested = Decimal(str(payload.amount))
    if requested <= 0:
        raise HTTPException(
            status_code=400,
            detail="amount must be > 0",
        )

    ccy = (getattr(payload, "currency", None) or "NGN").strip().upper() or "NGN"
    pool_balances = compute_pool_balances(
        db,
        clan_id=int(clan.id),
        user_id=_uid(current_user),
        currency=ccy,
    )
    personal_pool = Decimal(str(pool_balances.get("effective_available") or "0"))

    snap = compute_loan_snapshot(
        loan_amount=requested,
        personal_pool_at_request=personal_pool,
        max_guarantors=12,
        starter_guarantors_when_pool_zero=4,
    )

    pool_used = snap.pool_used
    guarantee_gap = snap.guarantee_gap
    guarantors_required = int(snap.guarantors_required)
    within_pool = guarantee_gap == Decimal("0")

    new_status = "approved" if within_pool else "pending"
    decision_by_user_id = _uid(current_user) if within_pool else None
    decision_at = datetime.now(timezone.utc) if within_pool else None
    duration_days = int(getattr(payload, "duration_days", None) or 0)
    due_at = (
        datetime.now(timezone.utc) + timedelta(days=duration_days)
        if duration_days > 0
        else None
    )
    repayment_cadence = (getattr(payload, "repayment_cadence", None) or "").strip().lower()
    purpose = (getattr(payload, "purpose", None) or "").strip()
    if not purpose:
        raise HTTPException(
            status_code=400,
            detail="Purpose is required for a support request.",
        )
    purpose_note = f"Purpose={purpose}. " if purpose else ""

    db.query(User).filter(User.id == _uid(current_user)).with_for_update().first()
    existing_active_loan = (
        db.query(Loan.id)
        .filter(
            Loan.clan_id == int(clan.id),
            Loan.borrower_user_id == _uid(current_user),
            Loan.status.in_(["pending", "incomplete", "approved", "disbursed", "active"]),
        )
        .order_by(Loan.id.desc())
        .first()
    )
    if existing_active_loan:
        raise HTTPException(
            status_code=409,
            detail=(
                "An active support request already exists for this member and community; "
                "complete or cancel it before creating another request."
            ),
        )

    if trust_enforcement_enabled():
        band = getattr(current_user, "trust_band", None) or "C"
        policy = loan_policy_for_band(band)

        max_amount = Decimal(str(policy["max_amount"]))
        if requested > max_amount:
            raise HTTPException(
                status_code=400,
                detail=f"Trust band {band}: max loan amount is {policy['max_amount']}.",
            )

        if not within_pool:
            policy_min = int(policy.get("min_guarantors") or 0)
            guarantors_required = max(int(guarantors_required), policy_min)
            guarantors_required = min(12, int(guarantors_required))

    service_fee, net_disbursed, guarantor_pool, platform_revenue = calc_loan_financials(
        db,
        loan_id=0,
        amount=requested,
        guarantors_required=int(guarantors_required),
    )

    if within_pool:
        try:
            get_verified_community_pay_in_settlement(
                db,
                clan_id=int(clan.id),
                currency=ccy,
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=409,
                detail={"code": "loan_repayment_settlement_unavailable", "message": str(exc)},
            ) from exc

    loan = Loan(
        clan_id=clan.id,
        borrower_user_id=_uid(current_user),
        amount=requested,
        currency=ccy,
        status=new_status,
        service_fee=service_fee,
        net_disbursed_amount=net_disbursed,
        guarantor_pool=guarantor_pool,
        platform_revenue=platform_revenue,
        remaining_amount=requested,
        due_at=due_at,
        guarantors_required=int(guarantors_required),
        personal_pool_at_request=personal_pool,
        pool_used=pool_used,
        guarantee_gap=guarantee_gap,
        decision_by_user_id=decision_by_user_id,
        decision_at=decision_at,
    )
    db.add(loan)

    db.commit()
    db.refresh(loan)

    log_trust_event(
        db,
        event_type="loan.created",
        clan_id=int(clan.id),
        loan_id=int(loan.id),
        guarantor_id=None,
        actor_user_id=_uid(current_user),
        subject_user_id=_uid(current_user),
        meta={
            "reason": "loan_created",
            "note": (
                f"Loan request created for {loan.currency} {str(requested)}. "
                f"{purpose_note}"
                f"Personal pool at request={str(personal_pool)}. "
                f"Pool used={str(pool_used)}. "
                f"Guarantee gap={str(guarantee_gap)}. "
                f"Supporters required={int(guarantors_required)}. "
                f"Status='{loan.status}'. "
                f"{'Covered fully by personal pool.' if within_pool else 'Supporters required to cover gap beyond personal pool.'}"
            ),
            "amount": str(requested),
            "currency": loan.currency,
            "status": loan.status,
            "purpose": purpose or None,
            "duration_days": int(duration_days),
            "repayment_cadence": repayment_cadence or None,
            "due_at": due_at.isoformat() if due_at else None,
            "service_fee": str(service_fee),
            "net_disbursed_amount": str(net_disbursed),
            "guarantor_pool": str(guarantor_pool),
            "platform_revenue": str(platform_revenue),
            "guarantors_required": int(guarantors_required),
            "within_personal_pool": bool(within_pool),
            "personal_pool_at_request": str(personal_pool),
            "pool_used": str(pool_used),
            "guarantee_gap": str(guarantee_gap),
        },
    )

    if duration_days > 0:
        local_commitment_id = f"loan-{int(loan.id)}-repayment"
        log_trust_event(
            db,
            event_type="commitment.created",
            clan_id=int(clan.id),
            loan_id=int(loan.id),
            guarantor_id=None,
            actor_user_id=_uid(current_user),
            subject_user_id=_uid(current_user),
            meta={
                "reason": "loan_repayment_commitment_created",
                "source": "loan_support_request",
                "local_commitment_id": local_commitment_id,
                "local_event_id": f"{local_commitment_id}-created",
                "title": (
                    f"Repay support request #{int(loan.id)}"
                    + (f": {purpose[:80]}" if purpose else "")
                ),
                "category": "repayment",
                "purpose": purpose or None,
                "target_value": str(requested),
                "current_value": "0",
                "progress_value": "0",
                "unit": loan.currency,
                "due_date": due_at.isoformat() if due_at else None,
                "cadence": repayment_cadence or None,
                "duration_days": int(duration_days),
                "service_fee": str(service_fee),
                "net_disbursed_amount": str(net_disbursed),
                "guarantors_required": int(guarantors_required),
                "reader_note": (
                    "This commitment was created from a loan/support request. "
                    "It records the repayment promise, but payment completion "
                    "still depends on repayment evidence."
                ),
            },
        )

    if within_pool:
        log_trust_event(
            db,
            event_type="loan.auto_approved_by_pool",
            clan_id=int(clan.id),
            loan_id=int(loan.id),
            guarantor_id=None,
            actor_user_id=_uid(current_user),
            subject_user_id=_uid(current_user),
            meta={
                "reason": "loan_auto_approved_by_personal_pool",
                "note": (
                    f"Loan auto-approved because requested amount ({loan.currency} {str(requested)}) "
                    f"is within personal pool balance."
                ),
                "amount": str(requested),
                "currency": loan.currency,
                "purpose": purpose or None,
                "personal_pool_before": str(personal_pool),
                "personal_pool_after": str(
                    Decimal(str(personal_pool)) - Decimal(str(requested))
                ),
            },
        )
        ensure_approved_loan_repayment_schedule(
            db,
            loan=loan,
            actor_user_id=_uid(current_user),
            commit=True,
            refresh=False,
        )
        db.refresh(loan)

    return _loan_out(db, loan, purpose=purpose)


@router.post("/support-expiry/run")
def run_support_expiry_sweep(
    response_hours: int = Query(24, ge=1, le=720),
    cancel_grace_hours: int = Query(1, ge=0, le=168),
    limit: int = Query(500, ge=1, le=2000),
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, _current_user = clan_ctx
    _require_clan_admin(membership)

    return expire_stale_support_loans(
        db,
        clan_id=int(clan.id),
        response_hours=int(response_hours),
        cancel_grace_hours=int(cancel_grace_hours),
        max_batch=int(limit),
    )


@router.get("/{loan_id}", response_model=LoanOut)
def get_loan(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")

    m = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == _uid(current_user),
            ClanMembership.clan_id == loan.clan_id,
        )
        .first()
    )
    if not m:
        raise HTTPException(status_code=403, detail="Not allowed")

    is_owner = int(loan.borrower_user_id) == _uid(current_user)
    is_clan_admin = (m.role or "").lower() == "admin"

    if not (is_owner or is_clan_admin):
        raise HTTPException(status_code=403, detail="Not allowed")

    if (loan.status or "").lower() in {"pending", "incomplete"}:
        expire_stale_support_loans(db, clan_id=int(loan.clan_id), max_batch=50)
        loan = db.get(Loan, loan_id)
        if not loan:
            raise HTTPException(status_code=404, detail="Loan not found")

    return _loan_out(db, loan)


@router.patch("/{loan_id}", response_model=LoanOut)
def update_loan_status(
    loan_id: int,
    payload: LoanUpdate,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    """
    Manual loan status mutation is disabled.

    GMFN frozen protocol:
    - admins cannot approve loans alone
    - admins cannot reject loans alone
    - loan outcomes must remain deterministic
    """
    clan, membership, current_user = clan_ctx
    _require_clan_admin(membership)

    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")

    _require_same_clan(loan, clan.id)

    requested_status = (getattr(payload, "status", None) or "").strip().lower()

    if requested_status in {"approved", "rejected", "defaulted", "repaid", "pending", "incomplete", "cancelled"}:
        raise HTTPException(
            status_code=403,
            detail="Manual loan status changes are disabled. Loan outcomes are determined by protocol logic only.",
        )

    raise HTTPException(
        status_code=400,
        detail="Unsupported loan status update.",
    )


@router.post("/{loan_id}/guarantors", response_model=LoanGuarantorOut, status_code=201)
def create_loan_guarantor(
    loan_id: int,
    payload: LoanGuarantorCreate,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx

    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    _require_same_clan(loan, clan.id)

    is_owner = int(loan.borrower_user_id) == _uid(current_user)
    is_admin = (membership.role or "").lower() == "admin"
    if not (is_owner or is_admin):
        raise HTTPException(
            status_code=403,
            detail="Only the requester or community admin can add supporters",
        )

    guarantor = add_loan_guarantor(
        db,
        loan_id=loan_id,
        clan_id=clan.id,
        guarantor_user_id=payload.guarantor_user_id,
        pledge_amount=payload.pledge_amount,
    )

    log_trust_event(
        db,
        event_type="guarantor.requested",
        clan_id=int(clan.id),
        loan_id=int(loan.id),
        guarantor_id=int(guarantor.id),
        actor_user_id=_uid(current_user),
        subject_user_id=int(payload.guarantor_user_id),
        meta={
            "reason": "guarantor_request_sent",
            "note": (
                f"Support request sent for loan #{loan.id}. "
                f"Requested pledge amount: {loan.currency} {str(payload.pledge_amount)}."
            ),
            "pledge_amount": str(payload.pledge_amount),
            "currency": loan.currency,
            "borrower_user_id": int(loan.borrower_user_id),
            "guarantor_user_id": int(payload.guarantor_user_id),
        },
    )

    return guarantor


@router.post("/{loan_id}/cancel")
def cancel_loan_route(
    loan_id: int,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, current_user = clan_ctx

    loan = cancel_loan(
        db,
        loan_id=int(loan_id),
        clan_id=int(clan.id),
        actor_user_id=_uid(current_user),
    )

    return {"ok": True, "loan_id": int(loan.id), "status": loan.status}


@router.post("/overdue/run")
def run_overdue_detector(
    dry_run: bool = Query(True),
    grace_days: int = Query(3, ge=0, le=60),
    limit: int = Query(200, ge=1, le=2000),
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx
    _require_clan_admin(membership)

    return run_overdue_default_scan(
        db,
        actor_user_id=_uid(current_user),
        clan_id=int(clan.id),
        grace_days=int(grace_days),
        limit=int(limit),
        dry_run=bool(dry_run),
    )


@router.get("/{loan_id}/guarantors", response_model=LoanGuarantorsListResponse)
def get_loan_guarantors(
    loan_id: int,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, _current_user = clan_ctx

    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    _require_same_clan(loan, clan.id)

    if (loan.status or "").lower() in {"pending", "incomplete"}:
        expire_stale_support_loans(db, clan_id=int(clan.id), max_batch=50)
        loan = db.get(Loan, loan_id)
        if not loan:
            raise HTTPException(status_code=404, detail="Loan not found")

    items = list_loan_guarantors(db, loan_id=loan_id, clan_id=clan.id)
    return {"items": items, "total": len(items)}


@router.get(
    "/{loan_id}/guarantors/suggestions",
    response_model=GuarantorSuggestionsResponse,
)
def get_guarantor_suggestions(
    loan_id: int,
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, _current_user = clan_ctx

    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    _require_same_clan(loan, clan.id)

    data = suggest_guarantors_for_loan(
        db,
        loan_id=int(loan_id),
        clan_id=int(clan.id),
        borrower_user_id=int(loan.borrower_user_id),
        limit=int(limit),
    )
    return data


@router.patch("/{loan_id}/guarantors/{guarantor_id}", response_model=LoanGuarantorOut)
def decide_loan_guarantor(
    loan_id: int,
    guarantor_id: int,
    payload: LoanGuarantorUpdate,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx

    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    _require_same_clan(loan, clan.id)

    g = db.get(LoanGuarantor, guarantor_id)
    if not g or int(g.loan_id) != int(loan_id):
        raise HTTPException(status_code=404, detail="Supporter record not found")

    is_guarantor = int(g.guarantor_user_id) == _uid(current_user)
    is_admin = (membership.role or "").lower() == "admin"

    if (not is_guarantor) and (not is_admin):
        raise HTTPException(
            status_code=403,
            detail="Only the supporter or a community admin can decide",
        )

    if payload.status.strip().lower() == "approved" and not is_guarantor:
        raise HTTPException(
            status_code=403,
            detail="Only the nominated guarantor can accept and lock their own commitment",
        )

    if int(loan.borrower_user_id) == _uid(current_user) and not is_guarantor:
        raise HTTPException(
            status_code=403,
            detail="Borrower cannot decide guarantees",
        )

    result = update_loan_guarantor_status(
        db,
        guarantor_id=guarantor_id,
        clan_id=int(clan.id),
        status=payload.status,
        decided_by_user_id=_uid(current_user),
        reason=getattr(payload, "reason", None),
        note=getattr(payload, "note", None),
    )

    return result


@router.post("/{loan_id}/repayments", response_model=RepaymentOut, status_code=201)
def repay_loan(
    loan_id: int,
    payload: RepaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    raise HTTPException(
        status_code=409,
        detail=(
            "Repayments are applied only after trusted bank/provider reconciliation. "
            "Create a repayment instruction instead."
        ),
    )


@router.get("/{loan_id}/repayments", response_model=RepaymentsListResponse)
def get_repayments(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")

    m = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == _uid(current_user),
            ClanMembership.clan_id == loan.clan_id,
        )
        .first()
    )
    if not m:
        raise HTTPException(status_code=403, detail="Not allowed")

    items = list_repayments(db, loan_id=loan_id) or []
    return {"items": items, "total": len(items)}


@router.get("/{loan_id}/summary", response_model=LoanSummaryOut)
def get_loan_summary(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")

    m = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == _uid(current_user),
            ClanMembership.clan_id == loan.clan_id,
        )
        .first()
    )
    if not m:
        raise HTTPException(status_code=403, detail="Not allowed")

    is_clan_admin = (m.role or "").lower() == "admin"
    is_owner = int(loan.borrower_user_id) == _uid(current_user)

    if not (is_owner or is_clan_admin):
        raise HTTPException(status_code=403, detail="Not allowed")

    if (loan.status or "").lower() in {"pending", "incomplete"}:
        expire_stale_support_loans(db, clan_id=int(loan.clan_id), max_batch=50)
        loan = db.get(Loan, loan_id)
        if not loan:
            raise HTTPException(status_code=404, detail="Loan not found")

    approved_guarantors = (
        db.query(LoanGuarantor)
        .filter(LoanGuarantor.loan_id == loan.id, LoanGuarantor.status == "approved")
        .count()
    )
    guarantors_total = (
        db.query(LoanGuarantor).filter(LoanGuarantor.loan_id == loan.id).count()
    )

    def s(x) -> str:
        return str(x if x is not None else 0)

    disbursement = loan_disbursement_state(db, loan=loan)
    return {
        "id": int(loan.id),
        "clan_id": int(loan.clan_id),
        "borrower_user_id": int(loan.borrower_user_id),
        "status": loan.status,
        "amount": s(getattr(loan, "amount", 0) or 0),
        "currency": loan.currency,
        "purpose": _loan_purpose_from_events(db, int(loan.id)),
        "service_fee": s(getattr(loan, "service_fee", 0) or 0),
        "net_disbursed_amount": s(getattr(loan, "net_disbursed_amount", 0) or 0),
        "approved_net_amount": s(disbursement["approved_net_amount"]),
        "disbursed_amount": s(disbursement["disbursed_amount"]),
        "disbursement_status": disbursement["disbursement_status"],
        "disbursement_message": disbursement["disbursement_message"],
        "repayment_clock_started": bool(disbursement["repayment_clock_started"]),
        "guarantor_pool": s(getattr(loan, "guarantor_pool", 0) or 0),
        "platform_revenue": s(getattr(loan, "platform_revenue", 0) or 0),
        "paid_total": s(getattr(loan, "paid_total", 0) or 0),
        "remaining_amount": s(getattr(loan, "remaining_amount", 0) or 0),
        "repaid_at": getattr(loan, "repaid_at", None),
        "due_at": getattr(loan, "due_at", None) if disbursement["repayment_clock_started"] else None,
        "guarantors_required": int(getattr(loan, "guarantors_required", 0) or 0),
        "guarantors_total": int(guarantors_total),
        "approved_guarantors": int(approved_guarantors),
        "personal_pool_at_request": s(
            getattr(loan, "personal_pool_at_request", 0) or 0
        ),
        "pool_used": s(getattr(loan, "pool_used", 0) or 0),
        "guarantee_gap": s(getattr(loan, "guarantee_gap", 0) or 0),
        "created_at": getattr(loan, "created_at", None),
        "decision_at": getattr(loan, "decision_at", None),
    }


@router.get("/{loan_id}/trustslip_preview")
def trustslip_preview(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from sqlalchemy import func

    from app.db.models import Clan, Repayment, TrustEvent

    loan = db.get(Loan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")

    m = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.user_id == _uid(current_user),
            ClanMembership.clan_id == loan.clan_id,
        )
        .first()
    )
    if not m:
        raise HTTPException(status_code=403, detail="Not allowed")

    is_clan_admin = (m.role or "").lower() == "admin"
    is_owner = int(loan.borrower_user_id) == _uid(current_user)
    if not (is_owner or is_clan_admin):
        raise HTTPException(status_code=403, detail="Not allowed")

    clan = db.get(Clan, int(loan.clan_id))

    ev = (
        db.query(TrustEvent)
        .filter(TrustEvent.loan_id == loan.id, TrustEvent.event_type == "loan.created")
        .order_by(TrustEvent.id.asc())
        .first()
    )

    pool_used = None
    guarantee_gap = None
    personal_pool_at_request = None

    if ev:
        try:
            meta = ev.meta or {}
            pool_used = meta.get("pool_used")
            guarantee_gap = meta.get("guarantee_gap")
            personal_pool_at_request = meta.get("personal_pool_at_request")
        except Exception:
            try:
                if getattr(ev, "meta_json", None):
                    meta = json.loads(ev.meta_json)
                    pool_used = meta.get("pool_used")
                    guarantee_gap = meta.get("guarantee_gap")
                    personal_pool_at_request = meta.get("personal_pool_at_request")
            except Exception:
                pass

    approved_guarantors = (
        db.query(LoanGuarantor)
        .filter(LoanGuarantor.loan_id == loan.id, LoanGuarantor.status == "approved")
        .count()
    )

    pledged_coverage_raw = (
        db.query(func.coalesce(func.sum(LoanGuarantor.locked_amount), 0))
        .filter(LoanGuarantor.loan_id == loan.id, LoanGuarantor.status == "approved")
        .scalar()
        or 0
    )

    last_repayment = (
        db.query(Repayment)
        .filter(Repayment.loan_id == loan.id)
        .order_by(Repayment.id.desc())
        .first()
    )

    return {
        "title": "GSN TrustSlip Preview (MVP)",
        "borrower_user_id": int(loan.borrower_user_id),
        "clan_id": int(loan.clan_id),
        "clan_name": getattr(clan, "name", None) if clan else None,
        "currency": loan.currency,
        "authorized_trust_limit": str(getattr(loan, "amount", 0) or 0),
        "personal_pool_at_request": personal_pool_at_request,
        "pool_used": pool_used,
        "guarantee_gap": guarantee_gap,
        "guarantors_required": int(getattr(loan, "guarantors_required", 0) or 0),
        "approved_guarantors": int(approved_guarantors),
        "pledged_coverage": str(Decimal(str(pledged_coverage_raw))),
        "loan_status": loan.status,
        "last_repayment_amount": str(getattr(last_repayment, "amount", 0) or 0)
        if last_repayment
        else None,
        "last_repayment_at": getattr(last_repayment, "created_at", None)
        if last_repayment
        else None,
        "breach_consequence": (
            "If trust is breached, supporters are notified and future trust access may be reduced. "
            "This is not a bank guarantee."
        ),
    }
