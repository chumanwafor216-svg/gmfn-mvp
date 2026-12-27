from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
import unicodedata

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _reject_bool_integer(value: Any, field_name: str) -> Any:
    if value is None:
        return value
    if isinstance(value, bool):
        raise ValueError(f"{field_name} must be an integer, not a boolean.")
    if isinstance(value, float):
        raise ValueError(f"{field_name} must be an integer, not a float.")
    return value


def _reject_non_text_value(value: Any, field_name: str) -> Any:
    if value is None:
        return value
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")
    return value


def _reject_non_bool_value(value: Any, field_name: str) -> Any:
    if isinstance(value, bool):
        return value
    raise ValueError(f"{field_name} must be a boolean.")


class MarketplaceRequestCreate(BaseModel):
    clan_id: Optional[int] = Field(default=None, ge=1)
    title: str = Field(..., min_length=3, max_length=180)
    description: Optional[str] = Field(default=None, max_length=1500)
    category: Optional[str] = Field(default=None, max_length=80)
    urgency: Optional[str] = Field(default="medium", max_length=20)
    area: Optional[str] = Field(default=None, max_length=120)
    whatsapp_number: Optional[str] = Field(default=None, max_length=40)
    expires_in_hours: Optional[int] = Field(default=48, ge=1, le=168)
    payment_mode: Optional[str] = Field(default=None, max_length=40)
    allow_trust_credit: bool = False
    allow_one_hop_relay: bool = False
    visibility_scope: Optional[str] = Field(default="community_visible", max_length=40)
    external_publication_authorized: bool = False
    client_request_id: Optional[str] = Field(default=None, min_length=8, max_length=80)
    show_sender_photo: bool = False

    @field_validator("clan_id", "expires_in_hours", mode="before")
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_integer(value, info.field_name)

    @field_validator(
        "title",
        "description",
        "category",
        "urgency",
        "area",
        "whatsapp_number",
        "payment_mode",
        "visibility_scope",
        "client_request_id",
        mode="before",
    )
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)

    @field_validator(
        "allow_trust_credit",
        "allow_one_hop_relay",
        "show_sender_photo",
        "external_publication_authorized",
        mode="before",
    )
    @classmethod
    def _reject_non_bool_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_bool_value(value, info.field_name)


class MarketplaceRequestUpdateStatus(BaseModel):
    status: str = Field(..., pattern="^(fulfilled|cancelled)$")

    @field_validator("status", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)


class MarketplaceRequestAttachmentOut(BaseModel):
    id: int
    kind: str
    url: str
    original_filename: Optional[str] = None
    mime_type: Optional[str] = None
    byte_size: Optional[int] = None
    duration_seconds: Optional[float] = None
    created_by_user_id: int
    created_at: datetime

class MarketplaceProductContextOut(BaseModel):
    product_id: int
    shop_id: int
    product_title: str
    shop_name: str
    listed_price: Optional[str] = None
    currency: Optional[str] = None
    shop_path: Optional[str] = None


class MarketplaceCommercialIntentOut(BaseModel):
    intent_type: str
    quantity: int = Field(..., ge=1, le=99)
    fulfilment_method: str
    origin_source: str
    status: str
    unit_price: Optional[str] = None
    currency: Optional[str] = None


class MarketplacePurchaseContinuationOut(BaseModel):
    reused_existing: bool
    current_stage: str


class MarketplaceRequestOut(BaseModel):
    id: int
    clan_id: Optional[int] = None
    user_id: int
    community_code: Optional[str] = None
    clan_name: Optional[str] = None
    marketplace_name: Optional[str] = None

    title: str
    description: Optional[str] = None
    category: Optional[str] = None
    urgency: Optional[str] = None
    area: Optional[str] = None
    whatsapp_number: Optional[str] = None
    payment_mode: Optional[str] = None
    allow_trust_credit: bool = False
    external_publication_authorized: bool = False
    relay_consent_granted: bool = False
    relay_consent_version: int = 0
    relay_consent_scope: str = "one_hop"

    status: str
    created_at: datetime
    expires_at: Optional[datetime] = None

    requester_display_name: Optional[str] = None
    requester_name: Optional[str] = None
    requester_nickname: Optional[str] = None
    requester_gmfn_id: Optional[str] = None
    requester_email: Optional[str] = None
    requester_profile_image_url: Optional[str] = None
    requester_trust_score: Optional[float] = None
    requester_trust_band: Optional[str] = None
    is_mine: bool = False
    mine: bool = False
    source: str = "demand_box"
    source_label: str = "DemandBox"
    need_type: str = "General"
    queue_keys: list[str] = Field(default_factory=list)
    mentioned_handles: list[str] = Field(default_factory=list)
    mentioned_member_count: int = 0
    is_tagged_for_me: bool = False
    routing_status: str = "community_queue"
    routing_hint: str = "Visible through the community queue."
    visibility_scope: str = "community_visible"
    reposted_from_request_id: Optional[int] = None
    client_request_id: Optional[str] = None
    audio_attachment_id: Optional[int] = None
    audio_duration_seconds: Optional[float] = None
    audio_deleted_at: Optional[datetime] = None
    media_attachments: list[MarketplaceRequestAttachmentOut] = Field(default_factory=list)
    product_context: Optional[MarketplaceProductContextOut] = None
    commercial_intent: Optional[MarketplaceCommercialIntentOut] = None
    purchase_continuation: Optional[MarketplacePurchaseContinuationOut] = None


class MarketplaceProductEnquiryCreate(BaseModel):
    product_id: int = Field(..., ge=1)
    shop_id: int = Field(..., ge=1)
    clan_id: Optional[int] = Field(default=None, ge=1)
    client_request_id: str = Field(..., min_length=8, max_length=80)
    note: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("product_id", "shop_id", "clan_id", mode="before")
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_integer(value, info.field_name)

    @field_validator("client_request_id", "note", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)


class MarketplaceSpotlightShopNowCreate(BaseModel):
    broadcast_id: int = Field(..., ge=1)
    campaign_id: Optional[int] = Field(default=None, ge=1)
    client_request_id: str = Field(..., min_length=8, max_length=80)

    @field_validator("broadcast_id", "campaign_id", mode="before")
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_integer(value, info.field_name)

    @field_validator("client_request_id", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)


class MarketplacePurchaseIntentionCreate(BaseModel):
    product_id: int = Field(..., ge=1)
    shop_id: int = Field(..., ge=1)
    clan_id: Optional[int] = Field(default=None, ge=1)
    client_request_id: str = Field(..., min_length=8, max_length=80)
    intent_type: str = Field(
        default="buy_now",
        pattern="^(buy_now|book_now|request_quote|notify_me)$",
    )
    quantity: int = Field(default=1, ge=1, le=99)
    fulfilment_method: str = Field(
        default="collection",
        pattern="^(collection|delivery|on_request)$",
    )
    origin_source: str = Field(
        default="shop",
        pattern="^(shop|spotlight|vault|demand_box|business_demand)$",
    )
    origin_campaign_id: Optional[int] = Field(default=None, ge=1)
    origin_broadcast_id: Optional[int] = Field(default=None, ge=1)
    vault_purchase_access_token: Optional[str] = Field(
        default=None,
        min_length=20,
        max_length=4096,
    )
    start_new_transaction: bool = False
    note: Optional[str] = Field(default=None, max_length=1000)

    @field_validator(
        "product_id",
        "shop_id",
        "clan_id",
        "quantity",
        "origin_campaign_id",
        "origin_broadcast_id",
        mode="before",
    )
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_integer(value, info.field_name)

    @field_validator(
        "client_request_id",
        "intent_type",
        "fulfilment_method",
        "origin_source",
        "vault_purchase_access_token",
        "note",
        mode="before",
    )
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)

    @field_validator("start_new_transaction", mode="before")
    @classmethod
    def _reject_non_bool_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_bool_value(value, info.field_name)


class MarketplaceRequestResponseCreate(BaseModel):
    text: Optional[str] = Field(default=None, max_length=1500)
    client_response_id: str = Field(..., min_length=8, max_length=80)
    recipient_user_id: Optional[int] = Field(default=None, ge=1)
    supply_product_id: Optional[int] = Field(default=None, ge=1)
    supply_shop_id: Optional[int] = Field(default=None, ge=1)
    show_sender_photo: bool = False

    @field_validator("text", "client_response_id", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)

    @field_validator("recipient_user_id", "supply_product_id", "supply_shop_id", mode="before")
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_integer(value, info.field_name)

    @field_validator("show_sender_photo", mode="before")
    @classmethod
    def _reject_non_bool_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_bool_value(value, info.field_name)


class MarketplaceRequestResponseReactionUpdate(BaseModel):
    emoji: str = Field(..., min_length=1, max_length=32)

    @field_validator("emoji", mode="before")
    @classmethod
    def _reject_invalid_emoji_value(cls, value: Any, info: Any) -> Any:
        value = _reject_non_text_value(value, info.field_name)
        if (
            value is None
            or not value.strip()
            or any(char in value for char in "\r\n")
            or not any(unicodedata.category(char) in {"So", "Sk"} for char in value)
        ):
            raise ValueError("emoji must contain one visible reaction value.")
        return value.strip()


class MarketplaceRequestResponseReactionOut(BaseModel):
    emoji: str
    count: int
    reacted_by_me: bool = False


class MarketplaceRequestResponseOut(BaseModel):
    id: int
    marketplace_request_id: int
    author_user_id: int
    recipient_user_id: int
    author_display_name: str
    author_gmfn_id: Optional[str] = None
    author_profile_image_url: Optional[str] = None
    recipient_display_name: Optional[str] = None
    recipient_gmfn_id: Optional[str] = None
    text: Optional[str] = None
    audio_attachment_id: Optional[int] = None
    audio_duration_seconds: Optional[float] = None
    audio_deleted_at: Optional[datetime] = None
    media_attachments: list[MarketplaceRequestAttachmentOut] = Field(default_factory=list)
    reactions: list[MarketplaceRequestResponseReactionOut] = Field(default_factory=list)
    created_at: datetime
    delivered_at: Optional[datetime] = None
    read_at: Optional[datetime] = None
    recipient_voice_played_at: Optional[datetime] = None
    is_unread: bool = False
    is_mine: bool = False


class MarketplaceRequestResponseReadCreate(BaseModel):
    peer_user_id: Optional[int] = Field(default=None, ge=1)

    @field_validator("peer_user_id", mode="before")
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_integer(value, info.field_name)


class MarketplaceRequestResponseReadOut(BaseModel):
    marketplace_request_id: int
    peer_user_id: Optional[int] = None
    marked_read: int = 0


class MarketplaceRequestBuyerOutcomeCreate(BaseModel):
    outcome: Literal["helpful", "still_looking"]
    response_id: Optional[int] = Field(default=None, ge=1)

    @field_validator("response_id", mode="before")
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_integer(value, info.field_name)


class MarketplaceRequestResponsePlaybackOut(BaseModel):
    response_id: int
    played_at: datetime


class DirectChatCreate(BaseModel):
    recipient_gmfn_id: str = Field(..., min_length=3, max_length=32)
    clan_id: Optional[int] = Field(default=None, ge=1)
    client_request_id: Optional[str] = Field(default=None, min_length=8, max_length=80)

    @field_validator("recipient_gmfn_id", "client_request_id", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)

    @field_validator("clan_id", mode="before")
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_integer(value, info.field_name)


class DirectChatModerationCreate(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=500)

    @field_validator("reason", mode="before")
    @classmethod
    def _reject_non_text_reason(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)


class DirectChatOut(BaseModel):
    id: int
    clan_id: Optional[int] = None
    user_id: int
    direct_recipient_user_id: int
    status: str
    role: str
    peer_user_id: int
    peer_display_name: str
    peer_gmfn_id: Optional[str] = None
    peer_profile_image_url: Optional[str] = None
    unread_count: int = 0
    created_at: datetime
    title: str
    private_conversation_id: Optional[int] = None


class DemandResponseUnreadRequestOut(BaseModel):
    marketplace_request_id: int
    unread_count: int


class DemandResponseUnreadSummaryOut(BaseModel):
    total_unread: int = 0
    requests: list[DemandResponseUnreadRequestOut] = Field(default_factory=list)


class DemandAudioDeleteCreate(BaseModel):
    confirmation: str = Field(..., pattern="^DELETE VOICE NOTE$")

    @field_validator("confirmation", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)


class DemandAudioDeleteOut(BaseModel):
    attachment_id: int
    status: str
    deleted_at: datetime


class MarketplaceRequestActivityOut(BaseModel):
    id: int
    event_type: str
    actor_user_id: Optional[int] = None
    detail: Optional[str] = None
    created_at: datetime


class MarketplaceRequestHistoryOut(BaseModel):
    request: MarketplaceRequestOut
    activities: list[MarketplaceRequestActivityOut] = Field(default_factory=list)


class MarketplaceRequestRepostCreate(BaseModel):
    client_request_id: str = Field(..., min_length=8, max_length=80)

    @field_validator("client_request_id", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)

    model_config = ConfigDict(from_attributes=True)

class DemandSupplyMatchOut(BaseModel):
    demand_id: int
    product_id: int
    shop_id: int
    clan_id: int
    demand_category: Optional[str] = None
    demand_area: Optional[str] = None
    product_title: str
    shop_name: str
    listed_price: Optional[str] = None
    currency: Optional[str] = None
    availability_status: Optional[str] = None
    reason_codes: list[str] = Field(default_factory=list)
    relationship_kind: str = "exact"
    public_shop_path: Optional[str] = None
    image_url: Optional[str] = None
    image_urls: list[str] = Field(default_factory=list)
    availability_area: list[str] = Field(default_factory=list)


class DemandSupplyPurchaseIntentionCreate(BaseModel):
    shop_id: int = Field(..., ge=1)
    client_request_id: str = Field(..., min_length=8, max_length=80)
    intent_type: str = Field(
        default="buy_now",
        pattern="^(buy_now|request_quote)$",
    )
    quantity: int = Field(default=1, ge=1, le=99)
    fulfilment_method: str = Field(
        default="collection",
        pattern="^(collection|delivery|on_request)$",
    )

    @field_validator("shop_id", "quantity", mode="before")
    @classmethod
    def _reject_malformed_integer_controls(cls, value: Any, info: Any) -> Any:
        return _reject_bool_integer(value, info.field_name)

    @field_validator("client_request_id", "intent_type", "fulfilment_method", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_value(value, info.field_name)


class DemandSupplyTradeHandoffOut(BaseModel):
    demand_id: int
    product_id: int
    shop_id: int
    clan_id: int
    demand_title: str
    product_title: str
    shop_name: str
    reason_codes: list[str] = Field(default_factory=list)
    participant_role: str = "buyer"
    item_title: str
    source_marker: str = "demand_supply_match"
    boundary_metadata: dict[str, bool] = Field(
        default_factory=lambda: {
            "not_recommendation": True,
            "not_endorsement": True,
            "not_payment_proof": True,
        }
    )
    boundary_note: str = (
        "This handoff is a server-validated starting context for Trade Evidence only. "
        "It does not create a protected trade record, prove fulfilment, recommend the provider, "
        "endorse either party, or confirm payment."
    )


class DemandSupplySellerContactOut(BaseModel):
    demand_id: int
    product_id: int
    shop_id: int
    clan_id: int
    demand_title: str
    demand_description: Optional[str] = None
    demand_area: Optional[str] = None
    product_title: str
    shop_name: str
    seller_user_id: int
    seller_is_gsn_member: bool = True
    whatsapp_number: Optional[str] = None
    contact_available: bool = False
    public_shop_path: Optional[str] = None
    back_to_request_path: str
    prepared_message: str
    boundary_note: str = (
        "This prepares an owner-authorised contact path for a server-validated DemandBox match. "
        "It does not confirm availability, price, agreement, payment, delivery, endorsement, or fulfilment."
    )

class DemandSupplyMatchesOut(BaseModel):
    request_id: int
    count: int
    matches: list[DemandSupplyMatchOut] = Field(default_factory=list)
    exact_matches: list[DemandSupplyMatchOut] = Field(default_factory=list)
    substitute_matches: list[DemandSupplyMatchOut] = Field(default_factory=list)
    complement_matches: list[DemandSupplyMatchOut] = Field(default_factory=list)
    boundary_note: str = (
        "Possible matches are same-community supply signals only. "
        "They are not recommendations, approvals, trust scores, paid ranking, or guarantees."
    )


class SurfaceSupplyMatchesOut(DemandSupplyMatchesOut):
    source_surface: str
    source_context_id: Optional[int] = None
    read_only: bool = True
    boundary_note: str = (
        "These are read-only same-community supply signals resolved through the "
        "existing DemandBox matcher. They do not create enquiries, purchases, "
        "conversation records, Spotlight leases, or recommendations."
    )


class SupplyDemandMatchesOut(BaseModel):
    product_id: int
    count: int
    matches: list[DemandSupplyMatchOut] = Field(default_factory=list)
    exact_matches: list[DemandSupplyMatchOut] = Field(default_factory=list)
    substitute_matches: list[DemandSupplyMatchOut] = Field(default_factory=list)
    complement_matches: list[DemandSupplyMatchOut] = Field(default_factory=list)
    boundary_note: str = (
        "Possible demand matches are same-community live-demand signals only. "
        "They are not recommendations, approvals, trust scores, paid ranking, or guarantees."
    )
