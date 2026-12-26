from __future__ import annotations

from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


DEFAULT_SPOTLIGHT_TERMS: dict[str, Any] = {
    "schema_version": 2,
    "approval_status": "draft",
    "effective_date": None,
    "standard_credit_cost": "1.00",
    "external_multiplier": "2.00",
    "opportunities_per_package": 30,
    "regional_timezone": "Europe/London",
    "viewer_daily_cap": 3,
    "overall_paid_exposure_limit": None,
    "frequency": {
        "daily_cap": 3,
        "window_days": 1,
        "longer_window_days": 7,
        "longer_window_cap": None,
    },
    "dayparts": [
        {
            "code": "morning",
            "label": "Off-peak",
            "band": "off_peak",
            "start": "05:00",
            "end": "12:00",
            "opportunities": 10,
            "credit_cost": "1.00",
            "capacity_limit": 10,
        },
        {
            "code": "afternoon",
            "label": "Standard",
            "band": "standard",
            "start": "12:00",
            "end": "18:00",
            "opportunities": 10,
            "credit_cost": "1.00",
            "capacity_limit": 10,
        },
        {
            "code": "evening",
            "label": "Peak",
            "band": "peak",
            "start": "18:00",
            "end": "00:00",
            "opportunities": 10,
            "credit_cost": "1.00",
            "capacity_limit": 10,
        },
    ],
    "cost_parameters": {
        "delivery_cost_per_package": None,
        "processing_cost_per_package": None,
        "support_cost_per_package": None,
        "owner_share_percent": None,
    },
}

SUPPORTED_APPROVAL_STATUSES = frozenset({"draft", "pending_review", "approved", "retired"})
SUPPORTED_BANDS = frozenset({"off_peak", "standard", "peak"})
DAYPART_CODES = ("morning", "afternoon", "evening")


class SpotlightTermsError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _decimal(value: Any, *, field: str, allow_none: bool = False) -> str | None:
    if value is None and allow_none:
        return None
    try:
        parsed = Decimal(str(value))
    except (InvalidOperation, ValueError) as exc:
        raise SpotlightTermsError("invalid_spotlight_terms", f"{field} must be numeric") from exc
    if parsed < 0:
        raise SpotlightTermsError("invalid_spotlight_terms", f"{field} cannot be negative")
    return f"{parsed:.2f}"


def _integer(value: Any, *, field: str, minimum: int = 1) -> int:
    try:
        parsed = int(value)
    except (TypeError, ValueError) as exc:
        raise SpotlightTermsError("invalid_spotlight_terms", f"{field} must be an integer") from exc
    if parsed < minimum:
        raise SpotlightTermsError("invalid_spotlight_terms", f"{field} must be at least {minimum}")
    return parsed


def _clock(value: Any, *, field: str) -> str:
    text = str(value or "").strip()
    try:
        hour, minute = (int(part) for part in text.split(":", 1))
    except (TypeError, ValueError) as exc:
        raise SpotlightTermsError("invalid_spotlight_terms", f"{field} must be HH:MM") from exc
    if hour not in range(24) or minute not in range(60):
        raise SpotlightTermsError("invalid_spotlight_terms", f"{field} must be a valid clock time")
    return f"{hour:02d}:{minute:02d}"


def _clock_minutes(value: str) -> int:
    hour, minute = (int(part) for part in value.split(":", 1))
    return hour * 60 + minute


def _copy_defaults() -> dict[str, Any]:
    return {
        **DEFAULT_SPOTLIGHT_TERMS,
        "frequency": dict(DEFAULT_SPOTLIGHT_TERMS["frequency"]),
        "dayparts": [dict(row) for row in DEFAULT_SPOTLIGHT_TERMS["dayparts"]],
        "cost_parameters": dict(DEFAULT_SPOTLIGHT_TERMS["cost_parameters"]),
    }


def normalize_spotlight_terms(value: Any = None) -> dict[str, Any]:
    source = value if isinstance(value, dict) else {}
    if isinstance(source.get("spotlight"), dict):
        source = source["spotlight"]
    defaults = _copy_defaults()
    approval_status = str(source.get("approval_status", defaults["approval_status"])).strip().lower()
    if approval_status not in SUPPORTED_APPROVAL_STATUSES:
        raise SpotlightTermsError("invalid_spotlight_terms", "approval_status is not supported")

    effective_date = source.get("effective_date", defaults["effective_date"])
    if effective_date:
        try:
            effective_date = date.fromisoformat(str(effective_date)).isoformat()
        except ValueError as exc:
            raise SpotlightTermsError("invalid_spotlight_terms", "effective_date must be YYYY-MM-DD") from exc

    standard_credit_cost = _decimal(
        source.get("standard_credit_cost", defaults["standard_credit_cost"]),
        field="standard_credit_cost",
    )
    daypart_rows = source.get("dayparts", defaults["dayparts"])
    if "dayparts" not in source:
        daypart_rows = [dict(row, credit_cost=standard_credit_cost) for row in daypart_rows]
    if not isinstance(daypart_rows, list) or len(daypart_rows) != len(DAYPART_CODES):
        raise SpotlightTermsError("invalid_spotlight_terms", "dayparts must contain morning, afternoon and evening")
    by_code = {str(row.get("code")): row for row in daypart_rows if isinstance(row, dict)}
    if set(by_code) != set(DAYPART_CODES):
        raise SpotlightTermsError("invalid_spotlight_terms", "dayparts must contain each supported daypart exactly once")

    normalized_dayparts: list[dict[str, Any]] = []
    for default_row in defaults["dayparts"]:
        row = by_code[default_row["code"]]
        band = str(row.get("band", default_row["band"])).strip().lower()
        if band not in SUPPORTED_BANDS:
            raise SpotlightTermsError("invalid_spotlight_terms", f"Unsupported Spotlight band: {band}")
        normalized_dayparts.append(
            {
                "code": default_row["code"],
                "label": str(row.get("label", default_row["label"])).strip()[:80] or default_row["label"],
                "band": band,
                "start": _clock(row.get("start", default_row["start"]), field=f"{default_row['code']}.start"),
                "end": _clock(row.get("end", default_row["end"]), field=f"{default_row['code']}.end"),
                "opportunities": _integer(row.get("opportunities", default_row["opportunities"]), field=f"{default_row['code']}.opportunities"),
                "credit_cost": _decimal(row.get("credit_cost", standard_credit_cost), field=f"{default_row['code']}.credit_cost"),
                "capacity_limit": _integer(row.get("capacity_limit", default_row["capacity_limit"]), field=f"{default_row['code']}.capacity_limit"),
            }
        )

    opportunities_per_package = _integer(
        source.get("opportunities_per_package", defaults["opportunities_per_package"]),
        field="opportunities_per_package",
    )
    if sum(row["opportunities"] for row in normalized_dayparts) != opportunities_per_package:
        raise SpotlightTermsError("invalid_spotlight_terms", "daypart opportunities must equal opportunities_per_package")
    frequency_source = source.get("frequency") if isinstance(source.get("frequency"), dict) else {}
    frequency = {
        "daily_cap": _integer(frequency_source.get("daily_cap", source.get("viewer_daily_cap", defaults["viewer_daily_cap"])), field="frequency.daily_cap"),
        "window_days": _integer(frequency_source.get("window_days", defaults["frequency"]["window_days"]), field="frequency.window_days"),
        "longer_window_days": _integer(frequency_source.get("longer_window_days", defaults["frequency"]["longer_window_days"]), field="frequency.longer_window_days"),
    }
    longer_window_cap = frequency_source.get("longer_window_cap", defaults["frequency"]["longer_window_cap"])
    if longer_window_cap is not None and str(longer_window_cap).strip() == "":
        longer_window_cap = None
    if longer_window_cap is not None:
        longer_window_cap = _integer(longer_window_cap, field="frequency.longer_window_cap")
        if longer_window_cap < frequency["daily_cap"]:
            raise SpotlightTermsError("invalid_spotlight_terms", "frequency.longer_window_cap must not be below daily_cap")
    frequency["longer_window_cap"] = longer_window_cap
    if frequency["longer_window_days"] < frequency["window_days"]:
        raise SpotlightTermsError("invalid_spotlight_terms", "frequency.longer_window_days must not be shorter than window_days")
    costs_source = source.get("cost_parameters") if isinstance(source.get("cost_parameters"), dict) else {}
    cost_parameters = {
        key: _decimal(costs_source.get(key, defaults["cost_parameters"][key]), field=f"cost_parameters.{key}", allow_none=True)
        for key in defaults["cost_parameters"]
    }
    owner_share = cost_parameters["owner_share_percent"]
    if owner_share is not None and Decimal(owner_share) > Decimal("100.00"):
        raise SpotlightTermsError("invalid_spotlight_terms", "owner_share_percent cannot exceed 100")
    exposure_limit = source.get("overall_paid_exposure_limit", defaults["overall_paid_exposure_limit"])
    if exposure_limit is not None and str(exposure_limit).strip() == "":
        exposure_limit = None
    if exposure_limit is not None:
        exposure_limit = _integer(exposure_limit, field="overall_paid_exposure_limit")
    regional_timezone = str(source.get("regional_timezone", defaults["regional_timezone"])).strip()[:80] or defaults["regional_timezone"]
    try:
        ZoneInfo(regional_timezone)
    except ZoneInfoNotFoundError as exc:
        raise SpotlightTermsError("invalid_spotlight_terms", "regional_timezone must be a valid IANA timezone") from exc
    intervals = []
    for row in normalized_dayparts:
        start_minutes = _clock_minutes(row["start"])
        end_minutes = _clock_minutes(row["end"])
        if end_minutes == 0:
            end_minutes = 24 * 60
        if end_minutes <= start_minutes:
            raise SpotlightTermsError("invalid_spotlight_terms", f"{row['code']} must end after it starts")
        intervals.append((start_minutes, end_minutes, row["code"]))
    intervals.sort()
    for previous, current in zip(intervals, intervals[1:]):
        if current[0] < previous[1]:
            raise SpotlightTermsError("invalid_spotlight_terms", "Spotlight daypart windows must not overlap")
    return {
        "schema_version": _integer(source.get("schema_version", defaults["schema_version"]), field="schema_version"),
        "approval_status": approval_status,
        "effective_date": effective_date,
        "standard_credit_cost": standard_credit_cost,
        "external_multiplier": _decimal(source.get("external_multiplier", defaults["external_multiplier"]), field="external_multiplier"),
        "opportunities_per_package": opportunities_per_package,
        "regional_timezone": regional_timezone,
        "viewer_daily_cap": frequency["daily_cap"],
        "overall_paid_exposure_limit": exposure_limit,
        "frequency": frequency,
        "dayparts": normalized_dayparts,
        "cost_parameters": cost_parameters,
    }


def spotlight_terms_from_service_terms(value: Any = None) -> dict[str, Any]:
    return normalize_spotlight_terms(value)


def spotlight_terms_for_band(terms: dict[str, Any], band: Any = None) -> dict[str, Any]:
    requested = str(band or "standard").strip().lower()
    if requested not in SUPPORTED_BANDS:
        raise SpotlightTermsError("invalid_spotlight_band", "pricing_band must be off_peak, standard or peak")
    rows = [row for row in terms["dayparts"] if row["band"] == requested]
    if not rows:
        raise SpotlightTermsError("invalid_spotlight_band", f"No daypart is configured for the {requested} band")
    return {
        "band": requested,
        "credit_cost": terms["standard_credit_cost"] if requested == "standard" else rows[0]["credit_cost"],
        "dayparts": rows,
    }
