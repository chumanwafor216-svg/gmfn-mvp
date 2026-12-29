from __future__ import annotations

import json
from decimal import Decimal
from typing import Any

from sqlalchemy.orm import Session

from app.db.pipeline_credit_models import PipelineCreditAcquisitionPackVersion


UK_COUNTRY_CODES = frozenset({"GB", "UK"})
UK_CREDITS_PER_POUND = Decimal("50.00")
UK_SUPPORTED_PACKS = {
    Decimal("1.00"): Decimal("50.00"),
    Decimal("10.00"): Decimal("500.00"),
}


class UkPipelineCreditPolicyError(ValueError):
    pass


def _country_codes(row: PipelineCreditAcquisitionPackVersion) -> set[str]:
    try:
        values = json.loads(row.country_codes_json or "[]")
    except (TypeError, ValueError):
        return set()
    return {str(value).strip().upper() for value in values if str(value).strip()}


def validate_uk_pack(row: PipelineCreditAcquisitionPackVersion) -> dict[str, Any]:
    if str(row.currency).upper() != "GBP":
        raise UkPipelineCreditPolicyError("uk_pipeline_credit_pack_currency_invalid")
    if not (_country_codes(row) & UK_COUNTRY_CODES):
        raise UkPipelineCreditPolicyError("uk_pipeline_credit_pack_market_invalid")
    cash = Decimal(str(row.cash_amount)).quantize(Decimal("0.01"))
    credits = Decimal(str(row.credit_quantity)).quantize(Decimal("0.01"))
    expected = UK_SUPPORTED_PACKS.get(cash)
    if expected is None or credits != expected or credits != (cash * UK_CREDITS_PER_POUND):
        raise UkPipelineCreditPolicyError("uk_pipeline_credit_pack_rate_invalid")
    return {
        "pack_version_id": int(row.id),
        "pack_code": str(row.pack_code),
        "cash_amount": f"{cash:.2f}",
        "currency": "GBP",
        "credit_quantity": f"{credits:.2f}",
        "credits_per_pound": f"{UK_CREDITS_PER_POUND:.2f}",
        "payment_methods": {
            "bank_transfer": True,
            "stripe": cash >= Decimal("10.00"),
        },
        "award_rule": "Award exactly once only after verified payment; never on checkout return.",
        "account_boundary": "Credits are awarded to the purchaser's correct regional Pipeline Credit account; merchant sales and community funds are separate.",
    }


def uk_pipeline_credit_catalogue(db: Session) -> dict[str, Any]:
    rows = (
        db.query(PipelineCreditAcquisitionPackVersion)
        .filter(PipelineCreditAcquisitionPackVersion.currency == "GBP")
        .filter(PipelineCreditAcquisitionPackVersion.lifecycle_status.in_(("pilot", "enforced")))
        .order_by(PipelineCreditAcquisitionPackVersion.cash_amount.asc(), PipelineCreditAcquisitionPackVersion.version.desc())
        .all()
    )
    items: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []
    seen: set[Decimal] = set()
    for row in rows:
        try:
            item = validate_uk_pack(row)
        except UkPipelineCreditPolicyError as exc:
            rejected.append({"pack_version_id": int(row.id), "reason": str(exc)})
            continue
        cash = Decimal(str(row.cash_amount)).quantize(Decimal("0.01"))
        if cash in seen:
            continue
        seen.add(cash)
        items.append(item)
    return {
        "region": "GB",
        "currency": "GBP",
        "configured": bool(items),
        "items": items,
        "rejected_pack_versions": rejected,
        "boundary": "Catalogue only. Existing acquisition orders, bank reconciliation and verified-provider award logic remain authoritative; this endpoint does not charge or award credits.",
    }
