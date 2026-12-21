from __future__ import annotations

import os
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any, Optional

from sqlalchemy import and_, exists, or_
from sqlalchemy.orm import Session

from app.db.models import FeatureEntitlement, MarketplaceShop
from app.db.pipeline_credit_models import PipelineCreditLedgerEntry
from app.services.feature_entitlements_service import get_active_entitlements
from app.services.pipeline_credit_service import (
    ACCOUNT_PURPOSE_CUSTOMER,
    allocate_pipeline_credits,
    get_pipeline_credit_account,
)


SHOP_SUBSCRIPTION_SERVICE_CODE = "shop.subscription"
SHOP_SUBSCRIPTION_FEATURE_CODE = "shop_subscription"
SHOP_SUBSCRIPTION_PLAN_CODE = "pipeline_credit_shop_subscription_month"
SHOP_SUBSCRIPTION_DURATION_DAYS = 30
SHOP_ONBOARDING_GRANT_REFERENCE_TYPE = "shop_onboarding_pipeline_credit_grant"
SHOP_ONBOARDING_GRANT_WORKFLOW = "pipeline_credit.shop_onboarding_grant"
SHOP_LOW_BALANCE_KIND = "pipeline_credit.low_balance"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _decimal_env(name: str, default: str) -> Decimal:
    try:
        value = Decimal(str(os.getenv(name, default))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError):
        value = Decimal(default).quantize(Decimal("0.01"))
    return max(Decimal("0.00"), value)


def shop_onboarding_grant_amount() -> Decimal:
    return _decimal_env("GSN_SHOP_ONBOARDING_GRANT_PC", "150.00")


def shop_low_balance_threshold() -> Decimal:
    return _decimal_env("GSN_SHOP_LOW_BALANCE_THRESHOLD_PC", "10.00")


def shop_subscription_required() -> bool:
    return str(os.getenv("GSN_SHOP_SUBSCRIPTION_REQUIRED", "0") or "0").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


def shop_subscription_pilot_enabled() -> bool:
    return str(os.getenv("GSN_SHOP_SUBSCRIPTION_PILOT_ENABLED", "0") or "0").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


def spotlight_credit_pilot_enabled() -> bool:
    return str(os.getenv("GSN_SPOTLIGHT_PC_PILOT_ENABLED", "0") or "0").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


def ensure_shop_onboarding_grant(db: Session, *, user_id: int) -> dict[str, Any]:
    if not (shop_subscription_required() or shop_subscription_pilot_enabled()):
        return {"granted": False, "amount": Decimal("0.00"), "entry_id": None}
    account = get_pipeline_credit_account(
        db,
        owner_type="user",
        owner_user_id=int(user_id),
        account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
    )
    if account is not None:
        existing_entry = (
            db.query(PipelineCreditLedgerEntry)
            .filter(PipelineCreditLedgerEntry.account_id == int(account.id))
            .filter(PipelineCreditLedgerEntry.reference_type == SHOP_ONBOARDING_GRANT_REFERENCE_TYPE)
            .first()
        )
        if existing_entry is not None:
            return {
                "granted": False,
                "amount": Decimal(str(existing_entry.credit_amount)).quantize(Decimal("0.01")),
                "entry_id": int(existing_entry.id),
            }
        if (
            db.query(PipelineCreditLedgerEntry)
            .filter(PipelineCreditLedgerEntry.account_id == int(account.id))
            .first()
            is not None
        ):
            return {"granted": False, "amount": Decimal("0.00"), "entry_id": None}

    amount = shop_onboarding_grant_amount()
    entry = allocate_pipeline_credits(
        db,
        amount=amount,
        owner_type="user",
        owner_user_id=int(user_id),
        currency="PC",
        account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
        workflow_key=SHOP_ONBOARDING_GRANT_WORKFLOW,
        reference_type=SHOP_ONBOARDING_GRANT_REFERENCE_TYPE,
        reference_id=str(int(user_id)),
        idempotency_key=f"shop-onboarding-grant:user:{int(user_id)}",
        note="GSN pilot onboarding grant for the first shop and service experience",
        created_by_user_id=int(user_id),
        meta={"pilot_only": True, "grant_amount_pc": f"{amount:.2f}"},
        commit=False,
    )
    return {"granted": True, "amount": amount, "entry_id": int(entry.id)}


def shop_subscription_status(
    db: Session,
    *,
    shop: MarketplaceShop,
    now: Optional[datetime] = None,
) -> dict[str, Any]:
    current = now or _now()
    rows = (
        db.query(FeatureEntitlement)
        .filter(
            FeatureEntitlement.shop_id == int(shop.id),
            FeatureEntitlement.owner_user_id == int(shop.owner_user_id),
            FeatureEntitlement.feature_code == SHOP_SUBSCRIPTION_FEATURE_CODE,
        )
        .order_by(FeatureEntitlement.expires_at.desc(), FeatureEntitlement.id.desc())
        .all()
    )
    if not rows:
        legacy_active = bool(getattr(shop, "is_active", False))
        return {
            "status": "legacy_active" if legacy_active else "not_activated",
            "discoverable": legacy_active,
            "subscription_required": not legacy_active,
            "starts_at": None,
            "expires_at": None,
            "feature_code": SHOP_SUBSCRIPTION_FEATURE_CODE,
        }

    for row in rows:
        expires_at = _aware(row.expires_at)
        if row.status == "active" and row.revoked_at is None and (
            expires_at is None or expires_at > current
        ):
            return {
                "status": "active",
                "discoverable": bool(getattr(shop, "is_active", False)),
                "subscription_required": True,
                "starts_at": row.starts_at.isoformat() if row.starts_at else None,
                "expires_at": expires_at.isoformat() if expires_at else None,
                "feature_code": SHOP_SUBSCRIPTION_FEATURE_CODE,
                "entitlement_id": int(row.id),
            }

    latest = rows[0]
    return {
        "status": "revoked" if latest.revoked_at is not None else "expired",
        "discoverable": False,
        "subscription_required": True,
        "starts_at": latest.starts_at.isoformat() if latest.starts_at else None,
        "expires_at": _aware(latest.expires_at).isoformat() if latest.expires_at else None,
        "feature_code": SHOP_SUBSCRIPTION_FEATURE_CODE,
        "entitlement_id": int(latest.id),
    }


def shop_is_discoverable(db: Session, *, shop: MarketplaceShop) -> bool:
    return bool(shop_subscription_status(db, shop=shop).get("discoverable"))


def shop_discovery_filter(db: Session, *, now: Optional[datetime] = None):
    current = now or _now()
    subscription_exists = exists().where(
        and_(
            FeatureEntitlement.shop_id == MarketplaceShop.id,
            FeatureEntitlement.owner_user_id == MarketplaceShop.owner_user_id,
            FeatureEntitlement.feature_code == SHOP_SUBSCRIPTION_FEATURE_CODE,
        )
    )
    active_subscription_exists = exists().where(
        and_(
            FeatureEntitlement.shop_id == MarketplaceShop.id,
            FeatureEntitlement.owner_user_id == MarketplaceShop.owner_user_id,
            FeatureEntitlement.feature_code == SHOP_SUBSCRIPTION_FEATURE_CODE,
            FeatureEntitlement.status == "active",
            FeatureEntitlement.revoked_at.is_(None),
            or_(
                FeatureEntitlement.expires_at.is_(None),
                FeatureEntitlement.expires_at > current,
            ),
        )
    )
    return and_(
        MarketplaceShop.is_active.is_(True),
        or_(~subscription_exists, active_subscription_exists),
    )


def shop_subscription_context(db: Session, *, shop: MarketplaceShop) -> dict[str, Any]:
    return shop_subscription_status(db, shop=shop)
