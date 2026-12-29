from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import User
from app.schemas.merchant_checkout import (
    MerchantCheckoutCreateIn,
    MerchantPaymentAttemptOut,
    MerchantStripeAccountOut,
    MerchantStripeOnboardingIn,
)
from app.services.merchant_checkout_service import (
    MerchantCheckoutError,
    StripeMerchantCheckoutAdapter,
    begin_merchant_stripe_onboarding,
    create_checkout,
    merchant_stripe_readiness,
    payment_attempt_status,
    process_stripe_event,
    sync_merchant_stripe_readiness,
)
from app.services.payment_operations_policy import PaymentOperationsSuspended
from app.services.stripe_member_credit_service import construct_verified_stripe_event


router = APIRouter(prefix="/merchant-checkout", tags=["merchant-checkout"])


def _raise(exc: Exception) -> None:
    if isinstance(exc, PaymentOperationsSuspended):
        raise HTTPException(status_code=503, detail={"code": "payment_operations_suspended", "message": str(exc)}) from exc
    if isinstance(exc, MerchantCheckoutError):
        status = 503 if exc.code.endswith("disabled") or exc.code.endswith("configured") else 409
        if exc.code in {"product_unavailable", "payment_attempt_not_found", "trade_not_found"}:
            status = 404
        raise HTTPException(status_code=status, detail={"code": exc.code, "message": str(exc)}) from exc
    raise HTTPException(status_code=500, detail="Merchant checkout failed.") from exc


@router.get("/me/stripe/readiness", response_model=MerchantStripeAccountOut)
def read_my_stripe_readiness(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    return merchant_stripe_readiness(db, merchant_user_id=int(current_user.id))


@router.post("/me/stripe/onboarding")
def begin_my_stripe_onboarding(
    payload: MerchantStripeOnboardingIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        return begin_merchant_stripe_onboarding(
            db,
            merchant=current_user,
            country=payload.country,
            return_url=payload.return_url,
            refresh_url=payload.refresh_url,
            adapter=StripeMerchantCheckoutAdapter.from_environment(),
        )
    except Exception as exc:
        _raise(exc)
    raise AssertionError("unreachable")


@router.post("/me/stripe/readiness/sync", response_model=MerchantStripeAccountOut)
def sync_my_stripe_readiness(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    try:
        return sync_merchant_stripe_readiness(
            db,
            merchant_user_id=int(current_user.id),
            adapter=StripeMerchantCheckoutAdapter.from_environment(),
        )
    except Exception as exc:
        _raise(exc)
    raise AssertionError("unreachable")


@router.post("/orders", response_model=MerchantPaymentAttemptOut, status_code=201)
def create_merchant_checkout_order(
    payload: MerchantCheckoutCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        adapter = StripeMerchantCheckoutAdapter.from_environment() if payload.payment_method == "stripe" else None
        return create_checkout(db, current_user=current_user, payload=payload, adapter=adapter)
    except Exception as exc:
        _raise(exc)
    raise AssertionError("unreachable")


@router.get("/payment-attempts/{attempt_id}", response_model=MerchantPaymentAttemptOut)
def read_merchant_payment_attempt(
    attempt_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        return payment_attempt_status(db, attempt_id=int(attempt_id), viewer_user_id=int(current_user.id))
    except Exception as exc:
        _raise(exc)
    raise AssertionError("unreachable")


@router.post("/stripe/webhook")
async def merchant_stripe_webhook(
    request: Request,
    stripe_signature: str = Header(default="", alias="Stripe-Signature"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        event = construct_verified_stripe_event(await request.body(), stripe_signature)
        return process_stripe_event(db, event=event)
    except Exception as exc:
        _raise(exc)
    raise AssertionError("unreachable")
