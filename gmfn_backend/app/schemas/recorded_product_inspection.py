from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field, field_validator


def _text(value: Any, field_name: str) -> Any:
    if value is None or isinstance(value, str):
        return value
    raise ValueError(f"{field_name} must be text.")


class RecordedProductInspectionCreate(BaseModel):
    request_id: int = Field(..., ge=1)
    client_request_id: str = Field(..., min_length=8, max_length=80)
    response_id: Optional[int] = Field(default=None, ge=1)
    product_id: Optional[int] = Field(default=None, ge=1)
    protected_trade_id: Optional[int] = Field(default=None, ge=1)
    instruction: Optional[str] = Field(default=None, max_length=500)

    @field_validator("client_request_id", "instruction", mode="before")
    @classmethod
    def _reject_non_text(cls, value: Any, info: Any) -> Any:
        return _text(value, info.field_name)


class RecordedProductInspectionDecision(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=500)

    @field_validator("reason", mode="before")
    @classmethod
    def _reject_non_text(cls, value: Any, info: Any) -> Any:
        return _text(value, info.field_name)


class RecordedProductInspectionOut(BaseModel):
    id: int
    marketplace_request_id: int
    source_response_id: Optional[int] = None
    product_id: Optional[int] = None
    protected_trade_id: Optional[int] = None
    requesting_user_id: int
    seller_user_id: int
    client_request_id: str
    instruction: Optional[str] = None
    status: str
    media_status: str
    media_url: Optional[str] = None
    original_filename: Optional[str] = None
    mime_type: Optional[str] = None
    byte_size: Optional[int] = None
    duration_seconds: Optional[float] = None
    sha256: Optional[str] = None
    submitted_at: Optional[datetime] = None
    decided_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    created_at: datetime
