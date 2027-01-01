from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, field_validator


ROLE_CODES = {
    "manufactures",
    "sells",
    "repairs",
    "installs",
    "delivers",
    "rents",
    "teaches_trains",
    "professional_service",
    "other",
}
SCOPE_TYPES = {"locality", "region", "country", "remote"}
AVAILABILITY_STATUSES = {"available", "on_request", "unavailable", "unspecified"}


def _clean_text(value: object, *, field: str, maximum: int, required: bool = False) -> str | None:
    if value is None:
        if required:
            raise ValueError(f"{field} is required")
        return None
    if not isinstance(value, str):
        raise ValueError(f"{field} must be text")
    cleaned = " ".join(value.split())
    if required and not cleaned:
        raise ValueError(f"{field} is required")
    if len(cleaned) > maximum:
        raise ValueError(f"{field} is too long")
    return cleaned or None


class MemberCapabilityInput(BaseModel):
    description: str = Field(..., min_length=2, max_length=240)
    role_code: str = Field(default="other", max_length=32)
    clan_id: Optional[int] = Field(default=None, gt=0)
    concept_id: Optional[int] = Field(default=None, gt=0)
    concept_public_id: Optional[str] = Field(default=None, max_length=64)
    taxonomy_release_id: Optional[int] = Field(default=None, gt=0)
    availability_status: str = "unspecified"
    available_from: Optional[datetime] = None
    available_until: Optional[datetime] = None
    coverage_scope_type: str = "remote"
    country_code: Optional[str] = Field(default=None, max_length=2)
    region_name: Optional[str] = Field(default=None, max_length=120)
    locality_name: Optional[str] = Field(default=None, max_length=120)

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: object) -> str:
        return _clean_text(value, field="description", maximum=240, required=True) or ""

    @field_validator("role_code", mode="before")
    @classmethod
    def validate_role(cls, value: object) -> str:
        cleaned = _clean_text(value, field="role_code", maximum=32) or "other"
        if cleaned not in ROLE_CODES:
            raise ValueError("role_code is not supported")
        return cleaned

    @field_validator("availability_status", mode="before")
    @classmethod
    def validate_availability(cls, value: object) -> str:
        cleaned = _clean_text(value, field="availability_status", maximum=20) or "unspecified"
        if cleaned not in AVAILABILITY_STATUSES:
            raise ValueError("availability_status is not supported")
        return cleaned

    @field_validator("coverage_scope_type", mode="before")
    @classmethod
    def validate_scope(cls, value: object) -> str:
        cleaned = _clean_text(value, field="coverage_scope_type", maximum=20) or "remote"
        if cleaned not in SCOPE_TYPES:
            raise ValueError("coverage_scope_type is not supported")
        return cleaned

    @field_validator("country_code", mode="before")
    @classmethod
    def normalize_country(cls, value: object) -> str | None:
        cleaned = _clean_text(value, field="country_code", maximum=2)
        return cleaned.upper() if cleaned else None

    @field_validator("region_name", "locality_name", mode="before")
    @classmethod
    def normalize_coverage_text(cls, value: object, info: object) -> str | None:
        return _clean_text(value, field=getattr(info, "field_name", "coverage"), maximum=120)


class MemberRecurringNeedInput(BaseModel):
    title: str = Field(..., min_length=2, max_length=180)
    description: Optional[str] = Field(default=None, max_length=500)
    category: Optional[str] = Field(default=None, max_length=80)
    area: Optional[str] = Field(default=None, max_length=120)
    cadence: Optional[str] = Field(default=None, max_length=40)
    clan_id: Optional[int] = Field(default=None, gt=0)
    seeking_suppliers: bool = False

    @field_validator("title", mode="before")
    @classmethod
    def clean_title(cls, value: object) -> str:
        return _clean_text(value, field="title", maximum=180, required=True) or ""

    @field_validator("description", "category", "area", "cadence", mode="before")
    @classmethod
    def clean_optional_text(cls, value: object, info: object) -> str | None:
        return _clean_text(value, field=getattr(info, "field_name", "value"), maximum=500)


class MemberCommerceProfilePatch(BaseModel):
    capabilities: list[MemberCapabilityInput] = Field(default_factory=list, max_length=20)
    recurring_needs: list[MemberRecurringNeedInput] = Field(default_factory=list, max_length=10)
    demand_opportunity_alerts_enabled: Optional[bool] = None


class SupplierSeekingOut(BaseModel):
    seeking_suppliers: bool
