from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator


class MerchantCheckoutCreateIn(BaseModel):
    product_id: Optional[int] = Field(default=None, ge=1)
    shop_id: Optional[int] = Field(default=None, ge=1)
    trade_id: Optional[int] = Field(default=None, ge=1)
    quantity: int = Field(default=1, ge=1, le=1000)
    checkout_channel: Literal["shop", "conversation"] = "shop"
    conversation_id: Optional[int] = Field(default=None, ge=1)
    payment_method: Literal["stripe", "bank_transfer"] = "stripe"
    fulfilment_method: Literal["collection", "delivery", "on_request"] = "on_request"
    agreed_product_amount: Optional[str] = Field(default=None, min_length=1, max_length=32)
    delivery_amount: str = Field(default="0.00", min_length=1, max_length=32)
    idempotency_key: str = Field(..., min_length=8, max_length=160)

    @field_validator("idempotency_key", "agreed_product_amount", "delivery_amount", mode="before")
    @classmethod
    def _key_text(cls, value: Any) -> str:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError("checkout amount and idempotency values must be text")
        return value.strip()


class MerchantStripeOnboardingIn(BaseModel):
    country: str = Field(default="GB", min_length=2, max_length=2)
    return_url: str = Field(..., min_length=8, max_length=512)
    refresh_url: str = Field(..., min_length=8, max_length=512)

    @field_validator("country", "return_url", "refresh_url", mode="before")
    @classmethod
    def _text_only(cls, value: Any, info: Any) -> str:
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text")
        return value.strip()


class MerchantStripeAccountOut(BaseModel):
    configured: bool
    merchant_user_id: int
    connected_account_id: Optional[str] = None
    country: Optional[str] = None
    default_currency: Optional[str] = None
    stripe_mode: str = "test"
    onboarding_status: str = "not_configured"
    details_submitted: bool = False
    charges_enabled: bool = False
    payouts_enabled: bool = False
    eligible: bool = False
    boundary: str


class MerchantPaymentAttemptOut(BaseModel):
    attempt_id: int
    trade_id: int
    trade_code: str
    payment_method: str
    status: str
    amount_minor: int
    currency: str
    checkout_url: Optional[str] = None
    bank_transfer_next_step: Optional[str] = None
    payment_confirmation_separate_from_delivery: bool = True
    boundary: str
