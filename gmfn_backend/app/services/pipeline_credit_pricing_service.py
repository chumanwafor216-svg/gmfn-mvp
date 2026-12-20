from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.db.pipeline_credit_models import PipelineCreditAcquisitionPackVersion, PipelineCreditPricingPolicy


CREDIT_QUANT = Decimal("0.01")
RATE_QUANT = Decimal("0.0001")
DEFAULT_GBP_CREDITS_PER_POUND = Decimal("50.0000")
REGIONAL_PRICE_FLOOR_PERCENT = Decimal("10.00")
REGIONAL_PRICE_CEILING_PERCENT = Decimal("100.00")


class PipelineCreditPricingValidationError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def active_pricing_policy(
    db: Session,
    *,
    region_code: str = "global",
    currency: str = "GBP",
) -> Optional[PipelineCreditPricingPolicy]:
    return (
        db.query(PipelineCreditPricingPolicy)
        .filter(PipelineCreditPricingPolicy.region_code == str(region_code or "global").strip().lower())
        .filter(PipelineCreditPricingPolicy.currency == str(currency or "GBP").strip().upper())
        .filter(PipelineCreditPricingPolicy.status == "active")
        .order_by(PipelineCreditPricingPolicy.version.desc(), PipelineCreditPricingPolicy.id.desc())
        .first()
    )


def acquisition_pack_price_metrics(
    db: Session,
    *,
    currency: str,
    credit_quantity: Any,
    cash_amount: Any,
) -> dict[str, Decimal | int]:
    policy = active_pricing_policy(db, currency=currency)
    if policy is None:
        raise PipelineCreditPricingValidationError(
            "pricing_policy_not_configured",
            f"No active Pipeline Credit pricing policy is configured for {str(currency).strip().upper()}",
        )
    credits = Decimal(str(credit_quantity)).quantize(CREDIT_QUANT, rounding=ROUND_HALF_UP)
    cash = Decimal(str(cash_amount)).quantize(CREDIT_QUANT, rounding=ROUND_HALF_UP)
    rate = Decimal(str(policy.credits_per_currency_unit)).quantize(RATE_QUANT, rounding=ROUND_HALF_UP)
    if credits <= 0 or cash <= 0 or rate <= 0:
        raise PipelineCreditPricingValidationError(
            "invalid_acquisition_pricing",
            "Acquisition credits, cash amount and pricing rate must be greater than zero",
        )
    base_cash = (credits / rate).quantize(CREDIT_QUANT, rounding=ROUND_HALF_UP)
    minimum_cash = (base_cash * REGIONAL_PRICE_FLOOR_PERCENT / Decimal("100")).quantize(
        CREDIT_QUANT,
        rounding=ROUND_HALF_UP,
    )
    if cash < minimum_cash or cash > base_cash:
        raise PipelineCreditPricingValidationError(
            "acquisition_pack_price_out_of_bounds",
            (
                f"Acquisition pack cash must be between {minimum_cash:.2f} and {base_cash:.2f} "
                f"{str(currency).strip().upper()} ({REGIONAL_PRICE_FLOOR_PERCENT:.0f}% to "
                f"{REGIONAL_PRICE_CEILING_PERCENT:.0f}% of the policy-derived base price)"
            ),
        )
    return {
        "policy_version": int(policy.version),
        "credits_per_currency_unit": rate,
        "base_cash_amount": base_cash,
        "minimum_cash_amount": minimum_cash,
        "price_percent_of_base": (cash / base_cash * Decimal("100")).quantize(Decimal("0.01")),
    }


def acquisition_pack_metrics_for_row(
    db: Session,
    row: PipelineCreditAcquisitionPackVersion,
) -> Optional[dict[str, Decimal | int]]:
    try:
        return acquisition_pack_price_metrics(
            db,
            currency=row.currency,
            credit_quantity=row.credit_quantity,
            cash_amount=row.cash_amount,
        )
    except PipelineCreditPricingValidationError:
        return None
