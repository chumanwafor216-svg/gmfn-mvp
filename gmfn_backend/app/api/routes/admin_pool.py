# app/api/routes/admin_pool.py
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.clan_auth import get_current_clan_membership
from app.db.database import get_db
from app.schemas.pool import AdminPoolPendingOut, PoolEventOut
from app.services.pool_service import (
    approve_withdrawal,
    cancel_withdrawal,
    confirm_pool_event,
    list_pending_pool_events,
    record_withdrawal_paid,
)

router = APIRouter(prefix="/admin/pool", tags=["admin"])


class WithdrawalPaidIn(BaseModel):
    bank_event_id: int = Field(..., gt=0)
    external_transaction_id: str = Field(..., min_length=3, max_length=128)
    amount: str = Field(..., min_length=1, max_length=40)
    currency: str = Field(..., min_length=3, max_length=8)
    recipient_account_number: str = Field(..., min_length=4, max_length=64)
    recipient_sort_code: str | None = Field(default=None, max_length=32)
    recipient_routing_number: str | None = Field(default=None, max_length=64)
    recipient_iban: str | None = Field(default=None, max_length=64)
    recipient_swift_bic: str | None = Field(default=None, max_length=32)
    evidence_source: str = Field(..., min_length=3, max_length=32)
    provider_event_id: str | None = Field(default=None, max_length=160)


class WithdrawalCancelIn(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)


@router.get("/pending", response_model=AdminPoolPendingOut)
def admin_pool_pending(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx
    if (getattr(current_user, "role", "") or "").lower() != "admin" and (getattr(membership, "role", "") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Admin only")

    items = list_pending_pool_events(db, clan_id=int(clan.id), limit=int(limit))
    return {"items": [PoolEventOut.model_validate(x) for x in items], "total": len(items)}


@router.post("/events/{event_id}/confirm", response_model=PoolEventOut)
def admin_confirm_pool_event(
    event_id: int,
    note: str | None = None,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx
    if (getattr(current_user, "role", "") or "").lower() != "admin" and (getattr(membership, "role", "") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Admin only")

    try:
        e = confirm_pool_event(
            db,
            event_id=int(event_id),
            clan_id=int(clan.id),
            confirmed_by_user_id=int(current_user.id),
            note=note,
        )
        db.commit()
        db.refresh(e)
        return PoolEventOut.model_validate(e)
    except ValueError as le:
        raise HTTPException(status_code=409, detail=str(le))


@router.post("/events/{event_id}/approve", response_model=PoolEventOut)
def admin_approve_withdrawal(
    event_id: int,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx
    if (getattr(current_user, "role", "") or "").lower() != "admin" and (getattr(membership, "role", "") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    try:
        row = approve_withdrawal(
            db,
            clan_id=int(clan.id),
            event_id=int(event_id),
            approved_by_user_id=int(current_user.id),
        )
        db.commit()
        db.refresh(row)
        return PoolEventOut.model_validate(row)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.post("/events/{event_id}/paid", response_model=PoolEventOut)
def admin_record_withdrawal_paid(
    event_id: int,
    payload: WithdrawalPaidIn,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx
    if (getattr(current_user, "role", "") or "").lower() != "admin" and (getattr(membership, "role", "") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    try:
        row = record_withdrawal_paid(
            db,
            clan_id=int(clan.id),
            event_id=int(event_id),
            recorded_by_user_id=int(current_user.id),
            bank_event_id=int(payload.bank_event_id),
            external_transaction_id=payload.external_transaction_id,
            amount=payload.amount,
            currency=payload.currency,
            recipient_account_number=payload.recipient_account_number,
            evidence_source=payload.evidence_source,
            provider_event_id=payload.provider_event_id,
            recipient_sort_code=payload.recipient_sort_code,
            recipient_routing_number=payload.recipient_routing_number,
            recipient_iban=payload.recipient_iban,
            recipient_swift_bic=payload.recipient_swift_bic,
        )
        db.commit()
        db.refresh(row)
        return PoolEventOut.model_validate(row)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.post("/events/{event_id}/cancel", response_model=PoolEventOut)
def admin_cancel_withdrawal(
    event_id: int,
    payload: WithdrawalCancelIn,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx
    if (getattr(current_user, "role", "") or "").lower() != "admin" and (getattr(membership, "role", "") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    try:
        row = cancel_withdrawal(
            db,
            clan_id=int(clan.id),
            event_id=int(event_id),
            cancelled_by_user_id=int(current_user.id),
            reason=payload.reason,
        )
        db.commit()
        db.refresh(row)
        return PoolEventOut.model_validate(row)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
