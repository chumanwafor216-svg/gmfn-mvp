from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import User
from app.services.digital_appreciation_service import (
    DigitalAppreciationError,
    gift_account_out,
    list_emblems,
    practice_enabled,
    record_free_reaction,
    reconcile_practice_gifts,
    send_premium_gift,
    practice_credit_balance,
)
from app.services.vault_access_service import resolve_vault_access_view


router = APIRouter(prefix="/digital-appreciation", tags=["digital-appreciation"])


class GiftIn(BaseModel):
    vault_access_token: str = Field(..., min_length=8, max_length=256)
    emblem_code: str = Field(..., min_length=2, max_length=48)
    quantity: int = Field(default=1, ge=1, le=20)
    context_type: str = Field(..., min_length=2, max_length=48)
    context_id: Optional[str] = Field(default=None, max_length=128)
    session_key: Optional[str] = Field(default=None, max_length=128)
    idempotency_key: str = Field(..., min_length=8, max_length=160)


class ReactionIn(BaseModel):
    vault_access_token: str = Field(..., min_length=8, max_length=256)
    reaction_code: str = Field(default="appreciation", min_length=2, max_length=48)
    context_type: str = Field(default="test_session", min_length=2, max_length=48)
    context_id: Optional[str] = Field(default=None, max_length=128)
    session_key: Optional[str] = Field(default=None, max_length=128)
    idempotency_key: str = Field(..., min_length=8, max_length=160)


def _raise(exc: DigitalAppreciationError) -> None:
    status_code = 403 if exc.code == "practice_disabled" else 400
    raise HTTPException(status_code=status_code, detail={"code": exc.code, "message": str(exc)})


def _resolve_vault_recipient(db: Session, *, token: str) -> tuple[int, str, str, str]:
    view = resolve_vault_access_view(db, token=token, increment_view=False)
    if not view.get("ok") or view.get("status") != "active":
        raise DigitalAppreciationError("vault_access_unavailable", "This private Vault content is not available for appreciation.")
    shop = view.get("shop") or {}
    owner_user_id = shop.get("owner_user_id")
    product_id = view.get("product_id")
    block_id = view.get("block_id")
    if not owner_user_id or not product_id:
        raise DigitalAppreciationError("vault_owner_unavailable", "The Vault owner could not be verified.")
    return int(owner_user_id), str(product_id), f"vault:{block_id or 'block'}:{product_id}", str(shop.get("name") or "Vault creator")


@router.get("/catalogue")
def get_digital_appreciation_catalogue(db: Session = Depends(get_db)) -> dict[str, Any]:
    return {"ok": True, "practice_enabled": practice_enabled(), "emblems": list_emblems(db), "cash_redemption_enabled": False}


@router.get("/practice-balance")
def get_practice_credit_balance(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    return {"ok": True, "balance": practice_credit_balance(db, owner_user_id=int(current_user.id)), "practice_only": True}


@router.post("/gifts", status_code=status.HTTP_201_CREATED)
def send_digital_appreciation_gift(
    payload: GiftIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        if payload.context_type.strip().lower() != "vault":
            raise DigitalAppreciationError("invalid_context", "Appreciation is currently enabled only for Vault content.")
        recipient_user_id, context_id, session_key, creator_name = _resolve_vault_recipient(
            db, token=payload.vault_access_token
        )
        gift = send_premium_gift(
            db,
            sender_user_id=int(current_user.id),
            recipient_user_id=recipient_user_id,
            emblem_code=payload.emblem_code,
            quantity=payload.quantity,
            context_type=payload.context_type,
            context_id=context_id,
            session_key=session_key,
            idempotency_key=payload.idempotency_key,
        )
    except DigitalAppreciationError as exc:
        _raise(exc)
    return {"ok": True, "gift": {**gift, "creator_name": creator_name}}


@router.post("/reactions", status_code=status.HTTP_201_CREATED)
def record_digital_appreciation_reaction(
    payload: ReactionIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        if payload.context_type.strip().lower() != "vault":
            raise DigitalAppreciationError("invalid_context", "Appreciation is currently enabled only for Vault content.")
        recipient_user_id, context_id, session_key, creator_name = _resolve_vault_recipient(
            db, token=payload.vault_access_token
        )
        reaction = record_free_reaction(
            db,
            sender_user_id=int(current_user.id),
            recipient_user_id=recipient_user_id,
            reaction_code=payload.reaction_code,
            context_type=payload.context_type,
            context_id=context_id,
            session_key=session_key,
            idempotency_key=payload.idempotency_key,
        )
    except DigitalAppreciationError as exc:
        _raise(exc)
    return {"ok": True, "reaction": {**reaction, "creator_name": creator_name}}


@router.get("/gift-account")
def get_my_creator_gift_account(
    session_key: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    return {"ok": True, "account": gift_account_out(db, owner_user_id=int(current_user.id), session_key=session_key)}


@router.post("/gift-account/reconcile")
def reconcile_my_creator_gift_account(
    session_key: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        result = reconcile_practice_gifts(
            db,
            owner_user_id=int(current_user.id),
            session_key=session_key,
        )
    except DigitalAppreciationError as exc:
        _raise(exc)
    return {"ok": True, "reconciliation": result}

