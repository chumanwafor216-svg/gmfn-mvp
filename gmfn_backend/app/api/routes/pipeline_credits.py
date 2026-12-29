from __future__ import annotations

import json
from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import ClanMembership, User
from app.db.pipeline_credit_models import PipelineCreditLedgerEntry
from app.services.pipeline_credit_spend_gate import provider_spend_gate_catalog
from app.services.pipeline_credit_acquisition_service import (
    PipelineCreditAcquisitionError,
    acquisition_order_out,
    create_acquisition_instruction,
    list_customer_acquisitions,
    record_acquisition_refund,
)
from app.services.pipeline_credit_uk_policy import uk_pipeline_credit_catalogue
from app.services.pipeline_credit_stripe_service import (
    StripePipelineCreditAdapter,
    ensure_pipeline_credit_stripe_session,
    process_pipeline_credit_stripe_event,
)
from app.services.stripe_member_credit_service import construct_verified_stripe_event
from app.services.spotlight_capacity_measurement_service import (
    SpotlightCapacityMeasurementError,
    spotlight_capacity_measurement_report,
)
from app.services.spotlight_commercial_access_service import (
    SpotlightCommercialAccessError,
    grant_spotlight_pilot_entitlement,
    revoke_spotlight_pilot_entitlement,
)
from app.services.pipeline_credit_service import (
    PIPELINE_CREDIT_BOUNDARY,
    InsufficientPipelineCreditError,
    PipelineCreditError,
    allocate_pipeline_credits,
    debit_pipeline_credits,
    get_pipeline_credit_account,
    serialize_pipeline_credit_account,
    serialize_pipeline_credit_entry,
)
from app.services.pipeline_credit_commerce_service import (
    PipelineCreditCommerceError,
    customer_credit_status,
    issue_service_quote,
    pricing_catalogue,
    quote_out,
    set_acquisition_pack,
    set_commercial_control,
    set_pricing_policy,
    set_service_price,
    spend_out,
    spend_service_quote,
)
from app.services.spotlight_terms_service import SpotlightTermsError, normalize_spotlight_terms
from app.services.payment_operations_policy import (
    PaymentOperationsSuspended,
    require_payment_operations_enabled,
)

router = APIRouter(prefix="/pipeline-credits", tags=["pipeline-credits"])


class PipelineCreditAccountSelector(BaseModel):
    account_id: Optional[int] = Field(default=None, ge=1)
    owner_type: Optional[str] = Field(default=None, max_length=32)
    owner_user_id: Optional[int] = Field(default=None, ge=1)
    clan_id: Optional[int] = Field(default=None, ge=1)
    sponsor_ref: Optional[str] = Field(default=None, max_length=96)
    account_purpose: str = Field(default="provider_operations", max_length=32)
    pricing_region: str = Field(default="global", max_length=32)

    @field_validator("owner_type", "sponsor_ref", "account_purpose", "pricing_region", mode="before")
    @classmethod
    def _text_or_none(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value.strip()


class PipelineCreditAllocateIn(PipelineCreditAccountSelector):
    amount: str = Field(..., min_length=1, max_length=32)
    credit_market: str = Field(default="global", min_length=2, max_length=48)
    currency: str = Field(default="GBP", min_length=1, max_length=8)
    idempotency_key: str = Field(..., min_length=6, max_length=160)
    workflow_key: str = Field(default="pipeline_credit.allocation", min_length=3, max_length=96)
    reference_type: Optional[str] = Field(default=None, max_length=64)
    reference_id: Optional[str] = Field(default=None, max_length=128)
    note: Optional[str] = Field(default=None, max_length=500)
    meta: Optional[dict[str, Any]] = None

    @field_validator(
        "amount",
        "currency",
        "idempotency_key",
        "workflow_key",
        "reference_type",
        "reference_id",
        "note",
        mode="before",
    )
    @classmethod
    def _strings_only(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value.strip()


class PipelineCreditDebitIn(PipelineCreditAccountSelector):
    amount: str = Field(..., min_length=1, max_length=32)
    credit_market: str = Field(default="global", min_length=2, max_length=48)
    idempotency_key: str = Field(..., min_length=6, max_length=160)
    workflow_key: str = Field(..., min_length=3, max_length=96)
    provider_key: Optional[str] = Field(default=None, max_length=96)
    reference_type: Optional[str] = Field(default=None, max_length=64)
    reference_id: Optional[str] = Field(default=None, max_length=128)
    note: Optional[str] = Field(default=None, max_length=500)
    meta: Optional[dict[str, Any]] = None

    @field_validator(
        "amount",
        "idempotency_key",
        "workflow_key",
        "provider_key",
        "reference_type",
        "reference_id",
        "note",
        mode="before",
    )
    @classmethod
    def _strings_only(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value.strip()


class PipelineCreditPricingPolicyIn(BaseModel):
    region_code: str = Field(default="global", min_length=2, max_length=32)
    currency: str = Field(default="GBP", min_length=2, max_length=8)
    credits_per_currency_unit: str = Field(..., min_length=1, max_length=32)


class PipelineCreditServicePriceIn(BaseModel):
    region_code: str = Field(default="global", min_length=2, max_length=32)
    credit_market: str = Field(default="global", min_length=2, max_length=48)
    pricing_mode: str = Field(default="fixed_credits", min_length=3, max_length=24)
    credit_cost: Optional[str] = Field(default=None, max_length=32)
    cash_reference_amount: Optional[str] = Field(default=None, max_length=32)
    cash_reference_currency: str = Field(default="GBP", min_length=2, max_length=8)
    duration_days: Optional[int] = Field(default=None, ge=1, le=3650)
    unit_label: Optional[str] = Field(default=None, max_length=80)
    terms: Optional[dict[str, Any]] = None


class SpotlightTermsIn(BaseModel):
    terms: dict[str, Any]
    credit_market: str = Field(default="global", min_length=2, max_length=48)


def _normalise_spotlight_terms_payload(payload: SpotlightTermsIn) -> dict[str, Any]:
    try:
        return normalize_spotlight_terms(payload.terms)
    except SpotlightTermsError as exc:
        raise HTTPException(status_code=422, detail={"code": exc.code, "message": str(exc)}) from exc


class PipelineCreditCommercialControlIn(BaseModel):
    lifecycle_status: str = Field(..., min_length=3, max_length=24)
    decision_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("lifecycle_status", "decision_note", mode="before")
    @classmethod
    def _strings_only(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value.strip()


class PipelineCreditAcquisitionPackIn(BaseModel):
    profile_label: str = Field(..., min_length=1, max_length=120)
    country_codes: list[str] = Field(..., min_length=1, max_length=80)
    currency: str = Field(..., min_length=2, max_length=8)
    pack_code: str = Field(..., min_length=1, max_length=48)
    credit_quantity: str = Field(..., min_length=1, max_length=32)
    cash_amount: str = Field(..., min_length=1, max_length=32)
    lifecycle_status: str = Field(default="draft", min_length=3, max_length=24)
    decision_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator(
        "profile_label",
        "currency",
        "pack_code",
        "credit_quantity",
        "cash_amount",
        "lifecycle_status",
        "decision_note",
        mode="before",
    )
    @classmethod
    def _strings_only(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value.strip()


class PipelineCreditAcquisitionIn(BaseModel):
    clan_id: int = Field(..., ge=1)
    pack_version_id: int = Field(..., ge=1)
    beneficiary_user_id: Optional[int] = Field(default=None, ge=1)
    funding_classification: str = Field(default="merchant_paid", min_length=3, max_length=32)
    idempotency_key: str = Field(..., min_length=8, max_length=160)


class PipelineCreditCustomerAcquisitionIn(BaseModel):
    clan_id: int = Field(..., ge=1)
    pack_version_id: int = Field(..., ge=1)
    country_code: str = Field(..., min_length=2, max_length=40)
    idempotency_key: str = Field(..., min_length=8, max_length=160)
    payment_method: str = Field(default="bank_transfer", min_length=4, max_length=24)

    @field_validator("country_code", "idempotency_key", mode="before")
    @classmethod
    def _customer_texts_only(cls, value: Any, info: Any) -> Any:
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value.strip()


class PipelineCreditAcquisitionRefundIn(BaseModel):
    acquisition_order_id: int = Field(..., ge=1)
    credit_amount: str = Field(..., min_length=1, max_length=32)
    idempotency_key: str = Field(..., min_length=8, max_length=160)
    reason: str = Field(..., min_length=3, max_length=500)


class SpotlightPilotEntitlementIn(BaseModel):
    user_id: int = Field(..., ge=1)
    clan_id: Optional[int] = Field(default=None, ge=1)
    entitlement_role: str = Field(..., min_length=3, max_length=24)
    expires_at: Optional[str] = Field(default=None, max_length=40)
    decision_note: Optional[str] = Field(default=None, max_length=500)


class SpotlightPilotRevocationIn(BaseModel):
    decision_note: str = Field(..., min_length=3, max_length=500)

class PipelineCreditServiceQuoteIn(BaseModel):
    service_code: str = Field(..., min_length=3, max_length=96)
    quantity: int = Field(default=1, ge=1, le=1000)
    region_code: str = Field(default="global", min_length=2, max_length=32)
    context: dict[str, Any] = Field(default_factory=dict)
    idempotency_key: str = Field(..., min_length=8, max_length=160)


class PipelineCreditServiceSpendIn(BaseModel):
    quote_key: str = Field(..., min_length=8, max_length=96)
    idempotency_key: str = Field(..., min_length=8, max_length=160)


def _is_admin(user: Any) -> bool:
    return str(getattr(user, "role", "") or "").lower() == "admin" or getattr(user, "is_admin", False) is True


def _require_admin(user: User) -> None:
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin access required")


def _require_community_admin_or_platform_admin(
    db: Session,
    *,
    clan_id: int,
    current_user: User,
) -> None:
    if _is_admin(current_user):
        return

    membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.user_id == int(current_user.id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not membership or str(getattr(membership, "role", "") or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Community admin access required")

def _community_provider_gate_response(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "provider_key": item.get("provider_key"),
        "workflow_key": item.get("workflow_key"),
        "label": item.get("label"),
        "integration_status": item.get("integration_status"),
        "status": item.get("status"),
        "account_configured": bool(item.get("account_configured")),
        "cost_configured": bool(item.get("cost_configured")),
        "cost_per_attempt": item.get("cost_per_attempt"),
        "currency": item.get("currency") or "GBP",
        "visibility": "community_redacted",
        "boundary": (
            "Community view shows provider readiness and Pipeline Credit metering only. It hides server environment names, platform account ids, and raw provider secrets; it does not activate providers or perform paid calls."
        ),
    }

def _entry_response(db: Session, entry: PipelineCreditLedgerEntry) -> dict[str, Any]:
    account = get_pipeline_credit_account(db, account_id=int(entry.account_id))
    return {
        "ok": True,
        "entry": serialize_pipeline_credit_entry(entry),
        "account": serialize_pipeline_credit_account(db, account) if account else None,
        "boundary": PIPELINE_CREDIT_BOUNDARY,
    }


def _raise_commerce_error(exc: PipelineCreditCommerceError) -> None:
    if exc.code == "quote_not_found":
        status_code = 404
    elif exc.code in {
        "account_mismatch",
        "credit_debit_failed",
        "idempotency_conflict",
        "insufficient_credits",
        "pricing_policy_not_configured",
        "quote_expired",
        "quote_not_available",
        "service_not_connected",
        "service_price_not_configured",
        "vault_capacity_unavailable",
        "commercial_quotes_disabled",
        "commercial_enforcement_disabled",
        "shadow_quote_not_spendable",
    }:
        status_code = 409
    else:
        status_code = 422
    raise HTTPException(status_code=status_code, detail={"code": exc.code, "message": str(exc)}) from exc




@router.get("/provider-gates")
def pipeline_credit_provider_gates(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    items = provider_spend_gate_catalog(db)
    return {
        "ok": True,
        "items": items,
        "total": len(items),
        "boundary": (
            "Provider gates show Pipeline Credit meter readiness only. They do not activate providers, validate secrets, create checkout, send messages, run AI, or perform paid calls."
        ),
    }

@router.get("/community-provider-gates")
def pipeline_credit_community_provider_gates(
    clan_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_community_admin_or_platform_admin(db, clan_id=clan_id, current_user=current_user)
    raw_items = provider_spend_gate_catalog(db)
    items = [_community_provider_gate_response(item) for item in raw_items]
    return {
        "ok": True,
        "clan_id": int(clan_id),
        "items": items,
        "total": len(items),
        "visibility": "community_redacted",
        "boundary": (
            "Community provider gates show readiness and Pipeline Credit meter status only. They do not expose secrets or platform account identifiers, and they do not activate providers, create checkout, send messages, run AI, or perform paid calls."
        ),
    }
@router.get("/status")
def pipeline_credit_status(
    account_id: Optional[int] = Query(default=None, ge=1),
    owner_type: Optional[str] = Query(default=None, max_length=32),
    owner_user_id: Optional[int] = Query(default=None, ge=1),
    clan_id: Optional[int] = Query(default=None, ge=1),
    sponsor_ref: Optional[str] = Query(default=None, max_length=96),
    account_purpose: str = Query(default="provider_operations", max_length=32),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        account = get_pipeline_credit_account(
            db,
            account_id=account_id,
            owner_type=owner_type,
            owner_user_id=owner_user_id,
            clan_id=clan_id,
            sponsor_ref=sponsor_ref,
            account_purpose=account_purpose,
        )
    except PipelineCreditError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if not account:
        return {
            "ok": True,
            "configured": False,
            "account": None,
            "entries": [],
            "boundary": PIPELINE_CREDIT_BOUNDARY,
        }

    entries = (
        db.query(PipelineCreditLedgerEntry)
        .filter(PipelineCreditLedgerEntry.account_id == int(account.id))
        .order_by(PipelineCreditLedgerEntry.id.desc())
        .limit(int(limit))
        .all()
    )
    return {
        "ok": True,
        "configured": True,
        "account": serialize_pipeline_credit_account(db, account),
        "entries": [serialize_pipeline_credit_entry(entry) for entry in entries],
        "boundary": PIPELINE_CREDIT_BOUNDARY,
    }


@router.get("/community-status")
def pipeline_credit_community_status(
    clan_id: int = Query(..., ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_community_admin_or_platform_admin(db, clan_id=clan_id, current_user=current_user)
    account = get_pipeline_credit_account(db, owner_type="community", clan_id=clan_id)

    if not account:
        return {
            "ok": True,
            "configured": False,
            "clan_id": int(clan_id),
            "account": None,
            "entries": [],
            "boundary": PIPELINE_CREDIT_BOUNDARY,
        }

    entries = (
        db.query(PipelineCreditLedgerEntry)
        .filter(PipelineCreditLedgerEntry.account_id == int(account.id))
        .order_by(PipelineCreditLedgerEntry.id.desc())
        .limit(int(limit))
        .all()
    )
    return {
        "ok": True,
        "configured": True,
        "clan_id": int(clan_id),
        "account": serialize_pipeline_credit_account(db, account),
        "entries": [serialize_pipeline_credit_entry(entry) for entry in entries],
        "boundary": PIPELINE_CREDIT_BOUNDARY,
    }

@router.post("/allocate", status_code=status.HTTP_201_CREATED)
def pipeline_credit_allocate(
    payload: PipelineCreditAllocateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    if payload.account_id is not None:
        raise HTTPException(status_code=422, detail="Allocate by owner scope, not account_id")
    try:
        require_payment_operations_enabled()
        entry = allocate_pipeline_credits(
            db,
            owner_type=payload.owner_type,
            owner_user_id=payload.owner_user_id,
            clan_id=payload.clan_id,
            sponsor_ref=payload.sponsor_ref,
            amount=payload.amount,
            currency=payload.currency,
            workflow_key=payload.workflow_key,
            idempotency_key=payload.idempotency_key,
            reference_type=payload.reference_type,
            reference_id=payload.reference_id,
            note=payload.note,
            created_by_user_id=int(current_user.id),
            meta=payload.meta,
            account_purpose=payload.account_purpose,
            pricing_region=payload.pricing_region,
            credit_market=payload.credit_market,
        )
    except PaymentOperationsSuspended as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except PipelineCreditError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _entry_response(db, entry)


@router.post("/debit", status_code=status.HTTP_201_CREATED)
def pipeline_credit_debit(
    payload: PipelineCreditDebitIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        require_payment_operations_enabled()
        entry = debit_pipeline_credits(
            db,
            account_id=payload.account_id,
            owner_type=payload.owner_type,
            owner_user_id=payload.owner_user_id,
            clan_id=payload.clan_id,
            sponsor_ref=payload.sponsor_ref,
            amount=payload.amount,
            workflow_key=payload.workflow_key,
            provider_key=payload.provider_key,
            idempotency_key=payload.idempotency_key,
            reference_type=payload.reference_type,
            reference_id=payload.reference_id,
            note=payload.note,
            created_by_user_id=int(current_user.id),
            meta=payload.meta,
            account_purpose=payload.account_purpose,
            credit_market=payload.credit_market,
        )
    except PaymentOperationsSuspended as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except InsufficientPipelineCreditError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except PipelineCreditError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _entry_response(db, entry)


@router.get("/admin/pricing-catalogue")
def pipeline_credit_admin_pricing_catalogue(
    region_code: str = Query(default="global", max_length=32),
    currency: str = Query(default="GBP", max_length=8),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    return pricing_catalogue(db, region_code=region_code, currency=currency)


@router.post("/admin/spotlight-terms/preview")
def pipeline_credit_admin_preview_spotlight_terms(
    payload: SpotlightTermsIn,
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    terms = _normalise_spotlight_terms_payload(payload)
    return {
        "ok": True,
        "terms": terms,
        "quote_preview": {
            "member_rotation_standard": terms["standard_credit_cost"],
            "external_repost_standard": str(
                (Decimal(str(terms["standard_credit_cost"])) * Decimal(str(terms["external_multiplier"]))).quantize(Decimal("0.01"))
            ),
            "opportunities_per_package": terms["opportunities_per_package"],
            "daily_view_cap": terms["frequency"]["daily_cap"],
            "approval_status": terms["approval_status"],
        },
        "persisted": False,
    }


@router.put("/admin/spotlight-terms")
def pipeline_credit_admin_set_spotlight_terms(
    payload: SpotlightTermsIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    terms = _normalise_spotlight_terms_payload(payload)
    try:
        set_service_price(
            db,
            service_code="paid_spotlight.day",
            region_code="global",
            pricing_mode="fixed_credits",
            credit_cost=terms["standard_credit_cost"],
            duration_days=1,
            unit_label="authorised member-community rotation/date",
            credit_market=payload.credit_market,
            terms=terms,
            actor_user_id=int(current_user.id),
        )
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return pricing_catalogue(db, region_code="global", currency="GBP")


@router.put("/admin/pricing-policy")
def pipeline_credit_admin_set_pricing_policy(
    payload: PipelineCreditPricingPolicyIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        set_pricing_policy(
            db,
            region_code=payload.region_code,
            currency=payload.currency,
            credits_per_currency_unit=payload.credits_per_currency_unit,
            actor_user_id=int(current_user.id),
        )
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return pricing_catalogue(db, region_code=payload.region_code, currency=payload.currency)


@router.put("/admin/commercial-control")
def pipeline_credit_admin_set_commercial_control(
    payload: PipelineCreditCommercialControlIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        set_commercial_control(
            db,
            lifecycle_status=payload.lifecycle_status,
            decision_note=payload.decision_note,
            actor_user_id=int(current_user.id),
        )
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return pricing_catalogue(db, region_code="global", currency="GBP")


@router.put("/admin/acquisition-packs/{profile_code}")
def pipeline_credit_admin_set_acquisition_pack(
    profile_code: str,
    payload: PipelineCreditAcquisitionPackIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        set_acquisition_pack(
            db,
            profile_code=profile_code,
            profile_label=payload.profile_label,
            country_codes=payload.country_codes,
            currency=payload.currency,
            pack_code=payload.pack_code,
            credit_quantity=payload.credit_quantity,
            cash_amount=payload.cash_amount,
            lifecycle_status=payload.lifecycle_status,
            decision_note=payload.decision_note,
            actor_user_id=int(current_user.id),
        )
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return pricing_catalogue(db, region_code="global", currency=payload.currency)


@router.put("/admin/service-prices/{service_code:path}")
def pipeline_credit_admin_set_service_price(
    service_code: str,
    payload: PipelineCreditServicePriceIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        set_service_price(
            db,
            service_code=service_code,
            region_code=payload.region_code,
            pricing_mode=payload.pricing_mode,
            credit_cost=payload.credit_cost,
            cash_reference_amount=payload.cash_reference_amount,
            cash_reference_currency=payload.cash_reference_currency,
            duration_days=payload.duration_days,
            unit_label=payload.unit_label,
            credit_market=payload.credit_market,
            terms=payload.terms,
            actor_user_id=int(current_user.id),
        )
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return pricing_catalogue(
        db,
        region_code=payload.region_code,
        currency=payload.cash_reference_currency,
    )


@router.post("/acquisitions", status_code=status.HTTP_201_CREATED)
def pipeline_credit_create_acquisition(
    payload: PipelineCreditAcquisitionIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    beneficiary_user_id = int(payload.beneficiary_user_id or current_user.id)
    try:
        row = create_acquisition_instruction(
            db,
            purchaser_user_id=int(current_user.id),
            beneficiary_user_id=beneficiary_user_id,
            clan_id=int(payload.clan_id),
            pack_version_id=int(payload.pack_version_id),
            funding_classification=payload.funding_classification,
            idempotency_key=payload.idempotency_key,
        )
    except PipelineCreditAcquisitionError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409 if exc.code in {
                "idempotency_conflict",
                "stale_acquisition_pack",
                "spotlight_payment_operations_suspended",
                "payment_operations_suspended",
            } else 422,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    return {"ok": True, "acquisition": acquisition_order_out(db, row)}


@router.post("/acquisitions/customer", status_code=status.HTTP_201_CREATED)
def pipeline_credit_create_customer_acquisition(
    payload: PipelineCreditCustomerAcquisitionIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Create a bank-transfer instruction for the authenticated user's own credits."""
    try:
        row = create_acquisition_instruction(
            db,
            purchaser_user_id=int(current_user.id),
            beneficiary_user_id=int(current_user.id),
            clan_id=int(payload.clan_id),
            pack_version_id=int(payload.pack_version_id),
            funding_classification="customer_paid",
            idempotency_key=payload.idempotency_key,
            country_code=payload.country_code,
            payment_method=payload.payment_method,
        )
    except PipelineCreditAcquisitionError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409 if exc.code in {
                "idempotency_conflict",
                "stale_acquisition_pack",
                "payment_operations_suspended",
                "settlement_not_configured",
                "pack_market_mismatch",
                "pack_currency_market_mismatch",
                "stripe_minimum_amount",
                "invalid_payment_method",
            } else 422,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    response = {
        "ok": True,
        "instruction_type": "pipeline_credit_customer_acquisition",
        "acquisition": acquisition_order_out(db, row),
        "settlement": acquisition_order_out(db, row).get("settlement"),
        "boundary": PIPELINE_CREDIT_BOUNDARY,
        "applies_after": "automatic bank reconciliation confirms the exact payment reference and amount",
    }
    if str(payload.payment_method).strip().lower() == "stripe":
        try:
            attempt = ensure_pipeline_credit_stripe_session(
                db,
                order=row,
                idempotency_key=payload.idempotency_key,
                adapter=StripePipelineCreditAdapter.from_environment(),
            )
        except (PipelineCreditAcquisitionError, PaymentOperationsSuspended) as exc:
            db.rollback()
            code = str(getattr(exc, "code", type(exc).__name__))
            raise HTTPException(status_code=503 if code.endswith("disabled") or code.endswith("required") or code == "payment_operations_suspended" else 409, detail={"code": code, "message": str(exc)}) from exc
        response["instruction_type"] = "pipeline_credit_customer_stripe_checkout"
        response["payment_method"] = "stripe"
        response["payment_attempt"] = {
            "id": int(attempt.id),
            "status": attempt.status,
            "provider_session_id": attempt.provider_session_id,
            "checkout_url": (json.loads(attempt.meta_json or "{}").get("checkout_url") if attempt.meta_json else None),
        }
        response["applies_after"] = "signed Stripe webhook verifies the exact paid session and then allocates Pipeline Credits once"
    return response


@router.post("/acquisitions/customer/stripe/webhook")
async def pipeline_credit_customer_stripe_webhook(
    request: Request,
    stripe_signature: str = Header(default="", alias="Stripe-Signature"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        event = construct_verified_stripe_event(await request.body(), stripe_signature)
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid Stripe webhook signature") from exc
    try:
        return {"ok": True, **process_pipeline_credit_stripe_event(db, event=event)}
    except (PipelineCreditAcquisitionError, PaymentOperationsSuspended) as exc:
        db.rollback()
        code = str(getattr(exc, "code", type(exc).__name__))
        raise HTTPException(status_code=409, detail={"code": code, "message": str(exc)}) from exc


@router.get("/acquisitions/customer/catalogue")
def pipeline_credit_customer_uk_catalogue(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _ = current_user
    return uk_pipeline_credit_catalogue(db)


@router.get("/acquisitions/customer")
def pipeline_credit_list_customer_acquisitions(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    return {
        "ok": True,
        "acquisitions": list_customer_acquisitions(
            db,
            purchaser_user_id=int(current_user.id),
            limit=int(limit),
        ),
        "recoverable_after_app_close": True,
    }


@router.post("/admin/acquisition-refunds", status_code=status.HTTP_201_CREATED)
def pipeline_credit_admin_record_acquisition_refund(
    payload: PipelineCreditAcquisitionRefundIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        row = record_acquisition_refund(
            db,
            acquisition_order_id=int(payload.acquisition_order_id),
            credit_amount=payload.credit_amount,
            idempotency_key=payload.idempotency_key,
            reason=payload.reason,
            actor_user_id=int(current_user.id),
        )
    except PipelineCreditAcquisitionError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail={"code": exc.code, "message": str(exc)}) from exc
    return {
        "ok": True,
        "refund": {
            "id": int(row.id),
            "acquisition_order_id": int(row.acquisition_order_id),
            "cash_amount": str(row.cash_amount),
            "reversed_credit_amount": str(row.reversed_credit_amount),
            "status": row.status,
            "bank_disbursement_performed": False,
        },
    }


@router.post("/admin/spotlight-pilot-entitlements", status_code=status.HTTP_201_CREATED)
def pipeline_credit_admin_grant_spotlight_pilot_entitlement(
    payload: SpotlightPilotEntitlementIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        expires_at = datetime.fromisoformat(payload.expires_at.replace("Z", "+00:00")) if payload.expires_at else None
        row = grant_spotlight_pilot_entitlement(
            db,
            user_id=int(payload.user_id),
            clan_id=int(payload.clan_id) if payload.clan_id else None,
            entitlement_role=payload.entitlement_role,
            granted_by_user_id=int(current_user.id),
            expires_at=expires_at,
            decision_note=payload.decision_note,
        )
    except (SpotlightCommercialAccessError, ValueError) as exc:
        db.rollback()
        code = exc.code if isinstance(exc, SpotlightCommercialAccessError) else "invalid_expiry"
        raise HTTPException(status_code=422, detail={"code": code, "message": str(exc)}) from exc
    return {"ok": True, "entitlement_id": int(row.id), "status": row.status}


@router.post("/admin/spotlight-pilot-entitlements/{entitlement_id}/revoke")
def pipeline_credit_admin_revoke_spotlight_pilot_entitlement(
    entitlement_id: int,
    payload: SpotlightPilotRevocationIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        row = revoke_spotlight_pilot_entitlement(
            db,
            entitlement_id=int(entitlement_id),
            revoked_by_user_id=int(current_user.id),
            decision_note=payload.decision_note,
        )
    except SpotlightCommercialAccessError as exc:
        db.rollback()
        raise HTTPException(status_code=404, detail={"code": exc.code, "message": str(exc)}) from exc
    return {"ok": True, "entitlement_id": int(row.id), "status": row.status}

@router.get("/admin/spotlight-capacity-measurement")
def pipeline_credit_admin_spotlight_capacity_measurement(
    clan_id: int = Query(..., ge=1),
    service_date: str = Query(..., min_length=10, max_length=10),
    timezone_name: str = Query(..., min_length=3, max_length=80),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _require_admin(current_user)
    try:
        return spotlight_capacity_measurement_report(
            db,
            clan_id=int(clan_id),
            service_date=service_date,
            timezone_name=timezone_name,
        )
    except SpotlightCapacityMeasurementError as exc:
        raise HTTPException(status_code=422, detail={"code": exc.code, "message": str(exc)}) from exc

@router.get("/service-catalogue")
def pipeline_credit_service_catalogue(
    region_code: str = Query(default="global", max_length=32),
    currency: str = Query(default="GBP", max_length=8),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    _ = current_user
    return pricing_catalogue(db, region_code=region_code, currency=currency)


@router.get("/me-service-balance")
def pipeline_credit_me_service_balance(
    region_code: str = Query(default="global", max_length=32),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    return customer_credit_status(db, user_id=int(current_user.id), region_code=region_code)


@router.post("/service-quotes", status_code=status.HTTP_201_CREATED)
def pipeline_credit_create_service_quote(
    payload: PipelineCreditServiceQuoteIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        quote = issue_service_quote(
            db,
            actor_user_id=int(current_user.id),
            service_code=payload.service_code,
            quantity=int(payload.quantity),
            region_code=payload.region_code,
            context=payload.context,
            idempotency_key=payload.idempotency_key,
        )
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    return {"ok": True, "quote": quote_out(db, quote)}


@router.post("/service-spends", status_code=status.HTTP_201_CREATED)
def pipeline_credit_create_service_spend(
    payload: PipelineCreditServiceSpendIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        order = spend_service_quote(
            db,
            actor_user_id=int(current_user.id),
            quote_key=payload.quote_key,
            idempotency_key=payload.idempotency_key,
        )
    except PaymentOperationsSuspended as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "payment_operations_suspended", "message": str(exc)},
        ) from exc
    except PipelineCreditCommerceError as exc:
        db.rollback()
        _raise_commerce_error(exc)
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail={"code": "delivery_unavailable", "message": str(exc)}) from exc
    return {"ok": True, "spend": spend_out(db, order)}
