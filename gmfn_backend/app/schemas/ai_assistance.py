from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class ShopAnalyticsGuidanceIn(BaseModel):
    shop_id: int = Field(gt=0)
    client_request_id: str = Field(min_length=8, max_length=96)
    context_text: str = Field(min_length=1, max_length=6000)


class SpotlightValueCoachingIn(BaseModel):
    shop_id: int = Field(gt=0)
    client_request_id: str = Field(min_length=8, max_length=96)
    context_text: str = Field(min_length=1, max_length=6000)


class ProductDescriptionAssistanceIn(BaseModel):
    shop_id: int = Field(gt=0)
    client_request_id: str = Field(min_length=8, max_length=96)
    original_text: str = Field(min_length=1, max_length=4000)


class AIAssistanceResultOut(BaseModel):
    attempt_id: int
    client_request_id: str
    source_fingerprint: str
    status: str
    original_text: Optional[str] = None
    suggestion_text: Optional[str] = None
    rejection_code: Optional[str] = None
    provider: str
    provider_attempt_count: int
    logical_attempt_count: int = 1
    provider_submissions: int
    simulated: bool
    duplicate: bool = False
    publishes_automatically: bool = False
    member_charge: Optional[str] = None
    expires_at: Optional[datetime] = None
