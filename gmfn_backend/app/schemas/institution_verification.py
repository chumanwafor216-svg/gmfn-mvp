from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class InstitutionVerificationRequestCreate(StrictModel):
    institution_profile_public_id: str = Field(min_length=2, max_length=64)
    holder_entered_name: str = Field(min_length=2, max_length=200)
    certificate_reference: str = Field(min_length=3, max_length=160)
    award_label: str = Field(min_length=2, max_length=200)
    program_label: Optional[str] = Field(default=None, max_length=200)
    issue_date: Optional[date] = None
    private_evidence_reference: Optional[str] = Field(default=None, max_length=500)
    purpose: str = Field(min_length=3, max_length=240)
    expires_in_days: int = Field(default=7, ge=1, le=30)


class InstitutionVerificationTaskResponse(StrictModel):
    response_type: Literal[
        "confirmed_issued",
        "not_confirmed",
        "unable_to_verify",
        "record_needs_correction",
    ]
    safe_reason_code: Optional[str] = Field(default=None, max_length=80)
    private_note: Optional[str] = Field(default=None, max_length=1000)


class InstitutionVerificationReviewAction(StrictModel):
    action: Literal["request_review", "resolve"]
    reason_code: str = Field(min_length=2, max_length=80)
    private_note: Optional[str] = Field(default=None, max_length=1000)
    resolution_type: Optional[
        Literal[
            "confirmed_issued",
            "not_confirmed",
            "unable_to_verify",
            "record_needs_correction",
            "withdrawn",
        ]
    ] = None

    @model_validator(mode="after")
    def validate_resolution(self):
        if self.action == "resolve" and self.resolution_type is None:
            raise ValueError("resolution_type is required when action is resolve.")
        if self.action == "request_review" and self.resolution_type is not None:
            raise ValueError("resolution_type is only allowed when action is resolve.")
        return self
