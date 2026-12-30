from __future__ import annotations

import hashlib
import json
import os
import secrets
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import ClanMembership, CommunityDomain, MarketplaceShop
from app.db.spotlight_commercial_models import SpotlightCommercialServiceCreditApplication
from app.db.pipeline_credit_models import (
    PipelineCreditAcquisitionPackVersion,
    PipelineCreditCommercialControlVersion,
    PipelineCreditLedgerEntry,
    PipelineCreditPricingPolicy,
    PipelineCreditServiceQuote,
    PipelineCreditServiceSpendOrder,
    PipelineCreditServiceVersion,
)
from app.services.advertising_revenue_service import reconcile_spotlight_booking_settlement
from app.services.community_domain_feature_policy import require_domain_vault_enabled
from app.services.payment_operations_policy import (
    require_payment_operations_enabled,
    require_vault_payment_operations_enabled,
)
from app.services.pipeline_credit_pricing_service import (
    DEFAULT_GBP_CREDITS_PER_POUND,
    REGIONAL_PRICE_CEILING_PERCENT,
    REGIONAL_PRICE_FLOOR_PERCENT,
    PipelineCreditPricingValidationError,
    acquisition_pack_metrics_for_row,
    active_pricing_policy as active_pricing_policy_row,
    acquisition_pack_price_metrics,
)
from app.services.pipeline_credit_acquisition_service import (
    PipelineCreditAcquisitionError,
    apply_cash_backing_to_spend,
)
from app.services.pipeline_credit_stripe_service import pipeline_credit_stripe_enabled
from app.services.feature_entitlements_service import grant_or_extend_entitlement
from app.services.spotlight_commercial_access_service import (
    SpotlightCommercialAccessError,
    require_spotlight_payment_operations_enabled,
    require_spotlight_pilot_entitlement,
)
from app.services.pipeline_credit_service import (
    ACCOUNT_PURPOSE_CUSTOMER,
    CUSTOMER_SERVICE_CREDIT_BOUNDARY,
    InsufficientPipelineCreditError,
    PipelineCreditError,
    debit_pipeline_credits,
    get_pipeline_credit_account,
    get_or_create_pipeline_credit_account,
    pipeline_credit_balance,
    pipeline_credit_market_balances,
    serialize_pipeline_credit_account,
    serialize_pipeline_credit_entry,
)
from app.services.spotlight_commercial_service import (
    SpotlightCommercialError,
    booking_report as spotlight_booking_report,
    reserve_spotlight_booking,
    spotlight_commercial_enabled,
    validate_spotlight_quote_context,
)
from app.services.spotlight_terms_service import SpotlightTermsError, normalize_spotlight_terms
from app.services.vault_domain_service import (
    VAULT_RELEASED_PILOT_POSITIONS,
    activate_vault_order_from_pipeline_credit,
    ensure_vault_blocks,
    expire_vault_blocks,
    vault_pilot_enabled_for_shop,
)
from app.services.storage_retention_service import (
    STORAGE_SERVICE_CODE,
    VAULT_PREVIEW_SERVICE_CODE,
    StorageRetentionError,
    activate_storage_lease_after_spend,
    preview_pricing_for_service,
    storage_pricing_for_service,
    validate_storage_context,
    validate_vault_preview_context,
)
from app.services.shop_subscription_service import (
    SHOP_SUBSCRIPTION_FEATURE_CODE,
    SHOP_SUBSCRIPTION_PLAN_CODE,
    SHOP_SUBSCRIPTION_SERVICE_CODE,
    ensure_shop_onboarding_grant,
    shop_low_balance_threshold,
    shop_subscription_pilot_enabled,
    shop_subscription_status,
    spotlight_credit_pilot_enabled,
)
from app.services.notification_service import ensure_notification


CREDIT_QUANT = Decimal("0.01")
RATE_QUANT = Decimal("0.0001")
QUOTE_LIFETIME_MINUTES = 15
COMMERCIAL_LIFECYCLE_STATUSES = frozenset({"research", "draft", "shadow", "pilot", "enforced", "suspended"})
ACQUISITION_PACK_LIFECYCLE_STATUSES = COMMERCIAL_LIFECYCLE_STATUSES | {"retired"}

SERVICE_DEFINITIONS: dict[str, dict[str, Any]] = {
    STORAGE_SERVICE_CODE: {
        "label": "Retained file storage",
        "unit_label": "file lease",
        "duration_days": 1,
        "max_quantity": 1,
        "connected": True,
    },
    VAULT_PREVIEW_SERVICE_CODE: {
        "label": "Vault public preview hosting",
        "unit_label": "preview lease",
        "duration_days": 1,
        "max_quantity": 1,
        "connected": True,
    },
    "vault.slot": {
        "label": "Vault video position",
        "unit_label": "video position",
        "duration_days": 30,
        "max_quantity": 5,
        "connected": True,
    },
    "paid_spotlight.day": {
        "label": "Paid Spotlight",
        "unit_label": "day",
        "duration_days": 1,
        "max_quantity": 365,
        "connected": True,
    },
    "paid_repost.reach": {
        "label": "Paid Repost",
        "unit_label": "reach unit",
        "duration_days": 1,
        "max_quantity": 100,
        "connected": True,
    },
    SHOP_SUBSCRIPTION_SERVICE_CODE: {
        "label": "Public shop subscription",
        "unit_label": "30-day shop subscription",
        "duration_days": 30,
        "max_quantity": 1,
        "connected": True,
    },
    "spotlight.credit": {
        "label": "Spotlight campaign credit",
        "unit_label": "campaign credit",
        "duration_days": 1,
        "max_quantity": 1,
        "connected": True,
    },
    "social_publication.community_day": {
        "label": "Managed social promotion",
        "unit_label": "community-day",
        "duration_days": 1,
        "max_quantity": 365,
        "connected": True,
    },
    "shop.extra_space": {
        "label": "Extra public shop space",
        "unit_label": "space",
        "duration_days": 365,
        "max_quantity": 4,
        "connected": False,
    },
    "merchant_verification.period": {
        "label": "Merchant Verification",
        "unit_label": "period",
        "duration_days": 365,
        "max_quantity": 1,
        "connected": True,
    },
    "community.member_capacity": {
        "label": "Extra community member capacity",
        "unit_label": "member place",
        "duration_days": 365,
        "max_quantity": 1000,
        "connected": True,
    },
    "community_domain.period": {
        "label": "Community Domain",
        "unit_label": "period",
        "duration_days": 30,
        "max_quantity": 12,
        "connected": True,
    },
    "community.rosca_service": {
        "label": "ROSCA service",
        "unit_label": "year",
        "duration_days": 365,
        "max_quantity": 1,
        "connected": True,
    },
    "community.meeting_pack": {
        "label": "Community Meeting Pack",
        "unit_label": "pack",
        "duration_days": 365,
        "max_quantity": 100,
        "connected": True,
    },
}


ENTITLEMENT_SERVICE_DEFINITIONS: dict[str, dict[str, Any]] = {
    "paid_repost.reach": {
        "feature_code": "spotlight_priority",
        "plan_code": "pipeline_credit_paid_repost_reach",
    },
    "merchant_verification.period": {
        "feature_code": "merchant_verify",
        "plan_code": "pipeline_credit_merchant_verify_period",
    },
    "community.member_capacity": {
        "feature_code": "community_member_capacity",
        "plan_code": "pipeline_credit_member_capacity_period",
    },
    "community_domain.period": {
        "feature_code": "community_domain",
        "plan_code": "pipeline_credit_community_domain_period",
    },
    "community.rosca_service": {
        "feature_code": "rosca_cycle",
        "plan_code": "pipeline_credit_rosca_service_period",
    },
    "community.meeting_pack": {
        "feature_code": "community_meeting_pack",
        "plan_code": "pipeline_credit_meeting_pack_period",
    },
    SHOP_SUBSCRIPTION_SERVICE_CODE: {
        "feature_code": SHOP_SUBSCRIPTION_FEATURE_CODE,
        "plan_code": SHOP_SUBSCRIPTION_PLAN_CODE,
    },
    "spotlight.credit": {
        "feature_code": "spotlight_priority",
        "plan_code": "pipeline_credit_spotlight_campaign_credit",
    },
}


class PipelineCreditCommerceError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _clean(value: Any, default: str = "") -> str:
    text = str(value or "").strip()
    return text if text else default


def _decimal(value: Any, *, quant: Decimal = CREDIT_QUANT, field: str = "amount") -> Decimal:
    try:
        amount = Decimal(str(value)).quantize(quant, rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError) as exc:
        raise PipelineCreditCommerceError("invalid_amount", f"{field} must be a decimal value") from exc
    if amount <= Decimal("0"):
        raise PipelineCreditCommerceError("invalid_amount", f"{field} must be greater than zero")
    return amount


def _json(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), default=str)


def _fingerprint(value: Any) -> str:
    return hashlib.sha256(_json(value).encode("utf-8")).hexdigest()


def _credit_market(value: Any, default: str = "global") -> str:
    text = _clean(value, default).lower()
    if len(text) > 48 or not all(character.isalnum() or character in "_-" for character in text):
        raise PipelineCreditCommerceError(
            "invalid_credit_market",
            "credit market must contain only letters, numbers, hyphens or underscores",
        )
    return text or default


def _configured_service_market(service: Optional[PipelineCreditServiceVersion]) -> str:
    if service is None:
        return "global"
    try:
        terms = json.loads(service.terms_json or "{}")
    except (TypeError, ValueError):
        terms = {}
    return _credit_market(terms.get("credit_market") if isinstance(terms, dict) else None)


def _service_pilot_waived(
    service: Optional[PipelineCreditServiceVersion],
    *,
    commercial_status: str,
    scoped_vault_pilot: bool = False,
) -> bool:
    if scoped_vault_pilot:
        return True
    if commercial_status != "pilot":
        return False
    if service is None:
        return True
    try:
        terms = json.loads(service.terms_json or "{}")
    except (TypeError, ValueError):
        terms = {}
    return not (
        isinstance(terms, dict)
        and _clean(terms.get("pilot_charge_mode")).lower() == "credit_debit"
    )


def _service_internal_credit_only(service: Optional[PipelineCreditServiceVersion]) -> bool:
    if service is None:
        return False
    try:
        terms = json.loads(service.terms_json or "{}")
    except (TypeError, ValueError):
        terms = {}
    return bool(isinstance(terms, dict) and terms.get("internal_credit_only") is True)


def _aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _lifecycle_status(value: Any, *, allowed: frozenset[str], field: str) -> str:
    resolved = _clean(value).lower()
    if resolved not in allowed:
        raise PipelineCreditCommerceError("invalid_lifecycle_status", f"{field} has an unsupported lifecycle status")
    return resolved


def serialize_commercial_control(
    row: Optional[PipelineCreditCommercialControlVersion],
) -> dict[str, Any]:
    if row is None:
        return {
            "id": None,
            "version": None,
            "lifecycle_status": "research",
            "decision_note": None,
            "quotes_enabled": False,
            "spends_enabled": False,
            "debits_enabled": False,
            "pilot_waiver_enabled": False,
            "created_by_user_id": None,
            "created_at": None,
        }
    lifecycle_status = _clean(row.lifecycle_status, "research").lower()
    return {
        "id": int(row.id),
        "version": int(row.version),
        "lifecycle_status": lifecycle_status,
        "decision_note": row.decision_note,
        "quotes_enabled": lifecycle_status in {"shadow", "pilot", "enforced"},
        "spends_enabled": lifecycle_status in {"pilot", "enforced"},
        "debits_enabled": lifecycle_status == "enforced",
        "pilot_waiver_enabled": lifecycle_status == "pilot",
        "created_by_user_id": int(row.created_by_user_id),
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


def current_commercial_control(
    db: Session,
) -> Optional[PipelineCreditCommercialControlVersion]:
    return (
        db.query(PipelineCreditCommercialControlVersion)
        .order_by(
            PipelineCreditCommercialControlVersion.version.desc(),
            PipelineCreditCommercialControlVersion.id.desc(),
        )
        .first()
    )


def set_commercial_control(
    db: Session,
    *,
    lifecycle_status: str,
    decision_note: Optional[str],
    actor_user_id: int,
) -> PipelineCreditCommercialControlVersion:
    status = _lifecycle_status(
        lifecycle_status,
        allowed=COMMERCIAL_LIFECYCLE_STATUSES,
        field="lifecycle_status",
    )
    note = _clean(decision_note) or None
    if status in {"enforced", "suspended"} and not note:
        raise PipelineCreditCommerceError(
            "decision_note_required",
            f"A decision note is required when commercial status is {status}",
        )
    if note and len(note) > 500:
        raise PipelineCreditCommerceError("invalid_decision_note", "decision_note must be 500 characters or fewer")
    current = current_commercial_control(db)
    row = PipelineCreditCommercialControlVersion(
        version=int(current.version) + 1 if current else 1,
        lifecycle_status=status,
        decision_note=note,
        created_by_user_id=int(actor_user_id),
        created_at=_now(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def acquisition_pack_out(row: PipelineCreditAcquisitionPackVersion) -> dict[str, Any]:
    try:
        country_codes = json.loads(row.country_codes_json or "[]")
    except (TypeError, ValueError):
        country_codes = []
    credit_quantity = Decimal(str(row.credit_quantity)).quantize(CREDIT_QUANT)
    cash_amount = Decimal(str(row.cash_amount)).quantize(CREDIT_QUANT)
    return {
        "id": int(row.id),
        "profile_code": row.profile_code,
        "profile_label": row.profile_label,
        "country_codes": country_codes,
        "currency": row.currency,
        "pack_code": row.pack_code,
        "version": int(row.version),
        "credit_quantity": f"{credit_quantity:.2f}",
        "cash_amount": f"{cash_amount:.2f}",
        "credits_per_currency_unit": f"{(credit_quantity / cash_amount).quantize(RATE_QUANT):.4f}",
        "lifecycle_status": row.lifecycle_status,
        "decision_note": row.decision_note,
        "created_by_user_id": int(row.created_by_user_id),
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


def latest_acquisition_packs(db: Session) -> list[dict[str, Any]]:
    rows = (
        db.query(PipelineCreditAcquisitionPackVersion)
        .order_by(
            PipelineCreditAcquisitionPackVersion.profile_code.asc(),
            PipelineCreditAcquisitionPackVersion.pack_code.asc(),
            PipelineCreditAcquisitionPackVersion.version.desc(),
            PipelineCreditAcquisitionPackVersion.id.desc(),
        )
        .all()
    )
    latest: dict[tuple[str, str], PipelineCreditAcquisitionPackVersion] = {}
    for row in rows:
        latest.setdefault((row.profile_code, row.pack_code), row)
    return [acquisition_pack_out(row) for row in latest.values()]


def set_acquisition_pack(
    db: Session,
    *,
    profile_code: str,
    profile_label: str,
    country_codes: list[str],
    currency: str,
    pack_code: str,
    credit_quantity: Any,
    cash_amount: Any,
    lifecycle_status: str,
    decision_note: Optional[str],
    actor_user_id: int,
) -> PipelineCreditAcquisitionPackVersion:
    profile = _clean(profile_code).lower()
    pack = _clean(pack_code).lower()
    label = _clean(profile_label)
    if not profile:
        raise PipelineCreditCommerceError("invalid_profile_code", "profile_code is required")
    if not pack:
        raise PipelineCreditCommerceError("invalid_pack_code", "pack_code is required")
    if not label:
        raise PipelineCreditCommerceError("invalid_profile_label", "profile_label is required")
    normalized_countries: list[str] = []
    seen_countries: set[str] = set()
    for country_code in list(country_codes or []):
        normalized = _clean(country_code).upper()
        if not normalized:
            raise PipelineCreditCommerceError("invalid_country_codes", "country_codes cannot contain empty values")
        if normalized not in seen_countries:
            normalized_countries.append(normalized)
            seen_countries.add(normalized)
    if not normalized_countries or len(normalized_countries) > 80:
        raise PipelineCreditCommerceError("invalid_country_codes", "country_codes must contain 1 to 80 values")
    resolved_currency = _clean(currency).upper()
    if not resolved_currency:
        raise PipelineCreditCommerceError("invalid_currency", "currency is required")
    status = _lifecycle_status(
        lifecycle_status,
        allowed=ACQUISITION_PACK_LIFECYCLE_STATUSES,
        field="lifecycle_status",
    )
    note = _clean(decision_note) or None
    if note and len(note) > 500:
        raise PipelineCreditCommerceError("invalid_decision_note", "decision_note must be 500 characters or fewer")
    credit_value = _decimal(credit_quantity, field="credit_quantity")
    cash_value = _decimal(cash_amount, field="cash_amount")
    if status in {"pilot", "enforced"}:
        try:
            acquisition_pack_price_metrics(
                db,
                currency=resolved_currency,
                credit_quantity=credit_value,
                cash_amount=cash_value,
            )
        except PipelineCreditPricingValidationError as exc:
            raise PipelineCreditCommerceError(exc.code, str(exc)) from exc
    current = (
        db.query(PipelineCreditAcquisitionPackVersion)
        .filter(PipelineCreditAcquisitionPackVersion.profile_code == profile)
        .filter(PipelineCreditAcquisitionPackVersion.pack_code == pack)
        .order_by(
            PipelineCreditAcquisitionPackVersion.version.desc(),
            PipelineCreditAcquisitionPackVersion.id.desc(),
        )
        .first()
    )
    row = PipelineCreditAcquisitionPackVersion(
        profile_code=profile,
        profile_label=label,
        country_codes_json=_json(normalized_countries),
        currency=resolved_currency,
        pack_code=pack,
        version=int(current.version) + 1 if current else 1,
        credit_quantity=credit_value,
        cash_amount=cash_value,
        lifecycle_status=status,
        decision_note=note,
        created_by_user_id=int(actor_user_id),
        created_at=_now(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def _pricing_policy_out(row: Optional[PipelineCreditPricingPolicy]) -> Optional[dict[str, Any]]:
    if row is None:
        return None
    return {
        "id": int(row.id),
        "region_code": row.region_code,
        "currency": row.currency,
        "version": int(row.version),
        "credits_per_currency_unit": f"{Decimal(str(row.credits_per_currency_unit)).quantize(RATE_QUANT):.4f}",
        "status": row.status,
        "created_by_user_id": int(row.created_by_user_id),
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


def _service_out(row: Optional[PipelineCreditServiceVersion], definition: dict[str, Any], service_code: str) -> dict[str, Any]:
    connected = bool(definition.get("connected"))
    if service_code == "paid_spotlight.day":
        connected = connected and spotlight_commercial_enabled()
    terms: Optional[dict[str, Any]] = None
    if row and row.terms_json:
        try:
            parsed_terms = json.loads(row.terms_json)
            if isinstance(parsed_terms, dict):
                terms = parsed_terms
        except (TypeError, ValueError):
            terms = None
    return {
        "service_code": service_code,
        "service_label": definition["label"],
        "connected": connected,
        "max_quantity": int(definition["max_quantity"]),
        "configured": row is not None,
        "version": int(row.version) if row else None,
        "region_code": row.region_code if row else "global",
        "credit_market": _configured_service_market(row),
        "pricing_mode": row.pricing_mode if row else None,
        "credit_cost": f"{Decimal(str(row.credit_cost)).quantize(CREDIT_QUANT):.2f}" if row else None,
        "cash_reference_amount": (
            f"{Decimal(str(row.cash_reference_amount)).quantize(CREDIT_QUANT):.2f}"
            if row and row.cash_reference_amount is not None
            else None
        ),
        "cash_reference_currency": row.cash_reference_currency if row else None,
        "duration_days": int(row.duration_days) if row else int(definition["duration_days"]),
        "unit_label": row.unit_label if row else definition["unit_label"],
        "status": row.status if row else "not_configured",
        "terms": terms,
        "created_at": row.created_at.isoformat() if row and row.created_at else None,
    }


def active_pricing_policy(
    db: Session,
    *,
    region_code: str = "global",
    currency: str = "GBP",
) -> Optional[PipelineCreditPricingPolicy]:
    return active_pricing_policy_row(db, region_code=region_code, currency=currency)


def active_service_version(
    db: Session,
    *,
    service_code: str,
    region_code: str = "global",
) -> Optional[PipelineCreditServiceVersion]:
    return (
        db.query(PipelineCreditServiceVersion)
        .filter(PipelineCreditServiceVersion.service_code == _clean(service_code).lower())
        .filter(PipelineCreditServiceVersion.region_code == _clean(region_code, "global").lower())
        .filter(PipelineCreditServiceVersion.status == "active")
        .order_by(PipelineCreditServiceVersion.version.desc(), PipelineCreditServiceVersion.id.desc())
        .first()
    )


def ensure_scoped_vault_pilot_service(
    db: Session,
    *,
    shop_id: int = 4,
    owner_user_id: int = 13,
) -> bool:
    """Ensure the approved Vault pilot has a service version without changing global commerce."""
    enabled = str(os.getenv("GSN_VAULT_PILOT_ENABLED", "0") or "0").strip().lower()
    if enabled not in {"1", "true", "yes", "on"}:
        return False
    if not vault_pilot_enabled_for_shop(shop_id=int(shop_id), owner_user_id=int(owner_user_id)):
        return False
    if active_service_version(db, service_code="vault.slot", region_code="global"):
        return False

    latest = (
        db.query(PipelineCreditServiceVersion)
        .filter(PipelineCreditServiceVersion.service_code == "vault.slot")
        .filter(PipelineCreditServiceVersion.region_code == "global")
        .order_by(PipelineCreditServiceVersion.version.desc(), PipelineCreditServiceVersion.id.desc())
        .first()
    )
    row = PipelineCreditServiceVersion(
        service_code="vault.slot",
        service_label=SERVICE_DEFINITIONS["vault.slot"]["label"],
        region_code="global",
        version=int(latest.version) + 1 if latest else 1,
        pricing_mode="fixed_credits",
        credit_cost=Decimal("20.00"),
        cash_reference_amount=None,
        cash_reference_currency=None,
        duration_days=30,
        unit_label=SERVICE_DEFINITIONS["vault.slot"]["unit_label"],
        status="active",
        terms_json=_json(
            {
                "operator_configured": True,
                "scope": "vault_pilot",
                "pilot_shop_id": int(shop_id),
                "pilot_owner_id": int(owner_user_id),
                "pilot_duration_days": 30,
                "pilot_credit_deduction": "0.00",
                "designed_positions": 6,
                "released_positions": int(VAULT_RELEASED_PILOT_POSITIONS),
            }
        ),
        created_by_user_id=int(owner_user_id),
        created_at=_now(),
    )
    db.add(row)
    db.commit()
    return True


def ensure_shop_subscription_pilot_service(
    db: Session,
    *,
    actor_user_id: int,
) -> bool:
    if not shop_subscription_pilot_enabled():
        return False
    if active_service_version(db, service_code=SHOP_SUBSCRIPTION_SERVICE_CODE, region_code="global"):
        return False
    row = PipelineCreditServiceVersion(
        service_code=SHOP_SUBSCRIPTION_SERVICE_CODE,
        service_label=SERVICE_DEFINITIONS[SHOP_SUBSCRIPTION_SERVICE_CODE]["label"],
        region_code="global",
        version=1,
        pricing_mode="fixed_credits",
        credit_cost=Decimal("10.00"),
        cash_reference_amount=None,
        cash_reference_currency=None,
        duration_days=30,
        unit_label=SERVICE_DEFINITIONS[SHOP_SUBSCRIPTION_SERVICE_CODE]["unit_label"],
        status="active",
        terms_json=_json(
            {
                "operator_configured": True,
                "pilot_only": True,
                "pilot_charge_mode": "credit_debit",
                "internal_credit_only": True,
                "credit_market": "global",
            }
        ),
        created_by_user_id=int(actor_user_id),
        created_at=_now(),
    )
    db.add(row)
    db.commit()
    return True


def ensure_spotlight_credit_pilot_service(
    db: Session,
    *,
    actor_user_id: int,
) -> bool:
    if not spotlight_credit_pilot_enabled():
        return False
    if active_service_version(db, service_code="spotlight.credit", region_code="global"):
        return False
    row = PipelineCreditServiceVersion(
        service_code="spotlight.credit",
        service_label=SERVICE_DEFINITIONS["spotlight.credit"]["label"],
        region_code="global",
        version=1,
        pricing_mode="fixed_credits",
        credit_cost=Decimal("1.00"),
        cash_reference_amount=None,
        cash_reference_currency=None,
        duration_days=1,
        unit_label=SERVICE_DEFINITIONS["spotlight.credit"]["unit_label"],
        status="active",
        terms_json=_json(
            {
                "operator_configured": True,
                "pilot_only": True,
                "pilot_charge_mode": "credit_debit",
                "internal_credit_only": True,
                "credit_market": "global",
            }
        ),
        created_by_user_id=int(actor_user_id),
        created_at=_now(),
    )
    db.add(row)
    db.commit()
    return True


def pricing_catalogue(
    db: Session,
    *,
    region_code: str = "global",
    currency: str = "GBP",
) -> dict[str, Any]:
    region = "global"
    resolved_currency = _clean(currency, "GBP").upper()
    policy = active_pricing_policy(db, region_code=region, currency=resolved_currency)
    packs = latest_acquisition_packs(db)
    for pack in packs:
        row = (
            db.query(PipelineCreditAcquisitionPackVersion)
            .filter(PipelineCreditAcquisitionPackVersion.id == int(pack["id"]))
            .first()
        )
        metrics = acquisition_pack_metrics_for_row(db, row) if row else None
        if metrics:
            pack["base_cash_amount"] = f"{metrics['base_cash_amount']:.2f}"
            pack["minimum_cash_amount"] = f"{metrics['minimum_cash_amount']:.2f}"
            pack["price_percent_of_base"] = f"{metrics['price_percent_of_base']:.2f}"
            pack["pricing_policy_version"] = int(metrics["policy_version"])
    services = [
        _service_out(
            active_service_version(db, service_code=service_code, region_code="global"),
            definition,
            service_code,
        )
        for service_code, definition in SERVICE_DEFINITIONS.items()
    ]
    spotlight_history = []
    spotlight_terms = normalize_spotlight_terms()
    spotlight_rows = (
        db.query(PipelineCreditServiceVersion)
        .filter(PipelineCreditServiceVersion.service_code == "paid_spotlight.day")
        .filter(PipelineCreditServiceVersion.region_code == "global")
        .order_by(PipelineCreditServiceVersion.version.desc(), PipelineCreditServiceVersion.id.desc())
        .all()
    )
    for spotlight_row in spotlight_rows:
        try:
            row_terms = normalize_spotlight_terms(json.loads(spotlight_row.terms_json or "{}"))
        except (TypeError, ValueError, SpotlightTermsError):
            row_terms = None
        if row_terms is not None and not spotlight_history:
            spotlight_terms = row_terms
        spotlight_history.append(
            {
                "id": int(spotlight_row.id),
                "version": int(spotlight_row.version),
                "status": spotlight_row.status,
                "created_at": spotlight_row.created_at.isoformat() if spotlight_row.created_at else None,
                "terms": row_terms,
                "valid": row_terms is not None,
            }
        )
    return {
        "ok": True,
        "region_code": region,
        "currency": resolved_currency,
        "pricing_policy": _pricing_policy_out(policy),
        "services": services,
        "commercial_control": serialize_commercial_control(current_commercial_control(db)),
        "acquisition_packs": packs,
        "spotlight_terms": spotlight_terms,
        "spotlight_terms_history": spotlight_history,
        "acquisition_pricing_rules": {
            "minimum_price_percent_of_base": f"{REGIONAL_PRICE_FLOOR_PERCENT:.2f}",
            "maximum_price_percent_of_base": f"{REGIONAL_PRICE_CEILING_PERCENT:.2f}",
            "default_gbp_credits_per_pound": f"{DEFAULT_GBP_CREDITS_PER_POUND:.4f}",
            "adjustment_surface": "Command Centre > Pipeline Credit Pricing",
        },
        "market_protection": {
            "enabled": True,
            "ledger_provenance": "immutable_credit_market_on_every_entry",
            "service_market_source": "operator_configured_service_price",
            "ordinary_user_transfers_enabled": False,
            "creator_cashout_from_pipeline_credits": False,
            "refund_mode": "original_pack_currency_recorded_not_disbursed",
        },
        "acquisition_checkout_connected": bool(pipeline_credit_stripe_enabled()),
        "acquisition_instruction_connected": True,
        "acquisition_boundary": (
            "Versioned cash-backed acquisition instructions use the canonical bank reconciliation path. "
            "Stripe checkout is available only when the isolated Stripe feature switch and authorised credentials are enabled."
            if pipeline_credit_stripe_enabled()
            else "Online checkout and automatic collection are not connected by this catalogue."
        ),
        "service_region_code": "global",
        "boundary": CUSTOMER_SERVICE_CREDIT_BOUNDARY,
    }


def set_pricing_policy(
    db: Session,
    *,
    region_code: str,
    currency: str,
    credits_per_currency_unit: Any,
    actor_user_id: int,
) -> PipelineCreditPricingPolicy:
    region = "global"
    resolved_currency = _clean(currency, "GBP").upper()
    rate = _decimal(credits_per_currency_unit, quant=RATE_QUANT, field="credits_per_currency_unit")
    current = active_pricing_policy(db, region_code=region, currency=resolved_currency)
    next_version = int(current.version) + 1 if current else 1
    if current:
        current.status = "retired"
        db.add(current)

    row = PipelineCreditPricingPolicy(
        region_code=region,
        currency=resolved_currency,
        version=next_version,
        credits_per_currency_unit=rate,
        status="active",
        created_by_user_id=int(actor_user_id),
        created_at=_now(),
    )
    db.add(row)
    db.flush()

    conversion_rows = (
        db.query(PipelineCreditServiceVersion)
        .filter(PipelineCreditServiceVersion.region_code == region)
        .filter(PipelineCreditServiceVersion.status == "active")
        .filter(PipelineCreditServiceVersion.pricing_mode == "conversion")
        .filter(PipelineCreditServiceVersion.cash_reference_currency == resolved_currency)
        .all()
    )
    for service in conversion_rows:
        if service.cash_reference_amount is None:
            continue
        service.status = "retired"
        db.add(service)
        next_service_version = int(service.version) + 1
        db.add(
            PipelineCreditServiceVersion(
                service_code=service.service_code,
                service_label=service.service_label,
                region_code=service.region_code,
                version=next_service_version,
                pricing_mode="conversion",
                credit_cost=(Decimal(str(service.cash_reference_amount)) * rate).quantize(CREDIT_QUANT, rounding=ROUND_HALF_UP),
                cash_reference_amount=service.cash_reference_amount,
                cash_reference_currency=resolved_currency,
                duration_days=int(service.duration_days),
                unit_label=service.unit_label,
                status="active",
                terms_json=_json(
                    {
                        "pricing_policy_version": int(row.version),
                        "credit_market": _configured_service_market(service),
                    }
                ),
                created_by_user_id=int(actor_user_id),
                created_at=_now(),
            )
        )
    db.commit()
    db.refresh(row)
    return row


def set_service_price(
    db: Session,
    *,
    service_code: str,
    region_code: str,
    pricing_mode: str,
    credit_cost: Any = None,
    cash_reference_amount: Any = None,
    cash_reference_currency: str = "GBP",
    duration_days: Optional[int] = None,
    unit_label: Optional[str] = None,
    credit_market: str = "global",
    terms: Optional[dict[str, Any]] = None,
    actor_user_id: int,
) -> PipelineCreditServiceVersion:
    code = _clean(service_code).lower()
    definition = SERVICE_DEFINITIONS.get(code)
    if not definition:
        raise PipelineCreditCommerceError("unknown_service", "Unknown Pipeline Credit service code")
    region = "global"
    configured_market = _credit_market(credit_market)
    mode = _clean(pricing_mode, "fixed_credits").lower()
    if mode not in {"fixed_credits", "conversion", "storage_byte_retention"}:
        raise PipelineCreditCommerceError(
            "invalid_pricing_mode",
            "pricing_mode must be fixed_credits, conversion, or storage_byte_retention",
        )
    if mode == "storage_byte_retention" and code not in {STORAGE_SERVICE_CODE, VAULT_PREVIEW_SERVICE_CODE}:
        raise PipelineCreditCommerceError(
            "invalid_pricing_mode",
            "storage_byte_retention is only valid for retained file storage",
        )

    cash_amount: Optional[Decimal] = None
    cash_currency: Optional[str] = None
    pricing_policy_version: Optional[int] = None
    safe_terms = dict(terms or {}) if isinstance(terms, dict) else {}
    if code == "paid_spotlight.day":
        try:
            normalized_spotlight_terms = normalize_spotlight_terms(safe_terms)
        except SpotlightTermsError as exc:
            raise PipelineCreditCommerceError(exc.code, str(exc)) from exc
        if terms:
            if normalized_spotlight_terms["approval_status"] != "approved":
                raise PipelineCreditCommerceError(
                    "spotlight_terms_not_approved",
                    "Only approved Spotlight terms can be published; drafts remain preview-only.",
                )
            if normalized_spotlight_terms["effective_date"] and date.fromisoformat(normalized_spotlight_terms["effective_date"]) > date.today():
                raise PipelineCreditCommerceError(
                    "spotlight_terms_future_dated",
                    "Future-dated Spotlight publication is not supported; publish on or after the effective date.",
                )
        else:
            normalized_spotlight_terms["approval_status"] = "approved"
        safe_terms = {"spotlight": normalized_spotlight_terms}
    if mode == "storage_byte_retention":
        required_fields = (
            "storage_rate_per_gib_day",
            "provider_operation_cost",
        )
        if code == STORAGE_SERVICE_CODE:
            required_fields = required_fields + ("margin_percent", "minimum_credit_cost")
        else:
            required_fields = required_fields + ("gsn_hosting_cost",)
        for field in required_fields:
            if field not in safe_terms:
                raise PipelineCreditCommerceError(
                    "storage_pricing_not_configured",
                    f"{field} is required for retained file storage pricing",
                )
        try:
            rate = Decimal(str(safe_terms["storage_rate_per_gib_day"]))
            operation_cost = Decimal(str(safe_terms["provider_operation_cost"]))
            margin_percent = Decimal(str(safe_terms.get("margin_percent", "0")))
            minimum_cost = Decimal(str(safe_terms.get("minimum_credit_cost", "0.01")))
            hosting_cost = Decimal(str(safe_terms.get("gsn_hosting_cost", "0")))
        except (InvalidOperation, ValueError) as exc:
            raise PipelineCreditCommerceError(
                "storage_pricing_not_configured",
                "Storage pricing terms must be numeric",
            ) from exc
        if min(rate, operation_cost, margin_percent, hosting_cost) < 0 or (
            code == STORAGE_SERVICE_CODE and minimum_cost <= 0
        ):
            raise PipelineCreditCommerceError(
                "storage_pricing_not_configured",
                "Storage pricing terms cannot be negative and minimum_credit_cost must be positive",
            )
        if rate == 0 and operation_cost == 0 and (code == STORAGE_SERVICE_CODE or hosting_cost == 0):
            raise PipelineCreditCommerceError(
                "storage_pricing_not_configured",
                "Storage pricing needs a positive storage rate or provider operation cost",
            )
        resolved_credit_cost = (
            minimum_cost.quantize(CREDIT_QUANT, rounding=ROUND_HALF_UP)
            if code == STORAGE_SERVICE_CODE
            else Decimal("0.01")
        )
    elif mode == "fixed_credits":
        resolved_credit_cost = _decimal(credit_cost, field="credit_cost")
    else:
        cash_amount = _decimal(cash_reference_amount, field="cash_reference_amount")
        cash_currency = _clean(cash_reference_currency, "GBP").upper()
        policy = active_pricing_policy(db, region_code="global", currency=cash_currency)
        if not policy:
            raise PipelineCreditCommerceError(
                "pricing_policy_not_configured",
                f"Set the global {cash_currency} Pipeline Credit conversion first",
            )
        resolved_credit_cost = (
            cash_amount * Decimal(str(policy.credits_per_currency_unit))
        ).quantize(CREDIT_QUANT, rounding=ROUND_HALF_UP)
        pricing_policy_version = int(policy.version)

    current = active_service_version(db, service_code=code, region_code="global")
    next_version = int(current.version) + 1 if current else 1
    if current:
        current.status = "retired"
        db.add(current)

    row = PipelineCreditServiceVersion(
        service_code=code,
        service_label=definition["label"],
        region_code="global",
        version=next_version,
        pricing_mode=mode,
        credit_cost=resolved_credit_cost,
        cash_reference_amount=cash_amount,
        cash_reference_currency=cash_currency,
        duration_days=max(1, int(duration_days or definition["duration_days"])),
        unit_label=_clean(unit_label, definition["unit_label"]),
        status="active",
        terms_json=_json(
            {
                "operator_configured": True,
                "pricing_policy_version": pricing_policy_version,
                "credit_market": configured_market,
                **(
                    {"storage_pricing": safe_terms}
                    if mode == "storage_byte_retention"
                    else safe_terms
                ),
            }
        ),
        created_by_user_id=int(actor_user_id),
        created_at=_now(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def customer_credit_status(db: Session, *, user_id: int, region_code: str = "global") -> dict[str, Any]:
    region = "global"
    onboarding_grant = ensure_shop_onboarding_grant(db, user_id=int(user_id))
    db.commit()
    account = get_pipeline_credit_account(
        db,
        owner_type="user",
        owner_user_id=int(user_id),
        account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
    )
    entries = (
        db.query(PipelineCreditLedgerEntry)
        .filter(PipelineCreditLedgerEntry.account_id == int(account.id))
        .order_by(PipelineCreditLedgerEntry.id.desc())
        .limit(20)
        .all()
        if account
        else []
    )
    return {
        "ok": True,
        "configured": account is not None,
        "account": serialize_pipeline_credit_account(db, account)
        if account
        else {
            "id": None,
            "account_key": f"{ACCOUNT_PURPOSE_CUSTOMER}:user:{int(user_id)}",
            "account_purpose": ACCOUNT_PURPOSE_CUSTOMER,
            "owner_type": "user",
            "owner_user_id": int(user_id),
            "clan_id": None,
            "sponsor_ref": None,
            "currency": "PC",
            "pricing_region": region,
            "status": "not_opened",
            "balance": "0.00",
            "created_at": None,
            "updated_at": None,
            "boundary": CUSTOMER_SERVICE_CREDIT_BOUNDARY,
        },
        "entries": [serialize_pipeline_credit_entry(entry) for entry in entries],
        "boundary": CUSTOMER_SERVICE_CREDIT_BOUNDARY,
        "onboarding_grant": {
            "granted": bool(onboarding_grant.get("granted")),
            "amount": f"{Decimal(str(onboarding_grant.get('amount', '0.00'))).quantize(CREDIT_QUANT):.2f}",
            "entry_id": onboarding_grant.get("entry_id"),
        },
    }


def _validate_service_context(
    db: Session,
    *,
    actor_user_id: int,
    service_code: str,
    quantity: int,
    context: dict[str, Any],
) -> dict[str, Any]:
    definition = SERVICE_DEFINITIONS[service_code]
    if quantity < 1 or quantity > int(definition["max_quantity"]):
        raise PipelineCreditCommerceError(
            "invalid_quantity",
            f"Quantity must be between 1 and {int(definition['max_quantity'])}",
        )
    if service_code == "paid_spotlight.day":
        try:
            safe_context = validate_spotlight_quote_context(
                db,
                actor_user_id=int(actor_user_id),
                quantity=int(quantity),
                context=context,
            )
        except SpotlightCommercialError as exc:
            raise PipelineCreditCommerceError(exc.code, str(exc)) from exc
        control_metadata = context.get("_pipeline_credit_control")
        if isinstance(control_metadata, dict):
            safe_context["_pipeline_credit_control"] = {
                "version": control_metadata.get("version"),
                "lifecycle_status": control_metadata.get("lifecycle_status"),
            }
        if context.get("_pipeline_credit_internal_pilot") is True:
            safe_context["_pipeline_credit_internal_pilot"] = True
        return safe_context
    if service_code == STORAGE_SERVICE_CODE:
        try:
            safe_context = validate_storage_context(context)
        except StorageRetentionError as exc:
            raise PipelineCreditCommerceError(exc.code, str(exc)) from exc
        control_metadata = context.get("_pipeline_credit_control")
        if isinstance(control_metadata, dict):
            safe_context["_pipeline_credit_control"] = {
                "version": control_metadata.get("version"),
                "lifecycle_status": control_metadata.get("lifecycle_status"),
            }
        return safe_context
    if service_code == VAULT_PREVIEW_SERVICE_CODE:
        try:
            safe_context = validate_vault_preview_context(context)
        except StorageRetentionError as exc:
            raise PipelineCreditCommerceError(exc.code, str(exc)) from exc
        control_metadata = context.get("_pipeline_credit_control")
        if isinstance(control_metadata, dict):
            safe_context["_pipeline_credit_control"] = {
                "version": control_metadata.get("version"),
                "lifecycle_status": control_metadata.get("lifecycle_status"),
            }
        return safe_context
    if service_code in ENTITLEMENT_SERVICE_DEFINITIONS:
        return _validate_entitlement_service_context(
            db,
            actor_user_id=int(actor_user_id),
            service_code=service_code,
            context=context,
        )
    if service_code != "vault.slot":
        if not bool(definition.get("connected")):
            raise PipelineCreditCommerceError(
                "service_not_connected",
                f"{definition['label']} is catalogued but its credit-funded delivery is not connected yet",
            )
        return context

    control_metadata = context.get("_pipeline_credit_control")
    if isinstance(control_metadata, dict) and control_metadata.get("lifecycle_status") == "pilot":
        if quantity > int(VAULT_RELEASED_PILOT_POSITIONS):
            raise PipelineCreditCommerceError(
                "vault_pilot_capacity_locked",
                f"The Vault pilot releases only {int(VAULT_RELEASED_PILOT_POSITIONS)} position.",
            )

    shop_id = int(context.get("shop_id") or 0)
    if shop_id <= 0:
        raise PipelineCreditCommerceError("shop_required", "shop_id is required for a Vault quote")
    shop = db.get(MarketplaceShop, shop_id)
    if not shop or int(getattr(shop, "owner_user_id", 0) or 0) != int(actor_user_id):
        raise PipelineCreditCommerceError("shop_owner_required", "Only the shop owner can activate Vault blocks")
    clan_id = int(getattr(shop, "clan_id", 0) or 0)
    scoped_pilot = vault_pilot_enabled_for_shop(
        shop_id=int(shop.id), owner_user_id=int(actor_user_id)
    )
    control_metadata = context.get("_pipeline_credit_control")
    global_pilot = isinstance(control_metadata, dict) and control_metadata.get("lifecycle_status") == "pilot"
    if (scoped_pilot or global_pilot) and quantity > int(VAULT_RELEASED_PILOT_POSITIONS):
        raise PipelineCreditCommerceError(
            "vault_pilot_capacity_locked",
            f"The Vault pilot releases only {int(VAULT_RELEASED_PILOT_POSITIONS)} position.",
        )
    if scoped_pilot and _clean(context.get("hosting_period"), "month").lower() != "month":
        raise PipelineCreditCommerceError(
            "vault_pilot_period_locked",
            "The free Vault pilot releases a 30-day hosting period.",
        )
    require_domain_vault_enabled(
        db,
        clan_id=clan_id,
        actor_user_id=int(actor_user_id),
    )
    expire_vault_blocks(db, shop_id=int(shop.id))
    blocks = ensure_vault_blocks(db, shop_id=int(shop.id))
    available_blocks = sum(
        1
        for block in blocks
        if int(getattr(block, "slot_number", 0) or 0) <= VAULT_RELEASED_PILOT_POSITIONS
        and _clean(getattr(block, "state", None), "inactive") in {"inactive", "expired"}
    )
    if quantity > available_blocks:
        raise PipelineCreditCommerceError(
            "vault_capacity_unavailable",
            f"Vault has {available_blocks} available block{'' if available_blocks == 1 else 's'} right now",
        )
    safe_context = {"shop_id": int(shop.id), "clan_id": clan_id}
    if isinstance(control_metadata, dict):
        safe_context["_pipeline_credit_control"] = {
            "version": control_metadata.get("version"),
            "lifecycle_status": control_metadata.get("lifecycle_status"),
        }
    safe_context["_vault_pilot_enabled"] = scoped_pilot
    return safe_context


def _validate_entitlement_service_context(
    db: Session,
    *,
    actor_user_id: int,
    service_code: str,
    context: dict[str, Any],
) -> dict[str, Any]:
    safe_context = dict(context)
    shop_id = int(safe_context.get("shop_id") or 0)
    clan_id = int(safe_context.get("clan_id") or 0)
    domain_id = int(safe_context.get("community_domain_id") or 0)

    if service_code in {"paid_repost.reach", "spotlight.credit"}:
        if shop_id <= 0:
            raise PipelineCreditCommerceError("shop_required", "shop_id is required for this shop promotion service")
        shop = db.get(MarketplaceShop, shop_id)
        if not shop or int(getattr(shop, "owner_user_id", 0) or 0) != int(actor_user_id):
            raise PipelineCreditCommerceError("shop_owner_required", "Only the shop owner can purchase this shop promotion service")
        safe_context["clan_id"] = int(getattr(shop, "clan_id", 0) or 0)
        safe_context["shop_id"] = shop_id
        return safe_context

    if service_code == "merchant_verification.period":
        if shop_id > 0:
            shop = db.get(MarketplaceShop, shop_id)
            if not shop or int(getattr(shop, "owner_user_id", 0) or 0) != int(actor_user_id):
                raise PipelineCreditCommerceError("shop_owner_required", "Only the shop owner can purchase Merchant Verification")
            safe_context["clan_id"] = int(getattr(shop, "clan_id", 0) or 0)
        return safe_context

    if service_code == "community_domain.period":
        if domain_id <= 0:
            raise PipelineCreditCommerceError("community_domain_required", "community_domain_id is required for Community Domain")
        domain = db.get(CommunityDomain, domain_id)
        if not domain or int(getattr(domain, "owner_user_id", 0) or 0) != int(actor_user_id):
            raise PipelineCreditCommerceError("community_domain_owner_required", "Only the Community Domain owner can activate it")
        if _clean(getattr(domain, "status", None), "draft").lower() in {"closed", "suspended"}:
            raise PipelineCreditCommerceError("community_domain_unavailable", "This Community Domain cannot be activated")
        domain_clan_id = int(getattr(domain, "clan_id", 0) or 0)
        if clan_id > 0 and domain_clan_id > 0 and clan_id != domain_clan_id:
            raise PipelineCreditCommerceError("community_domain_scope_mismatch", "The Community Domain does not belong to this community")
        safe_context["clan_id"] = domain_clan_id or clan_id
        safe_context["community_domain_id"] = domain_id
        return safe_context

    if service_code == SHOP_SUBSCRIPTION_SERVICE_CODE:
        if shop_id <= 0:
            raise PipelineCreditCommerceError("shop_required", "shop_id is required for a shop subscription")
        shop = db.get(MarketplaceShop, shop_id)
        if not shop or int(getattr(shop, "owner_user_id", 0) or 0) != int(actor_user_id):
            raise PipelineCreditCommerceError("shop_owner_required", "Only the shop owner can activate this shop subscription")
        safe_context["shop_id"] = shop_id
        safe_context["clan_id"] = int(getattr(shop, "clan_id", 0) or 0)
        return safe_context

    if clan_id <= 0:
        raise PipelineCreditCommerceError("clan_required", f"clan_id is required for {SERVICE_DEFINITIONS[service_code]['label']}")
    membership = (
        db.query(ClanMembership)
        .filter(ClanMembership.clan_id == clan_id)
        .filter(ClanMembership.user_id == int(actor_user_id))
        .filter(ClanMembership.left_at.is_(None))
        .first()
    )
    if membership is None or _clean(getattr(membership, "role", None)).lower() != "admin":
        raise PipelineCreditCommerceError("community_admin_required", "Only a community admin can purchase this service")
    safe_context["clan_id"] = clan_id
    return safe_context


def _activate_entitlement_service(
    db: Session,
    *,
    order: PipelineCreditServiceSpendOrder,
    actor_user_id: int,
    service: PipelineCreditServiceVersion,
    context: dict[str, Any],
    charged_credit_cost: Decimal,
) -> dict[str, Any]:
    definition = ENTITLEMENT_SERVICE_DEFINITIONS[order.service_code]
    feature_code = definition["feature_code"]
    scope_clan_id = int(context.get("clan_id") or 0) or None
    scope_shop_id = int(context.get("shop_id") or 0) or None
    domain_id = int(context.get("community_domain_id") or 0)
    if order.service_code == "community_domain.period" and domain_id > 0:
        domain = db.get(CommunityDomain, domain_id)
        if domain is None:
            raise PipelineCreditCommerceError("community_domain_required", "The quoted Community Domain no longer exists")
        if getattr(domain, "clan_id", None) is None and scope_clan_id is not None:
            domain.clan_id = scope_clan_id
            db.add(domain)
        previous_status = _clean(getattr(domain, "status", None), "draft")
        if previous_status.lower() in {"closed", "suspended"}:
            raise PipelineCreditCommerceError("community_domain_unavailable", "This Community Domain cannot be activated")
        domain.status = "active"
        db.add(domain)

    starts_at = None
    if order.service_code == SHOP_SUBSCRIPTION_SERVICE_CODE and scope_shop_id is not None:
        shop = db.get(MarketplaceShop, int(scope_shop_id))
        if shop is None or int(getattr(shop, "owner_user_id", 0) or 0) != int(actor_user_id):
            raise PipelineCreditCommerceError("shop_owner_required", "The shop subscription owner could not be verified")
        previous = shop_subscription_status(db, shop=shop)
        previous_expiry = previous.get("expires_at")
        if previous_expiry:
            try:
                parsed_expiry = datetime.fromisoformat(str(previous_expiry).replace("Z", "+00:00"))
                parsed_expiry = _aware(parsed_expiry)
                if parsed_expiry > _now():
                    starts_at = parsed_expiry
            except ValueError:
                starts_at = None
        shop.is_active = True
        db.add(shop)

    payment_reference = f"PIPELINE-CREDIT-SPEND-{int(order.id)}"
    entitlement = grant_or_extend_entitlement(
        db,
        owner_user_id=int(actor_user_id),
        clan_id=scope_clan_id,
        shop_id=scope_shop_id,
        feature_code=feature_code,
        plan_code=definition["plan_code"],
        quantity_total=int(order.quantity),
        duration_days=int(service.duration_days),
        starts_at=starts_at,
        payment_reference=payment_reference,
        commit=False,
        refresh=False,
    )
    return {
        "activated": 1,
        "entitlement_id": int(entitlement.id),
        "feature_code": feature_code,
        "quantity_total": int(entitlement.quantity_total),
        "expires_at": entitlement.expires_at.isoformat() if entitlement.expires_at else None,
        "charge_mode": "pilot_waived" if charged_credit_cost == Decimal("0.00") else "credit_debit",
        "delivery_engine": "feature_entitlement",
        "community_domain_id": domain_id or None,
    }


def issue_service_quote(
    db: Session,
    *,
    actor_user_id: int,
    service_code: str,
    quantity: int,
    region_code: str,
    context: Optional[dict[str, Any]],
    idempotency_key: str,
) -> PipelineCreditServiceQuote:
    code = _clean(service_code).lower()
    if code not in SERVICE_DEFINITIONS:
        raise PipelineCreditCommerceError("unknown_service", "Unknown Pipeline Credit service code")
    idem = _clean(idempotency_key)
    if len(idem) < 8:
        raise PipelineCreditCommerceError("idempotency_required", "idempotency_key must contain at least 8 characters")
    region = "global"
    control = serialize_commercial_control(current_commercial_control(db))
    requested_context = dict(context or {})
    scoped_vault_pilot = (
        code == "vault.slot"
        and vault_pilot_enabled_for_shop(
            shop_id=int(requested_context.get("shop_id") or 0),
            owner_user_id=int(actor_user_id),
        )
    )
    if not control["quotes_enabled"] and not scoped_vault_pilot:
        raise PipelineCreditCommerceError(
            "commercial_quotes_disabled",
            f"Pipeline Credit commercial quotes are {control['lifecycle_status']}",
        )
    service = active_service_version(db, service_code=code, region_code="global")
    if service is None and scoped_vault_pilot:
        service = PipelineCreditServiceVersion(
            service_code="vault.slot",
            service_label=SERVICE_DEFINITIONS["vault.slot"]["label"],
            region_code="global",
            version=1,
            pricing_mode="fixed_credits",
            credit_cost=Decimal("20.00"),
            cash_reference_amount=None,
            cash_reference_currency=None,
            duration_days=30,
            unit_label="30-day pilot position",
            status="active",
            terms_json=_json({
                "operator_configured": True,
                "pilot_only": True,
                "pilot_charge_mode": "zero_pipeline_credit_deduction",
                "credit_market": "global",
            }),
            created_by_user_id=int(actor_user_id),
            created_at=_now(),
        )
        db.add(service)
    if service is None and code == SHOP_SUBSCRIPTION_SERVICE_CODE:
        ensure_shop_subscription_pilot_service(
            db,
            actor_user_id=int(actor_user_id),
        )
        service = active_service_version(
            db,
            service_code=SHOP_SUBSCRIPTION_SERVICE_CODE,
            region_code="global",
        )
    if service is None and code == "spotlight.credit":
        ensure_spotlight_credit_pilot_service(
            db,
            actor_user_id=int(actor_user_id),
        )
        service = active_service_version(
            db,
            service_code="spotlight.credit",
            region_code="global",
        )
        db.flush()
    if not service:
        raise PipelineCreditCommerceError(
            "service_price_not_configured",
            f"The GSN operator has not configured the Pipeline Credit price for {SERVICE_DEFINITIONS[code]['label']}",
        )
    configured_market = _configured_service_market(service)
    requested_market = (context or {}).get("credit_market") or (context or {}).get("service_market_code")
    if requested_market is not None and _credit_market(requested_market) != configured_market:
        raise PipelineCreditCommerceError(
            "service_market_mismatch",
            f"This service is configured for the {configured_market} credit market",
        )
    safe_quantity = int(quantity or 0)
    safe_context = requested_context
    safe_context.pop("_pipeline_credit_control", None)
    safe_context["_pipeline_credit_control"] = {
        "version": control["version"],
        "lifecycle_status": control["lifecycle_status"],
    }
    if code == "paid_spotlight.day":
        try:
            service_terms = json.loads(service.terms_json or "{}")
            safe_context["_spotlight_terms"] = normalize_spotlight_terms(service_terms)
        except (TypeError, ValueError, SpotlightTermsError) as exc:
            message = str(exc) if isinstance(exc, SpotlightTermsError) else "The active Spotlight terms are not valid JSON"
            code_name = exc.code if isinstance(exc, SpotlightTermsError) else "invalid_spotlight_terms"
            raise PipelineCreditCommerceError(code_name, message) from exc
    if code == "paid_spotlight.day" and _service_internal_credit_only(service):
        safe_context["_pipeline_credit_internal_pilot"] = True
    safe_context = _validate_service_context(
        db,
        actor_user_id=int(actor_user_id),
        service_code=code,
        quantity=safe_quantity,
        context=safe_context,
    )
    safe_context["_pipeline_credit_market"] = configured_market
    request = {
        "actor_user_id": int(actor_user_id),
        "service_code": code,
        "quantity": safe_quantity,
        "region_code": region,
        "context": safe_context,
        "commercial_control": {
            "version": control["version"],
            "lifecycle_status": control["lifecycle_status"],
        },
    }
    fingerprint = _fingerprint(request)
    existing = (
        db.query(PipelineCreditServiceQuote)
        .filter(PipelineCreditServiceQuote.actor_user_id == int(actor_user_id))
        .filter(PipelineCreditServiceQuote.idempotency_key == idem)
        .first()
    )
    if existing:
        if existing.request_fingerprint != fingerprint:
            raise PipelineCreditCommerceError("idempotency_conflict", "This quote key was already used for different details")
        return existing

    account = get_or_create_pipeline_credit_account(
        db,
        owner_type="user",
        owner_user_id=int(actor_user_id),
        account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
        pricing_region=region,
        currency="PC",
    )
    if code in {SHOP_SUBSCRIPTION_SERVICE_CODE, "paid_spotlight.day"}:
        ensure_shop_onboarding_grant(db, user_id=int(actor_user_id))
    unit_cost = Decimal(str(service.credit_cost)).quantize(CREDIT_QUANT)
    if code == "paid_spotlight.day":
        unit_cost = Decimal(str(safe_context.get("pricing_band_credit_cost") or unit_cost)).quantize(CREDIT_QUANT)
    total_cost = (unit_cost * safe_quantity).quantize(CREDIT_QUANT)
    if code == STORAGE_SERVICE_CODE:
        try:
            storage_pricing = storage_pricing_for_service(service, safe_context)
        except StorageRetentionError as exc:
            raise PipelineCreditCommerceError(exc.code, str(exc)) from exc
        total_cost = Decimal(storage_pricing["total_credit_cost"]).quantize(CREDIT_QUANT)
        unit_cost = total_cost
        safe_context["_storage_pricing"] = storage_pricing
    elif code == VAULT_PREVIEW_SERVICE_CODE:
        try:
            preview_pricing = preview_pricing_for_service(service, safe_context)
        except StorageRetentionError as exc:
            raise PipelineCreditCommerceError(exc.code, str(exc)) from exc
        total_cost = Decimal(preview_pricing["total_credit_cost"]).quantize(CREDIT_QUANT)
        unit_cost = total_cost
        safe_context["_preview_pricing"] = preview_pricing
    row = PipelineCreditServiceQuote(
        quote_key=f"pcq_{secrets.token_urlsafe(24)}",
        actor_user_id=int(actor_user_id),
        account_id=int(account.id),
        service_version_id=int(service.id),
        service_code=code,
        region_code=region,
        quantity=safe_quantity,
        unit_credit_cost=unit_cost,
        total_credit_cost=total_cost,
        context_json=_json(safe_context),
        status=(
            "issued"
            if control["lifecycle_status"] in {"pilot", "enforced"} or scoped_vault_pilot
            else "shadow"
        ),
        expires_at=_now() + timedelta(minutes=QUOTE_LIFETIME_MINUTES),
        idempotency_key=idem,
        request_fingerprint=fingerprint,
        spent_order_id=None,
        created_at=_now(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def quote_out(db: Session, row: PipelineCreditServiceQuote) -> dict[str, Any]:
    balance = pipeline_credit_balance(db, account_id=int(row.account_id))
    total = Decimal(str(row.total_credit_cost)).quantize(CREDIT_QUANT)
    service = db.get(PipelineCreditServiceVersion, int(row.service_version_id))
    try:
        context = json.loads(row.context_json or "{}")
    except (TypeError, ValueError):
        context = {}
    credit_market = _credit_market(
        context.get("_pipeline_credit_market") if isinstance(context, dict) else None
    )
    market_balance = pipeline_credit_market_balances(db, account_id=int(row.account_id)).get(
        credit_market,
        Decimal("0.00"),
    )
    control_metadata = context.get("_pipeline_credit_control") if isinstance(context, dict) else {}
    if not isinstance(control_metadata, dict):
        control_metadata = {}
    commercial_status = _clean(control_metadata.get("lifecycle_status"), "research").lower()
    commercial_version = control_metadata.get("version")
    try:
        commercial_version = int(commercial_version) if commercial_version is not None else None
    except (TypeError, ValueError):
        commercial_version = None
    scoped_vault_pilot = (
        row.service_code == "vault.slot"
        and isinstance(context, dict)
        and context.get("_vault_pilot_enabled") is True
    )
    pilot_only_service = False
    if service:
        try:
            service_terms = json.loads(service.terms_json or "{}")
        except (TypeError, ValueError):
            service_terms = {}
        pilot_only_service = isinstance(service_terms, dict) and service_terms.get("pilot_only") is True
    pilot_waived = _service_pilot_waived(
        service,
        commercial_status=commercial_status,
        scoped_vault_pilot=scoped_vault_pilot,
    )
    charged_total = Decimal("0.00") if pilot_waived else total
    storage_pricing = (
        context.get("_storage_pricing") or context.get("_preview_pricing")
        if isinstance(context, dict)
        else None
    )
    return {
        "quote_key": row.quote_key,
        "service_code": row.service_code,
        "service_version_id": int(row.service_version_id),
        "service_version": int(service.version) if service else None,
        "region_code": row.region_code,
        "quantity": int(row.quantity),
        "unit_credit_cost": f"{Decimal(str(row.unit_credit_cost)).quantize(CREDIT_QUANT):.2f}",
        "total_credit_cost": f"{total:.2f}",
        "balance": f"{balance:.2f}",
        "credit_market": credit_market,
        "market_balance": f"{market_balance:.2f}",
        "resulting_balance": f"{max(Decimal('0.00'), market_balance - charged_total):.2f}",
        "has_sufficient_balance": pilot_waived or market_balance >= total,
        "status": row.status,
        "commercial_status": (
            "pilot" if pilot_only_service and scoped_vault_pilot and commercial_status != "pilot"
            else "vault_pilot" if scoped_vault_pilot and commercial_status != "pilot"
            else commercial_status
        ),
        "commercial_control_version": commercial_version,
        "spendable": row.status == "issued" and (commercial_status in {"pilot", "enforced"} or scoped_vault_pilot),
        "charge_mode": "pilot_waived" if pilot_waived else "credit_debit",
        "charged_credit_cost": f"{charged_total:.2f}",
        "storage_pricing": storage_pricing if isinstance(storage_pricing, dict) else None,
        "expires_at": row.expires_at.isoformat() if row.expires_at else None,
        "boundary": CUSTOMER_SERVICE_CREDIT_BOUNDARY,
    }


def spend_service_quote(
    db: Session,
    *,
    actor_user_id: int,
    quote_key: str,
    idempotency_key: str,
) -> PipelineCreditServiceSpendOrder:
    quote_value = _clean(quote_key)
    idem = _clean(idempotency_key)
    if len(idem) < 8:
        raise PipelineCreditCommerceError("idempotency_required", "idempotency_key must contain at least 8 characters")
    request_fingerprint = _fingerprint(
        {"actor_user_id": int(actor_user_id), "quote_key": quote_value}
    )
    existing = (
        db.query(PipelineCreditServiceSpendOrder)
        .filter(PipelineCreditServiceSpendOrder.idempotency_key == idem)
        .first()
    )
    if existing:
        if existing.request_fingerprint != request_fingerprint:
            raise PipelineCreditCommerceError("idempotency_conflict", "This spend key was already used for another quote")
        return existing

    quote = (
        db.query(PipelineCreditServiceQuote)
        .filter(PipelineCreditServiceQuote.quote_key == quote_value)
        .with_for_update()
        .first()
    )
    if not quote or int(quote.actor_user_id) != int(actor_user_id):
        raise PipelineCreditCommerceError("quote_not_found", "Pipeline Credit quote not found")
    prior_order = (
        db.query(PipelineCreditServiceSpendOrder)
        .filter(PipelineCreditServiceSpendOrder.quote_id == int(quote.id))
        .first()
    )
    if prior_order:
        return prior_order
    try:
        context = json.loads(quote.context_json or "{}")
    except (TypeError, ValueError):
        context = {}
    control_metadata = context.get("_pipeline_credit_control") if isinstance(context, dict) else {}
    scoped_vault_pilot = (
        quote.service_code == "vault.slot"
        and isinstance(context, dict)
        and context.get("_vault_pilot_enabled") is True
        and vault_pilot_enabled_for_shop(
            shop_id=int(context.get("shop_id") or 0),
            owner_user_id=int(actor_user_id),
        )
    )
    current_control = serialize_commercial_control(current_commercial_control(db))
    if not current_control["spends_enabled"] and not scoped_vault_pilot:
        raise PipelineCreditCommerceError(
            "commercial_enforcement_disabled",
            "Pipeline Credit commercial enforcement is not enabled",
        )
    quoted_commercial_status = (
        _clean(control_metadata.get("lifecycle_status")).lower()
        if isinstance(control_metadata, dict)
        else ""
    )
    if quoted_commercial_status not in {"pilot", "enforced"} and not scoped_vault_pilot:
        raise PipelineCreditCommerceError(
            "shadow_quote_not_spendable",
            "This quote was created in a non-spendable commercial mode",
        )
    if not scoped_vault_pilot and quoted_commercial_status != current_control["lifecycle_status"]:
        raise PipelineCreditCommerceError(
            "commercial_control_changed",
            "Pipeline Credit commercial control changed; request a fresh quote",
        )
    if quote.status != "issued":
        raise PipelineCreditCommerceError("quote_not_available", "This Pipeline Credit quote is no longer available")
    if _aware(quote.expires_at) <= _now():
        quote.status = "expired"
        db.add(quote)
        db.commit()
        raise PipelineCreditCommerceError("quote_expired", "This Pipeline Credit quote has expired; request a fresh quote")

    account = get_or_create_pipeline_credit_account(
        db,
        owner_type="user",
        owner_user_id=int(actor_user_id),
        account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
        pricing_region="global",
        currency="PC",
    )
    if int(account.id) != int(quote.account_id):
        raise PipelineCreditCommerceError("account_mismatch", "The quote does not belong to this Pipeline Credit account")

    service = db.get(PipelineCreditServiceVersion, int(quote.service_version_id))
    if not service:
        raise PipelineCreditCommerceError("service_version_missing", "The quoted service version is unavailable")
    pilot_waived = _service_pilot_waived(
        service,
        commercial_status=quoted_commercial_status,
        scoped_vault_pilot=scoped_vault_pilot,
    )
    charged_credit_cost = Decimal("0.00") if pilot_waived else quote.total_credit_cost
    order = PipelineCreditServiceSpendOrder(
        actor_user_id=int(actor_user_id),
        account_id=int(account.id),
        quote_id=int(quote.id),
        service_version_id=int(quote.service_version_id),
        service_code=quote.service_code,
        quantity=int(quote.quantity),
        total_credit_cost=charged_credit_cost,
        status="pending",
        idempotency_key=idem,
        request_fingerprint=request_fingerprint,
        created_at=_now(),
    )
    db.add(order)
    db.flush()

    context = json.loads(quote.context_json or "{}")
    credit_market = _credit_market(context.get("_pipeline_credit_market"))
    if quote.service_code == "paid_spotlight.day" and not pilot_waived:
        if context.get("_pipeline_credit_internal_pilot") is not True:
            try:
                require_spotlight_payment_operations_enabled()
                require_spotlight_pilot_entitlement(
                    db,
                    user_id=int(actor_user_id),
                    clan_id=int(context.get("clan_id") or 0),
                    funding_classification=str(context.get("funding_classification") or "merchant_paid"),
                )
            except SpotlightCommercialAccessError as exc:
                raise PipelineCreditCommerceError(exc.code, str(exc)) from exc
    spotlight_booking = None
    if quote.service_code == "paid_spotlight.day":
        try:
            spotlight_booking = reserve_spotlight_booking(
                db,
                quote=quote,
                order=order,
                actor_user_id=int(actor_user_id),
                context=context,
            )
        except SpotlightCommercialError as exc:
            raise PipelineCreditCommerceError(exc.code, str(exc)) from exc

    if quote.service_code == "paid_spotlight.day" and spotlight_booking is None:
        raise PipelineCreditCommerceError("spotlight_booking_missing", "The Spotlight reservation was not created")
    if (
        quote.service_code == "paid_spotlight.day"
        and spotlight_booking is not None
        and not pilot_waived
        and str(spotlight_booking.funding_classification) in {"merchant_paid", "sponsor_funded"}
    ):
        restored_credit_amount = Decimal(str(
            db.query(func.coalesce(func.sum(SpotlightCommercialServiceCreditApplication.credit_amount), 0))
            .filter(SpotlightCommercialServiceCreditApplication.replacement_booking_id == int(spotlight_booking.id))
            .filter(SpotlightCommercialServiceCreditApplication.status == "active")
            .scalar() or 0
        )).quantize(CREDIT_QUANT)
        cash_backed_credit_amount = max(
            Decimal(str(charged_credit_cost)).quantize(CREDIT_QUANT) - restored_credit_amount,
            Decimal("0.00"),
        )
        if cash_backed_credit_amount > Decimal("0.00"):
            try:
                apply_cash_backing_to_spend(
                    db,
                    spend_order=order,
                    booking=spotlight_booking,
                    credit_amount=cash_backed_credit_amount,
                    credit_market=credit_market,
                )
            except PipelineCreditAcquisitionError as exc:
                raise PipelineCreditCommerceError(exc.code, str(exc)) from exc

    ledger = None
    if not pilot_waived:
        if quote.service_code == VAULT_PREVIEW_SERVICE_CODE:
            require_vault_payment_operations_enabled()
        elif quote.service_code != "paid_spotlight.day" and not _service_internal_credit_only(service):
            require_payment_operations_enabled()
        try:
            ledger = debit_pipeline_credits(
                db,
                account_id=int(account.id),
                account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
                amount=quote.total_credit_cost,
                workflow_key=f"service.{quote.service_code}",
                idempotency_key=f"pipeline-credit-service-spend:{int(order.id)}",
                reference_type="service_spend_order",
                reference_id=str(int(order.id)),
                note=f"GSN service debit for {quote.service_code}",
                created_by_user_id=int(actor_user_id),
                meta={
                    "quote_id": int(quote.id),
                    "service_version_id": int(quote.service_version_id),
                    "quantity": int(quote.quantity),
                    "credit_market": credit_market,
                },
                credit_market=credit_market,
                commit=False,
            )
        except InsufficientPipelineCreditError as exc:
            raise PipelineCreditCommerceError("insufficient_credits", "You do not have enough Pipeline Credits for this quote") from exc
        except PipelineCreditError as exc:
            raise PipelineCreditCommerceError("credit_debit_failed", str(exc)) from exc

        remaining_balance = pipeline_credit_balance(db, account_id=int(account.id))
        if remaining_balance <= shop_low_balance_threshold():
            ensure_notification(
                db,
                user_id=int(actor_user_id),
                kind="pipeline_credit.low_balance",
                title="Your Pipeline Credit is running low",
                message=(
                    f"You have {remaining_balance:.2f} Pipeline Credits left. "
                    "Recharge before your shop or Spotlight service needs renewal."
                ),
                action_url="/app/finance?lane=pipeline-credits",
                action_label="Recharge Pipeline Credit",
                commit=False,
                refresh=False,
            )

    if quote.service_code == "paid_spotlight.day":
        reconcile_spotlight_booking_settlement(
            db,
            booking_id=int(spotlight_booking.id),
            actor_user_id=int(actor_user_id),
            commit=False,
        )
        delivery = spotlight_booking_report(db, booking_id=int(spotlight_booking.id))
        delivery["commercial_status"] = quoted_commercial_status
        delivery["charge_mode"] = "pilot_waived" if pilot_waived else "credit_debit"
        delivery["quoted_credit_cost"] = f"{Decimal(str(quote.total_credit_cost)).quantize(CREDIT_QUANT):.2f}"
        delivery["charged_credit_cost"] = f"{Decimal(str(charged_credit_cost)).quantize(CREDIT_QUANT):.2f}"
        delivery_reference_type = "spotlight_commercial_booking"
        delivery_reference_id = str(int(spotlight_booking.id))
    elif quote.service_code in ENTITLEMENT_SERVICE_DEFINITIONS:
        delivery = _activate_entitlement_service(
            db,
            order=order,
            actor_user_id=int(actor_user_id),
            service=service,
            context=context,
            charged_credit_cost=charged_credit_cost,
        )
        delivery["commercial_status"] = quoted_commercial_status
        delivery["quoted_credit_cost"] = f"{Decimal(str(quote.total_credit_cost)).quantize(CREDIT_QUANT):.2f}"
        delivery["charged_credit_cost"] = f"{Decimal(str(charged_credit_cost)).quantize(CREDIT_QUANT):.2f}"
        delivery_reference_type = "feature_entitlement"
        delivery_reference_id = str(delivery["entitlement_id"])
    elif quote.service_code in {STORAGE_SERVICE_CODE, VAULT_PREVIEW_SERVICE_CODE}:
        try:
            if quote.service_code == VAULT_PREVIEW_SERVICE_CODE:
                context["_storage_service_code"] = VAULT_PREVIEW_SERVICE_CODE
            delivery = activate_storage_lease_after_spend(
                db,
                order=order,
                actor_user_id=int(actor_user_id),
                service=service,
                context=context,
                charged_credit_cost=charged_credit_cost,
            )
        except StorageRetentionError as exc:
            raise PipelineCreditCommerceError(exc.code, str(exc)) from exc
        delivery["commercial_status"] = quoted_commercial_status
        delivery["charge_mode"] = "pilot_waived" if pilot_waived else "credit_debit"
        delivery["quoted_credit_cost"] = f"{Decimal(str(quote.total_credit_cost)).quantize(CREDIT_QUANT):.2f}"
        delivery["charged_credit_cost"] = f"{Decimal(str(charged_credit_cost)).quantize(CREDIT_QUANT):.2f}"
        delivery_reference_type = "pipeline_credit_storage_lease"
        delivery_reference_id = str(delivery["lease_id"])
    elif quote.service_code != "vault.slot":
        raise PipelineCreditCommerceError("service_not_connected", "This service delivery is not connected yet")
    else:
        delivery = activate_vault_order_from_pipeline_credit(
            db,
            shop_id=int(context.get("shop_id") or 0),
            owner_user_id=int(actor_user_id),
            clan_id=int(context.get("clan_id") or 0) or None,
            slot_count=int(quote.quantity),
            total_credit_cost=charged_credit_cost,
            service_version=int(service.version),
            payment_reference=(
                f"PC-PILOT-WAIVER-{int(order.id)}"
                if pilot_waived
                else f"PC-SPEND-{int(order.id)}"
            ),
            duration_days=int(service.duration_days),
            charge_mode="pilot_waived" if pilot_waived else "credit_debit",
        )
        delivery["commercial_status"] = quoted_commercial_status
        delivery["charge_mode"] = "pilot_waived" if pilot_waived else "credit_debit"
        delivery["quoted_credit_cost"] = f"{Decimal(str(quote.total_credit_cost)).quantize(CREDIT_QUANT):.2f}"
        delivery["charged_credit_cost"] = f"{Decimal(str(charged_credit_cost)).quantize(CREDIT_QUANT):.2f}"
        delivery_reference_type = "vault_order"
        delivery_reference_id = str(delivery["vault_order_id"])

    order.status = "completed"
    order.ledger_entry_id = int(ledger.id) if ledger is not None else None
    order.delivery_reference_type = delivery_reference_type
    order.delivery_reference_id = delivery_reference_id
    order.result_json = _json(delivery)
    order.completed_at = _now()
    quote.status = "spent"
    quote.spent_order_id = int(order.id)
    db.add(order)
    db.add(quote)
    db.commit()
    db.refresh(order)
    return order


def spend_out(db: Session, row: PipelineCreditServiceSpendOrder) -> dict[str, Any]:
    result: dict[str, Any] = {}
    if row.result_json:
        try:
            parsed = json.loads(row.result_json)
            if isinstance(parsed, dict):
                result = parsed
        except Exception:
            result = {}
    balance = pipeline_credit_balance(db, account_id=int(row.account_id))
    return {
        "order_id": int(row.id),
        "service_code": row.service_code,
        "service_version_id": int(row.service_version_id),
        "quantity": int(row.quantity),
        "total_credit_cost": f"{Decimal(str(row.total_credit_cost)).quantize(CREDIT_QUANT):.2f}",
        "balance": f"{balance:.2f}",
        "status": row.status,
        "delivery_reference_type": row.delivery_reference_type,
        "delivery_reference_id": row.delivery_reference_id,
        "result": result,
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
        "boundary": CUSTOMER_SERVICE_CREDIT_BOUNDARY,
    }
