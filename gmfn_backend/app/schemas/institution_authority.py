from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class InstitutionClaimCreate(StrictModel):
    institution_profile_public_id: str = Field(min_length=2, max_length=64)
    claimant_title: str = Field(min_length=2, max_length=120)
    authority_basis: Literal[
        "owner",
        "director",
        "registrar",
        "authorised_representative",
        "other",
    ]
    evidence_type: Literal[
        "employment_letter",
        "board_resolution",
        "government_registry",
        "official_email",
        "other",
    ]
    evidence_summary: str = Field(min_length=10, max_length=1000)


class InstitutionClaimDecision(StrictModel):
    review_reference: Optional[str] = Field(default=None, max_length=160)
    reason_code: Optional[str] = Field(default=None, max_length=80)


class InstitutionOfficerInvite(StrictModel):
    officer_email: str = Field(min_length=3, max_length=320)
    scope: Literal["certificate_verification"] = "certificate_verification"
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.starts_at is not None and self.ends_at is not None and self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be later than starts_at.")
        return self


class InstitutionAuthorityStateChange(StrictModel):
    reason_code: Optional[str] = Field(default=None, max_length=80)
