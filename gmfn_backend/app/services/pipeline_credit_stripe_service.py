from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Mapping, Optional, Protocol

from sqlalchemy.orm import Session

from app.db.bank_models import ExpectedPayment
from app.db.pipeline_credit_acquisition_payment_models import PipelineCreditAcquisitionPaymentAttempt
from app.db.pipeline_credit_models import PipelineCreditAcquisitionOrder, PipelineCreditAcquisitionPackVersion
from app.services.payment_operations_policy import require_payment_operations_enabled
from app.services.pipeline_credit_acquisition_service import (
    PipelineCreditAcquisitionError,
    apply_verified_provider_acquisition,
)


PIPELINE_CREDIT_STRIPE_PROVIDER_KEY = "stripe-pipeline-credit"
PIPELINE_CREDIT_STRIPE_PURPOSE = "gsn_pipeline_credit_acquisition"


class PipelineCreditStripeAdapter(Protocol):
    provider_key: str
    merchant_key: str

    def create_session(
        self,
        *,
        idempotency_key: str,
        reference: str,
        amount_minor: int,
        currency: str,
        acquisition_key: str,
        acquisition_order_id: int,
        purchaser_user_id: int,
        beneficiary_user_id: int,
        credit_quantity: str,
        settlement_country: Optional[str],
    ) -> Mapping[str, Any]: ...


def _required_env(name: str) -> str:
    value = str(os.getenv(name, "") or "").strip()
    if not value:
        raise PipelineCreditAcquisitionError(f"{name.lower()}_required", f"{name} is required")
    return value


def _mode_from_env() -> str:
    mode = str(os.getenv("GSN_STRIPE_MODE", "test") or "test").strip().lower()
    if mode not in {"test", "live"}:
        raise PipelineCreditAcquisitionError("gsn_stripe_mode_invalid", "GSN_STRIPE_MODE must be test or live")
    return mode


def pipeline_credit_stripe_enabled() -> bool:
    return str(os.getenv("GSN_PIPELINE_CREDIT_STRIPE_ENABLED", "0")).strip().lower() in {"1", "true", "yes", "on"}


class StripePipelineCreditAdapter:
    provider_key = PIPELINE_CREDIT_STRIPE_PROVIDER_KEY

    def __init__(self, *, client: Any, merchant_key: str, mode: str, success_url: str, cancel_url: str) -> None:
        self.client = client
        self.merchant_key = str(merchant_key)
        self.mode = str(mode)
        self.success_url = str(success_url)
        self.cancel_url = str(cancel_url)

    @classmethod
    def from_environment(cls) -> "StripePipelineCreditAdapter":
        import stripe

        secret = _required_env("STRIPE_SECRET_KEY")
        mode = _mode_from_env()
        expected_prefix = "sk_live_" if mode == "live" else "sk_test_"
        restricted_prefix = "rk_live_" if mode == "live" else "rk_test_"
        if not secret.startswith((expected_prefix, restricted_prefix)):
            raise PipelineCreditAcquisitionError("stripe_secret_key_mode_mismatch", "Stripe secret key does not match the configured mode")
        return cls(
            client=stripe.StripeClient(secret),
            merchant_key=_required_env("GSN_STRIPE_MERCHANT_KEY"),
            mode=mode,
            success_url=_required_env("GSN_PIPELINE_CREDIT_STRIPE_SUCCESS_URL"),
            cancel_url=_required_env("GSN_PIPELINE_CREDIT_STRIPE_CANCEL_URL"),
        )

    def _verify_merchant_account(self) -> None:
        account = self.client.v1.accounts.retrieve_current()
        account_id = str(getattr(account, "id", "") or (account.get("id") if isinstance(account, Mapping) else ""))
        if account_id != self.merchant_key:
            raise PipelineCreditAcquisitionError("stripe_merchant_account_mismatch", "Stripe merchant account does not match GSN")

    def create_session(self, **kwargs: Any) -> Mapping[str, Any]:
        self._verify_merchant_account()
        metadata = {
            "gsn_purpose": PIPELINE_CREDIT_STRIPE_PURPOSE,
            "gsn_merchant_key": self.merchant_key,
            "gsn_acquisition_key": str(kwargs["acquisition_key"]),
            "gsn_acquisition_order_id": str(int(kwargs["acquisition_order_id"])),
            "gsn_purchaser_user_id": str(int(kwargs["purchaser_user_id"])),
            "gsn_beneficiary_user_id": str(int(kwargs["beneficiary_user_id"])),
            "gsn_credit_quantity": str(kwargs["credit_quantity"]),
            "gsn_amount_minor": str(int(kwargs["amount_minor"])),
            "gsn_currency": str(kwargs["currency"]).upper(),
            "gsn_settlement_country": str(kwargs.get("settlement_country") or ""),
        }
        session = self.client.v1.checkout.sessions.create(
            {
                "mode": "payment",
                "client_reference_id": str(kwargs["acquisition_key"]),
                "success_url": self.success_url,
                "cancel_url": self.cancel_url,
                "line_items": [{
                    "quantity": 1,
                    "price_data": {
                        "currency": str(kwargs["currency"]).lower(),
                        "unit_amount": int(kwargs["amount_minor"]),
                        "product_data": {"name": "GSN Pipeline Credits"},
                    },
                }],
                "metadata": metadata,
                "payment_intent_data": {"metadata": metadata},
            },
            options={"idempotency_key": str(kwargs["idempotency_key"])},
        )
        data = session.to_dict_recursive() if hasattr(session, "to_dict_recursive") else dict(session)
        if bool(data.get("livemode")) != (self.mode == "live"):
            raise PipelineCreditAcquisitionError("stripe_session_mode_mismatch", "Stripe session mode does not match configured mode")
        if not data.get("id") or not data.get("url"):
            raise PipelineCreditAcquisitionError("stripe_checkout_session_incomplete", "Stripe did not return a usable checkout session")
        return {"id": str(data["id"]), "url": str(data["url"]), "livemode": bool(data.get("livemode"))}


def _fingerprint(value: Mapping[str, Any]) -> str:
    payload = json.dumps(dict(value), sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def ensure_pipeline_credit_stripe_session(
    db: Session,
    *,
    order: PipelineCreditAcquisitionOrder,
    idempotency_key: str,
    adapter: PipelineCreditStripeAdapter,
) -> PipelineCreditAcquisitionPaymentAttempt:
    if not pipeline_credit_stripe_enabled():
        raise PipelineCreditAcquisitionError("pipeline_credit_stripe_disabled", "Stripe Pipeline Credit acquisition is disabled")
    require_payment_operations_enabled()
    pack = db.get(PipelineCreditAcquisitionPackVersion, int(order.pack_version_id))
    if pack is None:
        raise PipelineCreditAcquisitionError("acquisition_pack_missing", "Pipeline Credit acquisition pack not found")
    if str(pack.currency).upper() != "GBP" or Decimal(str(pack.cash_amount)) < Decimal("10.00"):
        raise PipelineCreditAcquisitionError("stripe_minimum_amount", "Stripe is available only from £10")
    safe_key = str(idempotency_key or "").strip()
    if not safe_key:
        raise PipelineCreditAcquisitionError("idempotency_required", "A Stripe retry key is required")
    request = {"order_id": int(order.id), "order_key": str(order.acquisition_key), "payment_method": "stripe"}
    fingerprint = _fingerprint(request)
    attempt_key = f"pca:{int(order.id)}:{safe_key}"
    attempt = db.query(PipelineCreditAcquisitionPaymentAttempt).filter_by(
        acquisition_order_id=int(order.id), idempotency_key=attempt_key
    ).one_or_none()
    if attempt is not None:
        if str(attempt.request_fingerprint) != fingerprint:
            raise PipelineCreditAcquisitionError("idempotency_conflict", "This Stripe retry key was used for another order")
        if attempt.provider_session_id and str(attempt.status) in {"ready", "paid", "verified", "verification_pending"}:
            return attempt
    else:
        attempt = PipelineCreditAcquisitionPaymentAttempt(
            acquisition_order_id=int(order.id), provider_key=str(adapter.provider_key),
            merchant_key=str(adapter.merchant_key), idempotency_key=attempt_key,
            request_fingerprint=fingerprint,
            amount_minor=int((Decimal(str(order.cash_amount)) * 100).quantize(Decimal("1"))),
            currency=str(order.currency).upper(), status="creating",
            created_at=datetime.now(timezone.utc), updated_at=datetime.now(timezone.utc),
        )
        db.add(attempt)
        db.commit()
        db.refresh(attempt)
    expected_payment = db.get(ExpectedPayment, int(order.expected_payment_id))
    expected_meta = {}
    try:
        expected_meta = json.loads(expected_payment.meta_json or "{}") if expected_payment else {}
    except (TypeError, ValueError):
        expected_meta = {}
    try:
        result = adapter.create_session(
            idempotency_key=attempt_key,
            reference=str(expected_payment.reference_display if expected_payment else order.acquisition_key),
            amount_minor=int(attempt.amount_minor), currency=str(attempt.currency),
            acquisition_key=str(order.acquisition_key), acquisition_order_id=int(order.id),
            purchaser_user_id=int(order.purchaser_user_id), beneficiary_user_id=int(order.beneficiary_user_id),
            credit_quantity=str(order.credit_quantity), settlement_country=expected_meta.get("settlement_country"),
        )
    except Exception as exc:
        db.rollback()
        stored = db.get(PipelineCreditAcquisitionPaymentAttempt, int(attempt.id))
        if stored is not None:
            stored.status = "creation_unknown"
            stored.failure_code = str(getattr(exc, "code", type(exc).__name__))[:96]
            stored.updated_at = datetime.now(timezone.utc)
            db.commit()
        raise
    attempt.provider_session_id = str(result["id"])
    attempt.status = "ready"
    attempt.meta_json = json.dumps({"checkout_url": str(result["url"]), "livemode": bool(result.get("livemode"))}, sort_keys=True)
    attempt.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(attempt)
    return attempt


def process_pipeline_credit_stripe_event(
    db: Session, *, event: Mapping[str, Any], now: Optional[datetime] = None,
) -> dict[str, Any]:
    event_type = str(event.get("type") or "")
    session = ((event.get("data") or {}).get("object") or {})
    metadata = session.get("metadata") or {}
    if str(metadata.get("gsn_purpose") or "") != PIPELINE_CREDIT_STRIPE_PURPOSE:
        return {"handled": False, "reason": "unrelated_stripe_event"}
    if event_type in {"checkout.session.async_payment_failed", "checkout.session.expired"}:
        attempt = db.query(PipelineCreditAcquisitionPaymentAttempt).filter_by(provider_session_id=str(session.get("id") or "")).one_or_none()
        if attempt is not None:
            attempt.status = "failed" if event_type.endswith("failed") else "cancelled"
            attempt.failure_code = event_type
            attempt.cancelled_at = now or datetime.now(timezone.utc)
            attempt.updated_at = now or datetime.now(timezone.utc)
            db.commit()
        return {"handled": True, "awarded": False, "reason": "non_success_event"}
    if event_type not in {"checkout.session.completed", "checkout.session.async_payment_succeeded"}:
        return {"handled": True, "awarded": False, "reason": "ignored_event"}
    if str(os.getenv("GSN_STRIPE_MODE", "test")).strip().lower() == "live" and not bool(event.get("livemode")):
        raise PipelineCreditAcquisitionError("stripe_event_mode_mismatch", "Stripe event mode does not match configured mode")
    merchant_key = _required_env("GSN_STRIPE_MERCHANT_KEY")
    if str(event.get("account") or merchant_key) != merchant_key:
        raise PipelineCreditAcquisitionError("stripe_event_account_mismatch", "Stripe event account does not match GSN")
    if str(session.get("payment_status") or "") != "paid":
        return {"handled": True, "awarded": False, "reason": "payment_not_paid"}
    attempt = db.query(PipelineCreditAcquisitionPaymentAttempt).filter_by(provider_session_id=str(session.get("id") or "")).one_or_none()
    if attempt is None:
        raise PipelineCreditAcquisitionError("stripe_attempt_not_found", "Stripe event is not bound to a Pipeline Credit attempt")
    order = db.get(PipelineCreditAcquisitionOrder, int(attempt.acquisition_order_id))
    if order is None or str(metadata.get("gsn_acquisition_key") or "") != str(order.acquisition_key):
        raise PipelineCreditAcquisitionError("stripe_order_binding_invalid", "Stripe event is not bound to the acquisition order")
    if str(metadata.get("gsn_merchant_key") or "") != merchant_key or str(attempt.merchant_key) != merchant_key:
        raise PipelineCreditAcquisitionError("stripe_merchant_context_mismatch", "Stripe event merchant does not match GSN")
    if (
        str(metadata.get("gsn_purchaser_user_id") or "") != str(order.purchaser_user_id)
        or str(metadata.get("gsn_beneficiary_user_id") or "") != str(order.beneficiary_user_id)
        or str(metadata.get("gsn_credit_quantity") or "") != str(order.credit_quantity)
    ):
        raise PipelineCreditAcquisitionError("stripe_beneficiary_binding_invalid", "Stripe event beneficiary does not match the acquisition order")
    if str(session.get("client_reference_id") or "") != str(order.acquisition_key):
        raise PipelineCreditAcquisitionError("stripe_client_reference_mismatch", "Stripe client reference does not match the acquisition order")
    if int(session.get("amount_total") or 0) != int(attempt.amount_minor) or str(session.get("currency") or "").upper() != str(attempt.currency).upper():
        raise PipelineCreditAcquisitionError("stripe_amount_binding_invalid", "Stripe amount or currency does not match the acquisition order")
    if str(metadata.get("gsn_amount_minor") or "") != str(attempt.amount_minor) or str(metadata.get("gsn_currency") or "").upper() != str(attempt.currency).upper():
        raise PipelineCreditAcquisitionError("stripe_metadata_amount_binding_invalid", "Stripe metadata amount or currency does not match the acquisition order")
    intent_id = str(session.get("payment_intent") or "")
    event_id = str(event.get("id") or "")
    if not intent_id or not event_id:
        raise PipelineCreditAcquisitionError("stripe_success_binding_incomplete", "Stripe success event is missing payment identifiers")
    if str(attempt.status) == "verified" and attempt.provider_payment_intent_id:
        return {"handled": True, "awarded": False, "reason": "already_verified", "acquisition_order_id": int(order.id)}
    result = apply_verified_provider_acquisition(
        db, payment_attempt=attempt, provider_event_id=event_id,
        provider_payment_intent_id=intent_id, verified_at=now or datetime.now(timezone.utc),
    )
    return {"handled": True, **result}
