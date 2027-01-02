from __future__ import annotations

import json
import os
import secrets
import hashlib
from functools import wraps
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, List, Optional
from urllib.parse import quote, urlencode, urlparse

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Query, Request, Response, status
from fastapi.responses import HTMLResponse
from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session, object_session
from app.services.notification_service import (
    create_notification,
    dispatch_notification_channels,
    ensure_notification,
    retire_join_review_notifications,
)
from app.core.auth import get_current_user, is_user_activation_pending, oauth2_scheme
from app.core.rate_limit import client_ip, rate_limiter
from app.core.clan_auth import (
    _is_default_clan_name,
    ensure_membership,
    get_current_clan_membership,
    list_visible_user_clans,
)
from app.core.dev_guard import require_dev_mode
from app.core.security import decode_token
from app.core.trust_event_types import TrustEventType
from app.db.database import get_db
from app.db.notification_models import Notification
from app.db.models import (
    AccountActivationGrant,
    Clan,
    ClanInvite,
    ClanQrPreApproval,
    ClanJoinRequest,
    ClanJoinVote,
    ClanMembership,
    CommunityFollower,
    CommunityDomain,
    CommunityDomainAffiliation,
    CommunityDomainPolicy,
    CommunityMemberVerification,
    CommunityMemberVerificationRequest,
    EntryPhoneVerification,
    MarketplaceProduct,
    MarketplaceShop,
    TrustEvent,
    User,
    UserSettings,
)
from app.db.verification_models import IdentityVerificationCheck
from app.schemas.member_commerce import MemberCommerceProfilePatch
from app.api.routes.entry import (
    _find_existing_user_by_identity_profile_checks,
    _identity_profile_payload_for_entry,
)
from app.services.invites_service import (
    COMMUNITY_QR_POLICY_KEYS,
    api_join_link,
    clean_community_qr_policy_key,
    create_clan_invite,
)
from app.services.global_identity_service import ensure_user_gmfn_id
from app.services.member_commerce_profile_service import (
    activate_pending_member_commerce_profile,
    replace_member_commerce_profile,
)
from app.services.account_activation_service import (
    authorize_join_activation_grant,
    confirm_assisted_activation_challenge,
    issue_activation_grant,
    issue_assisted_activation_challenge,
    require_activation_grant,
    require_status_grant,
    rotate_authorized_activation_token,
)
from app.services.phone_verification_service import (
    PhoneVerificationServiceError,
    begin_live_phone_verification,
    confirm_live_phone_verification,
    confirm_preview_code,
    prepare_preview_code,
)
from app.services.feature_entitlements_service import get_active_feature_quantity_for_scope
from app.services.community_integrity_service import _user_settings_table_exists
from app.services.trust_events_services import log_trust_event
from app.schemas.invites import ClanInviteRelationshipEvidence

router = APIRouter(prefix="/clans", tags=["clans"])

JOIN_APPROVAL_RATIO = Decimal("0.40")
DEFAULT_SHAREABLE_JOIN_INVITE_MAX_USES = 100
FREE_COMMUNITY_MEMBER_CAPACITY = 15
FEATURE_COMMUNITY_MEMBER_CAPACITY = "community_member_capacity"
COMMUNITY_DOMAIN_FEATURE_POLICY_KEY = "domain.feature_policy"
COMMUNITY_DOMAIN_FEATURE_MEMBER_INVITES = "member_invites"
COMMUNITY_DOMAIN_FEATURE_MODE_OFF = "off"
COMMUNITY_GOVERNANCE_PROFILE_SELECTED_EVENT = "community.governance_profile_selected"
ADMISSION_MODE_INSTANT = "instant_invite"
ADMISSION_MODE_ADMIN = "admin_approval"
ADMISSION_MODE_VOTE = "community_vote"
COMMUNITY_ADMISSION_MODES = {
    ADMISSION_MODE_INSTANT,
    ADMISSION_MODE_ADMIN,
    ADMISSION_MODE_VOTE,
}
SEARCH_JOIN_ADMISSION_MODES = {ADMISSION_MODE_INSTANT, ADMISSION_MODE_VOTE}
LEGACY_ADMISSION_MODE = ADMISSION_MODE_VOTE
JOIN_INVITATION_NOT_FOUND = (
    "This invitation link is no longer valid or was not copied fully. "
    "Ask the person who invited you to send a fresh GSN invite link."
)
ACTIVATION_RECOVERY_NOT_FOUND = "Approved activation details do not match"


def _active_clan_member_count(db: Session, *, clan_id: int) -> int:
    return (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .count()
    )


def _community_follower_count(db: Session, *, clan_id: int) -> int:
    return (
        db.query(CommunityFollower)
        .filter(CommunityFollower.clan_id == int(clan_id))
        .count()
    )


def _community_follower_row(
    db: Session,
    *,
    clan_id: int,
    follower_user_id: int,
) -> Optional[CommunityFollower]:
    return (
        db.query(CommunityFollower)
        .filter(
            CommunityFollower.clan_id == int(clan_id),
            CommunityFollower.follower_user_id == int(follower_user_id),
        )
        .first()
    )


def _community_member_capacity_snapshot(db: Session, *, clan_id: int) -> dict[str, int]:
    used = _active_clan_member_count(db, clan_id=int(clan_id))
    extra = get_active_feature_quantity_for_scope(
        db,
        feature_code=FEATURE_COMMUNITY_MEMBER_CAPACITY,
        clan_id=int(clan_id),
    )
    included = FREE_COMMUNITY_MEMBER_CAPACITY
    total = included + extra
    return {
        "included": included,
        "extra": extra,
        "total": total,
        "used": used,
        "remaining": max(0, total - used),
    }


def _assert_community_member_capacity_available(
    db: Session,
    *,
    clan_id: int,
) -> dict[str, int]:
    capacity = _community_member_capacity_snapshot(db, clan_id=int(clan_id))
    if capacity["used"] >= capacity["total"]:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "community_member_capacity_full",
                "message": (
                    "This community has reached its current member capacity. "
                    "Add an extra member place before approving or adding another member."
                ),
                "member_capacity": capacity,
            },
        )
    return capacity


@router.post(
    "/dev/bootstrap",
    response_model=dict[str, Any],
    dependencies=[Depends(require_dev_mode)],
)
def dev_bootstrap_clan(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    suffix = secrets.token_hex(3)
    name = f"Dev Community {now.strftime('%Y%m%d-%H%M%S')}-{suffix}"

    clan = Clan(
        name=name,
        description="DEV bootstrap clan (fresh)",
        marketplace_name=f"{name} Marketplace",
        marketplace_description="Marketplace identity for this development community.",
        invite_code=secrets.token_urlsafe(16),
        invite_created_at=now,
        invite_expires_at=now + timedelta(days=7),
        invite_max_uses=None,
        invite_uses=0,
        admission_mode=ADMISSION_MODE_INSTANT,
        voting_admin_override=False,
    )
    db.add(clan)
    db.commit()
    db.refresh(clan)

    membership = ensure_membership(db=db, clan=clan, user=current_user, role="admin")

    return {
        "ok": True,
        "clan_id": int(clan.id),
        "community_code": _community_code(clan.id),
        "membership_id": int(membership.id),
        "membership_role": membership.role,
        "user_id": int(current_user.id),
        "email": current_user.email,
        "clan_name": clan.name,
        "marketplace_name": clan.marketplace_name,
        "marketplace_description": clan.marketplace_description,
    }


class ClanCreateIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    description: Optional[str] = Field(default=None, max_length=500)
    marketplace_name: Optional[str] = Field(default=None, max_length=120)
    marketplace_description: Optional[str] = Field(default=None, max_length=500)


class ClanOut(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    marketplace_name: Optional[str] = None
    marketplace_description: Optional[str] = None
    community_code: Optional[str] = None
    status: str = "active"
    member_count: int = 0
    active_member_count: int = 0
    membership_status: str = "active"
    role: Optional[str] = None
    member_role: Optional[str] = None
    membership_role: Optional[str] = None
    official_whatsapp_number: Optional[str] = None
    official_whatsapp_label: Optional[str] = None
    official_contact_ready: bool = False
    notice_posting_policy: str = "members"
    governance_profile: Optional[dict[str, Any]] = None
    admission_mode: str = LEGACY_ADMISSION_MODE
    admission_mode_label: str = "Community vote"
    voting_admin_override: bool = False

    model_config = ConfigDict(from_attributes=True)


class MyClansOut(BaseModel):
    items: List[ClanOut]
    total: int


class AddMemberIn(BaseModel):
    user_id: int
    role: str = Field(default="user")


class SetMemberPoolIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: int
    balance: Decimal = Field(
        default=Decimal("0"),
        validation_alias=AliasChoices("balance", "amount"),
    )


class PatchMemberPoolIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    pool_balance: Decimal = Field(
        default=Decimal("0"),
        validation_alias=AliasChoices("pool_balance", "amount", "balance"),
    )


class InviteSettingsUpdateIn(BaseModel):
    days: Optional[int] = None
    max_uses: Optional[int] = None
    rotate: bool = False

    @field_validator("days", "max_uses", mode="before")
    @classmethod
    def _reject_malformed_integer_settings(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if isinstance(value, bool):
            raise ValueError(f"{info.field_name} must be an integer, not a boolean.")
        if isinstance(value, float):
            raise ValueError(f"{info.field_name} must be an integer, not a float.")
        return value

    @field_validator("rotate", mode="before")
    @classmethod
    def _reject_non_boolean_rotate(cls, value: Any) -> Any:
        if isinstance(value, bool):
            return value
        raise ValueError("rotate must be a boolean.")


class ClanInviteCreateBody(BaseModel):
    relationship_evidence: Optional[ClanInviteRelationshipEvidence] = None
    qr_policy_key: Optional[str] = Field(default=None, max_length=32)


class CommunityAdmissionPolicyIn(BaseModel):
    admission_mode: str = Field(..., max_length=32)
    voting_admin_override: bool = False

    @field_validator("admission_mode", mode="before")
    @classmethod
    def _validate_admission_mode(cls, value: Any) -> str:
        mode = _safe_str(value).lower()
        if mode not in COMMUNITY_ADMISSION_MODES:
            raise ValueError("Choose instant invite, admin approval, or community vote.")
        return mode


class CommunitySearchJoinSettingsIn(BaseModel):
    enabled: bool = True
    admission_mode: str = Field(default=ADMISSION_MODE_VOTE, max_length=32)
    admin_override: bool = False

    @field_validator("admission_mode", mode="before")
    @classmethod
    def _validate_admission_mode(cls, value: Any) -> str:
        mode = _safe_str(value).lower()
        if mode not in SEARCH_JOIN_ADMISSION_MODES:
            raise ValueError("Choose instant join or community vote.")
        return mode


def _reject_non_text_body_value(value: Any, field_name: str) -> Any:
    if value is None:
        return value
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")
    return value


def _reject_bool_float_body_identifier(value: Any, field_name: str) -> Any:
    if value is None:
        return value
    if isinstance(value, bool):
        raise ValueError(f"{field_name} must be an integer id, not a boolean.")
    if isinstance(value, float):
        raise ValueError(f"{field_name} must be an integer id, not a float.")
    return value


class ClanQrPreApprovalIn(BaseModel):
    display_name: Optional[str] = Field(default=None, max_length=160)
    phone_e164: Optional[str] = Field(default=None, max_length=32)
    email: Optional[str] = Field(default=None, max_length=255)
    gmfn_id: Optional[str] = Field(default=None, max_length=64)
    approval_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("display_name", "phone_e164", "email", "gmfn_id", "approval_note", mode="before")
    @classmethod
    def _reject_non_text_fields(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class ClanQrPreApprovalStatusIn(BaseModel):
    status: str = Field(..., pattern="^(active|inactive)$")

    @field_validator("status", mode="before")
    @classmethod
    def _reject_non_text_status(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class ClanQrPreApprovalBulkIn(BaseModel):
    entries: list[ClanQrPreApprovalIn] = Field(..., min_length=1, max_length=250)


class CommunityAffiliationRequestIn(BaseModel):
    parent_community_key: str = Field(..., min_length=1, max_length=64)
    request_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("parent_community_key", "request_note", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class CommunityAffiliationDecisionIn(BaseModel):
    decision: str = Field(..., min_length=3, max_length=24)
    decision_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("decision", "decision_note", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class CommunityExternalRegistrationRecordIn(BaseModel):
    registration_type: str = Field(default="CAC", max_length=40)
    registration_reference: Optional[str] = Field(default=None, max_length=120)
    registered_name: Optional[str] = Field(default=None, max_length=180)
    issuing_body: Optional[str] = Field(default=None, max_length=120)
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator(
        "registration_type",
        "registration_reference",
        "registered_name",
        "issuing_body",
        "note",
        mode="before",
    )
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class CommunityMemberVerificationIn(BaseModel):
    subject_user_id: int
    claim_label: Optional[str] = Field(default=None, max_length=160)
    verification_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("subject_user_id", mode="before")
    @classmethod
    def _reject_malformed_identifier(cls, value: Any, info: Any) -> Any:
        return _reject_bool_float_body_identifier(value, info.field_name)

    @field_validator("claim_label", "verification_note", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class CommunityMemberVerificationRequestIn(BaseModel):
    verifier_user_id: int
    claim_label: Optional[str] = Field(default=None, max_length=160)
    request_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("verifier_user_id", mode="before")
    @classmethod
    def _reject_malformed_identifier(cls, value: Any, info: Any) -> Any:
        return _reject_bool_float_body_identifier(value, info.field_name)

    @field_validator("claim_label", "request_note", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class CommunityMemberVerificationRequestDecisionIn(BaseModel):
    decision: str = Field(..., max_length=24)
    one_time_code: Optional[str] = Field(default=None, max_length=16)
    response_note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("decision", "one_time_code", "response_note", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class CommunityMemberVerificationWithdrawIn(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=500)

    @field_validator("reason", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class JoinApplicationIn(BaseModel):
    invite_code: str = Field(..., min_length=3, max_length=128)
    existing_gmfn_id: Optional[str] = Field(default=None, min_length=6, max_length=64)
    first_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    surname: Optional[str] = Field(default=None, min_length=1, max_length=80)
    phone_e164: Optional[str] = Field(default=None, min_length=8, max_length=32)
    country: Optional[str] = Field(default=None, min_length=2, max_length=80)
    date_of_birth: Optional[str] = Field(default=None, max_length=32)
    birth_country: Optional[str] = Field(default=None, max_length=64)
    birth_place: Optional[str] = Field(default=None, max_length=160)
    country_of_origin: Optional[str] = Field(default=None, max_length=64)
    residential_area: Optional[str] = Field(default=None, max_length=160)
    business_name: Optional[str] = Field(default=None, max_length=160)
    note: Optional[str] = Field(default=None, max_length=500)
    rules_accepted: Optional[bool] = None
    governance_preset_key_acknowledged: Optional[str] = Field(default=None, max_length=96)
    commerce_profile: Optional[MemberCommerceProfilePatch] = None

    @field_validator(
        "invite_code",
        "existing_gmfn_id",
        "first_name",
        "surname",
        "phone_e164",
        "country",
        "date_of_birth",
        "birth_country",
        "birth_place",
        "country_of_origin",
        "residential_area",
        "business_name",
        "note",
        "governance_preset_key_acknowledged",
        mode="before",
    )
    @classmethod
    def _reject_non_text_join_controls(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text.")
        return value


class SearchJoinApplicationIn(BaseModel):
    community_id: int = Field(..., gt=0)
    verification_id: Optional[int] = Field(default=None, gt=0)
    first_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    surname: Optional[str] = Field(default=None, min_length=1, max_length=80)
    phone_e164: Optional[str] = Field(default=None, min_length=8, max_length=32)
    country: Optional[str] = Field(default=None, min_length=2, max_length=80)
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("community_id", "verification_id", mode="before")
    @classmethod
    def _reject_malformed_identifiers(cls, value: Any, info: Any) -> Any:
        return _reject_bool_float_body_identifier(value, info.field_name)

    @field_validator("first_name", "surname", "phone_e164", "country", "note", mode="before")
    @classmethod
    def _reject_non_text_fields(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class VoteJoinRequestIn(BaseModel):
    vote: str = Field(..., pattern="^(approve|reject|neutral)$")
    reason_code: str = Field(..., min_length=2, max_length=80)
    reason_text: Optional[str] = Field(default=None, max_length=240)

    @field_validator("vote", "reason_code", "reason_text", mode="before")
    @classmethod
    def _reject_non_text_vote_controls(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text.")
        return value


class AdminOverrideJoinRequestIn(BaseModel):
    reason_code: str = Field(default="admin_override", min_length=2, max_length=80)
    reason_text: Optional[str] = Field(default=None, max_length=240)

    @field_validator("reason_code", "reason_text", mode="before")
    @classmethod
    def _reject_non_text_override_controls(cls, value: Any, info: Any) -> Any:
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"{info.field_name} must be text.")
        return value


class ActivationOpenedIn(BaseModel):
    gmfn_id: Optional[str] = Field(default=None, min_length=6, max_length=64)
    activation_token: str = Field(..., min_length=32, max_length=256)

    @field_validator("gmfn_id", "activation_token", mode="before")
    @classmethod
    def _reject_non_text_gmfn_id(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class ActivationPhoneStartIn(BaseModel):
    gmfn_id: str = Field(..., min_length=6, max_length=64)
    phone_e164: str = Field(..., min_length=8, max_length=32)

    @field_validator("gmfn_id", "phone_e164", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)


class ActivationPhoneConfirmIn(BaseModel):
    gmfn_id: str = Field(..., min_length=6, max_length=64)
    verification_id: int = Field(..., gt=0)
    code: str = Field(..., min_length=4, max_length=12)

    @field_validator("gmfn_id", "code", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)

    @field_validator("verification_id", mode="before")
    @classmethod
    def _reject_malformed_verification_id(cls, value: Any) -> Any:
        return _reject_bool_float_body_identifier(value, "verification_id")


class ActivationAssistanceIssueIn(BaseModel):
    confirmed_identity: bool
    verification_note: str = Field(..., min_length=8, max_length=240)

    @field_validator("confirmed_identity", mode="before")
    @classmethod
    def _require_explicit_identity_confirmation(cls, value: Any) -> Any:
        if value is not True:
            raise ValueError("Confirm that you recognized the approved applicant.")
        return value

    @field_validator("verification_note", mode="before")
    @classmethod
    def _reject_non_text_note(cls, value: Any) -> Any:
        return _reject_non_text_body_value(value, "verification_note")


class ActivationAssistanceConfirmIn(BaseModel):
    gmfn_id: str = Field(..., min_length=6, max_length=64)
    code: str = Field(..., pattern=r"^\d{6}$")

    @field_validator("gmfn_id", "code", mode="before")
    @classmethod
    def _reject_non_text_controls(cls, value: Any, info: Any) -> Any:
        return _reject_non_text_body_value(value, info.field_name)

_DEFAULT_VOTE_REASON_TEXT = {
    "approve": "I know this person well enough to support the request.",
    "reject": "I have a concern and cannot support the request.",
    "neutral": "I do not know this person well enough to decide.",
}


_MARKET_ACCESS_APPROVAL_REASON_CODES = {
    "known_from_marketplace",
    "market_dues_or_permit_checked",
    "market_permit_checked",
    "dues_checked",
}


def _clean_vote_reason(payload: VoteJoinRequestIn) -> dict[str, str]:
    vote = _safe_str(payload.vote).lower()
    reason_code = _safe_str(payload.reason_code).lower().replace(" ", "_")
    reason_text = _safe_str(payload.reason_text)

    if not reason_code:
        raise HTTPException(status_code=422, detail="Vote reason is required")

    return {
        "reason_code": reason_code[:80],
        "reason_text": (reason_text or _DEFAULT_VOTE_REASON_TEXT.get(vote, "Reason recorded."))[:240],
    }



def _raise_if_qr_policy_vote_blocked(
    db: Session,
    *,
    join_request: ClanJoinRequest,
    vote: str,
    vote_reason: dict[str, str],
) -> None:
    qr_policy_key = _join_request_qr_policy_key(db, join_request)
    if qr_policy_key != "market_access" or _safe_str(vote).lower() != "approve":
        return

    reason_code = _safe_str(vote_reason.get("reason_code")).lower()
    if reason_code in _MARKET_ACCESS_APPROVAL_REASON_CODES:
        return

    raise HTTPException(
        status_code=422,
        detail={
            "code": "market_access_approval_check_required",
            "message": (
                "Marketplace QR approval must record a market, dues, stall, "
                "shop, permit, or organiser-check reason before activation."
            ),
            "request_id": int(join_request.id),
            "qr_policy_key": qr_policy_key,
            "allowed_reason_codes": sorted(_MARKET_ACCESS_APPROVAL_REASON_CODES),
        },
    )

def _join_invite_visual_payload(
    db: Optional[Session],
    clan: Optional[Clan],
    invited_by_user_id: Optional[int] = None,
) -> dict[str, Any]:
    if db is None or clan is None or invited_by_user_id is None:
        return {}

    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.clan_id == int(clan.id))
        .filter(MarketplaceShop.owner_user_id == int(invited_by_user_id))
        .filter(MarketplaceShop.is_active.is_(True))
        .order_by(MarketplaceShop.created_at.desc(), MarketplaceShop.id.desc())
        .first()
    )
    product = None
    if shop is not None:
        product = (
            db.query(MarketplaceProduct)
            .filter(MarketplaceProduct.shop_id == int(shop.id))
            .filter(MarketplaceProduct.clan_id == int(clan.id))
            .filter(MarketplaceProduct.seller_user_id == int(invited_by_user_id))
            .filter(MarketplaceProduct.is_active.is_(True))
            .filter(MarketplaceProduct.visibility_mode.in_(("community_visible", "public", "community")))
            .order_by(MarketplaceProduct.created_at.desc(), MarketplaceProduct.id.desc())
            .first()
        )

    shop_image_url = _safe_str(getattr(shop, "image_url", None)) if shop is not None else ""
    product_image_url = _safe_str(getattr(product, "image_url", None)) if product is not None else ""
    image_url = product_image_url or shop_image_url

    return {
        "shop_id": int(shop.id) if shop is not None else None,
        "shop_name": _safe_str(getattr(shop, "name", None)) if shop is not None else None,
        "shop_image_url": shop_image_url or None,
        "shop_logo_url": shop_image_url or None,
        "product_id": int(product.id) if product is not None else None,
        "product_name": _safe_str(getattr(product, "name", None)) if product is not None else None,
        "product_image_url": product_image_url or None,
        "image_url": image_url or None,
        "community_image_url": shop_image_url or None,
        "marketplace_image_url": image_url or None,
    }

def _invite_preview_payload(
    *,
    valid: bool,
    status: str,
    message: str,
    clan: Optional[Clan] = None,
    invite_row: Optional[ClanInvite] = None,
    invited_by_user_id: Optional[int] = None,
) -> dict[str, Any]:
    expires_at = None
    uses = None
    max_uses = None
    invite_id = None
    invite_code = None
    qr_policy_key = None
    admission_policy: dict[str, Any] = {}

    governance_profile = None
    invited_by_display = None
    visual_payload: dict[str, Any] = {}
    if clan is not None:
        db = object_session(clan)
        if db is not None:
            governance_profile = _community_governance_profile_for_clan(
                db,
                clan_id=int(clan.id),
            )
            visual_payload = _join_invite_visual_payload(
                db,
                clan,
                invited_by_user_id=invited_by_user_id,
            )
            admission_policy = _community_admission_policy(
                db,
                clan=clan,
                invite=invite_row,
            )
            if invited_by_user_id is not None:
                inviter = db.get(User, int(invited_by_user_id))
                invited_by_display = _public_inviter_display(inviter) or None

    if invite_row is not None:
        invite_id = int(invite_row.id)
        invite_code = invite_row.code
        qr_policy_key = _safe_str(getattr(invite_row, 'qr_policy_key', None)) or None
        expires_at = _effective_invite_expires_at(
            created_at=getattr(invite_row, "created_at", None),
            expires_at=getattr(invite_row, "expires_at", None),
            qr_policy_key=getattr(invite_row, "qr_policy_key", None),
        )
        uses = int(getattr(invite_row, "uses", 0) or 0)
        raw_max_uses = getattr(invite_row, "max_uses", None)
        max_uses = (
            int(raw_max_uses)
            if raw_max_uses is not None and int(raw_max_uses) > 0
            else None
        )
    elif clan is not None:
        invite_code = getattr(clan, "invite_code", None)
        expires_at = _effective_invite_expires_at(
            created_at=getattr(clan, "invite_created_at", None),
            expires_at=getattr(clan, "invite_expires_at", None),
        )
        uses = int(getattr(clan, "invite_uses", 0) or 0)
        max_uses = None

    return {
        "ok": True,
        "valid": bool(valid),
        "status": status,
        "message": message,
        "invite_id": invite_id,
        "invite_code": invite_code,
        "qr_policy_key": qr_policy_key,
        "community_id": int(clan.id) if clan is not None else None,
        "community_code": _community_code(clan.id, clan=clan) if clan is not None else None,
        "community_name": getattr(clan, "name", None) if clan is not None else None,
        "marketplace_name": getattr(clan, "marketplace_name", None) if clan is not None else None,
        "governance_profile": governance_profile,
        "invited_by_user_id": invited_by_user_id,
        "invited_by_display": invited_by_display,
        "expires_at": expires_at,
        "uses": uses,
        "max_uses": max_uses,
        **admission_policy,
        **visual_payload,
    }



def _public_join_invite_preview_response(handler):
    @wraps(handler)
    def wrapped(*args, **kwargs):
        payload = handler(*args, **kwargs)
        if not isinstance(payload, dict):
            return payload
        return {
            key: value
            for key, value in payload.items()
            if key
            not in {
                "invite_id",
                "community_id",
                "invited_by_user_id",
            }
        }

    return wrapped

def _require_clan_admin(clan_ctx: tuple) -> tuple:
    clan, membership, current_user = clan_ctx
    if (membership.role or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Community admin only")
    return clan, membership, current_user


def _resolve_target_clan_membership(
    db: Session,
    *,
    clan_id: int,
    current_user: User,
) -> tuple[Clan, ClanMembership, User]:
    visible_clans = list_visible_user_clans(db=db, user=current_user)
    clan = next((item for item in visible_clans if int(item.id) == int(clan_id)), None)

    if clan is None:
        clan = db.get(Clan, int(clan_id))

    if not clan or _is_default_clan_name(getattr(clan, "name", None)):
        raise HTTPException(status_code=404, detail="Community not found")

    if (getattr(clan, "status", None) or "active").lower() != "active":
        raise HTTPException(status_code=403, detail="active communities and active community domains required; community is not active")
    membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.user_id == int(current_user.id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not membership:
        raise HTTPException(status_code=403, detail="Not allowed")

    return clan, membership, current_user


def _community_code(clan_id: int | Any, clan: Optional[Clan] = None) -> str:
    if clan is not None:
        saved = _safe_str(getattr(clan, "community_code", None))
        if saved:
            return saved

    try:
        cid = int(clan_id)
    except Exception:
        cid = 0
    return f"GMFN-C-{cid:06d}"


def _safe_str(value: Any, default: str = "") -> str:
    if value is None:
        return default
    s = str(value).strip()
    return s if s else default


def _normalize_activation_phone(value: Any) -> str:
    compact = "".join(ch for ch in _safe_str(value) if ch.isdigit() or ch == "+")
    if compact.startswith("00"):
        compact = f"+{compact[2:]}"
    elif compact and not compact.startswith("+"):
        compact = f"+{compact}"
    return compact


def _activation_phone_delivery_mode() -> str:
    configured = _safe_str(os.getenv("GMFN_ENTRY_PHONE_DELIVERY")).lower()
    if configured in {"sms", "live", "provider", "pending-sms"}:
        return "live"
    if _safe_str(os.getenv("GMFN_DEV_MODE")).lower() in {"1", "true", "yes", "on"}:
        return "preview"
    if os.getenv("PYTEST_CURRENT_TEST") and configured in {"preview", "pilot", "manual"}:
        return "preview"
    return "unavailable"


def _normalized_admission_mode(value: Any) -> str:
    mode = _safe_str(value).lower()
    return mode if mode in COMMUNITY_ADMISSION_MODES else LEGACY_ADMISSION_MODE


def _admission_mode_label(mode: str) -> str:
    return {
        ADMISSION_MODE_INSTANT: "Instant join",
        ADMISSION_MODE_ADMIN: "Admin approval",
        ADMISSION_MODE_VOTE: "Community vote",
    }.get(_normalized_admission_mode(mode), "Community vote")


def _community_admission_policy(
    db: Session,
    *,
    clan: Clan,
    invite: Optional[ClanInvite] = None,
) -> dict[str, Any]:
    invite_mode = _safe_str(getattr(invite, "admission_mode", None)).lower()
    if invite is not None and invite_mode in COMMUNITY_ADMISSION_MODES:
        mode = invite_mode
        allow_override = bool(getattr(invite, "voting_admin_override", False))
        source = "invite_snapshot"
    else:
        saved_mode = _safe_str(getattr(clan, "admission_mode", None)).lower()
        if saved_mode in COMMUNITY_ADMISSION_MODES:
            mode = saved_mode
            allow_override = bool(getattr(clan, "voting_admin_override", False))
            source = "community_setting"
        else:
            mode = LEGACY_ADMISSION_MODE
            source = "legacy_reviewed_default"
            allow_override = False

    return {
        "admission_mode": mode,
        "admission_mode_label": _admission_mode_label(mode),
        "voting_admin_override": bool(
            allow_override if mode == ADMISSION_MODE_VOTE else False
        ),
        "source": source,
        "instant_join": mode == ADMISSION_MODE_INSTANT,
        "requires_admin_approval": mode == ADMISSION_MODE_ADMIN,
        "requires_community_vote": mode == ADMISSION_MODE_VOTE,
        "membership_truth_boundary": (
            "Admission confirms community membership only. It does not create "
            "identity-document verification, financial approval, endorsement, or trust."
        ),
    }


def _community_search_join_policy(*, clan: Clan) -> dict[str, Any]:
    mode = _safe_str(
        getattr(clan, "search_join_admission_mode", None),
        ADMISSION_MODE_VOTE,
    ).lower()
    if mode not in SEARCH_JOIN_ADMISSION_MODES:
        mode = ADMISSION_MODE_VOTE
    allow_override = bool(
        getattr(clan, "search_join_admin_override", False)
        and mode == ADMISSION_MODE_VOTE
    )
    return {
        "enabled": True,
        "admission_mode": mode,
        "admission_mode_label": _admission_mode_label(mode),
        "admin_override": allow_override,
        "instant_join": mode == ADMISSION_MODE_INSTANT,
        "requires_community_vote": mode == ADMISSION_MODE_VOTE,
        "source": "all_active_communities",
        "membership_truth_boundary": (
            "Admission confirms community membership only. It does not create "
            "identity-document verification, financial approval, endorsement, or trust."
        ),
    }


def _join_request_admission_policy(
    db: Session,
    *,
    join_request: ClanJoinRequest,
) -> dict[str, Any]:
    snapshot_mode = _safe_str(
        getattr(join_request, "admission_mode_snapshot", None)
    ).lower()
    if snapshot_mode in COMMUNITY_ADMISSION_MODES:
        allow_override = bool(
            getattr(join_request, "admin_override_snapshot", False)
            and snapshot_mode == ADMISSION_MODE_VOTE
        )
        return {
            "admission_mode": snapshot_mode,
            "admission_mode_label": _admission_mode_label(snapshot_mode),
            "voting_admin_override": allow_override,
            "source": "join_request_snapshot",
            "instant_join": snapshot_mode == ADMISSION_MODE_INSTANT,
            "requires_admin_approval": snapshot_mode == ADMISSION_MODE_ADMIN,
            "requires_community_vote": snapshot_mode == ADMISSION_MODE_VOTE,
        }
    clan = db.get(Clan, int(join_request.clan_id))
    if clan is None:
        return {
            "admission_mode": LEGACY_ADMISSION_MODE,
            "admission_mode_label": _admission_mode_label(LEGACY_ADMISSION_MODE),
            "voting_admin_override": False,
            "source": "missing_community_fallback",
            "instant_join": False,
            "requires_admin_approval": False,
            "requires_community_vote": True,
        }
    invite = db.get(ClanInvite, int(join_request.invite_id)) if join_request.invite_id else None
    return _community_admission_policy(db, clan=clan, invite=invite)


def _join_request_admin_approval_authority(
    db: Session,
    *,
    clan: Clan,
    join_request: ClanJoinRequest,
    request_policy: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    """Resolve whether an admin may finish a pending request now.

    The invite snapshot remains the audit record for the request's original
    voting rule. A later community setting may also grant admins authority to
    finish an already-pending request; otherwise enabling the setting while a
    request is open produces a misleading control that the API rejects.
    """
    request_policy = request_policy or _join_request_admission_policy(
        db,
        join_request=join_request,
    )
    current_policy = _community_admission_policy(db, clan=clan)

    if request_policy["requires_admin_approval"]:
        return {"allowed": True, "basis": "request_admin_approval"}
    if request_policy.get("source") == "legacy_reviewed_default":
        return {"allowed": True, "basis": "legacy_reviewed_default"}
    if request_policy["requires_community_vote"] and request_policy[
        "voting_admin_override"
    ]:
        return {"allowed": True, "basis": "invite_snapshot"}
    if request_policy["requires_community_vote"] and (
        current_policy["requires_admin_approval"]
        or current_policy["voting_admin_override"]
    ):
        return {"allowed": True, "basis": "current_community_setting"}
    return {"allowed": False, "basis": None}


def _json_load(value: Optional[str]) -> dict[str, Any]:
    if not value:
        return {}
    try:
        data = json.loads(value)
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def _community_governance_profile_for_clan(
    db: Session,
    *,
    clan_id: int,
) -> Optional[dict[str, Any]]:
    event = (
        db.query(TrustEvent)
        .filter(TrustEvent.clan_id == int(clan_id))
        .filter(TrustEvent.event_type == COMMUNITY_GOVERNANCE_PROFILE_SELECTED_EVENT)
        .order_by(TrustEvent.created_at.desc(), TrustEvent.id.desc())
        .first()
    )
    if event is None:
        return None

    meta = _json_load(getattr(event, "meta_json", None))
    profile = {
        key: meta[key]
        for key in (
            "community_type",
            "community_type_label",
            "governance_weight",
            "governance_weight_label",
            "preset_key",
            "preset_label",
            "verification_mode",
            "policies",
            "requirements",
            "truth_boundary",
            "requested_preset_key",
            "preset_correction",
        )
        if key in meta
    }
    if not profile:
        return None

    created_at = getattr(event, "created_at", None)
    profile["source_event_id"] = int(event.id)
    profile["recorded_at"] = created_at.isoformat() if created_at else None
    return profile


def _community_domain_for_clan(db: Session, *, clan_id: int) -> Optional[CommunityDomain]:
    return (
        db.query(CommunityDomain)
        .filter(CommunityDomain.clan_id == int(clan_id))
        .order_by(CommunityDomain.id.desc())
        .first()
    )


def _community_domain_feature_mode_for_clan(
    db: Session,
    *,
    clan_id: int,
    feature_key: str,
    default: str,
) -> tuple[str, Optional[CommunityDomain]]:
    domain = _community_domain_for_clan(db, clan_id=int(clan_id))
    if domain is None:
        return default, None

    policy = (
        db.query(CommunityDomainPolicy)
        .filter(CommunityDomainPolicy.community_domain_id == int(domain.id))
        .filter(CommunityDomainPolicy.policy_key == COMMUNITY_DOMAIN_FEATURE_POLICY_KEY)
        .filter(CommunityDomainPolicy.status == "active")
        .order_by(CommunityDomainPolicy.updated_at.desc(), CommunityDomainPolicy.id.desc())
        .first()
    )
    config = _json_load(getattr(policy, "config_json", None) if policy is not None else None)
    features = config.get("features") if isinstance(config.get("features"), dict) else {}
    mode = _safe_str(features.get(feature_key), default).lower()
    return mode, domain


def _domain_member_invites_disabled(
    db: Session,
    *,
    clan: Clan,
) -> tuple[bool, Optional[CommunityDomain]]:
    mode, domain = _community_domain_feature_mode_for_clan(
        db,
        clan_id=int(clan.id),
        feature_key=COMMUNITY_DOMAIN_FEATURE_MEMBER_INVITES,
        default="admin_only",
    )
    return bool(domain is not None and mode == COMMUNITY_DOMAIN_FEATURE_MODE_OFF), domain


def _disabled_domain_invite_preview(
    *,
    clan: Clan,
    domain: Optional[CommunityDomain],
) -> dict[str, Any]:
    return _invite_preview_payload(
        valid=False,
        status="disabled",
        message=(
            "This Community Domain is not accepting invite-based entry right now. "
            "Ask the owner/admin to enable Member Invites in Domain feature policy."
        ),
        clan=clan,
    ) | {
        "feature_key": COMMUNITY_DOMAIN_FEATURE_MEMBER_INVITES,
        "feature_policy_mode": COMMUNITY_DOMAIN_FEATURE_MODE_OFF,
        "community_domain_id": int(domain.id) if domain is not None else None,
        "community_domain_name": getattr(domain, "display_name", None) if domain is not None else None,
    }


def _require_domain_member_invites_enabled(db: Session, *, clan: Clan) -> None:
    disabled, domain = _domain_member_invites_disabled(db, clan=clan)
    if disabled:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "community_domain_feature_disabled",
                "feature_key": COMMUNITY_DOMAIN_FEATURE_MEMBER_INVITES,
                "feature_mode": COMMUNITY_DOMAIN_FEATURE_MODE_OFF,
                "community_domain_id": int(domain.id),
                "community_domain_name": getattr(domain, "display_name", None),
                "message": (
                    "Member invites are not enabled for this Community Domain. "
                    "The owner/admin can change this in Domain feature policy."
                ),
            },
        )


def _optional_current_user(
    db: Session = Depends(get_db),
    token: Optional[str] = Depends(oauth2_scheme),
) -> Optional[User]:
    if not token:
        return None

    try:
        payload = decode_token(token)
    except Exception:
        return None

    subject = _safe_str(payload.get("sub") if isinstance(payload, dict) else "")
    if not subject:
        return None

    return (
        db.query(User)
        .filter(or_(User.email == subject, User.gmfn_id == subject))
        .first()
    )


def _member_display(user: Optional[User]) -> str:
    if not user:
        return "A GSN member"
    return _safe_str(
        getattr(user, "display_name", None)
        or getattr(user, "name", None)
        or getattr(user, "full_name", None)
        or getattr(user, "gmfn_id", None)
        or getattr(user, "email", None)
        or "A GSN member",
        "A GSN member",
    )


def _looks_like_private_contact(value: str) -> bool:
    text = _safe_str(value)
    if not text:
        return False
    if "@" in text:
        return True
    digits = "".join(ch for ch in text if ch.isdigit())
    return len(digits) >= 7


def _public_inviter_display(user: Optional[User]) -> str:
    if user is None:
        return ""

    for value in (
        getattr(user, "display_name", None),
        getattr(user, "name", None),
        getattr(user, "full_name", None),
    ):
        text = _safe_str(value)
        if text and not _looks_like_private_contact(text):
            return text

    return "A GSN member"


def _member_row(
    db: Session,
    m: ClanMembership,
    *,
    marketplace_shop: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    u = db.get(User, m.user_id)
    clan = db.get(Clan, m.clan_id)
    account_setup_complete = bool(u is not None and not is_user_activation_pending(u))
    return {
        "id": int(m.id),
        "clan_id": int(m.clan_id),
        "community_code": _community_code(m.clan_id),
        "clan_name": (clan.name if clan else None),
        "user_id": int(m.user_id),
        "email": (u.email if u else None),
        "display_name": (getattr(u, "display_name", None) if u else None),
        "gmfn_id": (getattr(u, "gmfn_id", None) if u else None),
        "role": m.role,
        "membership_status": "active" if m.left_at is None else "inactive",
        "account_setup_complete": account_setup_complete,
        "account_setup_status": (
            "complete" if account_setup_complete else "password_setup_needed"
        ),
        "marketplace_shop": marketplace_shop,
        "personal_pool_balance": str(m.personal_pool_balance or Decimal("0")),
        "created_at": m.created_at,
    }


def _active_marketplace_shop_summaries_by_owner(
    db: Session,
    *,
    clan_id: int,
) -> dict[int, dict[str, Any]]:
    shops = (
        db.query(MarketplaceShop)
        .join(
            ClanMembership,
            ClanMembership.user_id == MarketplaceShop.owner_user_id,
        )
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
            MarketplaceShop.is_active.is_(True),
        )
        .all()
    )
    return {
        int(shop.owner_user_id): {
            "id": int(shop.id),
            "owner_user_id": int(shop.owner_user_id),
            "clan_id": int(shop.clan_id) if shop.clan_id is not None else None,
            "name": str(shop.name or "").strip(),
            "description": str(shop.description or "").strip() or None,
            "image_url": str(shop.image_url or "").strip() or None,
            "is_active": True,
            "created_at": shop.created_at,
        }
        for shop in shops
    }


def _verification_strength_label(active_count: int) -> str:
    count = max(0, int(active_count or 0))
    if count >= 10:
        return "community_established"
    if count >= 6:
        return "strongly_verified"
    if count >= 3:
        return "community_verified"
    if count >= 1:
        return "lightly_verified"
    return "joined"


def _verification_strength_text(active_count: int) -> str:
    return {
        "community_established": "Community Established",
        "strongly_verified": "Strong member evidence",
        "community_verified": "Community evidence",
        "lightly_verified": "Light member evidence",
        "joined": "Joined / witness not started",
    }[_verification_strength_label(active_count)]


def _aware_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _membership_renewal_status(valid_until: datetime | None, *, now: datetime | None = None) -> str:
    if valid_until is None:
        return "not_started"
    current = _aware_utc(now) or datetime.now(timezone.utc)
    expiry = _aware_utc(valid_until)
    if expiry is None:
        return "not_started"
    if expiry < current:
        return "expired"
    if expiry <= current + timedelta(days=30):
        return "renewal_due"
    return "active"


def _membership_renewal_status_text(status: str) -> str:
    return {
        "active": "Active",
        "renewal_due": "Renewal Due",
        "expired": "Expired",
        "not_started": "Not Started",
    }.get(_safe_str(status, "not_started").lower(), "Not Started")


def _member_witness_can_renew(valid_until: datetime | None, *, now: datetime) -> bool:
    return _membership_renewal_status(valid_until, now=now) in {"renewal_due", "expired"}


def _member_verification_payload(
    db: Session,
    row: CommunityMemberVerification,
    *,
    include_private_fields: bool = False,
) -> dict[str, Any]:
    subject = db.get(User, int(row.subject_user_id))
    verifier = db.get(User, int(row.verifier_user_id))
    payload = {
        "id": int(row.id),
        "community_id": int(row.clan_id),
        "community_code": _community_code(row.clan_id),
        "subject_user_id": int(row.subject_user_id),
        "subject_gsn_id": _safe_str(getattr(subject, "gmfn_id", None)) or None,
        "subject_display_name": _member_display(subject),
        "verifier_user_id": int(row.verifier_user_id),
        "verifier_gsn_id": _safe_str(getattr(verifier, "gmfn_id", None)) or None,
        "verifier_display_name": _member_display(verifier),
        "status": _safe_str(row.status, "active").lower(),
        "verification_year": int(row.verification_year),
        "claim_label": _safe_str(row.claim_label) or None,
        "source": _safe_str(row.source, "member_witness"),
        "created_at": row.created_at,
        "updated_at": row.updated_at,
        "valid_until": row.valid_until,
        "withdrawn_at": row.withdrawn_at,
    }
    if include_private_fields:
        payload["verification_note"] = _safe_str(row.verification_note) or None
        payload["withdrawal_reason"] = _safe_str(row.withdrawal_reason) or None
    return payload


def _member_verification_summary(
    db: Session,
    *,
    clan_id: int,
    subject_user_id: int,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    active_member_rows = (
        db.query(ClanMembership, User)
        .join(User, User.id == ClanMembership.user_id)
        .filter(ClanMembership.clan_id == int(clan_id))
        .filter(ClanMembership.left_at.is_(None))
        .all()
    )
    active_member_ids = {
        int(membership.user_id)
        for membership, user in active_member_rows
        if not is_user_activation_pending(user)
    }
    rows = (
        db.query(CommunityMemberVerification)
        .filter(CommunityMemberVerification.clan_id == int(clan_id))
        .filter(CommunityMemberVerification.subject_user_id == int(subject_user_id))
        .order_by(CommunityMemberVerification.created_at.desc(), CommunityMemberVerification.id.desc())
        .all()
    )
    eligible_rows = [
        row
        for row in rows
        if _safe_str(getattr(row, "status", None), "active").lower() == "active"
        and getattr(row, "withdrawn_at", None) is None
        and int(row.verifier_user_id) in active_member_ids
        and int(row.subject_user_id) in active_member_ids
    ]
    active_rows = [
        row
        for row in eligible_rows
        if (_aware_utc(getattr(row, "valid_until", None)) is None or _aware_utc(getattr(row, "valid_until", None)) >= now)
    ]
    active_count = len(active_rows)
    latest_valid_until = max(
        [row.valid_until for row in active_rows if row.valid_until is not None],
        default=max(
            [
                row.valid_until
                for row in eligible_rows
                if row.valid_until is not None
            ],
            default=None,
        ),
    )
    next_witness_renewal_at = min(
        [row.valid_until for row in active_rows if row.valid_until is not None],
        default=None,
    )
    next_witness_renewal_status = _membership_renewal_status(
        next_witness_renewal_at,
        now=now,
    )
    renewal_status = _membership_renewal_status(latest_valid_until, now=now)
    return {
        "community_id": int(clan_id),
        "community_code": _community_code(clan_id),
        "subject_user_id": int(subject_user_id),
        "active_verification_count": active_count,
        "total_verification_count": len(rows),
        "strength": _verification_strength_label(active_count),
        "strength_label": _verification_strength_text(active_count),
        "public_label": (
            "Community member evidence found"
            if active_count >= 3
            else "Active community member; witness evidence limited"
        ),
        "renewal_status": renewal_status,
        "renewal_status_label": _membership_renewal_status_text(renewal_status),
        "valid_until": latest_valid_until,
        "next_witness_renewal_at": next_witness_renewal_at,
        "next_witness_renewal_status": next_witness_renewal_status,
        "next_witness_renewal_status_label": _membership_renewal_status_text(
            next_witness_renewal_status
        ),
        "items": [_member_verification_payload(db, row) for row in rows],
    }


def _member_witness_request_action_url(row: CommunityMemberVerificationRequest) -> str:
    return (
        f"/app/community-confirmations/policy?community_id={int(row.clan_id)}"
        f"&member_witness_request={quote(row.public_token)}"
    )


def _notify_member_witness_request_created(
    db: Session,
    row: CommunityMemberVerificationRequest,
) -> None:
    subject = db.get(User, int(row.subject_user_id))
    community = db.get(Clan, int(row.clan_id))
    create_notification(
        db,
        user_id=int(row.verifier_user_id),
        kind="community_member_witness.request_to_respond",
        title="Member witness request",
        message=(
            f"{_member_display(subject)} asked you to witness their membership in "
            f"{_safe_str(getattr(community, 'name', None), 'this community')}. "
            "Respond only if you personally know them in this community."
        ),
        action_url=_member_witness_request_action_url(row),
        action_label="Record witness",
        commit=False,
        refresh=False,
    )


def _mark_member_witness_request_notification_read(
    db: Session,
    row: CommunityMemberVerificationRequest,
) -> None:
    notification = (
        db.query(Notification)
        .filter(Notification.user_id == int(row.verifier_user_id))
        .filter(Notification.kind == "community_member_witness.request_to_respond")
        .filter(Notification.action_url == _member_witness_request_action_url(row))
        .first()
    )
    if notification is None or notification.is_read:
        return
    notification.is_read = True
    notification.read_at = datetime.now(timezone.utc)
    db.add(notification)


def _notify_member_witness_requester_result(
    db: Session,
    row: CommunityMemberVerificationRequest,
    *,
    status: str,
) -> None:
    recipient_id = int(row.requested_by_user_id or row.subject_user_id)
    if recipient_id <= 0 or recipient_id == int(row.verifier_user_id):
        return
    verifier = db.get(User, int(row.verifier_user_id))
    community = db.get(Clan, int(row.clan_id))
    normalized_status = _safe_str(status, _safe_str(row.status, "updated")).lower()
    create_notification(
        db,
        user_id=recipient_id,
        kind="community_member_witness.outcome_updated",
        title="Member witness result",
        message=(
            f"{_member_display(verifier)} {normalized_status} your member witness request "
            f"in {_safe_str(getattr(community, 'name', None), 'this community')}."
        ),
        action_url=_member_witness_request_action_url(row),
        action_label="View witness result",
        commit=False,
        refresh=False,
    )


def _member_verification_request_payload(
    db: Session,
    row: CommunityMemberVerificationRequest,
    *,
    include_one_time_code: bool = False,
) -> dict[str, Any]:
    subject = db.get(User, int(row.subject_user_id))
    verifier = db.get(User, int(row.verifier_user_id))
    requester = db.get(User, int(row.requested_by_user_id))
    payload = {
        "id": int(row.id),
        "community_id": int(row.clan_id),
        "community_code": _community_code(row.clan_id),
        "subject_user_id": int(row.subject_user_id),
        "subject_gsn_id": _safe_str(getattr(subject, "gmfn_id", None)) or None,
        "subject_display_name": _member_display(subject),
        "verifier_user_id": int(row.verifier_user_id),
        "verifier_gsn_id": _safe_str(getattr(verifier, "gmfn_id", None)) or None,
        "verifier_display_name": _member_display(verifier),
        "requested_by_user_id": int(row.requested_by_user_id),
        "requester_gsn_id": _safe_str(getattr(requester, "gmfn_id", None)) or None,
        "requester_display_name": _member_display(requester),
        "public_token": row.public_token,
        "status": _safe_str(row.status, "pending").lower(),
        "claim_label": _safe_str(row.claim_label) or None,
        "request_note": _safe_str(row.request_note) or None,
        "response_note": _safe_str(row.response_note) or None,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
        "expires_at": row.expires_at,
        "decided_at": row.decided_at,
        "resulting_verification_id": (
            int(row.resulting_verification_id) if row.resulting_verification_id else None
        ),
        "approval_path": (
            f"/app/community-confirmations/policy?community_id={int(row.clan_id)}"
            f"&member_witness_request={quote(row.public_token)}"
        ),
    }
    if include_one_time_code:
        payload["one_time_code"] = row.one_time_code
    return payload


def _member_witness_approval_token() -> str:
    return secrets.token_urlsafe(18)


def _member_witness_one_time_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _has_current_member_witness_standing(
    db: Session,
    *,
    clan_id: int,
    user_id: int,
    now: datetime,
) -> bool:
    active_member_rows = (
        db.query(ClanMembership, User)
        .join(User, User.id == ClanMembership.user_id)
        .filter(ClanMembership.clan_id == int(clan_id))
        .filter(ClanMembership.left_at.is_(None))
        .all()
    )
    active_member_ids = {
        int(membership.user_id)
        for membership, user in active_member_rows
        if not is_user_activation_pending(user)
    }
    if int(user_id) not in active_member_ids:
        return False

    rows = (
        db.query(CommunityMemberVerification)
        .filter(CommunityMemberVerification.clan_id == int(clan_id))
        .filter(CommunityMemberVerification.subject_user_id == int(user_id))
        .filter(CommunityMemberVerification.status == "active")
        .filter(CommunityMemberVerification.withdrawn_at.is_(None))
        .all()
    )
    for row in rows:
        if int(row.verifier_user_id) not in active_member_ids:
            continue
        valid_until = _aware_utc(getattr(row, "valid_until", None))
        if valid_until is None or valid_until >= now:
            return True
    return False


def _member_witness_community_is_active(clan: Clan) -> bool:
    return _safe_str(getattr(clan, "status", None), "active").lower() == "active"


def _require_member_witness_active_community(clan: Clan) -> None:
    if not _member_witness_community_is_active(clan):
        raise HTTPException(
            status_code=403,
            detail="Member witness verification is only available for active communities",
        )


def _is_activation_ready_user(db: Session, user_id: int) -> bool:
    user = db.get(User, int(user_id))
    return bool(user is not None and not is_user_activation_pending(user))


def _community_domain_is_active(clan: Clan) -> bool:
    return _safe_str(getattr(clan, "status", None), "active").lower() == "active"


def _require_active_domain_admin(
    db: Session,
    clan_ctx: tuple,
    *,
    action_label: str = "community domain action",
) -> tuple[Clan, ClanMembership, User]:
    clan, membership, current_user = _require_clan_admin(clan_ctx)
    if not _is_activation_ready_user(db, int(current_user.id)):
        raise HTTPException(
            status_code=403,
            detail=f"Only activated community admins can manage this {action_label}",
        )
    if not _community_domain_is_active(clan):
        raise HTTPException(
            status_code=403,
            detail=f"This {action_label} is only available for active community domains",
        )
    return clan, membership, current_user


def _member_witness_yearly_limit(verifier_role: str) -> int:
    return 100 if _safe_str(verifier_role).lower() == "admin" else 20


def _member_witness_yearly_count(
    db: Session,
    *,
    clan_id: int,
    verifier_user_id: int,
    year: int,
    exclude_subject_user_id: Optional[int] = None,
) -> int:
    query = (
        db.query(CommunityMemberVerification)
        .filter(CommunityMemberVerification.clan_id == int(clan_id))
        .filter(CommunityMemberVerification.verifier_user_id == int(verifier_user_id))
        .filter(CommunityMemberVerification.verification_year == int(year))
    )
    if exclude_subject_user_id is not None:
        query = query.filter(
            CommunityMemberVerification.subject_user_id != int(exclude_subject_user_id)
        )
    return int(query.count())


def _member_witness_pending_request_count(
    db: Session,
    *,
    clan_id: int,
    verifier_user_id: int,
    year: int,
    now: datetime,
    exclude_subject_user_id: Optional[int] = None,
) -> int:
    query = (
        db.query(CommunityMemberVerificationRequest)
        .filter(CommunityMemberVerificationRequest.clan_id == int(clan_id))
        .filter(CommunityMemberVerificationRequest.verifier_user_id == int(verifier_user_id))
        .filter(CommunityMemberVerificationRequest.status == "pending")
        .filter(CommunityMemberVerificationRequest.expires_at >= _aware_utc(now))
    )
    if exclude_subject_user_id is not None:
        query = query.filter(
            CommunityMemberVerificationRequest.subject_user_id != int(exclude_subject_user_id)
        )
    return int(query.count())


def _member_witness_reserved_count(
    db: Session,
    *,
    clan_id: int,
    verifier_user_id: int,
    year: int,
    now: datetime,
    exclude_subject_user_id: Optional[int] = None,
) -> int:
    return _member_witness_yearly_count(
        db,
        clan_id=clan_id,
        verifier_user_id=verifier_user_id,
        year=year,
        exclude_subject_user_id=exclude_subject_user_id,
    ) + _member_witness_pending_request_count(
        db,
        clan_id=clan_id,
        verifier_user_id=verifier_user_id,
        year=year,
        now=now,
        exclude_subject_user_id=exclude_subject_user_id,
    )


def _record_member_verification_for_verifier(
    db: Session,
    *,
    clan: Clan,
    subject_user_id: int,
    verifier_user_id: int,
    verifier_membership: ClanMembership,
    claim_label: Optional[str] = None,
    verification_note: Optional[str] = None,
    source: str = "member_witness",
) -> tuple[CommunityMemberVerification, str]:
    subject_user_id = int(subject_user_id)
    verifier_user_id = int(verifier_user_id)
    _require_member_witness_active_community(clan)
    if subject_user_id == verifier_user_id:
        raise HTTPException(status_code=400, detail="A member cannot verify themselves")

    subject_membership = _is_active_membership(
        db,
        clan_id=int(clan.id),
        user_id=subject_user_id,
    )
    if subject_membership is None:
        raise HTTPException(status_code=404, detail="Subject is not an active member of this community")
    if not _is_activation_ready_user(db, subject_user_id):
        raise HTTPException(status_code=404, detail="Subject is not an active member of this community")
    if not _is_activation_ready_user(db, verifier_user_id):
        raise HTTPException(status_code=403, detail="Only activated community members can verify another member")

    now = datetime.now(timezone.utc)
    year = int(now.year)
    verifier_role = _safe_str(getattr(verifier_membership, "role", None)).lower()
    verifier_is_admin = verifier_role == "admin"
    if not verifier_is_admin and not _has_current_member_witness_standing(
        db,
        clan_id=int(clan.id),
        user_id=verifier_user_id,
        now=now,
    ):
        raise HTTPException(
            status_code=403,
            detail=(
                "This verifier must have current community witness standing before "
                "they can verify another member. Ask a community admin or already "
                "verified member to stand for this person."
            ),
        )

    existing = (
        db.query(CommunityMemberVerification)
        .filter(CommunityMemberVerification.clan_id == int(clan.id))
        .filter(CommunityMemberVerification.subject_user_id == subject_user_id)
        .filter(CommunityMemberVerification.verifier_user_id == verifier_user_id)
        .first()
    )

    existing_valid_until = _aware_utc(getattr(existing, "valid_until", None)) if existing else None
    existing_is_current = (
        existing is not None
        and _safe_str(existing.status).lower() == "active"
        and existing.withdrawn_at is None
        and (existing_valid_until is None or existing_valid_until >= now)
    )
    if existing_is_current:
        if not _member_witness_can_renew(existing_valid_until, now=now):
            return existing, "You already have an active witness confirmation for this member."

    yearly_limit = _member_witness_yearly_limit(verifier_role)
    reserved_this_year = _member_witness_reserved_count(
        db,
        clan_id=int(clan.id),
        verifier_user_id=verifier_user_id,
        year=year,
        now=now,
        exclude_subject_user_id=subject_user_id,
    )

    if reserved_this_year >= yearly_limit:
        raise HTTPException(
            status_code=409,
            detail=(
                "This verifier has reached the current yearly member-witness limit. "
                "Ask another active community member with witness standing to stand for this person."
            ),
        )

    note = _safe_str(verification_note)[:500] or None
    claim = _safe_str(claim_label)[:160] or None
    valid_until = now + timedelta(days=365)

    if existing is None:
        row = CommunityMemberVerification(
            clan_id=int(clan.id),
            subject_user_id=subject_user_id,
            verifier_user_id=verifier_user_id,
            status="active",
            verification_year=year,
            verification_note=note,
            claim_label=claim,
            source=_safe_str(source, "member_witness")[:32],
            valid_until=valid_until,
        )
        db.add(row)
    else:
        row = existing
        row.status = "active"
        row.verification_year = year
        row.verification_note = note
        row.claim_label = claim
        row.source = _safe_str(source, "member_witness")[:32]
        row.valid_until = valid_until
        row.withdrawn_at = None
        row.withdrawal_reason = None
        row.updated_at = now

    db.flush()
    log_trust_event(
        db,
        event_type=TrustEventType.COMMUNITY_MEMBER_VERIFIED,
        clan_id=int(clan.id),
        actor_user_id=verifier_user_id,
        subject_user_id=subject_user_id,
        meta={
            "reason": "community_member_witness_confirmation",
            "claim_label": claim,
            "source": _safe_str(source, "member_witness"),
            "valid_until": valid_until.isoformat(),
        },
        dedupe_key=f"community-member-verified-{int(row.id)}-{year}",
        commit=False,
        refresh=False,
    )
    return row, "Member witness confirmation recorded."


def _is_last_admin(db: Session, *, clan_id: int) -> bool:
    admins_count = (
        db.query(ClanMembership)
        .filter(ClanMembership.clan_id == clan_id, ClanMembership.role == "admin")
        .count()
    )
    return admins_count <= 1


def _normalize_invite_days(days: Optional[int]) -> int:
    if days is None:
        return 7
    if days < 1:
        return 1
    if days > 30:
        return 30
    return days


def _normalize_invite_max_uses(max_uses: Optional[int]) -> Optional[int]:
    if max_uses is None:
        return None
    if max_uses < 1:
        return 1
    if max_uses > 100:
        return 100
    return max_uses


def _shareable_join_invite_max_uses(
    clan: Clan,
    requested_max_uses: Optional[int],
) -> int:
    requested = _normalize_invite_max_uses(requested_max_uses)
    if requested is not None:
        return int(requested)

    clan_setting = _normalize_invite_max_uses(getattr(clan, "invite_max_uses", None))
    if clan_setting is not None:
        return int(clan_setting)

    return DEFAULT_SHAREABLE_JOIN_INVITE_MAX_USES


def _minimum_invite_ttl_hours() -> int:
    raw = str(os.getenv("GMFN_JOIN_INVITE_MIN_TTL_HOURS") or "24").strip()
    try:
        hours = int(raw)
    except ValueError:
        hours = 24
    return max(0, min(hours, 24 * 30))


def _effective_invite_expires_at(
    *,
    created_at: Optional[datetime],
    expires_at: Optional[datetime],
    qr_policy_key: Optional[str] = None,
) -> Optional[datetime]:
    if _safe_str(qr_policy_key) in COMMUNITY_QR_POLICY_KEYS:
        return None

    safe_expires_at = _utc_aware(expires_at)
    safe_created_at = _utc_aware(created_at)
    min_hours = _minimum_invite_ttl_hours()

    if safe_expires_at is None or safe_created_at is None or min_hours <= 0:
        return safe_expires_at

    minimum_expires_at = safe_created_at + timedelta(hours=min_hours)
    if safe_expires_at < minimum_expires_at:
        return minimum_expires_at
    return safe_expires_at


def _ensure_invite_expiry(
    db: Session,
    clan: Clan,
    *,
    days: Optional[int] = None,
) -> Clan:
    now = datetime.now(timezone.utc)
    days = _normalize_invite_days(days)
    changed = False

    if not getattr(clan, "invite_code", None):
        clan.invite_code = secrets.token_urlsafe(16)
        changed = True

    if getattr(clan, "invite_created_at", None) is None:
        clan.invite_created_at = now
        changed = True

    if getattr(clan, "invite_expires_at", None) is None:
        clan.invite_expires_at = now + timedelta(days=days)
        changed = True

    if getattr(clan, "invite_uses", None) is None:
        clan.invite_uses = 0
        changed = True

    if changed:
        db.commit()
        db.refresh(clan)

    return clan


def _utc_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _is_invite_expired(clan: Clan) -> bool:
    expires_at = _effective_invite_expires_at(
        created_at=getattr(clan, "invite_created_at", None),
        expires_at=getattr(clan, "invite_expires_at", None),
    )
    if expires_at is None:
        return False
    return expires_at < datetime.now(timezone.utc)


def _is_clan_invite_expired(invite: ClanInvite) -> bool:
    expires_at = _effective_invite_expires_at(
        created_at=getattr(invite, "created_at", None),
        expires_at=getattr(invite, "expires_at", None),
        qr_policy_key=getattr(invite, "qr_policy_key", None),
    )
    if expires_at is None:
        return False
    return expires_at < datetime.now(timezone.utc)


def _is_clan_invite_used_up(invite: ClanInvite) -> bool:
    max_uses = int(getattr(invite, "max_uses", 0) or 0)
    return max_uses > 0 and int(getattr(invite, "uses", 0) or 0) >= max_uses


def _latest_usable_clan_invite(
    db: Session,
    *,
    clan_id: int,
    desired_qr_policy_key: Optional[str] = None,
    desired_admission_mode: Optional[str] = None,
    desired_voting_admin_override: bool = False,
) -> Optional[ClanInvite]:
    desired = _safe_str(desired_qr_policy_key)
    fallback: Optional[ClanInvite] = None
    rows = (
        db.query(ClanInvite)
        .filter(ClanInvite.clan_id == int(clan_id))
        .order_by(ClanInvite.created_at.desc(), ClanInvite.id.desc())
        .all()
    )

    for invite in rows:
        if not bool(getattr(invite, "is_active", True)):
            continue
        if getattr(invite, "revoked_at", None) is not None:
            continue
        if _is_clan_invite_expired(invite):
            continue
        if _is_clan_invite_used_up(invite):
            continue
        if desired and _safe_str(getattr(invite, "qr_policy_key", None)) != desired:
            if fallback is None:
                fallback = invite
            continue
        if desired_admission_mode and not _invite_matches_share_policy(
            invite,
            desired_max_uses=None,
            strict=False,
            desired_admission_mode=desired_admission_mode,
            desired_voting_admin_override=desired_voting_admin_override,
        ):
            continue
        return invite

    return fallback


def _retire_active_clan_invites(
    db: Session,
    *,
    clan_id: int,
) -> int:
    rows = (
        db.query(ClanInvite)
        .filter(ClanInvite.clan_id == int(clan_id))
        .order_by(ClanInvite.created_at.desc(), ClanInvite.id.desc())
        .all()
    )

    retired = 0
    now = datetime.now(timezone.utc)
    for invite in rows:
        if not bool(getattr(invite, "is_active", True)):
            continue
        if getattr(invite, "revoked_at", None) is not None:
            continue
        invite.is_active = False
        invite.revoked_at = now
        retired += 1

    if retired:
        db.commit()

    return retired


def _retire_active_clan_qr_policy_invites(
    db: Session,
    *,
    clan_id: int,
    desired_qr_policy_key: Optional[str],
) -> int:
    desired = _safe_str(desired_qr_policy_key)
    if not desired:
        return 0

    rows = (
        db.query(ClanInvite)
        .filter(ClanInvite.clan_id == int(clan_id))
        .filter(ClanInvite.qr_policy_key.isnot(None))
        .order_by(ClanInvite.created_at.desc(), ClanInvite.id.desc())
        .all()
    )

    retired = 0
    now = datetime.now(timezone.utc)
    for invite in rows:
        if not bool(getattr(invite, "is_active", True)):
            continue
        if getattr(invite, "revoked_at", None) is not None:
            continue
        if _safe_str(getattr(invite, "qr_policy_key", None)) == desired:
            continue
        invite.is_active = False
        invite.revoked_at = now
        retired += 1

    return retired


def _invite_matches_share_policy(
    invite: ClanInvite,
    *,
    desired_max_uses: Optional[int],
    strict: bool,
    desired_qr_policy_key: Optional[str] = None,
    desired_admission_mode: Optional[str] = None,
    desired_voting_admin_override: bool = False,
) -> bool:
    if (
        desired_qr_policy_key
        and _safe_str(getattr(invite, "qr_policy_key", None)) != desired_qr_policy_key
    ):
        return False
    if desired_admission_mode:
        invite_mode = _safe_str(getattr(invite, "admission_mode", None)).lower()
        legacy_vote_snapshot = (
            not invite_mode
            and _normalized_admission_mode(desired_admission_mode)
            == LEGACY_ADMISSION_MODE
        )
        if (
            not legacy_vote_snapshot
            and invite_mode != _normalized_admission_mode(desired_admission_mode)
        ):
            return False
        expected_override = bool(
            desired_voting_admin_override
            and _normalized_admission_mode(desired_admission_mode) == ADMISSION_MODE_VOTE
        )
        if bool(getattr(invite, "voting_admin_override", False)) != expected_override:
            return False
    expected_max_uses = int(desired_max_uses) if desired_max_uses is not None else None
    saved_max_uses = getattr(invite, "max_uses", None)
    saved_max_uses = (
        int(saved_max_uses)
        if saved_max_uses is not None and int(saved_max_uses) > 0
        else None
    )
    if strict and saved_max_uses != expected_max_uses:
        return False
    return True


def _clan_from_community_code(
    db: Session,
    community_code: Optional[str],
) -> Optional[Clan]:
    safe_code = _safe_str(community_code).upper()
    if not safe_code:
        return None

    clan = db.query(Clan).filter(Clan.community_code == safe_code).first()
    if clan is not None:
        return clan

    prefix = "GMFN-C-"
    if safe_code.startswith(prefix):
        suffix = safe_code[len(prefix) :].strip()
        if suffix.isdigit():
            return db.get(Clan, int(suffix))

    return None


def _clan_from_community_key(db: Session, community_key: Optional[str]) -> Optional[Clan]:
    key = _safe_str(community_key).upper()
    if not key:
        return None

    if key.isdigit():
        return db.get(Clan, int(key))

    clan = db.query(Clan).filter(Clan.community_code == key).first()
    if clan is not None:
        return clan

    for prefix in ("GMFN-C-", "GSN-C-", "GMFM-C-"):
        if key.startswith(prefix):
            suffix = key[len(prefix) :].strip()
            if suffix.isdigit():
                return db.get(Clan, int(suffix))

    return None


def _community_affiliation_payload(row: CommunityDomainAffiliation) -> dict[str, Any]:
    parent = getattr(row, "parent", None)
    affiliate = getattr(row, "affiliate", None)
    return {
        "id": int(row.id),
        "parent_community_id": int(row.parent_clan_id),
        "parent_community_code": _community_code(row.parent_clan_id, clan=parent),
        "parent_community_name": getattr(parent, "name", None),
        "affiliate_community_id": int(row.affiliate_clan_id),
        "affiliate_community_code": _community_code(row.affiliate_clan_id, clan=affiliate),
        "affiliate_community_name": getattr(affiliate, "name", None),
        "status": _safe_str(row.status, "pending"),
        "request_note": getattr(row, "request_note", None),
        "decision_note": getattr(row, "decision_note", None),
        "requested_by_user_id": int(row.requested_by_user_id),
        "decided_by_user_id": (
            int(row.decided_by_user_id)
            if getattr(row, "decided_by_user_id", None) is not None
            else None
        ),
        "created_at": getattr(row, "created_at", None),
        "updated_at": getattr(row, "updated_at", None),
        "decided_at": getattr(row, "decided_at", None),
    }


def _external_registration_fingerprint(
    *,
    registration_type: str,
    registration_reference: Optional[str],
    registered_name: Optional[str],
    issuing_body: Optional[str],
) -> Optional[str]:
    raw_parts = [
        registration_type,
        registration_reference or "",
        registered_name or "",
        issuing_body or "",
    ]
    normalized = "|".join(_safe_str(part).strip().upper() for part in raw_parts)
    if not normalized.strip("|"):
        return None
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:24]


def _external_registration_record_payload(row: TrustEvent) -> dict[str, Any]:
    meta = getattr(row, "meta", None) or {}
    if not isinstance(meta, dict):
        meta = {}
    return {
        "id": int(row.id),
        "event_type": row.event_type,
        "community_id": int(row.clan_id) if row.clan_id is not None else None,
        "recorded_by_user_id": int(row.actor_user_id),
        "status": "recorded",
        "registration_type": _safe_str(meta.get("registration_type"), "CAC"),
        "registration_reference_recorded": bool(meta.get("registration_reference_present")),
        "registered_name_recorded": bool(meta.get("registered_name_present")),
        "issuing_body": _safe_str(meta.get("issuing_body")) or None,
        "note_recorded": bool(meta.get("note_present")),
        "evidence_fingerprint": _safe_str(meta.get("evidence_fingerprint")) or None,
        "raw_reference_stored": bool(meta.get("raw_reference_stored")),
        "record_detail_storage": _safe_str(meta.get("record_detail_storage")),
        "record_purpose": "supporting_domain_claim_evidence",
        "verification_effect": "none",
        "public_exposure": "private_admin_record_only",
        "boundary": (
            "Recorded supporting evidence only. This is not GSN verification, "
            "not current leadership evidence, not community consent, and not member belonging."
        ),
        "created_at": getattr(row, "created_at", None),
    }


_ensure_user_gmfn_id = ensure_user_gmfn_id


def _join_request_qr_policy_key(db: Session, join_request: ClanJoinRequest) -> str:
    if not join_request.invite_id:
        return ""
    invite = db.get(ClanInvite, int(join_request.invite_id))
    return _safe_str(getattr(invite, "qr_policy_key", None)) if invite else ""


def _qr_policy_required_approval_floor(
    qr_policy_key: Optional[str],
    *,
    active_reviewers: int,
) -> int:
    key = _safe_str(qr_policy_key)
    if key == "strict_entry" and active_reviewers > 1:
        return 2
    return 1


def _qr_policy_review_guardrail(qr_policy_key: Optional[str]) -> dict[str, Any]:
    key = _safe_str(qr_policy_key)
    if key in {"open_growth", "open_marketplace"}:
        return {
            "approval_posture": key,
            "summary": (
                "Open marketplace entry can welcome people immediately when Instant Join is enabled; "
                "verification and sensitive benefits remain separate."
                if key == "open_marketplace"
                else "Broad approval is acceptable, but verification remains separate."
            ),
            "requires_manual_review": True,
            "requires_later_verification": True,
            "requires_payment_or_permit_check": False,
            "strict_multi_reviewer_review": False,
            "pilot_override_blocked": False,
        }
    if key == "strict_entry":
        return {
            "approval_posture": "strict_entry",
            "summary": "Use stronger due process before activation when more than one reviewer is available.",
            "requires_manual_review": True,
            "requires_later_verification": True,
            "requires_payment_or_permit_check": False,
            "strict_multi_reviewer_review": True,
            "pilot_override_blocked": True,
        }
    if key == "market_access":
        return {
            "approval_posture": "market_access",
            "summary": "Check organiser, dues, stall, shop, or permit records before relying on membership status.",
            "requires_manual_review": True,
            "requires_later_verification": True,
            "requires_payment_or_permit_check": True,
            "strict_multi_reviewer_review": False,
            "pilot_override_blocked": True,
        }
    if key == "reviewed_access":
        return {
            "approval_posture": "reviewed_access",
            "summary": "An executive review is required before activation; verification can follow later.",
            "requires_manual_review": True,
            "requires_later_verification": True,
            "requires_payment_or_permit_check": False,
            "strict_multi_reviewer_review": False,
            "pilot_override_blocked": False,
        }
    return {
        "approval_posture": None,
        "summary": None,
        "requires_manual_review": True,
        "requires_later_verification": True,
        "requires_payment_or_permit_check": False,
        "strict_multi_reviewer_review": False,
        "pilot_override_blocked": False,
    }


def _current_join_status(
    db: Session,
    *,
    join_request: ClanJoinRequest,
    active_membership_count: Optional[int] = None,
    reviewer_rows: Optional[list[tuple[ClanMembership, User]]] = None,
    votes: Optional[list[ClanJoinVote]] = None,
) -> dict[str, Any]:
    admission_policy = _join_request_admission_policy(
        db,
        join_request=join_request,
    )
    if active_membership_count is None:
        active_membership_count = _active_clan_member_count(
            db,
            clan_id=int(join_request.clan_id),
        )
    if reviewer_rows is None:
        reviewer_rows = _active_reviewer_memberships(
            db,
            clan_id=int(join_request.clan_id),
        )
    if votes is None:
        votes = (
            db.query(ClanJoinVote)
            .filter(ClanJoinVote.join_request_id == int(join_request.id))
            .all()
        )

    approvals = sum(
        1 for v in votes if str(getattr(v, "vote", "")).lower() == "approve"
    )
    rejects = sum(
        1 for v in votes if str(getattr(v, "vote", "")).lower() == "reject"
    )
    neutrals = sum(
        1 for v in votes if str(getattr(v, "vote", "")).lower() == "neutral"
    )
    total_votes = len(votes)

    if admission_policy["requires_admin_approval"]:
        reviewer_rows = [
            (membership, user)
            for membership, user in reviewer_rows
            if _safe_str(getattr(membership, "role", None)).lower() == "admin"
        ]
    active_reviewers = len(reviewer_rows)
    qr_policy_key = _join_request_qr_policy_key(db, join_request)
    base_required = (
        1
        if admission_policy["requires_admin_approval"]
        else max(
            1,
            int(
                (Decimal(active_reviewers) * JOIN_APPROVAL_RATIO).to_integral_value(
                    rounding="ROUND_CEILING"
                )
            ),
        )
    )
    required_floor = _qr_policy_required_approval_floor(
        qr_policy_key,
        active_reviewers=active_reviewers,
    )
    required = max(base_required, required_floor)
    if active_reviewers > 0:
        required = min(required, active_reviewers)
    guardrail = _qr_policy_review_guardrail(qr_policy_key)

    return {
        "approvals": approvals,
        "rejects": rejects,
        "neutrals": neutrals,
        "total_votes": total_votes,
        "active_member_count": active_reviewers,
        "active_membership_count": active_membership_count,
        "active_reviewer_count": active_reviewers,
        "required_approvals": required,
        "base_required_approvals": base_required,
        "qr_policy_required_approval_floor": required_floor,
        "qr_policy_review_guardrail": guardrail,
        "threshold_ratio": str(JOIN_APPROVAL_RATIO),
        "eligible_reviewers": [
            {
                "user_id": int(user.id),
                "gmfn_id": _safe_str(getattr(user, "gmfn_id", None)) or None,
                "display": _member_display(user),
                "role": _safe_str(getattr(membership, "role", None), "user"),
            }
            for membership, user in reviewer_rows
        ],
        **admission_policy,
    }


def _is_reviewer_eligible_user(user: Optional[User]) -> bool:
    return not is_user_activation_pending(user)


def _active_reviewer_memberships(
    db: Session,
    *,
    clan_id: int,
) -> list[tuple[ClanMembership, User]]:
    rows = (
        db.query(ClanMembership, User)
        .join(User, User.id == ClanMembership.user_id)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.created_at.asc(), ClanMembership.id.asc())
        .all()
    )
    return [(membership, user) for membership, user in rows if _is_reviewer_eligible_user(user)]


_QR_POLICY_NOTIFICATION_LABELS = {
    "open_growth": "Open NGO / church growth",
    "open_marketplace": "Open marketplace entry",
    "reviewed_access": "Reviewed community access",
    "strict_entry": "Strict school / professional body",
    "market_access": "Marketplace dues / permit access",
}


def _qr_policy_label(qr_policy_key: Optional[str]) -> Optional[str]:
    return _QR_POLICY_NOTIFICATION_LABELS.get(_safe_str(qr_policy_key))


def _public_qr_policy_hint(*values: Optional[str]) -> Optional[str]:
    for raw in values:
        value = _safe_str(raw)
        if value in COMMUNITY_QR_POLICY_KEYS:
            return value
    return None


def _qr_policy_notification_suffix(qr_policy_key: Optional[str]) -> str:
    label = _qr_policy_label(qr_policy_key)
    if not label:
        return ""
    return f" QR entry policy: {label}."


def _qr_preapproval_allows_auto_approval(qr_policy_key: Optional[str]) -> bool:
    key = _safe_str(qr_policy_key)
    return key in {"", "open_growth", "reviewed_access"}


def _normalize_qr_phone(value: Any) -> str:
    raw = _safe_str(value)
    digits = "".join(ch for ch in raw if ch.isdigit())
    if not digits:
        return ""
    return f"+{digits}" if raw.startswith("+") else digits


def _normalize_qr_preapproval_value(match_type: str, value: Any) -> str:
    key = _safe_str(match_type).lower()
    if key == "phone":
        return _normalize_qr_phone(value)
    if key == "email":
        return _safe_str(value).lower()
    if key == "gmfn_id":
        return _safe_str(value).upper()
    return ""


def _qr_preapproval_input_match(payload: ClanQrPreApprovalIn) -> tuple[str, str]:
    candidates = (
        ("gmfn_id", payload.gmfn_id),
        ("phone", payload.phone_e164),
        ("email", payload.email),
    )
    for match_type, value in candidates:
        match_value = _normalize_qr_preapproval_value(match_type, value)
        if match_value:
            return match_type, match_value
    raise HTTPException(
        status_code=422,
        detail={
            "code": "qr_preapproval_identifier_required",
            "message": "Add a phone number, email, or existing GSN ID before saving this pre-approved member.",
        },
    )


def _qr_preapproval_out(row: ClanQrPreApproval) -> dict[str, Any]:
    return {
        "id": int(row.id),
        "clan_id": int(row.clan_id),
        "display_name": _safe_str(row.display_name) or None,
        "phone_e164": _safe_str(row.phone_e164) or None,
        "email": _safe_str(row.email) or None,
        "gmfn_id": _safe_str(row.gmfn_id) or None,
        "match_type": _safe_str(row.match_type),
        "match_value": _safe_str(row.match_value),
        "approval_note": _safe_str(row.approval_note) or None,
        "status": _safe_str(row.status, "active"),
        "added_by_user_id": int(row.added_by_user_id),
        "matched_user_id": int(row.matched_user_id) if row.matched_user_id else None,
        "matched_join_request_id": (
            int(row.matched_join_request_id) if row.matched_join_request_id else None
        ),
        "matched_at": row.matched_at,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def _qr_preapproval_join_candidates(
    payload: JoinApplicationIn,
    *,
    applicant_user: Optional[User],
) -> list[tuple[str, str]]:
    raw_candidates = [
        ("gmfn_id", payload.existing_gmfn_id),
        ("gmfn_id", getattr(applicant_user, "gmfn_id", None)),
        ("phone", payload.phone_e164),
        ("phone", getattr(applicant_user, "phone_e164", None)),
        ("email", getattr(applicant_user, "email", None)),
    ]
    candidates: list[tuple[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for match_type, raw_value in raw_candidates:
        value = _normalize_qr_preapproval_value(match_type, raw_value)
        if not value:
            continue
        pair = (match_type, value)
        if pair in seen:
            continue
        seen.add(pair)
        candidates.append(pair)
    return candidates


def _find_qr_preapproval_match(
    db: Session,
    *,
    clan_id: int,
    payload: JoinApplicationIn,
    applicant_user: Optional[User],
) -> Optional[ClanQrPreApproval]:
    for match_type, match_value in _qr_preapproval_join_candidates(
        payload,
        applicant_user=applicant_user,
    ):
        row = (
            db.query(ClanQrPreApproval)
            .filter(
                ClanQrPreApproval.clan_id == int(clan_id),
                ClanQrPreApproval.status == "active",
                ClanQrPreApproval.match_type == match_type,
                ClanQrPreApproval.match_value == match_value,
            )
            .order_by(ClanQrPreApproval.created_at.desc(), ClanQrPreApproval.id.desc())
            .first()
        )
        if row is not None:
            return row
    return None


def _mark_qr_preapproval_matched(
    db: Session,
    *,
    preapproval: ClanQrPreApproval,
    applicant_user: User,
    join_request: ClanJoinRequest,
) -> None:
    preapproval.matched_user_id = int(applicant_user.id)
    preapproval.matched_join_request_id = int(join_request.id)
    preapproval.matched_at = datetime.now(timezone.utc)
    db.add(preapproval)
    log_trust_event(
        db,
        event_type="join_request.qr_preapproval_matched",
        clan_id=int(join_request.clan_id),
        actor_user_id=int(applicant_user.id),
        subject_user_id=int(applicant_user.id),
        meta={
            "reason": "qr_preapproved_member_matched",
            "join_request_id": int(join_request.id),
            "preapproval_id": int(preapproval.id),
            "match_type": _safe_str(preapproval.match_type),
            "match_value": _safe_str(preapproval.match_value),
            "invite_id": int(join_request.invite_id) if join_request.invite_id else None,
        },
        dedupe_key=f"qr-preapproval-matched:{int(preapproval.id)}:{int(join_request.id)}",
    )


def _join_request_out(
    db: Session,
    req: ClanJoinRequest,
    *,
    active_membership_count: Optional[int] = None,
    reviewer_rows: Optional[list[tuple[ClanMembership, User]]] = None,
    votes: Optional[list[ClanJoinVote]] = None,
) -> dict[str, Any]:
    clan = db.get(Clan, int(req.clan_id))
    inviter = (
        db.get(User, int(req.invited_by_user_id)) if req.invited_by_user_id else None
    )
    invite = db.get(ClanInvite, int(req.invite_id)) if req.invite_id else None
    applicant = (
        db.get(User, int(req.applicant_user_id)) if req.applicant_user_id else None
    )
    stats = _current_join_status(
        db,
        join_request=req,
        active_membership_count=active_membership_count,
        reviewer_rows=reviewer_rows,
        votes=votes,
    )
    qr_preapproval_match = (
        db.query(ClanQrPreApproval)
        .filter(ClanQrPreApproval.matched_join_request_id == int(req.id))
        .order_by(ClanQrPreApproval.matched_at.desc(), ClanQrPreApproval.id.desc())
        .first()
    )
    governance_profile = (
        _community_governance_profile_for_clan(db, clan_id=int(clan.id))
        if clan is not None
        else None
    )
    applicant_email = _safe_str(getattr(applicant, "email", None))
    if applicant_email.lower().endswith("@pending.gmfn.local"):
        applicant_email = ""

    return {
        "id": int(req.id),
        "clan_id": int(req.clan_id),
        "community_code": _community_code(req.clan_id),
        "clan_name": (clan.name if clan else None),
        "marketplace_name": (getattr(clan, "marketplace_name", None) if clan else None),
        "governance_profile": governance_profile,
        "applicant_user_id": (
            int(req.applicant_user_id) if req.applicant_user_id is not None else None
        ),
        "applicant_name": (
            _safe_str(getattr(applicant, "display_name", None)) or None
        ),
        "applicant_phone_e164": (
            _safe_str(getattr(applicant, "phone_e164", None)) or None
        ),
        "applicant_email": applicant_email or None,
        "applicant_gmfn_id": (getattr(applicant, "gmfn_id", None) if applicant else None),
        "invite_id": (int(req.invite_id) if req.invite_id is not None else None),
        "request_source": _safe_str(getattr(req, "request_source", None), "invite"),
        "admission_mode_snapshot": (
            _safe_str(getattr(req, "admission_mode_snapshot", None)) or None
        ),
        "admin_override_snapshot": bool(
            getattr(req, "admin_override_snapshot", False)
        ),
        "invite_code": (invite.code if invite else None),
        "qr_policy_key": (_safe_str(getattr(invite, "qr_policy_key", None)) or None),
        "qr_preapproval_match": (
            _qr_preapproval_out(qr_preapproval_match)
            if qr_preapproval_match is not None
            else None
        ),
        "invited_by_user_id": (
            int(req.invited_by_user_id) if req.invited_by_user_id is not None else None
        ),
        "invited_by_email": (inviter.email if inviter else None),
        "invited_by_display": (_member_display(inviter) if inviter else None),
        "status": req.status,
        "created_at": req.created_at,
        "decided_at": req.decided_at,
        "approvals": stats["approvals"],
        "rejects": stats["rejects"],
        "neutrals": stats["neutrals"],
        "total_votes": stats["total_votes"],
        "active_member_count": stats["active_member_count"],
        "active_membership_count": stats["active_membership_count"],
        "active_reviewer_count": stats["active_reviewer_count"],
        "required_approvals": stats["required_approvals"],
        "base_required_approvals": stats["base_required_approvals"],
        "qr_policy_required_approval_floor": stats["qr_policy_required_approval_floor"],
        "qr_policy_review_guardrail": stats["qr_policy_review_guardrail"],
        "threshold_ratio": stats["threshold_ratio"],
        "eligible_reviewers": stats["eligible_reviewers"],
        "admission_mode": stats["admission_mode"],
        "admission_mode_label": stats["admission_mode_label"],
        "voting_admin_override": stats["voting_admin_override"],
    }


def _pending_applicant_email(phone_e164: str) -> str:
    digits = "".join(ch for ch in _safe_str(phone_e164) if ch.isdigit())
    return f"{digits}@pending.gmfn.local"


def _join_applicant_display_name(payload: JoinApplicationIn) -> str:
    return " ".join(
        part
        for part in (_safe_str(payload.first_name), _safe_str(payload.surname))
        if part
    )


def _join_identity_profile_payload(
    payload: JoinApplicationIn,
    *,
    applicant_email: str,
) -> dict[str, Any]:
    return _identity_profile_payload_for_entry(
        display_name=_join_applicant_display_name(payload),
        phone_e164=payload.phone_e164,
        email=applicant_email,
        country=payload.country,
        date_of_birth=payload.date_of_birth,
        birth_country=payload.birth_country or payload.country,
        birth_place=payload.birth_place,
        country_of_origin=payload.country_of_origin,
        residential_area=payload.residential_area,
        browser_locale=None,
        browser_timezone=None,
        client_fingerprint=None,
        device_label=None,
    )


def _join_identity_match_error(
    *,
    user: User,
    signal: str,
    invite_code: str,
    clan: Clan,
) -> HTTPException:
    return HTTPException(
        status_code=409,
        detail={
            "code": "join_identity_match_review_required",
            "message": (
                "These join details look like an existing GSN identity. "
                "Enter the existing GSN ID if it belongs to you, or ask "
                "the community helper to review this before a second identity "
                "is created."
            ),
            "signal": signal,
            "next_action": "use_gsn_id_or_identity_review",
            "next_action_label": "Use GSN ID or review identity",
            "invite_code": invite_code,
            "community_id": int(clan.id),
            "community_code": _community_code(clan.id, clan=clan),
            "community_name": clan.name,
            "marketplace_name": getattr(clan, "marketplace_name", None),
            "gmfn_id": _safe_str(getattr(user, "gmfn_id", None)) or None,
        },
    )


def _raise_if_join_profile_matches_existing_identity(
    db: Session,
    *,
    payload: JoinApplicationIn,
    applicant_email: str,
    invite_code: str,
    clan: Clan,
) -> dict[str, Any]:
    profile_payload = _join_identity_profile_payload(
        payload,
        applicant_email=applicant_email,
    )
    profile_check = IdentityVerificationCheck(
        verification_type="identity_profile",
        provider_key="join.profile_and_place",
        status="recorded",
        subject_reference=profile_payload.get("display_name"),
        confidence_score=20,
        submitted_payload_json=json.dumps(profile_payload, sort_keys=True),
    )
    profile_match, profile_signal = _find_existing_user_by_identity_profile_checks(
        db,
        checks=[profile_check],
    )
    if profile_match is not None:
        raise _join_identity_match_error(
            user=profile_match,
            signal=profile_signal,
            invite_code=invite_code,
            clan=clan,
        )
    return profile_payload


def _record_join_identity_profile_check(
    db: Session,
    *,
    applicant_user: User,
    profile_payload: dict[str, Any],
) -> None:
    existing_check = (
        db.query(IdentityVerificationCheck)
        .filter(
            IdentityVerificationCheck.user_id == int(applicant_user.id),
            IdentityVerificationCheck.verification_type == "identity_profile",
            IdentityVerificationCheck.provider_key == "join.profile_and_place",
        )
        .order_by(IdentityVerificationCheck.id.asc())
        .first()
    )
    normalized_payload = {
        "display_name_key": profile_payload.get("display_name_key"),
        "date_of_birth": profile_payload.get("date_of_birth"),
        "country_key": profile_payload.get("country_key"),
        "birth_country_key": profile_payload.get("birth_country_key"),
        "birth_place_key": profile_payload.get("birth_place_key"),
        "country_of_origin_key": profile_payload.get("country_of_origin_key"),
        "residential_area_key": profile_payload.get("residential_area_key"),
    }
    check = existing_check or IdentityVerificationCheck(
        user_id=int(applicant_user.id),
        verification_type="identity_profile",
        provider_key="join.profile_and_place",
        status="recorded",
        confidence_score=20,
        explanation=(
            "Join request profile evidence was recorded for identity-risk review. "
            "This is not external identity verification."
        ),
    )
    check.region_code = profile_payload.get("country_key")
    check.subject_reference = profile_payload.get("display_name")
    check.submitted_payload_json = json.dumps(profile_payload, sort_keys=True)
    check.normalized_identity_json = json.dumps(normalized_payload, sort_keys=True)
    db.add(check)


def _is_active_membership(
    db: Session,
    *,
    clan_id: int,
    user_id: int,
) -> Optional[ClanMembership]:
    return (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.user_id == int(user_id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )


def _already_member_join_payload(
    db: Session,
    *,
    clan: Clan,
    user: User,
    membership: ClanMembership,
) -> dict[str, Any]:
    activation_pending = is_user_activation_pending(user)
    latest_join_request = None
    if activation_pending:
        latest_join_request = (
            db.query(ClanJoinRequest)
            .filter(
                ClanJoinRequest.clan_id == int(clan.id),
                ClanJoinRequest.applicant_user_id == int(user.id),
                ClanJoinRequest.status == "approved",
            )
            .order_by(ClanJoinRequest.id.desc())
            .first()
        )
    request_id = int(latest_join_request.id) if latest_join_request is not None else None
    activation_path = (
        _frontend_activation_path(_safe_str(getattr(user, "gmfn_id", None)), request_id)
        if activation_pending and request_id is not None
        else None
    )
    return {
        "ok": True,
        "result_status": "already_member",
        "code": "already_member",
        "message": (
            "You already belong to this community. Your existing GSN identity "
            "was reused; no new identity was created."
        ),
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "community_name": clan.name,
        "marketplace_name": getattr(clan, "marketplace_name", None),
        "user_id": int(user.id),
        "gmfn_id": _safe_str(getattr(user, "gmfn_id", None)) or None,
        "membership": _member_row(db, membership),
        "request": None,
        "existing_identity": True,
        "identity_reused": True,
        "status": "approved",
        "request_id": request_id,
        "activation_pending": activation_pending,
        "activation_required": activation_pending,
        "activation_path": activation_path,
        "result_channel": "activation-ready" if activation_pending else "approved-existing-member",
        "result_path": activation_path or f"/app/community/{int(clan.id)}",
    }

def _join_request_status_payload(
    db: Session,
    request: Request,
    req: ClanJoinRequest,
) -> dict[str, Any]:
    applicant = (
        db.get(User, int(req.applicant_user_id))
        if req.applicant_user_id is not None
        else None
    )
    clan = db.get(Clan, int(req.clan_id))
    inviter = (
        db.get(User, int(req.invited_by_user_id))
        if req.invited_by_user_id is not None
        else None
    )
    invite = db.get(ClanInvite, int(req.invite_id)) if req.invite_id else None
    qr_policy_key = _safe_str(getattr(invite, "qr_policy_key", None)) if invite else ""
    stats = _current_join_status(db, join_request=req)
    qr_preapproval_match = (
        db.query(ClanQrPreApproval)
        .filter(ClanQrPreApproval.matched_join_request_id == int(req.id))
        .order_by(ClanQrPreApproval.matched_at.desc(), ClanQrPreApproval.id.desc())
        .first()
    )
    governance_profile = (
        _community_governance_profile_for_clan(db, clan_id=int(clan.id))
        if clan is not None
        else None
    )

    gmfn_id = getattr(applicant, "gmfn_id", None) if applicant else None
    safe_status = str(req.status).lower()
    existing_identity_marker = (
        _safe_str(getattr(req, "activation_delivery_status", None)).lower()
        == "not_required"
    )
    activation_not_required = (
        safe_status == "approved"
        and existing_identity_marker
    )
    activation_required = bool(safe_status == "approved" and not activation_not_required)

    saved_activation_link = _safe_str(getattr(req, "activation_link", None))
    if (
        activation_required
        and not saved_activation_link
        and gmfn_id
        and str(req.status).lower() == "approved"
    ):
        saved_activation_link = _frontend_activation_link(request, gmfn_id, int(req.id))

    saved_activation_path = _safe_str(getattr(req, "activation_path", None))
    if (
        activation_required
        and not saved_activation_path
        and gmfn_id
        and str(req.status).lower() == "approved"
    ):
        saved_activation_path = _frontend_activation_path(gmfn_id, int(req.id))

    request_id = int(req.id)
    pending_status_path = f"/pending-approval?request_id={request_id}"
    approval_path = f"/join-approval/{request_id}"

    if safe_status == "approved" and not activation_required:
        result_channel = "approved-existing-member"
        result_path = f"/app/community/{int(req.clan_id)}"
    elif safe_status == "approved":
        result_channel = "activation-ready"
        result_path = saved_activation_path or approval_path
    elif safe_status == "rejected":
        result_channel = "request-rejected"
        result_path = approval_path
    else:
        result_channel = "pending-review"
        result_path = pending_status_path

    return {
        "request_id": request_id,
        "status": req.status,
        "gmfn_id": gmfn_id,
        "community_id": int(req.clan_id),
        "community_code": _community_code(req.clan_id, clan=clan),
        "community_name": (getattr(clan, "name", None) if clan else None),
        "marketplace_name": (getattr(clan, "marketplace_name", None) if clan else None),
        "governance_profile": governance_profile,
        "admission_mode": stats["admission_mode"],
        "admission_mode_label": stats["admission_mode_label"],
        "voting_admin_override": stats["voting_admin_override"],
        "membership_truth_boundary": stats.get("membership_truth_boundary"),
        "invite_id": int(req.invite_id) if req.invite_id else None,
        "invite_code": getattr(invite, "code", None) if invite else None,
        "qr_policy_key": qr_policy_key or None,
        "qr_policy_label": _qr_policy_label(qr_policy_key) if qr_policy_key else None,
        "qr_preapproved": qr_preapproval_match is not None,
        "qr_preapproval_match": (
            {
                "id": int(qr_preapproval_match.id),
                "display_name": _safe_str(qr_preapproval_match.display_name) or None,
                "match_type": _safe_str(qr_preapproval_match.match_type),
                "matched_at": qr_preapproval_match.matched_at,
            }
            if qr_preapproval_match is not None
            else None
        ),
        "invited_by_user_id": int(req.invited_by_user_id) if req.invited_by_user_id else None,
        "invited_by_email": (getattr(inviter, "email", None) if inviter else None),
        "invited_by_display": (_member_display(inviter) if inviter else None),
        "pending_status_path": pending_status_path,
        "approval_path": approval_path,
        "result_channel": result_channel,
        "result_path": result_path,
        "activation_path": saved_activation_path or None,
        "activation_link": saved_activation_link or None,
        "activation_message": getattr(req, "activation_message", None),
        "activation_required": activation_required,
        "existing_identity": existing_identity_marker,
        "identity_reused": existing_identity_marker,
        "activation_generated_at": (
            req.activation_generated_at.isoformat()
            if getattr(req, "activation_generated_at", None)
            else None
        ),
        "activation_delivery_status": getattr(req, "activation_delivery_status", None),
        "activation_delivered_at": (
            req.activation_delivered_at.isoformat()
            if getattr(req, "activation_delivered_at", None)
            else None
        ),
        "approvals": stats["approvals"],
        "rejects": stats["rejects"],
        "neutrals": stats["neutrals"],
        "total_votes": stats["total_votes"],
        "active_member_count": stats["active_member_count"],
        "active_membership_count": stats["active_membership_count"],
        "active_reviewer_count": stats["active_reviewer_count"],
        "required_approvals": stats["required_approvals"],
        "base_required_approvals": stats["base_required_approvals"],
        "qr_policy_required_approval_floor": stats["qr_policy_required_approval_floor"],
        "qr_policy_review_guardrail": stats["qr_policy_review_guardrail"],
        "threshold_ratio": stats["threshold_ratio"],
        "eligible_reviewers": stats["eligible_reviewers"],
        "next_step": (
            "open-community"
            if safe_status == "approved" and not activation_required
            else "activate-membership"
            if safe_status == "approved"
            else "review-decision"
            if safe_status == "rejected"
            else None
        ),
        "message": str(req.status).lower(),
    }


def _existing_join_request_conflict_detail(
    db: Session,
    request: Request,
    *,
    req: ClanJoinRequest,
    authorized_applicant: bool = False,
) -> dict[str, Any]:
    safe_status = _safe_str(getattr(req, "status", None)).lower()
    message = (
        "A pending join request already exists"
        if safe_status == "pending"
        else "This join request was already approved"
        if safe_status == "approved"
        else "This join request already has a final decision"
    )

    detail = {
        "code": f"{safe_status or 'existing'}_request_exists",
        "message": (
            f"{message}. Reopen the protected continuation saved by the original "
            "application browser, or use verified account recovery."
        ),
        "protected_continuation_required": True,
    }
    if authorized_applicant:
        detail.update(_join_request_status_payload(db, request, req))
        detail["protected_continuation_required"] = False
    return detail


def _mark_activation_opened_if_needed(
    db: Session,
    *,
    req: ClanJoinRequest,
) -> ClanJoinRequest:
    if str(getattr(req, "status", "")).lower() != "approved":
        return req

    if (
        _safe_str(getattr(req, "activation_delivery_status", None)).lower()
        == "not_required"
    ):
        return req

    current_delivery = _safe_str(getattr(req, "activation_delivery_status", None)).lower()
    if current_delivery == "opened" and getattr(req, "activation_delivered_at", None):
        return req

    req.activation_delivery_status = "opened"
    if getattr(req, "activation_delivered_at", None) is None:
        req.activation_delivered_at = datetime.now(timezone.utc)

    db.add(req)
    db.commit()
    db.refresh(req)
    return req


def _gmfn_id_matches_user(value: Any, user: Optional[User]) -> bool:
    if user is None:
        return False

    raw = _safe_str(value).upper()
    stored = _safe_str(getattr(user, "gmfn_id", None)).upper()
    if not raw or not stored:
        return False

    if raw == stored:
        return True

    if raw.startswith("GSN-U-") and stored.startswith("GMFN-U-"):
        return raw[6:] == stored[7:]
    if raw.startswith("GMFN-U-") and stored.startswith("GSN-U-"):
        return raw[7:] == stored[6:]

    return False


def _resolve_public_join_clan(
    db: Session,
    *,
    invite_code: str,
    community_code: Optional[str] = None,
) -> tuple[Optional[Clan], Optional[ClanInvite]]:
    safe_invite_code = _safe_str(invite_code)
    if safe_invite_code:
        invite_row = (
            db.query(ClanInvite)
            .filter(ClanInvite.code == safe_invite_code)
            .order_by(ClanInvite.created_at.desc(), ClanInvite.id.desc())
            .first()
        )
        if invite_row:
            clan = db.get(Clan, int(invite_row.clan_id))
            if clan:
                return clan, invite_row

        legacy_clan = db.query(Clan).filter(Clan.invite_code == safe_invite_code).first()
        if legacy_clan is not None:
            return legacy_clan, None

    community_clan = _clan_from_community_code(db, community_code)
    if community_clan is not None:
        return community_clan, None

    return None, None

PUBLIC_FRONTEND_ORIGIN = "https://app.globalsupportnetwork.org"
SUSPENDED_PUBLIC_FRONTEND_HOSTS = {"frontend.onrender.com"}


def _is_private_frontend_host(hostname: str) -> bool:
    host = _safe_str(hostname).lower()
    if host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"}:
        return True
    if host.startswith("192.168.") or host.startswith("10."):
        return True
    parts = host.split(".")
    if len(parts) >= 2 and parts[0] == "172":
        try:
            second = int(parts[1])
        except ValueError:
            return False
        return 16 <= second <= 31
    return False


def _is_suspended_public_frontend_host(hostname: str) -> bool:
    return _safe_str(hostname).lower() in SUSPENDED_PUBLIC_FRONTEND_HOSTS


def _is_public_frontend_origin(origin: str) -> bool:
    text = _safe_str(origin)
    if not text:
        return False
    try:
        parsed = urlparse(text)
    except Exception:
        return False
    return (
        parsed.scheme in {"http", "https"}
        and bool(parsed.hostname)
        and not _is_private_frontend_host(parsed.hostname)
        and not _is_suspended_public_frontend_host(parsed.hostname)
    )


def _frontend_origin(request: Request) -> str:
    configured = _safe_str(
        os.getenv("FRONTEND_BASE_URL")
        or os.getenv("GMFN_FRONTEND_BASE_URL")
        or os.getenv("PUBLIC_FRONTEND_URL")
    )
    if _is_public_frontend_origin(configured):
        return configured.rstrip("/")

    request_origin = _safe_str(request.headers.get("origin"))
    if _is_public_frontend_origin(request_origin):
        return request_origin.rstrip("/")

    return PUBLIC_FRONTEND_ORIGIN


def _frontend_community_join_link(
    request: Request,
    *,
    invite_code: str,
) -> str:
    origin = _frontend_origin(request)
    safe_invite_code = quote(str(invite_code or "").strip(), safe="")
    return f"{origin}/start/join/{safe_invite_code}"


def _ready_join_preview_for_clan(
    db: Session,
    *,
    clan: Clan,
    message: str,
    desired_qr_policy_key: Optional[str] = None,
) -> Optional[dict[str, Any]]:
    disabled, domain = _domain_member_invites_disabled(db, clan=clan)
    if disabled:
        return _disabled_domain_invite_preview(clan=clan, domain=domain)

    latest_invite = _latest_usable_clan_invite(
        db,
        clan_id=int(clan.id),
        desired_qr_policy_key=desired_qr_policy_key,
    )
    if latest_invite is not None:
        invited_by_user_id = getattr(latest_invite, "created_by_user_id", None)
        return _invite_preview_payload(
            valid=True,
            status="ready",
            message=message,
            clan=clan,
            invite_row=latest_invite,
            invited_by_user_id=(
                int(invited_by_user_id) if invited_by_user_id is not None else None
            ),
        )

    clan = _ensure_invite_expiry(db, clan, days=None)
    if _is_invite_expired(clan):
        return None

    inviter_membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan.id),
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.created_at.asc(), ClanMembership.id.asc())
        .first()
    )

    return _invite_preview_payload(
        valid=True,
        status="ready",
        message=message,
        clan=clan,
        invited_by_user_id=(
            int(inviter_membership.user_id) if inviter_membership else None
        ),
    )


def _frontend_activation_path(gmfn_id: str, request_id: Optional[int] = None) -> str:
    params: dict[str, Any] = {"gmfn_id": gmfn_id}
    if request_id is not None:
        params["request_id"] = int(request_id)
    return f"/activate-membership?{urlencode(params)}"


def _frontend_activation_link(
    request: Request,
    gmfn_id: str,
    request_id: Optional[int] = None,
) -> str:
    origin = _frontend_origin(request)
    return f"{origin}{_frontend_activation_path(gmfn_id, request_id)}"


def _build_invite_text(
    *,
    clan: Clan,
    invite_link: str,
    inviter: Optional[User],
    instant_join: bool = False,
) -> str:
    inviter_name = _member_display(inviter)
    clan_name = _safe_str(clan.name, "our GSN community")
    next_step = (
        "Open to join."
        if instant_join
        else "Open to request access. Approval is required."
    )
    return "\n".join(
        [
            f"{inviter_name} invited you to join {clan_name} on GSN.",
            next_step,
            invite_link,
        ]
    )


def _build_activation_package(
    *,
    request: Request,
    clan: Clan,
    applicant: User,
    inviter: Optional[User],
    join_request: ClanJoinRequest,
) -> dict[str, Any]:
    gmfn_id = _safe_str(getattr(applicant, "gmfn_id", None))
    activation_path = _frontend_activation_path(gmfn_id, int(join_request.id))
    activation_link = _frontend_activation_link(request, gmfn_id, int(join_request.id))
    sign_in_link = f"{_frontend_origin(request)}/login?force=1"
    community_code = _community_code(clan.id)
    inviter_name = _member_display(inviter)
    marketplace_name = _safe_str(getattr(clan, "marketplace_name", None))

    lines = [
        "Congratulations,",
        "",
        f"Your request to join {clan.name} has been approved.",
        f"Your GSN ID is: {gmfn_id}",
        f"Community ID: {community_code}",
        f"Invited by: {inviter_name}",
    ]

    if marketplace_name:
        lines.append(f"Community / Market: {marketplace_name}")

    lines.extend(
        [
            "",
            "Important: your approval is not the final step. You still need to activate this GSN ID before normal sign-in will work.",
            "",
            "Next step:",
            "1. Return to the protected application browser where you sent this request.",
            "2. Open the approval status and continue to activation.",
            "3. Create your own new password. Do not ask anyone else to choose or send a password for you.",
            "4. After activation, use your GSN ID and the password you created to sign in.",
            "",
            "This is a one-time account setup link. It identifies the activation screen but does not prove account ownership:",
            activation_link,
            "",
            "After activation, use the permanent GSN sign-in page instead:",
            sign_in_link,
            "Do not keep reopening the one-time setup link.",
            "",
            "If the protected continuation is no longer available, use verified account recovery. A GSN ID or request ID alone cannot activate an account.",
            "",
            "- Sent via GSN",
        ]
    )

    return {
        "gmfn_id": gmfn_id,
        "community_id": int(clan.id),
        "community_code": community_code,
        "community_name": clan.name,
        "marketplace_name": marketplace_name or None,
        "invited_by_user_id": int(join_request.invited_by_user_id) if join_request.invited_by_user_id else None,
        "invited_by_email": (getattr(inviter, "email", None) if inviter else None),
        "invited_by_display": inviter_name,
        "activation_path": activation_path,
        "activation_link": activation_link,
        "sign_in_link": sign_in_link,
        "activation_message": "\n".join(lines),
        "lineage": {
            "origin_community_id": int(clan.id),
            "origin_community_code": community_code,
            "origin_community_name": clan.name,
            "inviter_user_id": int(join_request.invited_by_user_id) if join_request.invited_by_user_id else None,
            "invite_id": int(join_request.invite_id) if join_request.invite_id else None,
            "join_request_id": int(join_request.id),
        },
    }


def _build_rejection_package(
    *,
    clan: Clan,
    inviter: Optional[User],
    join_request: ClanJoinRequest,
) -> dict[str, Any]:
    community_code = _community_code(clan.id)
    inviter_name = _member_display(inviter)
    marketplace_name = _safe_str(getattr(clan, "marketplace_name", None))
    approval_path = f"/join-approval/{int(join_request.id)}"

    return {
        "community_id": int(clan.id),
        "community_code": community_code,
        "community_name": clan.name,
        "marketplace_name": marketplace_name or None,
        "invited_by_user_id": int(join_request.invited_by_user_id) if join_request.invited_by_user_id else None,
        "invited_by_email": (getattr(inviter, "email", None) if inviter else None),
        "invited_by_display": inviter_name,
        "approval_path": approval_path,
        "decision_message": (
            f"Your request to join {clan.name} was not approved by the community at this time. "
            "Open the decision page to review the status."
        ),
        "lineage": {
            "origin_community_id": int(clan.id),
            "origin_community_code": community_code,
            "origin_community_name": clan.name,
            "inviter_user_id": int(join_request.invited_by_user_id) if join_request.invited_by_user_id else None,
            "invite_id": int(join_request.invite_id) if join_request.invite_id else None,
            "join_request_id": int(join_request.id),
        },
    }


def _ensure_invite_acceptance_notification(
    db: Session,
    *,
    join_request: ClanJoinRequest,
    applicant: User | None = None,
    clan: Clan | None = None,
    inviter: User | None = None,
    commit: bool = False,
    refresh: bool = False,
) -> Notification | None:
    if join_request.invite_id is None or join_request.invited_by_user_id is None:
        return None

    applicant = applicant or db.get(User, int(join_request.applicant_user_id))
    clan = clan or db.get(Clan, int(join_request.clan_id))
    inviter = inviter or db.get(User, int(join_request.invited_by_user_id))
    if not applicant or not clan or not inviter:
        return None
    if int(inviter.id) == int(applicant.id):
        return None

    return ensure_notification(
        db,
        user_id=int(inviter.id),
        kind="community.invite.accepted",
        title="Your invite was accepted",
        message=(
            f"{_member_display(applicant)} joined {clan.name} through your invite."
        ),
        action_url=(
            f"/app/community/{int(clan.id)}"
            f"?join_request_id={int(join_request.id)}"
        ),
        action_label="Open community",
        commit=commit,
        refresh=refresh,
    )


def _approve_join_request(
    db: Session,
    *,
    join_request: ClanJoinRequest,
    request: Request,
) -> dict[str, Any]:
    join_request = (
        db.query(ClanJoinRequest)
        .filter(ClanJoinRequest.id == int(join_request.id))
        .populate_existing()
        .with_for_update()
        .first()
    )
    if join_request is None:
        raise HTTPException(status_code=404, detail="Join request not found")
    current_status = _safe_str(join_request.status, "pending").lower()
    if current_status != "pending":
        if current_status == "approved":
            repaired_notification = _ensure_invite_acceptance_notification(
                db,
                join_request=join_request,
                commit=True,
                refresh=True,
            )
            if repaired_notification is not None:
                dispatch_notification_channels(db, repaired_notification)
        return {
            "ok": True,
            "status": current_status,
            "status_already_final": True,
            "join_request_id": int(join_request.id),
            "message": f"This request is already {current_status}.",
        }

    applicant = (
        db.query(User)
        .filter(User.id == int(join_request.applicant_user_id))
        .populate_existing()
        .with_for_update()
        .first()
    )
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant user missing")

    applicant = ensure_user_gmfn_id(db, applicant, commit=False, refresh=False)

    clan = db.get(Clan, int(join_request.clan_id))
    if not clan:
        raise HTTPException(status_code=404, detail="Community not found")

    if not _safe_str(getattr(clan, "community_code", None)):
        clan.community_code = f"GMFN-C-{int(clan.id):06d}"
        db.add(clan)

    inviter = (
        db.get(User, int(join_request.invited_by_user_id))
        if join_request.invited_by_user_id is not None
        else None
    )
    inviter_acceptance_notification = None

    active_membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan.id),
            ClanMembership.user_id == int(applicant.id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if active_membership is None:
        _assert_community_member_capacity_available(db, clan_id=int(clan.id))

    membership = ensure_membership(
        db=db,
        clan=clan,
        user=applicant,
        role="user",
        commit=False,
        refresh=False,
    )

    existing_identity = (
        _safe_str(getattr(join_request, "activation_delivery_status", None)).lower()
        == "not_required"
    )

    join_request.status = "approved"
    join_request.decided_at = datetime.now(timezone.utc)
    retire_join_review_notifications(
        db,
        join_request_id=int(join_request.id),
    )

    activation_grant = None
    if not existing_identity:
        activation_grant = authorize_join_activation_grant(
            db,
            join_request_id=int(join_request.id),
            user_id=int(applicant.id),
        )

    if existing_identity:
        join_request.activation_link = None
        join_request.activation_message = None
        join_request.activation_generated_at = None
        join_request.activation_delivery_status = "not_required"
    elif activation_grant is not None:
        activation = _build_activation_package(
            request=request,
            clan=clan,
            applicant=applicant,
            inviter=inviter,
            join_request=join_request,
        )
        join_request.activation_link = activation.get("activation_link")
        join_request.activation_message = activation.get("activation_message")
        join_request.activation_generated_at = datetime.now(timezone.utc)
        join_request.activation_delivery_status = "pending"
    else:
        activation = {
            "gmfn_id": applicant.gmfn_id,
            "community_id": int(clan.id),
            "community_code": _community_code(clan.id, clan=clan),
            "community_name": clan.name,
            "marketplace_name": _safe_str(getattr(clan, "marketplace_name", None)) or None,
            "activation_path": None,
            "activation_link": None,
            "activation_message": None,
        }
        join_request.activation_link = None
        join_request.activation_message = None
        join_request.activation_generated_at = None
        join_request.activation_delivery_status = "recovery_required"

    db.add(join_request)

    inviter_acceptance_notification = _ensure_invite_acceptance_notification(
        db,
        join_request=join_request,
        applicant=applicant,
        clan=clan,
        inviter=inviter,
        commit=False,
        refresh=False,
    )

    if existing_identity:
        create_notification(
            db,
            user_id=int(applicant.id),
            kind="approval_success",
            title="You were approved",
            message=(
                f"{clan.name} approved your request. Your existing GSN ID was reused; "
                "no new identity was created."
            ),
            action_url=f"/app/marketplace?community={int(clan.id)}",
            action_label="Open community",
            commit=False,
            refresh=False,
        )
        activation = {
            "gmfn_id": applicant.gmfn_id,
            "community_id": int(clan.id),
            "community_code": _community_code(clan.id, clan=clan),
            "community_name": clan.name,
            "marketplace_name": _safe_str(getattr(clan, "marketplace_name", None)) or None,
            "invited_by_user_id": int(join_request.invited_by_user_id) if join_request.invited_by_user_id else None,
            "invited_by_email": (getattr(inviter, "email", None) if inviter else None),
            "invited_by_display": (_member_display(inviter) if inviter else None),
            "activation_path": None,
            "activation_link": None,
            "activation_message": None,
            "lineage": {
                "origin_community_id": int(clan.id),
                "origin_community_code": _community_code(clan.id, clan=clan),
                "origin_community_name": clan.name,
                "inviter_user_id": int(join_request.invited_by_user_id) if join_request.invited_by_user_id else None,
                "invite_id": int(join_request.invite_id) if join_request.invite_id else None,
                "join_request_id": int(join_request.id),
            },
        }
    else:
        create_notification(
            db,
            user_id=int(applicant.id),
            kind="approval_success",
            title="You were approved",
            message=(
                "Return to the protected application browser to activate your GSN account."
                if activation_grant is not None
                else "This older application requires verified account recovery before activation."
            ),
            action_url=(
                _safe_str(activation.get("activation_path"), "/activate-membership")
                if activation_grant is not None
                else "/login?force=1"
            ),
            action_label=("Activate now" if activation_grant is not None else "Open recovery"),
            commit=False,
            refresh=False,
        )
    
    create_notification(
        db,
        user_id=int(applicant.id),
        kind="trust_update",
        title="Your trust has changed",
        message="Your approval has updated your trust standing.",
        action_url="/app/trust",
        action_label="View Trust",
        commit=False,
        refresh=False,
    )

    log_trust_event(
        db,
        event_type=TrustEventType.CLAN_JOIN_VIA_INVITE,
        clan_id=int(clan.id),
        actor_user_id=int(applicant.id),
        subject_user_id=int(applicant.id),
        meta={
            "reason": (
                "existing_user_join_request_approved"
                if existing_identity
                else "new_applicant_join_request_approved"
            ),
            "join_request_id": int(join_request.id),
            "invite_id": int(join_request.invite_id) if join_request.invite_id else None,
            "invited_by_user_id": int(join_request.invited_by_user_id) if join_request.invited_by_user_id else None,
            "membership_id": int(membership.id),
            "user_id": int(applicant.id),
            "gmfn_id": _safe_str(getattr(applicant, "gmfn_id", None)) or None,
            "identity_reused": existing_identity,
        },
        dedupe_key=f"join-request-approved:{int(join_request.id)}",
        commit=False,
        refresh=False,
    )

    activate_pending_member_commerce_profile(
        db,
        user_id=int(applicant.id),
        clan_id=int(clan.id),
    )

    db.commit()
    db.refresh(join_request)
    db.refresh(membership)
    if inviter_acceptance_notification is not None:
        db.refresh(inviter_acceptance_notification)
        dispatch_notification_channels(db, inviter_acceptance_notification)

    return {
        "ok": True,
        "status": "approved",
        "gmfn_id": applicant.gmfn_id,
        "user_id": int(applicant.id),
        "membership_id": int(membership.id),
        "existing_identity": existing_identity,
        "identity_reused": existing_identity,
        "activation_required": not existing_identity,
        "legacy_recovery_required": bool(
            not existing_identity and activation_grant is None
        ),
        "message": (
            "Applicant approved with existing GSN ID."
            if existing_identity
            else "Applicant approved and GSN ID issued."
        ),
        **activation,
        "activation_generated_at": join_request.activation_generated_at,
        "activation_delivery_status": join_request.activation_delivery_status,
    }


def _reject_join_request(
    db: Session,
    *,
    join_request: ClanJoinRequest,
) -> dict[str, Any]:
    join_request = (
        db.query(ClanJoinRequest)
        .filter(ClanJoinRequest.id == int(join_request.id))
        .populate_existing()
        .with_for_update()
        .first()
    )
    if join_request is None:
        raise HTTPException(status_code=404, detail="Join request not found")
    current_status = _safe_str(join_request.status, "pending").lower()
    if current_status != "pending":
        return {
            "ok": True,
            "status": current_status,
            "status_already_final": True,
            "join_request_id": int(join_request.id),
            "message": f"This request is already {current_status}.",
        }

    applicant = db.get(User, int(join_request.applicant_user_id))
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant user missing")

    clan = db.get(Clan, int(join_request.clan_id))
    if not clan:
        raise HTTPException(status_code=404, detail="Community not found")

    if not _safe_str(getattr(clan, "community_code", None)):
        clan.community_code = f"GMFN-C-{int(clan.id):06d}"
        db.add(clan)

    inviter = (
        db.get(User, int(join_request.invited_by_user_id))
        if join_request.invited_by_user_id is not None
        else None
    )

    rejection = _build_rejection_package(
        clan=clan,
        inviter=inviter,
        join_request=join_request,
    )

    join_request.status = "rejected"
    join_request.decided_at = datetime.now(timezone.utc)
    retire_join_review_notifications(
        db,
        join_request_id=int(join_request.id),
    )

    db.add(join_request)
    db.commit()
    db.refresh(join_request)

    create_notification(
        db,
        user_id=int(applicant.id),
        kind="approval_rejected",
        title="Your request was not approved",
        message=f"The community did not approve your request to join {clan.name} yet.",
        action_url=_safe_str(rejection.get("approval_path"), f"/join-approval/{int(join_request.id)}"),
        action_label="View decision",
    )

    return {
        "ok": True,
        "status": "rejected",
        "user_id": int(applicant.id),
        "message": "Applicant was not approved by the community.",
        **rejection,
    }

def _public_whatsapp_contact_for_user(db: Session, user: Optional[User]) -> Optional[str]:
    if not user:
        return None
    phone = _safe_str(getattr(user, "phone_e164", None))
    if not phone or not getattr(user, "phone_verified_at", None):
        return None
    if not _user_settings_table_exists(db):
        return phone
    try:
        settings = (
            db.query(UserSettings)
            .filter(UserSettings.user_id == int(user.id))
            .first()
        )
    except OperationalError:
        db.rollback()
        return phone
    if settings is not None and not bool(getattr(settings, "show_whatsapp_public", False)):
        return None
    return phone


def _official_community_contact(db: Session, clan: Clan) -> dict[str, Any]:
    admin_rows = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan.id),
            ClanMembership.left_at.is_(None),
            ClanMembership.role == "admin",
        )
        .order_by(ClanMembership.id.asc())
        .all()
    )
    creator_id = int(getattr(clan, "created_by_user_id", 0) or 0)
    admin_user_ids = [int(row.user_id) for row in admin_rows]
    ordered_user_ids = (
        ([creator_id] if creator_id in admin_user_ids else [])
        + [user_id for user_id in admin_user_ids if user_id != creator_id]
    )

    for user_id in ordered_user_ids:
        user = db.get(User, int(user_id))
        contact = _public_whatsapp_contact_for_user(db, user)
        if not contact:
            continue
        return {
            "official_whatsapp_number": contact,
            "official_whatsapp_label": _member_display(user),
            "official_contact_ready": True,
        }

    return {
        "official_whatsapp_number": None,
        "official_whatsapp_label": None,
        "official_contact_ready": False,
    }


def _membership_role_for_user(
    db: Session | None,
    *,
    clan_id: int,
    user_id: int | None,
) -> Optional[str]:
    if db is None or not user_id:
        return None
    row = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.user_id == int(user_id),
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.id.desc())
        .first()
    )
    return _safe_str(getattr(row, "role", None)) or None


def _clan_out(
    clan: Clan,
    db: Session | None = None,
    current_user_id: int | None = None,
) -> dict[str, Any]:
    contact = _official_community_contact(db, clan) if db is not None else {}
    membership_role = _membership_role_for_user(
        db,
        clan_id=int(clan.id),
        user_id=current_user_id,
    )
    governance_profile = (
        _community_governance_profile_for_clan(db, clan_id=int(clan.id))
        if db is not None
        else None
    )
    active_member_count = (
        _active_clan_member_count(db, clan_id=int(clan.id))
        if db is not None
        else 0
    )
    admission_policy = (
        _community_admission_policy(db, clan=clan)
        if db is not None
        else {
            "admission_mode": LEGACY_ADMISSION_MODE,
            "admission_mode_label": _admission_mode_label(LEGACY_ADMISSION_MODE),
            "voting_admin_override": False,
        }
    )
    return {
        "id": int(clan.id),
        "name": clan.name,
        "description": clan.description,
        "marketplace_name": getattr(clan, "marketplace_name", None),
        "marketplace_description": getattr(clan, "marketplace_description", None),
        "community_code": _community_code(clan.id),
        "status": _safe_str(getattr(clan, "status", None), "active"),
        "member_count": active_member_count,
        "active_member_count": active_member_count,
        "membership_status": "active" if membership_role else "unknown",
        "role": membership_role,
        "member_role": membership_role,
        "membership_role": membership_role,
        "notice_posting_policy": getattr(clan, "notice_posting_policy", None) or "members",
        "governance_profile": governance_profile,
        "admission_mode": admission_policy["admission_mode"],
        "admission_mode_label": admission_policy["admission_mode_label"],
        "voting_admin_override": admission_policy["voting_admin_override"],
        **contact,
    }


@router.post("/", status_code=201, response_model=ClanOut)
def create_clan(
    payload: ClanCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user = _ensure_user_gmfn_id(db, current_user)

    existing = db.query(Clan).filter(Clan.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Community name already exists")

    now = datetime.now(timezone.utc)

    derived_marketplace_name = (
        (payload.marketplace_name or "").strip()
        or f"{payload.name.strip()} Marketplace"
    )
    derived_marketplace_description = (
        (payload.marketplace_description or "").strip()
        or f"Marketplace for {payload.name.strip()} community members."
    )

    clan = Clan(
        name=payload.name.strip(),
        description=(payload.description or "").strip() or None,
        marketplace_name=derived_marketplace_name,
        marketplace_description=derived_marketplace_description,
        invite_code=secrets.token_urlsafe(16),
        invite_created_at=now,
        invite_expires_at=now + timedelta(days=7),
        invite_max_uses=None,
        invite_uses=0,
        admission_mode=ADMISSION_MODE_INSTANT,
        voting_admin_override=False,
    )
    db.add(clan)
    db.commit()
    db.refresh(clan)

    ensure_membership(db=db, clan=clan, user=current_user, role="admin")

    return _clan_out(clan, db, int(current_user.id))


@router.get("/me", response_model=MyClansOut)
def list_my_clans(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clans = list_visible_user_clans(db=db, user=current_user)
    items = [_clan_out(clan, db, int(current_user.id)) for clan in clans]
    return {"items": items, "total": len(items)}


@router.get("/join-search", response_model=dict[str, Any])
def search_joinable_communities(
    request: Request,
    query: str = Query(..., min_length=2, max_length=80),
    limit: int = Query(default=12, ge=1, le=20),
    db: Session = Depends(get_db),
):
    remote_ip = client_ip(
        dict(request.headers),
        fallback=(request.client.host if request.client else "unknown"),
    )
    rate = rate_limiter.check(
        key=f"community-join-search:{remote_ip}",
        max_requests=30,
        window_seconds=60,
    )
    if not rate.ok:
        raise HTTPException(
            status_code=429,
            detail=f"Too many searches. Try again in {rate.reset_in_seconds} seconds.",
        )

    safe_query = _safe_str(query)
    pattern = f"%{safe_query}%"
    rows = (
        db.query(Clan)
        .filter(
            Clan.status == "active",
            or_(
                Clan.name.ilike(pattern),
                Clan.community_code.ilike(pattern),
            ),
        )
        .order_by(Clan.name.asc(), Clan.id.asc())
        .limit(int(limit))
        .all()
    )
    items: list[dict[str, Any]] = []
    for clan in rows:
        if _is_default_clan_name(getattr(clan, "name", None)):
            continue
        policy = _community_search_join_policy(clan=clan)
        description = _safe_str(getattr(clan, "description", None))
        items.append(
            {
                "community_id": int(clan.id),
                "community_code": _community_code(clan.id, clan=clan),
                "community_name": clan.name,
                "description": description[:240] or None,
                "admission_mode": policy["admission_mode"],
                "admission_mode_label": policy["admission_mode_label"],
                "admin_override": policy["admin_override"],
                "admission_explanation": (
                    "Membership begins immediately after a verified request."
                    if policy["instant_join"]
                    else "Community members review the request. An admin may act only when override is enabled."
                ),
            }
        )
    return {"ok": True, "query": safe_query, "items": items, "total": len(items)}


@router.get("/join-search/{community_id}", response_model=dict[str, Any])
def get_joinable_community(
    community_id: int,
    request: Request,
    db: Session = Depends(get_db),
):
    remote_ip = client_ip(
        dict(request.headers),
        fallback=(request.client.host if request.client else "unknown"),
    )
    rate = rate_limiter.check(
        key=f"community-join-detail:{remote_ip}",
        max_requests=30,
        window_seconds=60,
    )
    if not rate.ok:
        raise HTTPException(status_code=429, detail="Too many requests. Try again shortly.")
    clan = db.get(Clan, int(community_id))
    if (
        clan is None
        or _safe_str(getattr(clan, "status", "active"), "active").lower() != "active"
        or _is_default_clan_name(getattr(clan, "name", None))
    ):
        raise HTTPException(status_code=404, detail="Community not available for requests")
    policy = _community_search_join_policy(clan=clan)
    description = _safe_str(getattr(clan, "description", None))
    return {
        "ok": True,
        "community": {
            "community_id": int(clan.id),
            "community_code": _community_code(clan.id, clan=clan),
            "community_name": clan.name,
            "description": description[:240] or None,
            "admission_mode": policy["admission_mode"],
            "admission_mode_label": policy["admission_mode_label"],
            "admin_override": policy["admin_override"],
            "admission_explanation": (
                "Membership begins immediately after a verified request."
                if policy["instant_join"]
                else "Community members review the request. An admin may act only when override is enabled."
            ),
        },
    }


@router.get("/{clan_id}/admission-policy", response_model=dict[str, Any])
def get_community_admission_policy(
    clan_id: int,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, _current_user = clan_ctx
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")
    stored_clan = db.get(Clan, int(clan_id)) or clan
    return {
        "ok": True,
        "community_id": int(clan.id),
        "community_code": _community_code(stored_clan.id, clan=stored_clan),
        "community_name": stored_clan.name,
        "viewer_role": _safe_str(getattr(membership, "role", None), "user"),
        "can_manage": _safe_str(getattr(membership, "role", None)).lower() == "admin",
        **_community_admission_policy(db, clan=stored_clan),
    }


@router.patch("/{clan_id}/admission-policy", response_model=dict[str, Any])
def update_community_admission_policy(
    clan_id: int,
    payload: CommunityAdmissionPolicyIn,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")
    clan = db.get(Clan, int(clan_id)) or clan

    previous = _community_admission_policy(db, clan=clan)
    mode = _normalized_admission_mode(payload.admission_mode)
    if mode == ADMISSION_MODE_ADMIN and previous["admission_mode"] != ADMISSION_MODE_ADMIN:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "legacy_admin_approval_not_available_for_new_configuration",
                "message": (
                    "Standalone admin approval is retained only for legacy communities. "
                    "Choose community vote and enable admin override instead."
                ),
            },
        )
    allow_override = bool(
        payload.voting_admin_override and mode == ADMISSION_MODE_VOTE
    )
    changed = (
        previous["admission_mode"] != mode
        or bool(previous["voting_admin_override"]) != allow_override
        or _safe_str(getattr(clan, "admission_mode", None)).lower() not in COMMUNITY_ADMISSION_MODES
    )

    clan.admission_mode = mode
    clan.voting_admin_override = allow_override
    db.add(clan)
    retired_invites = (
        _retire_active_clan_invites(db, clan_id=int(clan.id))
        if changed
        else 0
    )
    if not changed:
        db.commit()
    db.refresh(clan)

    policy = _community_admission_policy(db, clan=clan)
    log_trust_event(
        db,
        event_type="community.membership_admission_policy_changed",
        clan_id=int(clan.id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        meta={
            "reason": "community_membership_admission_policy_changed",
            "previous_admission_mode": previous["admission_mode"],
            "admission_mode": policy["admission_mode"],
            "voting_admin_override": policy["voting_admin_override"],
            "retired_invites": int(retired_invites),
        },
    )
    return {
        "ok": True,
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "community_name": clan.name,
        "changed": changed,
        "retired_invites": int(retired_invites),
        "can_manage": True,
        **policy,
    }


@router.get("/{clan_id}/search-join-settings", response_model=dict[str, Any])
def get_community_search_join_settings(
    clan_id: int,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, _current_user = clan_ctx
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")
    stored_clan = db.get(Clan, int(clan_id)) or clan
    return {
        "ok": True,
        "community_id": int(stored_clan.id),
        "community_code": _community_code(stored_clan.id, clan=stored_clan),
        "community_name": stored_clan.name,
        "can_manage": _safe_str(getattr(membership, "role", None)).lower() == "admin",
        **_community_search_join_policy(clan=stored_clan),
    }


@router.patch("/{clan_id}/search-join-settings", response_model=dict[str, Any])
def update_community_search_join_settings(
    clan_id: int,
    payload: CommunitySearchJoinSettingsIn,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")
    clan = db.get(Clan, int(clan_id)) or clan
    previous = _community_search_join_policy(clan=clan)
    mode = _safe_str(payload.admission_mode).lower()
    allow_override = bool(payload.admin_override and mode == ADMISSION_MODE_VOTE)
    clan.search_join_enabled = True
    clan.search_join_admission_mode = mode
    clan.search_join_admin_override = allow_override
    db.add(clan)
    log_trust_event(
        db,
        event_type="community.search_join_policy_changed",
        clan_id=int(clan.id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        meta={
            "previous": previous,
            "enabled": True,
            "admission_mode": mode,
            "admin_override": allow_override,
        },
        commit=False,
        refresh=False,
    )
    db.commit()
    db.refresh(clan)
    return {
        "ok": True,
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "community_name": clan.name,
        "can_manage": True,
        **_community_search_join_policy(clan=clan),
    }


def _followable_clan_or_404(db: Session, clan_id: int) -> Clan:
    clan = db.get(Clan, int(clan_id))
    if (
        not clan
        or _is_default_clan_name(getattr(clan, "name", None))
        or _safe_str(getattr(clan, "status", "active"), "active").lower() != "active"
    ):
        raise HTTPException(status_code=404, detail="Community not found")
    return clan


@router.post("/{clan_id}/follow", response_model=dict[str, Any])
def follow_community(
    clan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    clan = _followable_clan_or_404(db, clan_id)
    existing = _community_follower_row(
        db,
        clan_id=int(clan.id),
        follower_user_id=int(current_user.id),
    )
    if existing:
        follower_count = _community_follower_count(db, clan_id=int(clan.id))
        return {
            "ok": True,
            "community_id": int(clan.id),
            "community_code": _community_code(clan.id, clan=clan),
            "is_following": True,
            "already_following": True,
            "follower_count": follower_count,
            "followers_count": follower_count,
        }

    follower = CommunityFollower(
        clan_id=int(clan.id),
        follower_user_id=int(current_user.id),
        created_at=datetime.now(timezone.utc),
    )
    db.add(follower)
    db.flush()
    log_trust_event(
        db,
        event_type="community.followed",
        clan_id=int(clan.id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        loan_id=None,
        guarantor_id=None,
        meta={
            "reason": "community_followed",
            "trust_delta": "0.00",
            "community_id": int(clan.id),
            "community_code": _community_code(clan.id, clan=clan),
            "community_name": getattr(clan, "name", None),
            "marketplace_name": getattr(clan, "marketplace_name", None),
            "follower_user_id": int(current_user.id),
            "signal_strength": "weak_group_interest",
            "group_context": True,
            "not_membership": True,
            "not_endorsement": True,
            "not_verification": True,
            "not_payment_evidence": True,
        },
        commit=False,
        refresh=False,
    )
    db.commit()

    follower_count = _community_follower_count(db, clan_id=int(clan.id))
    return {
        "ok": True,
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "is_following": True,
        "already_following": False,
        "follower_count": follower_count,
        "followers_count": follower_count,
    }


@router.delete("/{clan_id}/follow", response_model=dict[str, Any])
def unfollow_community(
    clan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    clan = _followable_clan_or_404(db, clan_id)
    existing = _community_follower_row(
        db,
        clan_id=int(clan.id),
        follower_user_id=int(current_user.id),
    )
    if existing:
        db.delete(existing)
        log_trust_event(
            db,
            event_type="community.unfollowed",
            clan_id=int(clan.id),
            actor_user_id=int(current_user.id),
            subject_user_id=int(current_user.id),
            loan_id=None,
            guarantor_id=None,
            meta={
                "reason": "community_unfollowed",
                "trust_delta": "0.00",
                "community_id": int(clan.id),
                "community_code": _community_code(clan.id, clan=clan),
                "community_name": getattr(clan, "name", None),
                "marketplace_name": getattr(clan, "marketplace_name", None),
                "follower_user_id": int(current_user.id),
                "signal_strength": "weak_group_interest",
                "group_context": True,
                "not_membership": True,
                "not_endorsement": True,
                "not_verification": True,
                "not_payment_evidence": True,
            },
            commit=False,
            refresh=False,
        )
        db.commit()

    follower_count = _community_follower_count(db, clan_id=int(clan.id))
    return {
        "ok": True,
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "is_following": False,
        "follower_count": follower_count,
        "followers_count": follower_count,
    }


@router.get("/{clan_id}/followers/count", response_model=dict[str, Any])
def get_community_follower_count(
    clan_id: int,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    clan = _followable_clan_or_404(db, clan_id)
    follower_count = _community_follower_count(db, clan_id=int(clan.id))
    return {
        "ok": True,
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "follower_count": follower_count,
        "followers_count": follower_count,
    }


@router.get("/{clan_id}/follow-status", response_model=dict[str, Any])
def get_community_follow_status(
    clan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    clan = _followable_clan_or_404(db, clan_id)
    is_following = (
        _community_follower_row(
            db,
            clan_id=int(clan.id),
            follower_user_id=int(current_user.id),
        )
        is not None
    )
    follower_count = _community_follower_count(db, clan_id=int(clan.id))
    return {
        "ok": True,
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "is_following": is_following,
        "can_follow": True,
        "follower_count": follower_count,
        "followers_count": follower_count,
    }


@router.post("/{clan_id}/join", status_code=201, response_model=dict[str, Any])
def join_clan(
    clan_id: int,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan = db.get(Clan, clan_id)
    if not clan:
        raise HTTPException(status_code=404, detail="Community not found")
    if _is_default_clan_name(getattr(clan, "name", None)):
        raise HTTPException(status_code=404, detail="Community not found")

    current_user = _ensure_user_gmfn_id(db, current_user)

    exists = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == clan_id,
            ClanMembership.user_id == current_user.id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if exists:
        response.status_code = 200
        log_trust_event(
            db,
            event_type=TrustEventType.CLAN_JOINED,
            clan_id=int(clan_id),
            actor_user_id=int(current_user.id),
            subject_user_id=int(current_user.id),
            meta={
                "reason": "direct_join_already_member",
                "membership_id": int(exists.id),
                "user_id": int(current_user.id),
                "gmfn_id": _safe_str(getattr(current_user, "gmfn_id", None)) or None,
                "identity_reused": True,
                "community_admission_status": "already_member",
            },
            dedupe_key=f"direct-join-already-member:{int(clan_id)}:{int(current_user.id)}",
        )
        return {
            "ok": True,
            "result_status": "already_member",
            "code": "already_member",
            "message": "You already belong to this community. Your existing GSN identity was reused.",
            "community_id": int(clan_id),
            "community_code": _community_code(clan_id),
            "community_name": clan.name,
            "user_id": int(current_user.id),
            "gmfn_id": _safe_str(getattr(current_user, "gmfn_id", None)) or None,
            "existing_identity": True,
            "identity_reused": True,
            "membership": _member_row(db, exists),
        }

    _assert_community_member_capacity_available(db, clan_id=int(clan_id))

    m = ClanMembership(
        clan_id=clan_id,
        user_id=current_user.id,
        role="user",
        personal_pool_balance=Decimal("0"),
    )
    db.add(m)
    db.commit()
    db.refresh(m)

    log_trust_event(
        db,
        event_type=TrustEventType.CLAN_JOINED,
        clan_id=int(clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        meta={
            "reason": "direct_existing_user_membership_created",
            "membership_id": int(m.id),
            "user_id": int(current_user.id),
            "gmfn_id": _safe_str(getattr(current_user, "gmfn_id", None)) or None,
            "identity_reused": True,
            "community_admission_status": "joined",
        },
        dedupe_key=f"direct-join-created:{int(m.id)}",
    )

    return {
        "ok": True,
        "result_status": "joined_successfully",
        "code": "joined_successfully",
        "message": "Community membership created using your existing GSN identity.",
        "community_id": int(clan_id),
        "community_code": _community_code(clan_id),
        "community_name": clan.name,
        "user_id": int(current_user.id),
        "gmfn_id": _safe_str(getattr(current_user, "gmfn_id", None)) or None,
        "existing_identity": True,
        "identity_reused": True,
        "membership": _member_row(db, m),
    }


@router.delete("/{clan_id}/leave", response_model=dict[str, Any])
def leave_clan(
    clan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    m = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == clan_id,
            ClanMembership.user_id == current_user.id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not m:
        raise HTTPException(status_code=404, detail="You are not a member of this community")

    if (m.role or "").lower() == "admin" and _is_last_admin(db, clan_id=clan_id):
        raise HTTPException(
            status_code=400,
            detail="Cannot leave: you are the last admin",
        )

    m.left_at = datetime.now(timezone.utc)
    db.add(m)
    db.commit()
    return {"ok": True, "community_code": _community_code(clan_id)}


@router.post("/{clan_id}/select", response_model=dict[str, Any])
def select_clan(
    clan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan = db.get(Clan, clan_id)
    if not clan:
        raise HTTPException(status_code=404, detail="Community not found")
    if _is_default_clan_name(getattr(clan, "name", None)):
        raise HTTPException(status_code=404, detail="Community not found")

    membership = _is_active_membership(
        db,
        clan_id=int(clan.id),
        user_id=int(current_user.id),
    )
    if membership is None:
        raise HTTPException(
            status_code=403,
            detail="Join or be approved by this community before selecting it.",
        )

    return {
        "ok": True,
        "selected_clan_id": int(clan.id),
        "community_code": _community_code(clan.id),
        "membership_id": int(membership.id),
        "membership_role": membership.role,
        "use_this_header": {"X-Clan-Id": int(clan.id)},
    }


@router.post("/{clan_id}/invite", response_model=dict[str, Any])
def create_invite(
    clan_id: int,
    request: Request,
    days: Optional[int] = None,
    max_uses: Optional[int] = None,
    payload: Optional[ClanInviteCreateBody] = Body(default=None),
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")
    if membership is None or getattr(membership, "left_at", None) is not None:
        raise HTTPException(status_code=403, detail="Only community members can create invite links")
    _require_domain_member_invites_enabled(db, clan=clan)

    days_n = _normalize_invite_days(days)
    policy_clan = db.get(Clan, int(clan_id)) or clan
    admission_policy = _community_admission_policy(db, clan=policy_clan)
    invite_max_uses = (
        1
        if admission_policy["instant_join"]
        else None
    )

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=days_n)

    inv = create_clan_invite(
        db,
        clan_id=int(clan_id),
        created_by_user=current_user,
        expires_at=expires_at,
        max_uses=invite_max_uses,
        admission_mode=admission_policy["admission_mode"],
        voting_admin_override=admission_policy["voting_admin_override"],
        relationship_evidence=(
            payload.relationship_evidence.model_dump(exclude_none=True)
            if payload and payload.relationship_evidence
            else None
        ),
        qr_policy_key=payload.qr_policy_key if payload else None,
    )

    share_link = _frontend_community_join_link(
        request,
        invite_code=inv.code,
    )

    return {
        "clan_id": int(clan_id),
        "community_code": _community_code(clan_id),
        "community_name": policy_clan.name,
        "marketplace_name": getattr(policy_clan, "marketplace_name", None),
        "invited_by_user_id": int(current_user.id),
        "invited_by_email": getattr(current_user, "email", None),
        "invited_by_display": _member_display(current_user),
        "code": inv.code,
        "invite_code": inv.code,
        "qr_policy_key": getattr(inv, "qr_policy_key", None),
        "created_at": inv.created_at,
        "expires_at": inv.expires_at,
        "is_active": bool(inv.is_active),
        "uses": int(inv.uses or 0),
        "max_uses": (
            int(inv.max_uses)
            if inv.max_uses is not None and int(inv.max_uses) > 0
            else None
        ),
        **admission_policy,
        "retired_live_invites": 0,
        "share_link": share_link,
        "invite_link": share_link,
        "invite_url": share_link,
        "url": share_link,
        "link": share_link,
        "api_link": api_join_link(request, inv.code),
        "invite_text": _build_invite_text(
            clan=policy_clan,
            invite_link=share_link,
            inviter=current_user,
            instant_join=bool(admission_policy["instant_join"]),
        ),
    }


@router.get("/{clan_id}/invite-link", response_model=dict[str, Any])
def get_invite_link(
    clan_id: int,
    request: Request,
    days: Optional[int] = None,
    max_uses: Optional[int] = None,
    qr_policy_key: Optional[str] = None,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, current_user = clan_ctx
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")
    _require_domain_member_invites_enabled(db, clan=clan)

    can_refresh_invite = True
    policy_clan = db.get(Clan, int(clan_id)) or clan
    admission_policy = _community_admission_policy(db, clan=policy_clan)
    desired_qr_policy_key = clean_community_qr_policy_key(qr_policy_key)
    reusable_community_qr = bool(desired_qr_policy_key)
    max_uses_norm = (
        None
        if reusable_community_qr
        else 1
        if admission_policy["instant_join"]
        else None
    )
    strict_max_uses = bool(admission_policy["instant_join"])

    latest_invite = _latest_usable_clan_invite(
        db,
        clan_id=int(clan.id),
        desired_admission_mode=admission_policy["admission_mode"],
        desired_voting_admin_override=admission_policy["voting_admin_override"],
    )
    retired_qr_policy_invites = 0

    if can_refresh_invite and latest_invite is not None and not _invite_matches_share_policy(
        latest_invite,
        desired_max_uses=max_uses_norm,
        strict=strict_max_uses,
        desired_qr_policy_key=desired_qr_policy_key,
        desired_admission_mode=admission_policy["admission_mode"],
        desired_voting_admin_override=admission_policy["voting_admin_override"],
    ):
        retired_qr_policy_invites = _retire_active_clan_qr_policy_invites(
            db,
            clan_id=int(clan.id),
            desired_qr_policy_key=desired_qr_policy_key,
        )
        latest_invite = None

    if latest_invite is None:
        days_n = _normalize_invite_days(days)
        expires_at = datetime.now(timezone.utc) + timedelta(days=days_n)
        latest_invite = create_clan_invite(
            db,
            clan_id=int(clan.id),
            created_by_user=current_user,
            expires_at=expires_at,
            max_uses=max_uses_norm,
            qr_policy_key=desired_qr_policy_key,
            admission_mode=admission_policy["admission_mode"],
            voting_admin_override=admission_policy["voting_admin_override"],
        )

    if latest_invite is not None:
        invite_creator = (
            db.get(User, int(latest_invite.created_by_user_id))
            if getattr(latest_invite, "created_by_user_id", None) is not None
            else None
        )
        invite_creator = invite_creator or current_user
        share_link = _frontend_community_join_link(
            request,
            invite_code=latest_invite.code,
        )

        return {
            "clan_id": int(clan.id),
            "community_code": _community_code(clan.id),
            "community_name": policy_clan.name,
            "marketplace_name": getattr(policy_clan, "marketplace_name", None),
            "invited_by_user_id": int(invite_creator.id),
            "invited_by_email": getattr(invite_creator, "email", None),
            "invited_by_display": _member_display(invite_creator),
            "invite_code": latest_invite.code,
            "qr_policy_key": getattr(latest_invite, "qr_policy_key", None),
            "invite_created_at": latest_invite.created_at,
            "invite_expires_at": _effective_invite_expires_at(
                created_at=getattr(latest_invite, "created_at", None),
                expires_at=getattr(latest_invite, "expires_at", None),
                qr_policy_key=getattr(latest_invite, "qr_policy_key", None),
            ),
            "invite_max_uses": (
                int(latest_invite.max_uses)
                if latest_invite.max_uses is not None
                and int(latest_invite.max_uses) > 0
                else None
            ),
            "invite_uses": int(getattr(latest_invite, "uses", 0) or 0),
            "invite_status": "ready",
            "invite_source": "clan_invite",
            "can_refresh_invite": bool(can_refresh_invite),
            "requires_admin_refresh": False,
            "reusable_community_qr": reusable_community_qr,
            "retired_qr_policy_invites": int(retired_qr_policy_invites),
            **admission_policy,
            "message": (
                "Reusable Community QR ready. Each person joins immediately after "
                "accepting and completes their own account setup."
                if admission_policy["instant_join"] and reusable_community_qr
                else "Official join link ready. The recipient joins immediately after "
                "accepting and completing account setup."
                if admission_policy["instant_join"]
                else "Official join link ready. Any active member may share it. "
                "The recipient still goes through community review after submitting it."
            ),
            "invite_link": share_link,
            "invite_url": share_link,
            "url": share_link,
            "link": share_link,
            "share_link": share_link,
            "api_link": api_join_link(request, latest_invite.code),
            "invite_text": _build_invite_text(
                clan=policy_clan,
                invite_link=share_link,
                inviter=invite_creator,
                instant_join=bool(admission_policy["instant_join"]),
            ),
        }

    raise HTTPException(status_code=500, detail="Could not prepare a live GSN invite link")


@router.get("/join-invite/preview", response_model=dict[str, Any])
@_public_join_invite_preview_response
def preview_join_invite(
    code: str,
    community_code: Optional[str] = None,
    qr_policy: Optional[str] = None,
    entry_policy: Optional[str] = None,
    db: Session = Depends(get_db),
):
    invite_code = (code or "").strip()
    desired_qr_policy_key = _public_qr_policy_hint(qr_policy, entry_policy)
    if not invite_code:
        return _invite_preview_payload(
            valid=False,
            status="missing",
            message=JOIN_INVITATION_NOT_FOUND,
        )

    invite_row = (
        db.query(ClanInvite)
        .filter(ClanInvite.code == invite_code)
        .order_by(ClanInvite.created_at.desc(), ClanInvite.id.desc())
        .first()
    )

    if invite_row:
        clan = db.get(Clan, int(invite_row.clan_id))
        if not clan:
            return _invite_preview_payload(
                valid=False,
                status="not_found",
                message=JOIN_INVITATION_NOT_FOUND,
            )
        disabled, domain = _domain_member_invites_disabled(db, clan=clan)
        if disabled:
            return _disabled_domain_invite_preview(clan=clan, domain=domain)
        invite_admission_policy = _community_admission_policy(
            db,
            clan=clan,
            invite=invite_row,
        )
        allow_recovery_to_newer_link = not invite_admission_policy["instant_join"]

        if not bool(invite_row.is_active) or invite_row.revoked_at is not None:
            if not allow_recovery_to_newer_link:
                return _invite_preview_payload(
                    valid=False,
                    status="inactive",
                    message="This invitation is no longer active. Ask for a fresh GSN invite link.",
                    clan=clan,
                    invite_row=invite_row,
                    invited_by_user_id=int(invite_row.created_by_user_id),
                )
            recovered = _ready_join_preview_for_clan(
                db,
                clan=clan,
                message="A newer live invitation was found for this community. You can continue with your join request.",
                desired_qr_policy_key=desired_qr_policy_key,
            )
            if recovered and _safe_str(recovered.get("invite_code")) != invite_code:
                return recovered
            return _invite_preview_payload(
                valid=False,
                status="inactive",
                message="This invitation is no longer active. Ask for a fresh GSN invite link.",
                clan=clan,
                invite_row=invite_row,
                invited_by_user_id=int(invite_row.created_by_user_id),
            )

        if _is_clan_invite_expired(invite_row):
            if not allow_recovery_to_newer_link:
                return _invite_preview_payload(
                    valid=False,
                    status="expired",
                    message="This invitation has expired. Ask for a fresh GSN invite link.",
                    clan=clan,
                    invite_row=invite_row,
                    invited_by_user_id=int(invite_row.created_by_user_id),
                )
            recovered = _ready_join_preview_for_clan(
                db,
                clan=clan,
                message="A newer live invitation was found for this community. You can continue with your join request.",
                desired_qr_policy_key=desired_qr_policy_key,
            )
            if recovered and _safe_str(recovered.get("invite_code")) != invite_code:
                return recovered
            return _invite_preview_payload(
                valid=False,
                status="expired",
                message="This invitation has expired. Ask for a fresh GSN invite link.",
                clan=clan,
                invite_row=invite_row,
                invited_by_user_id=int(invite_row.created_by_user_id),
            )

        return _invite_preview_payload(
            valid=True,
            status="ready",
            message=(
                "Invite is ready. Accept it to become a member."
                if invite_admission_policy["instant_join"]
                else "Invite is ready. You can send your join request for community review."
            ),
            clan=clan,
            invite_row=invite_row,
            invited_by_user_id=int(invite_row.created_by_user_id),
        )

    legacy_clan = db.query(Clan).filter(Clan.invite_code == invite_code).first()
    if legacy_clan is not None:
        disabled, domain = _domain_member_invites_disabled(db, clan=legacy_clan)
        if disabled:
            return _disabled_domain_invite_preview(clan=legacy_clan, domain=domain)

        recovered = _ready_join_preview_for_clan(
            db,
            clan=legacy_clan,
            message="We found the latest live invitation for this community. You can continue with your join request.",
            desired_qr_policy_key=desired_qr_policy_key,
        )
        if recovered is not None:
            return recovered

        legacy_clan = _ensure_invite_expiry(db, legacy_clan, days=None)

        if _is_invite_expired(legacy_clan):
            return _invite_preview_payload(
                valid=False,
                status="expired",
                message="This invitation has expired. Ask for a fresh GSN invite link.",
                clan=legacy_clan,
            )

        return _invite_preview_payload(
            valid=True,
            status="ready",
            message="Invite is ready. You can send your join request for community review.",
            clan=legacy_clan,
        )

    community_clan = _clan_from_community_code(db, community_code)
    if community_clan is not None:
        disabled, domain = _domain_member_invites_disabled(db, clan=community_clan)
        if disabled:
            return _disabled_domain_invite_preview(clan=community_clan, domain=domain)

        recovered = _ready_join_preview_for_clan(
            db,
            clan=community_clan,
            message="We found the latest live invitation for this community. You can continue with your join request.",
            desired_qr_policy_key=desired_qr_policy_key,
        )
        if recovered is not None:
            return recovered

    return _invite_preview_payload(
        valid=False,
        status="not_found",
        message=JOIN_INVITATION_NOT_FOUND,
    )


@router.get("/join-invite/request-status", response_model=dict[str, Any])
def get_join_invite_request_status(
    code: str,
    phone_e164: str,
    request: Request,
    community_code: Optional[str] = None,
    qr_policy: Optional[str] = None,
    entry_policy: Optional[str] = None,
    db: Session = Depends(get_db),
):
    raise HTTPException(
        status_code=410,
        detail={
            "code": "public_join_status_lookup_retired",
            "message": "Phone and invite details no longer reveal application status. Reopen the protected continuation saved by the original browser.",
        },
    )


@router.get("/join", response_class=HTMLResponse)
def join_landing_page(
    code: str,
    db: Session = Depends(get_db),
):
    safe_code = (code or "").strip()
    clan = db.query(Clan).filter(Clan.invite_code == safe_code).first()

    clan_name = "-"
    community_code = "-"
    expires_text = "-"
    usage_text = "-"
    remaining_text = "-"
    status_text = ""
    status_color = "#666"

    now = datetime.now(timezone.utc)

    if not clan:
        status_text = "Invalid invite code"
        status_color = "#b00"
    else:
        clan_name = getattr(clan, "name", "-")
        community_code = _community_code(clan.id)

        expires_at = _effective_invite_expires_at(
            created_at=getattr(clan, "invite_created_at", None),
            expires_at=getattr(clan, "invite_expires_at", None),
        )
        if expires_at is None:
            expires_text = "No expiry"
        else:
            expires_text = expires_at.strftime("%Y-%m-%d %H:%M UTC")

        uses = int(getattr(clan, "invite_uses", 0) or 0)
        max_uses = getattr(clan, "invite_max_uses", None)

        usage_text = f"{uses} / unlimited"
        remaining_text = "Unlimited"

        expired = False
        if expires_at is not None and expires_at < now:
            expired = True

        if expired:
            status_text = "Invite expired"
            status_color = "#b00"
        else:
            status_text = "Invite valid"
            status_color = "#0a7"

    return f"""
<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<title>Join GSN Community</title>
<style>
body {{ font-family: Arial, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 16px; }}
.box {{ border: 1px solid #ddd; border-radius: 10px; padding: 18px; }}
.badge {{ display:inline-block; padding: 6px 10px; border-radius:999px; font-size:13px; color:#fff; background:{status_color}; }}
.kv {{ display:grid; grid-template-columns: 160px 1fr; gap: 6px 12px; margin-top: 12px; }}
.muted {{ color:#666; font-size:14px; line-height:1.6; }}
</style>
</head>
<body>
<h2>Join a GSN Community</h2>
<div class="box">
<div class="badge">{status_text}</div>
<div class="kv">
<div class="muted">Community</div><div>{clan_name}</div>
<div class="muted">Community ID</div><div>{community_code}</div>
<div class="muted">Invite code</div><div>{safe_code}</div>
<div class="muted">Expires</div><div>{expires_text}</div>
<div class="muted">Usage</div><div>{usage_text}</div>
<div class="muted">Remaining</div><div>{remaining_text}</div>
</div>
<p class="muted" style="margin-top:18px;">
This invitation lets you begin the request-to-join process.
Registration or acceptance of this invite does not by itself guarantee admission.
Final admission depends on the community's existing approval requirements.
</p>
</div>
</body>
</html>
"""


@router.post("/search-join-requests", response_model=dict[str, Any], status_code=201)
def create_search_join_request(
    payload: SearchJoinApplicationIn,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(_optional_current_user),
):
    remote_ip = client_ip(
        dict(request.headers),
        fallback=(request.client.host if request.client else "unknown"),
    )
    rate = rate_limiter.check(
        key=f"community-search-join:{remote_ip}:{int(payload.community_id)}",
        max_requests=5,
        window_seconds=600,
    )
    if not rate.ok:
        raise HTTPException(
            status_code=429,
            detail=f"Too many join attempts. Try again in {rate.reset_in_seconds} seconds.",
        )

    clan = db.get(Clan, int(payload.community_id))
    if (
        clan is None
        or _safe_str(getattr(clan, "status", "active"), "active").lower() != "active"
        or _is_default_clan_name(getattr(clan, "name", None))
    ):
        raise HTTPException(status_code=404, detail="Community not available for requests")
    admission_policy = _community_search_join_policy(clan=clan)

    existing_identity_join = bool(
        current_user is not None and not is_user_activation_pending(current_user)
    )
    verification = None
    if current_user is not None and not existing_identity_join:
        raise HTTPException(status_code=403, detail="Active sign-in is required")

    if existing_identity_join:
        applicant_user = current_user
    else:
        missing_fields = [
            label
            for label, value in (
                ("verification_id", payload.verification_id),
                ("first_name", payload.first_name),
                ("phone_e164", payload.phone_e164),
                ("country", payload.country),
            )
            if value is None or not _safe_str(value)
        ]
        if missing_fields:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "verified_applicant_details_required",
                    "message": "Verify your phone and provide name and country before asking to join.",
                    "missing_fields": missing_fields,
                },
            )

        verification = db.get(EntryPhoneVerification, int(payload.verification_id))
        verification_expiry = _utc_aware(
            getattr(verification, "expires_at", None) if verification is not None else None
        )
        if (
            verification is None
            or verification.verified_at is None
            or verification.consumed_at is not None
            or (verification_expiry is not None and verification_expiry < datetime.now(timezone.utc))
            or _safe_str(verification.phone_e164) != _safe_str(payload.phone_e164)
        ):
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "verified_phone_session_required",
                    "message": "This request needs a current verified-phone session.",
                },
            )

        submitted_phone = _safe_str(payload.phone_e164)
        existing_phone_user = (
            db.query(User).filter(User.phone_e164 == submitted_phone).first()
        )
        applicant_email = _pending_applicant_email(submitted_phone)
        existing_email_user = db.query(User).filter(User.email == applicant_email).first()
        if existing_phone_user is not None or existing_email_user is not None:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "existing_identity_or_request_sign_in_required",
                    "message": (
                        "This phone already belongs to a GSN identity or an existing request. "
                        "Sign in or continue the original request."
                    ),
                    "next_action": "login",
                    "login_path": "/login?force=1",
                },
            )

        applicant_user = User(
            email=applicant_email,
            hashed_password="PENDING_APPROVAL",
            role="user",
            display_name=(
                _safe_str(verification.display_name)
                or " ".join(
                    part
                    for part in (_safe_str(payload.first_name), _safe_str(payload.surname))
                    if part
                )
            ),
            phone_e164=submitted_phone,
            phone_verified_at=verification.verified_at,
        )
        db.add(applicant_user)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "join_identity_conflict",
                    "message": "This identity already has a GSN account or join request.",
                },
            )

    existing_membership = _is_active_membership(
        db,
        clan_id=int(clan.id),
        user_id=int(applicant_user.id),
    )
    if existing_membership is not None:
        return _already_member_join_payload(
            db,
            clan=clan,
            user=applicant_user,
            membership=existing_membership,
        )

    existing_request = (
        db.query(ClanJoinRequest)
        .filter(
            ClanJoinRequest.clan_id == int(clan.id),
            ClanJoinRequest.applicant_user_id == int(applicant_user.id),
        )
        .order_by(ClanJoinRequest.created_at.desc(), ClanJoinRequest.id.desc())
        .first()
    )
    if existing_request is not None:
        raise HTTPException(
            status_code=409,
            detail=_existing_join_request_conflict_detail(
                db,
                request,
                req=existing_request,
                authorized_applicant=existing_identity_join,
            ),
        )

    join_request = ClanJoinRequest(
        clan_id=int(clan.id),
        applicant_user_id=int(applicant_user.id),
        invite_id=None,
        invited_by_user_id=None,
        request_source="search",
        admission_mode_snapshot=admission_policy["admission_mode"],
        admin_override_snapshot=bool(admission_policy["admin_override"]),
        status="pending",
        activation_delivery_status=("not_required" if existing_identity_join else None),
        created_at=datetime.now(timezone.utc),
    )
    db.add(join_request)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "code": "join_request_already_exists",
                "message": "A join request for this identity and community already exists.",
            },
        )

    issued_activation_grant = None
    if not existing_identity_join:
        issued_activation_grant = issue_activation_grant(
            db,
            user_id=int(applicant_user.id),
            source_type="search_join_request",
            join_request_id=int(join_request.id),
            authorize_activation=False,
        )
        verification.owner_user_id = int(applicant_user.id)
        verification.activation_join_request_id = int(join_request.id)
        verification.consumed_at = datetime.now(timezone.utc)
        db.add(verification)

    db.commit()
    db.refresh(join_request)

    if admission_policy["instant_join"]:
        approval_result = _approve_join_request(
            db,
            join_request=join_request,
            request=request,
        )
        db.refresh(join_request)
        status_payload = _join_request_status_payload(db, request, join_request)
        log_trust_event(
            db,
            event_type="community.search_join_approved",
            clan_id=int(clan.id),
            actor_user_id=int(applicant_user.id),
            subject_user_id=int(applicant_user.id),
            meta={
                "join_request_id": int(join_request.id),
                "request_source": "search",
                "admission_mode_snapshot": admission_policy["admission_mode"],
            },
            dedupe_key=f"search-join-approved:{int(join_request.id)}",
        )
        return {
            "ok": True,
            "result_status": "instant_search_join_accepted",
            "message": (
                "You are now a member. Finish secure account setup to continue."
                if status_payload.get("activation_required")
                else "You are now a member of this community."
            ),
            **status_payload,
            "status_token": issued_activation_grant.status_token if issued_activation_grant else None,
            "activation_token": issued_activation_grant.activation_token if issued_activation_grant else None,
            "request": _join_request_out(db, join_request),
            "approval_result": approval_result,
            "request_source": "search",
        }

    reviewers = _active_reviewer_memberships(db, clan_id=int(clan.id))
    applicant_label = _member_display(applicant_user)
    notified_user_ids: set[int] = set()
    for reviewer, _reviewer_user in reviewers:
        reviewer_user_id = int(reviewer.user_id)
        if reviewer_user_id in notified_user_ids:
            continue
        notified_user_ids.add(reviewer_user_id)
        create_notification(
            db,
            user_id=reviewer_user_id,
            kind="approval_request",
            title="New search join request",
            message=f"{applicant_label} found {clan.name} and asked to join.",
            action_url=(
                f"/app/community/{int(clan.id)}/join-requests"
                f"?request_id={int(join_request.id)}"
            ),
            action_label="Review",
        )

    log_trust_event(
        db,
        event_type="community.search_join_requested",
        clan_id=int(clan.id),
        actor_user_id=int(applicant_user.id),
        subject_user_id=int(applicant_user.id),
        meta={
            "join_request_id": int(join_request.id),
            "request_source": "search",
            "admission_mode_snapshot": admission_policy["admission_mode"],
            "admin_override_snapshot": bool(admission_policy["admin_override"]),
            "identity_reused": existing_identity_join,
            "country": _safe_str(payload.country) or None,
            "note": _safe_str(payload.note) or None,
        },
        dedupe_key=f"search-join-requested:{int(join_request.id)}",
    )
    status_payload = _join_request_status_payload(db, request, join_request)
    return {
        "ok": True,
        "result_status": "pending_search_request_created",
        "message": "Request sent. This community reviews membership requests.",
        **status_payload,
        "status_token": issued_activation_grant.status_token if issued_activation_grant else None,
        "activation_token": issued_activation_grant.activation_token if issued_activation_grant else None,
        "request": _join_request_out(db, join_request),
        "request_source": "search",
    }


@router.post("/join-requests", response_model=dict[str, Any], status_code=201)
def create_join_request(
    payload: JoinApplicationIn,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(_optional_current_user),
):
    invite_code = (payload.invite_code or "").strip()
    if not invite_code:
        raise HTTPException(status_code=400, detail="invite_code is required")

    invite_row = (
        db.query(ClanInvite)
        .filter(ClanInvite.code == invite_code)
        .order_by(ClanInvite.created_at.desc(), ClanInvite.id.desc())
        .first()
    )

    if invite_row:
        clan = db.get(Clan, int(invite_row.clan_id))
        if not clan:
            raise HTTPException(status_code=404, detail=JOIN_INVITATION_NOT_FOUND)
        _require_domain_member_invites_enabled(db, clan=clan)

        if not bool(invite_row.is_active) or invite_row.revoked_at is not None:
            raise HTTPException(status_code=400, detail="Invitation is no longer active")

        if _is_clan_invite_expired(invite_row):
            raise HTTPException(status_code=400, detail="Invitation has expired")

        if _is_clan_invite_used_up(invite_row):
            raise HTTPException(status_code=400, detail="Invitation usage limit reached")

        raw_invite_max_uses = getattr(invite_row, "max_uses", None)
        invite_max_uses = (
            int(raw_invite_max_uses)
            if raw_invite_max_uses is not None and int(raw_invite_max_uses) > 0
            else None
        )
        invite_uses = int(getattr(invite_row, "uses", 0) or 0)

        invited_by_user_id = int(invite_row.created_by_user_id)
    else:
        clan = db.query(Clan).filter(Clan.invite_code == invite_code).first()
        if not clan:
            raise HTTPException(status_code=404, detail=JOIN_INVITATION_NOT_FOUND)
        _require_domain_member_invites_enabled(db, clan=clan)

        clan = _ensure_invite_expiry(db, clan, days=None)

        if _is_invite_expired(clan):
            raise HTTPException(status_code=400, detail="Invitation has expired")

        invite_max_uses = None
        invite_uses = int(getattr(clan, "invite_uses", 0) or 0)

        inviter_membership = (
            db.query(ClanMembership)
            .filter(
                ClanMembership.clan_id == int(clan.id),
                ClanMembership.left_at.is_(None),
            )
            .order_by(ClanMembership.created_at.asc(), ClanMembership.id.asc())
            .first()
        )

        invited_by_user_id = int(inviter_membership.user_id) if inviter_membership else None

    qr_policy_key = _safe_str(getattr(invite_row, 'qr_policy_key', None)) if invite_row else None
    qr_policy_key = qr_policy_key or None
    admission_policy = _community_admission_policy(
        db,
        clan=clan,
        invite=invite_row,
    )

    governance_profile = _community_governance_profile_for_clan(
        db,
        clan_id=int(clan.id),
    )
    governance_requirements = (
        governance_profile.get("requirements")
        if isinstance(governance_profile, dict)
        else {}
    )
    requires_rules_acceptance = bool(
        isinstance(governance_requirements, dict)
        and governance_requirements.get("rules_acceptance_required")
    )
    if (
        requires_rules_acceptance
        and not admission_policy["instant_join"]
        and payload.rules_accepted is not True
    ):
        raise HTTPException(
            status_code=422,
            detail={
                "code": "community_rules_acceptance_required",
                "message": (
                    "Accept the community rules and review boundary before sending "
                    "this join request."
                ),
                "community_id": int(clan.id),
                "community_code": _community_code(clan.id, clan=clan),
                "community_name": clan.name,
                "governance_profile": governance_profile,
            },
        )
    submitted_existing_gmfn_id = _safe_str(payload.existing_gmfn_id).upper()
    claimed_existing_identity_user = None
    if submitted_existing_gmfn_id:
        if current_user is None:
            raise HTTPException(
                status_code=401,
                detail={
                    "code": "existing_gsn_sign_in_required",
                    "message": (
                        "Sign in as the existing GSN member before using an existing identity "
                        "for a new community request."
                    ),
                    "next_action": "login",
                    "login_path": "/login?force=1",
                },
            )
        current_gmfn_id = _safe_str(getattr(current_user, "gmfn_id", None)).upper()
        if current_gmfn_id != submitted_existing_gmfn_id:
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "existing_gsn_identity_mismatch",
                    "message": "The signed-in account does not match the supplied GSN ID.",
                },
            )
        if is_user_activation_pending(current_user):
            raise HTTPException(status_code=403, detail="Active sign-in is required")
        claimed_existing_identity_user = current_user

    existing_identity_join = bool(
        (
            current_user is not None
            and not is_user_activation_pending(current_user)
        )
        or claimed_existing_identity_user is not None
    )

    submitted_phone = _safe_str(payload.phone_e164)
    join_identity_profile_payload: dict[str, Any] | None = None
    if existing_identity_join:
        applicant_user = (
            claimed_existing_identity_user
            if claimed_existing_identity_user is not None
            else _ensure_user_gmfn_id(db, current_user)
        )
    else:
        missing_fields = [
            label
            for label, value in (
                ("first_name", payload.first_name),
                ("phone_e164", payload.phone_e164),
                ("country", payload.country),
            )
            if not _safe_str(value)
        ]
        if missing_fields:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "new_applicant_details_required",
                    "message": (
                        "New applicants must provide name, phone, and country. "
                        "Extra identity details can be completed after the request starts."
                    ),
                    "missing_fields": missing_fields,
                },
            )

        applicant_email = _pending_applicant_email(submitted_phone)
        existing_user = db.query(User).filter(User.email == applicant_email).first()
        if not existing_user:
            join_identity_profile_payload = _raise_if_join_profile_matches_existing_identity(
                db,
                payload=payload,
                applicant_email=applicant_email,
                invite_code=invite_code,
                clan=clan,
            )
        existing_identity_user = (
            db.query(User)
            .filter(User.phone_e164 == submitted_phone)
            .first()
        )
        existing_identity_email = _safe_str(
            getattr(existing_identity_user, "email", None)
        ).lower()
        if (
            existing_identity_user is not None
            and not existing_identity_email.endswith("@pending.gmfn.local")
            and not is_user_activation_pending(existing_identity_user)
        ):
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "existing_gsn_id_required",
                    "message": (
                        "This phone number is already tied to an existing GSN identity. "
                        "Sign in as that member before sending a community request."
                    ),
                    "next_action": "login",
                    "login_path": "/login?force=1",
                    "invite_code": invite_code,
                    "community_id": int(clan.id),
                    "community_code": _community_code(clan.id, clan=clan),
                    "community_name": clan.name,
                    "marketplace_name": getattr(clan, "marketplace_name", None),
                    "gmfn_id": _safe_str(getattr(existing_identity_user, "gmfn_id", None)) or None,
                },
            )

        if existing_user:
            applicant_user = existing_user
        else:
            applicant_user = User(
                email=applicant_email,
                hashed_password="PENDING_APPROVAL",
                role="user",
                display_name=_join_applicant_display_name(payload) or None,
            )
            db.add(applicant_user)
            db.commit()
            db.refresh(applicant_user)

        if (
            _join_applicant_display_name(payload)
            and not _safe_str(getattr(applicant_user, "display_name", None))
        ):
            applicant_user.display_name = _join_applicant_display_name(payload)
            db.add(applicant_user)

        if join_identity_profile_payload:
            _record_join_identity_profile_check(
                db,
                applicant_user=applicant_user,
                profile_payload=join_identity_profile_payload,
            )

    applicant_phone_updated = False
    if (
        not existing_identity_join
        and
        submitted_phone
        and not _safe_str(getattr(applicant_user, "phone_e164", None))
    ):
        applicant_user.phone_e164 = submitted_phone
        db.add(applicant_user)
        applicant_phone_updated = True

    if not existing_identity_join or applicant_phone_updated:
        db.commit()
        db.refresh(applicant_user)

    existing_membership = _is_active_membership(
        db,
        clan_id=int(clan.id),
        user_id=int(applicant_user.id),
    )
    if existing_membership:
        log_trust_event(
            db,
            event_type=TrustEventType.INVITE_ACCEPTED,
            clan_id=int(clan.id),
            actor_user_id=int(applicant_user.id),
            subject_user_id=int(applicant_user.id),
            meta={
                "reason": "existing_user_invite_already_member",
                "invite_code": invite_code,
                "invite_id": int(invite_row.id) if invite_row else None,
                "user_id": int(applicant_user.id),
                "gmfn_id": _safe_str(getattr(applicant_user, "gmfn_id", None)) or None,
                "membership_id": int(existing_membership.id),
                "identity_reused": True,
            },
            dedupe_key=(
                "join-request-already-member:"
                f"{int(clan.id)}:{int(applicant_user.id)}:{invite_code}"
            ),
        )
        return _already_member_join_payload(
            db,
            clan=clan,
            user=applicant_user,
            membership=existing_membership,
        )

    existing_request = (
        db.query(ClanJoinRequest)
        .filter(
            ClanJoinRequest.clan_id == int(clan.id),
            ClanJoinRequest.applicant_user_id == int(applicant_user.id),
        )
        .order_by(ClanJoinRequest.created_at.desc(), ClanJoinRequest.id.desc())
        .first()
    )
    if existing_request:
        raise HTTPException(
            status_code=409,
            detail=_existing_join_request_conflict_detail(
                db,
                request,
                req=existing_request,
                authorized_applicant=bool(
                    current_user is not None
                    and int(current_user.id) == int(existing_request.applicant_user_id)
                ),
            ),
        )

    if payload.commerce_profile is not None:
        replace_member_commerce_profile(
            db,
            user=applicant_user,
            payload=payload.commerce_profile,
            lifecycle_status="pending",
            recurring_status="paused",
            pending_clan_id=int(clan.id),
        )

    join_request = ClanJoinRequest(
        clan_id=int(clan.id),
        applicant_user_id=int(applicant_user.id),
        invite_id=(int(invite_row.id) if invite_row else None),
        invited_by_user_id=invited_by_user_id,
        request_source="invite",
        admission_mode_snapshot=admission_policy["admission_mode"],
        admin_override_snapshot=bool(admission_policy["voting_admin_override"]),
        status="pending",
        activation_delivery_status=(
            "not_required" if existing_identity_join else None
        ),
        created_at=datetime.now(timezone.utc),
    )
    db.add(join_request)
    db.flush()

    issued_activation_grant = None
    if not existing_identity_join:
        issued_activation_grant = issue_activation_grant(
            db,
            user_id=int(applicant_user.id),
            source_type="join_request",
            join_request_id=int(join_request.id),
            authorize_activation=False,
        )

    if invite_row:
        invite_row.uses = invite_uses + 1
        if (
            invite_max_uses is not None
            and int(invite_row.uses or 0) >= int(invite_max_uses)
        ):
            invite_row.is_active = False
        db.add(invite_row)
    else:
        clan.invite_uses = invite_uses + 1
        db.add(clan)

    db.commit()
    db.refresh(join_request)

    qr_preapproval_match = (
        _find_qr_preapproval_match(
            db,
            clan_id=int(clan.id),
            payload=payload,
            applicant_user=applicant_user,
        )
        if invite_row is not None
        else None
    )
    if qr_preapproval_match is not None:
        _mark_qr_preapproval_matched(
            db,
            preapproval=qr_preapproval_match,
            applicant_user=applicant_user,
            join_request=join_request,
        )
        db.commit()
        db.refresh(qr_preapproval_match)
        if _qr_preapproval_allows_auto_approval(qr_policy_key):
            log_trust_event(
                db,
                event_type=TrustEventType.INVITE_ACCEPTED,
                clan_id=int(clan.id),
                actor_user_id=int(applicant_user.id),
                subject_user_id=int(applicant_user.id),
                meta={
                    "reason": "preapproved_qr_join_request_created",
                    "invite_code": invite_code,
                    "invite_id": int(invite_row.id) if invite_row else None,
                    "qr_policy_key": qr_policy_key,
                    "join_request_id": int(join_request.id),
                    "preapproval_id": int(qr_preapproval_match.id),
                    "match_type": _safe_str(qr_preapproval_match.match_type),
                    "user_id": int(applicant_user.id),
                    "gmfn_id": _safe_str(getattr(applicant_user, "gmfn_id", None)) or None,
                    "identity_reused": existing_identity_join,
                    "community_admission_status": "approved_by_preapproval",
                },
                dedupe_key=f"join-request-created:{int(join_request.id)}",
            )
            approval_result = _approve_join_request(
                db,
                join_request=join_request,
                request=request,
            )
            join_request = (
                db.query(ClanJoinRequest)
                .filter(ClanJoinRequest.id == int(join_request.id))
                .first()
            )
            status_payload = _join_request_status_payload(db, request, join_request)
            return {
                "ok": True,
                "result_status": "preapproved_request_approved",
                "message": (
                    "Join request matched a community pre-approval and was approved. "
                    "Verification can still be requested later."
                ),
                "request_id": status_payload["request_id"],
                "status": status_payload["status"],
                "community_id": status_payload["community_id"],
                "community_code": status_payload["community_code"],
                "community_name": status_payload["community_name"],
                "marketplace_name": status_payload.get("marketplace_name"),
                "qr_policy_key": qr_policy_key,
                "qr_policy_label": status_payload.get("qr_policy_label"),
                "qr_preapproved": True,
                "qr_preapproval_match": _qr_preapproval_out(qr_preapproval_match),
                "pending_status_path": status_payload.get("pending_status_path"),
                "approval_path": status_payload.get("approval_path"),
                "result_channel": status_payload.get("result_channel"),
                "result_path": status_payload.get("result_path"),
                "activation_path": status_payload.get("activation_path"),
                "activation_link": status_payload.get("activation_link"),
                "activation_message": status_payload.get("activation_message"),
                "activation_required": status_payload.get("activation_required"),
                "activation_delivery_status": status_payload.get("activation_delivery_status"),
                "status_token": issued_activation_grant.status_token if issued_activation_grant else None,
                "activation_token": issued_activation_grant.activation_token if issued_activation_grant else None,
                "user_id": int(applicant_user.id),
                "gmfn_id": status_payload.get("gmfn_id") or _safe_str(getattr(applicant_user, "gmfn_id", None)) or None,
                "existing_identity": status_payload.get("existing_identity", existing_identity_join),
                "identity_reused": status_payload.get("identity_reused", existing_identity_join),
                "approval_result": approval_result,
                "request": _join_request_out(db, join_request),
                "applicant_profile": {
                    "first_name": _safe_str(payload.first_name) or None,
                    "surname": _safe_str(payload.surname) or None,
                    "phone_e164": submitted_phone or None,
                    "country": _safe_str(payload.country) or None,
                    "date_of_birth": _safe_str(payload.date_of_birth) or None,
                    "birth_country": _safe_str(payload.birth_country or payload.country) or None,
                    "birth_place": _safe_str(payload.birth_place) or None,
                    "country_of_origin": _safe_str(payload.country_of_origin) or None,
                    "residential_area": _safe_str(payload.residential_area) or None,
                    "business_name": payload.business_name,
                    "note": payload.note,
                    "rules_accepted": bool(payload.rules_accepted),
                    "governance_preset_key_acknowledged": (
                        _safe_str(payload.governance_preset_key_acknowledged) or None
                    ),
                },
                "lineage": {
                    "origin_community_id": int(clan.id),
                    "origin_community_code": _community_code(clan.id),
                    "origin_community_name": clan.name,
                    "invited_by_user_id": invited_by_user_id,
                    "invite_id": int(invite_row.id) if invite_row else None,
                    "qr_policy_key": qr_policy_key,
                },
            }

    if admission_policy["instant_join"]:
        log_trust_event(
            db,
            event_type=TrustEventType.INVITE_ACCEPTED,
            clan_id=int(clan.id),
            actor_user_id=int(applicant_user.id),
            subject_user_id=int(applicant_user.id),
            meta={
                "reason": "instant_invite_accepted",
                "invite_code": invite_code,
                "invite_id": int(invite_row.id) if invite_row else None,
                "join_request_id": int(join_request.id),
                "user_id": int(applicant_user.id),
                "gmfn_id": _safe_str(getattr(applicant_user, "gmfn_id", None)) or None,
                "identity_reused": existing_identity_join,
                "community_admission_status": "approved_by_instant_invite",
                "membership_truth_boundary": admission_policy["membership_truth_boundary"],
            },
            dedupe_key=f"join-request-created:{int(join_request.id)}",
        )
        approval_result = _approve_join_request(
            db,
            join_request=join_request,
            request=request,
        )
        join_request = (
            db.query(ClanJoinRequest)
            .filter(ClanJoinRequest.id == int(join_request.id))
            .first()
        )
        status_payload = _join_request_status_payload(db, request, join_request)
        return {
            "ok": True,
            "result_status": "instant_invite_accepted",
            "message": (
                "You are now a member of this community. Finish account setup "
                "to open the community."
                if status_payload.get("activation_required")
                else "You are now a member of this community."
            ),
            **status_payload,
            "user_id": int(applicant_user.id),
            "existing_identity": status_payload.get(
                "existing_identity",
                existing_identity_join,
            ),
            "identity_reused": status_payload.get(
                "identity_reused",
                existing_identity_join,
            ),
            "approval_result": approval_result,
            "status_token": issued_activation_grant.status_token if issued_activation_grant else None,
            "activation_token": issued_activation_grant.activation_token if issued_activation_grant else None,
            "request": _join_request_out(db, join_request),
            "membership_truth_boundary": admission_policy["membership_truth_boundary"],
        }

    reviewers = _active_reviewer_memberships(db, clan_id=int(clan.id))
    applicant_label = (
        _member_display(applicant_user)
        if existing_identity_join
        else " ".join(
            part
            for part in (_safe_str(payload.first_name), _safe_str(payload.surname))
            if part
        )
        or _member_display(applicant_user)
    )
    reviewer_notification_policy_suffix = _qr_policy_notification_suffix(qr_policy_key)

    notified_user_ids: set[int] = set()
    for reviewer, reviewer_user in reviewers:
        reviewer_user_id = int(reviewer.user_id)
        if reviewer_user_id in notified_user_ids:
            continue
        notified_user_ids.add(reviewer_user_id)
        create_notification(
            db,
            user_id=reviewer_user_id,
            kind="approval_request",
            title="New join request",
            message=(
                f"{applicant_label} wants to join {clan.name} "
                f"({ _community_code(clan.id, clan=clan) })."
                f"{reviewer_notification_policy_suffix}"
            ),
            action_url=(
                f"/app/community/{clan.id}/join-requests"
                f"?request_id={int(join_request.id)}"
                f"&community_code={_community_code(clan.id, clan=clan)}"
            ),
            action_label="Review",
        )

    if (
        invited_by_user_id is not None
        and int(invited_by_user_id) != int(applicant_user.id)
        and int(invited_by_user_id) not in notified_user_ids
    ):
        create_notification(
            db,
            user_id=int(invited_by_user_id),
            kind="community.invite.pending",
            title="Your invite has a pending join request",
            message=(
                f"{applicant_label} submitted a request to join {clan.name} through your invite."
            ),
            action_url=(
                f"/app/community/{clan.id}/join-requests"
                f"?request_id={int(join_request.id)}"
                f"&community_code={_community_code(clan.id, clan=clan)}"
            ),
            action_label="Review",
        )

    log_trust_event(
        db,
        event_type=TrustEventType.INVITE_ACCEPTED,
        clan_id=int(clan.id),
        actor_user_id=int(applicant_user.id),
        subject_user_id=int(applicant_user.id),
        meta={
            "reason": (
                "existing_user_join_request_created"
                if existing_identity_join
                else "new_applicant_join_request_created"
            ),
            "invite_code": invite_code,
            "invite_id": int(invite_row.id) if invite_row else None,
            "qr_policy_key": qr_policy_key,
            "join_request_id": int(join_request.id),
            "user_id": int(applicant_user.id),
            "gmfn_id": _safe_str(getattr(applicant_user, "gmfn_id", None)) or None,
            "identity_reused": existing_identity_join,
            "community_admission_status": "pending",
            "governance_profile_key": (
                governance_profile.get("preset_key")
                if isinstance(governance_profile, dict)
                else None
            ),
            "rules_accepted": bool(payload.rules_accepted),
            "governance_preset_key_acknowledged": (
                _safe_str(payload.governance_preset_key_acknowledged) or None
            ),
            "applicant_profile": {
                "first_name": _safe_str(payload.first_name) or None,
                "surname": _safe_str(payload.surname) or None,
                "phone_e164": submitted_phone or None,
                "country": _safe_str(payload.country) or None,
                "business_name": _safe_str(payload.business_name) or None,
                "note": _safe_str(payload.note) or None,
            },
        },
        dedupe_key=f"join-request-created:{int(join_request.id)}",
    )

    return {
        "ok": True,
        "result_status": "pending_request_created",
        "message": "Join request submitted. Admission is subject to community approval.",
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id),
        "community_name": clan.name,
        "marketplace_name": getattr(clan, "marketplace_name", None),
        "qr_policy_key": qr_policy_key,
        **admission_policy,
        "user_id": int(applicant_user.id),
        "gmfn_id": _safe_str(getattr(applicant_user, "gmfn_id", None)) or None,
        "existing_identity": existing_identity_join,
        "identity_reused": existing_identity_join,
        "status_token": issued_activation_grant.status_token if issued_activation_grant else None,
        "activation_token": issued_activation_grant.activation_token if issued_activation_grant else None,
        "request": _join_request_out(db, join_request),
        "applicant_profile": {
            "first_name": _safe_str(payload.first_name) or None,
            "surname": _safe_str(payload.surname) or None,
            "phone_e164": submitted_phone or None,
            "country": _safe_str(payload.country) or None,
            "date_of_birth": _safe_str(payload.date_of_birth) or None,
            "birth_country": _safe_str(payload.birth_country or payload.country) or None,
            "birth_place": _safe_str(payload.birth_place) or None,
            "country_of_origin": _safe_str(payload.country_of_origin) or None,
            "residential_area": _safe_str(payload.residential_area) or None,
            "business_name": payload.business_name,
            "note": payload.note,
            "rules_accepted": bool(payload.rules_accepted),
            "governance_preset_key_acknowledged": (
                _safe_str(payload.governance_preset_key_acknowledged) or None
            ),
        },
        "lineage": {
            "origin_community_id": int(clan.id),
            "origin_community_code": _community_code(clan.id),
            "origin_community_name": clan.name,
            "invited_by_user_id": invited_by_user_id,
            "invite_id": int(invite_row.id) if invite_row else None,
            "qr_policy_key": qr_policy_key,
        },
    }

@router.get("/{clan_id}/qr-preapprovals", response_model=dict[str, Any])
def list_clan_qr_preapprovals(
    clan_id: int,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, _current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    rows = (
        db.query(ClanQrPreApproval)
        .filter(ClanQrPreApproval.clan_id == int(clan_id))
        .order_by(ClanQrPreApproval.created_at.desc(), ClanQrPreApproval.id.desc())
        .all()
    )
    active_count = sum(1 for row in rows if _safe_str(row.status, "active") == "active")
    return {
        "items": [_qr_preapproval_out(row) for row in rows],
        "total": len(rows),
        "active_count": active_count,
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "community_name": _safe_str(getattr(clan, "name", None)),
    }


def _upsert_qr_preapproval(
    db: Session,
    *,
    clan_id: int,
    current_user: User,
    payload: ClanQrPreApprovalIn,
) -> tuple[ClanQrPreApproval, bool]:
    match_type, match_value = _qr_preapproval_input_match(payload)
    existing = (
        db.query(ClanQrPreApproval)
        .filter(
            ClanQrPreApproval.clan_id == int(clan_id),
            ClanQrPreApproval.match_type == match_type,
            ClanQrPreApproval.match_value == match_value,
        )
        .first()
    )
    if existing is not None:
        existing.display_name = _safe_str(payload.display_name) or existing.display_name
        existing.phone_e164 = _normalize_qr_phone(payload.phone_e164) or existing.phone_e164
        existing.email = _safe_str(payload.email).lower() or existing.email
        existing.gmfn_id = _safe_str(payload.gmfn_id).upper() or existing.gmfn_id
        existing.approval_note = _safe_str(payload.approval_note) or existing.approval_note
        existing.status = "active"
        db.add(existing)
        return existing, False

    row = ClanQrPreApproval(
        clan_id=int(clan_id),
        added_by_user_id=int(current_user.id),
        match_type=match_type,
        match_value=match_value,
        display_name=_safe_str(payload.display_name) or None,
        phone_e164=_normalize_qr_phone(payload.phone_e164) or None,
        email=_safe_str(payload.email).lower() or None,
        gmfn_id=_safe_str(payload.gmfn_id).upper() or None,
        approval_note=_safe_str(payload.approval_note) or None,
        status="active",
    )
    db.add(row)
    return row, True


@router.post("/{clan_id}/qr-preapprovals", response_model=dict[str, Any], status_code=201)
def create_clan_qr_preapproval(
    clan_id: int,
    payload: ClanQrPreApprovalIn,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    row, created = _upsert_qr_preapproval(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
        payload=payload,
    )
    db.commit()
    db.refresh(row)

    log_trust_event(
        db,
        event_type="community.qr_preapproval_saved",
        clan_id=int(clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        meta={
            "reason": "community_qr_preapproval_saved",
            "preapproval_id": int(row.id),
            "match_type": _safe_str(row.match_type),
            "created": created,
        },
        dedupe_key=f"qr-preapproval-saved:{int(row.id)}:{_safe_str(row.updated_at)}",
    )
    return {
        "ok": True,
        "created": created,
        "item": _qr_preapproval_out(row),
    }


@router.post("/{clan_id}/qr-preapprovals/bulk", response_model=dict[str, Any], status_code=201)
def bulk_create_clan_qr_preapprovals(
    clan_id: int,
    payload: ClanQrPreApprovalBulkIn,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    saved: list[ClanQrPreApproval] = []
    skipped: list[dict[str, Any]] = []
    created_count = 0
    updated_count = 0
    seen: set[tuple[str, str]] = set()

    for index, entry in enumerate(payload.entries, start=1):
        try:
            match_type, match_value = _qr_preapproval_input_match(entry)
        except HTTPException:
            skipped.append(
                {
                    "line": index,
                    "display_name": _safe_str(entry.display_name) or None,
                    "reason": "Add phone, email, or GSN ID.",
                }
            )
            continue

        pair = (match_type, match_value)
        if pair in seen:
            skipped.append(
                {
                    "line": index,
                    "display_name": _safe_str(entry.display_name) or None,
                    "match_type": match_type,
                    "match_value": match_value,
                    "reason": "Duplicate in this import.",
                }
            )
            continue
        seen.add(pair)

        row, created = _upsert_qr_preapproval(
            db,
            clan_id=int(clan_id),
            current_user=current_user,
            payload=entry,
        )
        saved.append(row)
        if created:
            created_count += 1
        else:
            updated_count += 1

    if not saved:
        db.rollback()
        raise HTTPException(
            status_code=422,
            detail={
                "code": "qr_preapproval_bulk_empty",
                "message": "No usable pre-approved entries were found in this import.",
                "skipped": skipped[:25],
            },
        )

    db.commit()
    for row in saved[:10]:
        db.refresh(row)

    log_trust_event(
        db,
        event_type="community.qr_preapproval_bulk_saved",
        clan_id=int(clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        meta={
            "reason": "community_qr_preapproval_bulk_saved",
            "created_count": created_count,
            "updated_count": updated_count,
            "skipped_count": len(skipped),
            "total_received": len(payload.entries),
        },
        dedupe_key=(
            f"qr-preapproval-bulk:{int(clan_id)}:{int(current_user.id)}:"
            f"{created_count}:{updated_count}:{len(skipped)}:{datetime.now(timezone.utc).isoformat()}"
        ),
    )
    return {
        "ok": True,
        "created_count": created_count,
        "updated_count": updated_count,
        "skipped_count": len(skipped),
        "total_received": len(payload.entries),
        "items": [_qr_preapproval_out(row) for row in saved[:10]],
        "skipped": skipped[:25],
    }


@router.patch("/{clan_id}/qr-preapprovals/{preapproval_id}", response_model=dict[str, Any])
def update_clan_qr_preapproval_status(
    clan_id: int,
    preapproval_id: int,
    payload: ClanQrPreApprovalStatusIn,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    row = (
        db.query(ClanQrPreApproval)
        .filter(
            ClanQrPreApproval.id == int(preapproval_id),
            ClanQrPreApproval.clan_id == int(clan_id),
        )
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="QR pre-approval not found")

    row.status = _safe_str(payload.status).lower()
    db.add(row)
    db.commit()
    db.refresh(row)
    log_trust_event(
        db,
        event_type="community.qr_preapproval_status_changed",
        clan_id=int(clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        meta={
            "reason": "community_qr_preapproval_status_changed",
            "preapproval_id": int(row.id),
            "status": _safe_str(row.status),
            "match_type": _safe_str(row.match_type),
        },
        dedupe_key=f"qr-preapproval-status:{int(row.id)}:{_safe_str(row.status)}:{_safe_str(row.updated_at)}",
    )
    return {"ok": True, "item": _qr_preapproval_out(row)}

@router.get("/{clan_id}/join-requests", response_model=dict[str, Any])
def list_join_requests(
    clan_id: int,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, membership, _current_user = clan_ctx
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    rows = (
        db.query(ClanJoinRequest)
        .filter(ClanJoinRequest.clan_id == int(clan_id))
        .order_by(ClanJoinRequest.created_at.desc(), ClanJoinRequest.id.desc())
        .all()
    )

    # Reviewer activation checks include a deliberately expensive legacy
    # password-hash comparison for older pending accounts. Compute reviewer
    # eligibility once for the community instead of once per historical join
    # request, and load all request votes in one query.
    reviewer_rows = _active_reviewer_memberships(db, clan_id=int(clan_id))
    active_membership_count = _active_clan_member_count(db, clan_id=int(clan_id))
    votes_by_request_id: dict[int, list[ClanJoinVote]] = {
        int(row.id): [] for row in rows
    }
    if votes_by_request_id:
        vote_rows = (
            db.query(ClanJoinVote)
            .filter(ClanJoinVote.join_request_id.in_(votes_by_request_id))
            .all()
        )
        for vote_row in vote_rows:
            votes_by_request_id.setdefault(int(vote_row.join_request_id), []).append(
                vote_row
            )

    items = [
        _join_request_out(
            db,
            row,
            active_membership_count=active_membership_count,
            reviewer_rows=reviewer_rows,
            votes=votes_by_request_id.get(int(row.id), []),
        )
        for row in rows
    ]
    policy_clan = db.get(Clan, int(clan_id)) or clan
    admission_policy = _community_admission_policy(db, clan=policy_clan)
    reviewer_is_admin = (
        _safe_str(getattr(membership, "role", None)).lower() == "admin"
    )
    for row, item in zip(rows, items):
        authority = _join_request_admin_approval_authority(
            db,
            clan=policy_clan,
            join_request=row,
        )
        item["admin_approval_available"] = bool(authority["allowed"])
        item["admin_approval_basis"] = authority["basis"]
        item["reviewer_can_admin_approve"] = bool(
            reviewer_is_admin and authority["allowed"]
        )
    return {
        "items": items,
        "total": len(items),
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id),
        "community_name": _safe_str(getattr(clan, "name", None)),
        "reviewer_role": _safe_str(getattr(membership, "role", None), "user"),
        "reviewer_can_admin_approve": bool(
            reviewer_is_admin
            and (
                admission_policy["requires_admin_approval"]
                or admission_policy["voting_admin_override"]
            )
        ),
        "reviewer_can_pilot_approve": reviewer_is_admin,
        **admission_policy,
    }


@router.post("/{clan_id}/join-requests/{join_request_id}/vote", response_model=dict[str, Any])
def vote_join_request(
    clan_id: int,
    join_request_id: int,
    payload: VoteJoinRequestIn,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    membership = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.user_id == int(current_user.id),
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not membership or is_user_activation_pending(current_user):
        raise HTTPException(
            status_code=403,
            detail="Only activated community members can vote",
        )

    req = (
        db.query(ClanJoinRequest)
        .filter(
            ClanJoinRequest.id == int(join_request_id),
            ClanJoinRequest.clan_id == int(clan_id),
        )
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Join request not found")

    admission_policy = _join_request_admission_policy(db, join_request=req)
    if admission_policy["instant_join"]:
        raise HTTPException(
            status_code=409,
            detail="Instant invitation requests do not require a member vote.",
        )
    if (
        admission_policy["requires_admin_approval"]
        and _safe_str(getattr(membership, "role", None)).lower() != "admin"
    ):
        raise HTTPException(
            status_code=403,
            detail="This community requires an admin decision for membership requests.",
        )

    if str(req.status).lower() != "pending":
        status = _safe_str(req.status, "completed").lower()
        if status == "approved":
            repaired_notification = _ensure_invite_acceptance_notification(
                db,
                join_request=req,
                commit=True,
                refresh=True,
            )
            if repaired_notification is not None:
                dispatch_notification_channels(db, repaired_notification)
        return {
            "ok": True,
            "status_already_final": True,
            "approved_now": False,
            "rejected_now": False,
            "approval_result": None,
            "rejection_result": None,
            "message": (
                f"This request is already {status}. No new vote was recorded."
            ),
            "community_id": int(clan_id),
            "community_code": _community_code(clan_id),
            "request": _join_request_out(db, req),
        }

    vote_reason = _clean_vote_reason(payload)
    _raise_if_qr_policy_vote_blocked(
        db,
        join_request=req,
        vote=payload.vote,
        vote_reason=vote_reason,
    )

    existing_vote = (
        db.query(ClanJoinVote)
        .filter(
            ClanJoinVote.join_request_id == int(req.id),
            ClanJoinVote.voter_user_id == int(current_user.id),
        )
        .first()
    )
    if existing_vote:
        existing_vote.vote = payload.vote
        db.add(existing_vote)
    else:
        db.add(
            ClanJoinVote(
                join_request_id=int(req.id),
                clan_id=int(clan_id),
                voter_user_id=int(current_user.id),
                vote=payload.vote,
                created_at=datetime.now(timezone.utc),
            )
        )

    retire_join_review_notifications(
        db,
        join_request_id=int(req.id),
        reviewer_user_id=int(current_user.id),
    )

    db.commit()
    db.refresh(req)

    log_trust_event(
        db,
        event_type="join_request.vote_recorded",
        clan_id=int(clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(req.applicant_user_id),
        meta={
            "reason": "join_request_vote_recorded",
            "join_request_id": int(req.id),
            "vote": _safe_str(payload.vote).lower(),
            "reason_code": vote_reason["reason_code"],
            "reason_text": vote_reason["reason_text"],
            "voter_user_id": int(current_user.id),
            "applicant_user_id": int(req.applicant_user_id),
            "invite_id": int(req.invite_id) if req.invite_id else None,
            "invited_by_user_id": int(req.invited_by_user_id)
            if req.invited_by_user_id
            else None,
        },
    )

    stats = _current_join_status(db, join_request=req)
    approved_now = False
    rejected_now = False
    approval_result = None
    rejection_result = None

    if stats["approvals"] >= stats["required_approvals"]:
        approval_result = _approve_join_request(
            db,
            join_request=req,
            request=request,
        )
        approved_now = bool(
            approval_result.get("status") == "approved"
            and not approval_result.get("status_already_final")
        )
        req = (
            db.query(ClanJoinRequest)
            .filter(ClanJoinRequest.id == int(join_request_id))
            .first()
        )
    elif stats["rejects"] >= stats["required_approvals"]:
        rejection_result = _reject_join_request(
            db,
            join_request=req,
        )
        rejected_now = bool(
            rejection_result.get("status") == "rejected"
            and not rejection_result.get("status_already_final")
        )
        req = (
            db.query(ClanJoinRequest)
            .filter(ClanJoinRequest.id == int(join_request_id))
            .first()
        )

    return {
        "ok": True,
        "community_id": int(clan_id),
        "community_code": _community_code(clan_id),
        "approved_now": approved_now,
        "rejected_now": rejected_now,
        "approval_result": approval_result,
        "rejection_result": rejection_result,
        "request": _join_request_out(db, req),
    }


@router.post(
    "/{clan_id}/join-requests/{join_request_id}/admin-approve",
    response_model=dict[str, Any],
)
@router.post(
    "/{clan_id}/join-requests/{join_request_id}/pilot-approve",
    response_model=dict[str, Any],
)
def pilot_approve_join_request(
    clan_id: int,
    join_request_id: int,
    request: Request,
    payload: Optional[AdminOverrideJoinRequestIn] = Body(default=None),
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    req = (
        db.query(ClanJoinRequest)
        .filter(
            ClanJoinRequest.id == int(join_request_id),
            ClanJoinRequest.clan_id == int(clan_id),
        )
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Join request not found")

    admission_policy = _join_request_admission_policy(db, join_request=req)
    policy_clan = db.get(Clan, int(clan_id)) or clan
    admin_authority = _join_request_admin_approval_authority(
        db,
        clan=policy_clan,
        join_request=req,
        request_policy=admission_policy,
    )
    is_legacy_override = (
        admin_authority["basis"] == "legacy_reviewed_default"
    )
    if admission_policy["instant_join"]:
        raise HTTPException(
            status_code=409,
            detail="Instant invitation requests are admitted automatically.",
        )
    if (
        admission_policy["requires_community_vote"]
        and not admin_authority["allowed"]
    ):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "community_vote_admin_override_disabled",
                "message": (
                    "This community requires member voting and the current "
                    "admin-approval setting does not permit an override."
                ),
                "community_id": int(clan_id),
                "community_code": _community_code(clan_id),
                "request_id": int(req.id),
            },
        )

    if str(req.status).lower() != "pending":
        status = _safe_str(req.status, "completed").lower()
        if status == "approved":
            repaired_notification = _ensure_invite_acceptance_notification(
                db,
                join_request=req,
                commit=True,
                refresh=True,
            )
            if repaired_notification is not None:
                dispatch_notification_channels(db, repaired_notification)
        return {
            "ok": True,
            "admin_approval": True,
            "admin_approval_basis": admin_authority["basis"],
            "pilot_override": bool(is_legacy_override),
            "status_already_final": True,
            "approved_now": False,
            "rejected_now": False,
            "approval_result": None,
            "rejection_result": None,
            "message": (
                f"This request is already {status}. Admin override was not applied again."
            ),
            "community_id": int(clan_id),
            "community_code": _community_code(clan_id),
            "request": _join_request_out(db, req),
        }

    stats = _current_join_status(db, join_request=req)
    guardrail = stats.get("qr_policy_review_guardrail") or {}
    qr_policy_key = _join_request_qr_policy_key(db, req)
    pilot_override_blocked = bool(
        admission_policy["requires_community_vote"]
        and guardrail.get("pilot_override_blocked")
        and (
            qr_policy_key == "market_access"
            or stats["active_reviewer_count"] > 1
        )
    )
    if pilot_override_blocked:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "qr_policy_requires_standard_review",
                "message": (
                    "This QR policy requires standard review before activation. "
                    "Use ordinary approval voting instead of pilot override."
                ),
                "community_id": int(clan_id),
                "community_code": _community_code(clan_id),
                "request_id": int(req.id),
                "qr_policy_key": qr_policy_key or None,
                "required_approvals": stats["required_approvals"],
                "active_reviewer_count": stats["active_reviewer_count"],
                "qr_policy_review_guardrail": guardrail,
            },
        )

    existing_vote = (
        db.query(ClanJoinVote)
        .filter(
            ClanJoinVote.join_request_id == int(req.id),
            ClanJoinVote.voter_user_id == int(current_user.id),
        )
        .first()
    )
    if existing_vote:
        existing_vote.vote = "approve"
        db.add(existing_vote)
    else:
        db.add(
            ClanJoinVote(
                join_request_id=int(req.id),
                clan_id=int(clan_id),
                voter_user_id=int(current_user.id),
                vote="approve",
                created_at=datetime.now(timezone.utc),
            )
        )

    db.commit()
    db.refresh(req)

    approval_result = _approve_join_request(
        db,
        join_request=req,
        request=request,
    )
    req = (
        db.query(ClanJoinRequest)
        .filter(ClanJoinRequest.id == int(join_request_id))
        .first()
    )
    if approval_result.get("status_already_final"):
        final_status = _safe_str(approval_result.get("status"), "completed").lower()
        return {
            "ok": True,
            "admin_approval": True,
            "admin_approval_basis": admin_authority["basis"],
            "pilot_override": bool(is_legacy_override),
            "status_already_final": True,
            "approved_now": False,
            "rejected_now": False,
            "approval_result": approval_result,
            "rejection_result": None,
            "message": (
                f"This request is already {final_status}. "
                "Admin override was not applied."
            ),
            "community_id": int(clan_id),
            "community_code": _community_code(clan_id),
            "request": _join_request_out(db, req),
        }
    decided_at = datetime.now(timezone.utc)
    reason_code = _safe_str(
        getattr(payload, "reason_code", None),
        "admin_override",
    )
    reason_text = _safe_str(getattr(payload, "reason_text", None)) or (
        "Administrator used the configured community-vote override."
    )
    log_trust_event(
        db,
        event_type="community.join_request.admin_override_applied",
        clan_id=int(clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(req.applicant_user_id),
        meta={
            "join_request_id": int(req.id),
            "decision": "approve",
            "reason_code": reason_code,
            "reason_text": reason_text,
            "decided_at": decided_at.isoformat(),
            "admission_mode": admission_policy["admission_mode"],
            "admin_approval_basis": admin_authority["basis"],
        },
        dedupe_key=f"join-request-admin-override:{int(req.id)}",
    )

    return {
        "ok": True,
        "admin_approval": True,
        "admin_approval_basis": admin_authority["basis"],
        "pilot_override": bool(is_legacy_override),
        "approved_now": True,
        "override_reason_code": reason_code,
        "override_reason_text": reason_text,
        "override_decided_at": decided_at.isoformat(),
        "message": "Admin review approved this join request.",
        "community_id": int(clan_id),
        "community_code": _community_code(clan_id),
        "approval_result": approval_result,
        "request": _join_request_out(db, req),
    }


@router.post(
    "/{clan_id}/join-requests/{join_request_id}/activation-assistance",
    response_model=dict[str, Any],
    status_code=status.HTTP_201_CREATED,
)
def issue_join_activation_assistance(
    clan_id: int,
    join_request_id: int,
    payload: ActivationAssistanceIssueIn,
    request: Request,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    req = (
        db.query(ClanJoinRequest)
        .filter(
            ClanJoinRequest.id == int(join_request_id),
            ClanJoinRequest.clan_id == int(clan_id),
        )
        .with_for_update()
        .first()
    )
    if req is None or _safe_str(req.status).lower() != "approved":
        raise HTTPException(status_code=404, detail="Approved join request not found")
    applicant = db.get(User, int(req.applicant_user_id))
    if applicant is None:
        raise HTTPException(status_code=404, detail="Approved member identity not found")
    if not is_user_activation_pending(applicant):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "account_already_activated",
                "message": "This membership is already activated. The member should sign in instead.",
                "next_action": "login",
                "login_path": "/login?force=1",
            },
        )
    grant = (
        db.query(AccountActivationGrant)
        .filter(
            AccountActivationGrant.join_request_id == int(req.id),
            AccountActivationGrant.user_id == int(applicant.id),
            AccountActivationGrant.revoked_at.is_(None),
            AccountActivationGrant.consumed_at.is_(None),
        )
        .first()
    )
    if grant is None:
        active_membership = _is_active_membership(
            db,
            clan_id=int(clan_id),
            user_id=int(applicant.id),
        )
        if active_membership is None:
            raise HTTPException(status_code=409, detail="Activation assistance is not available")
        repaired = issue_activation_grant(
            db,
            user_id=int(applicant.id),
            source_type="assisted_legacy_join_recovery",
            join_request_id=int(req.id),
            authorize_activation=True,
        )
        grant = repaired.row
        log_trust_event(
            db,
            event_type="account_activation.legacy_grant_repaired",
            clan_id=int(clan_id),
            actor_user_id=int(current_user.id),
            subject_user_id=int(applicant.id),
            meta={
                "reason": "approved_legacy_member_requested_supervised_activation",
                "join_request_id": int(req.id),
                "membership_id": int(active_membership.id),
                "phone_verified": False,
            },
            dedupe_key=f"activation-legacy-grant-repaired:{int(req.id)}",
            commit=False,
            refresh=False,
        )
    if grant.activation_authorized_at is None:
        raise HTTPException(status_code=409, detail="Activation assistance is not available")

    issued = issue_assisted_activation_challenge(
        db,
        grant=grant,
        clan_id=int(clan_id),
        applicant_user_id=int(applicant.id),
        issued_by_user_id=int(current_user.id),
        verification_note=payload.verification_note,
    )
    log_trust_event(
        db,
        event_type="account_activation.assistance_issued",
        clan_id=int(clan_id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(applicant.id),
        meta={
            "reason": "community_admin_activation_assistance_issued",
            "join_request_id": int(req.id),
            "challenge_id": int(issued.row.id),
            "expires_at": issued.row.expires_at.isoformat(),
            "phone_verified": False,
        },
        dedupe_key=f"activation-assistance-issued:{int(issued.row.id)}",
        commit=False,
        refresh=False,
    )
    db.commit()
    db.refresh(issued.row)
    return {
        "ok": True,
        "request_id": int(req.id),
        "community_id": int(clan_id),
        "gmfn_id": _safe_str(applicant.gmfn_id),
        "code": issued.code,
        "expires_at": issued.row.expires_at.isoformat(),
        "expires_in_seconds": 900,
        "activation_link": _frontend_activation_link(
            request, _safe_str(applicant.gmfn_id), int(req.id)
        ),
        "phone_verified": False,
        "message": (
            "Give this code only to the approved applicant in person or by a trusted private call. "
            "Do not place it in a QR code, public group, or permanent notice."
        ),
    }

@router.post("/join-requests/{join_request_id}/vote", response_model=dict[str, Any])
def vote_join_request_compat(
    join_request_id: int,
    payload: VoteJoinRequestIn,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    req = db.query(ClanJoinRequest).filter(ClanJoinRequest.id == int(join_request_id)).first()
    if not req:
        raise HTTPException(status_code=404, detail="Join request not found")

    return vote_join_request(
        clan_id=int(req.clan_id),
        join_request_id=int(join_request_id),
        payload=payload,
        request=request,
        db=db,
        current_user=current_user,
    )

@router.get("/join-requests/{join_request_id}/status", response_model=dict[str, Any])
def get_join_request_status(
    join_request_id: int,
    request: Request,
    status_token: Optional[str] = Header(
        default=None,
        alias="X-Join-Status-Token",
        min_length=32,
        max_length=256,
    ),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(_optional_current_user),
):
    req = db.query(ClanJoinRequest).filter(ClanJoinRequest.id == int(join_request_id)).first()
    if not req:
        raise HTTPException(status_code=404, detail="Join request not found")

    is_applicant = bool(
        current_user is not None
        and int(current_user.id) == int(req.applicant_user_id)
    )
    if not is_applicant:
        require_status_grant(
            db,
            join_request_id=int(req.id),
            status_token=str(status_token or ""),
        )

    return _join_request_status_payload(db, request, req)


def _activation_recovery_context(
    db: Session,
    *,
    join_request_id: int,
    gmfn_id: str,
) -> tuple[ClanJoinRequest, User, AccountActivationGrant]:
    req = db.query(ClanJoinRequest).filter(ClanJoinRequest.id == int(join_request_id)).first()
    if req is None or _safe_str(req.status).lower() != "approved":
        raise HTTPException(status_code=404, detail=ACTIVATION_RECOVERY_NOT_FOUND)
    applicant = db.query(User).filter(User.id == int(req.applicant_user_id)).first()
    if applicant is None or not _gmfn_id_matches_user(gmfn_id, applicant):
        raise HTTPException(status_code=404, detail=ACTIVATION_RECOVERY_NOT_FOUND)
    grant = (
        db.query(AccountActivationGrant)
        .filter(
            AccountActivationGrant.join_request_id == int(req.id),
            AccountActivationGrant.user_id == int(applicant.id),
            AccountActivationGrant.revoked_at.is_(None),
            AccountActivationGrant.consumed_at.is_(None),
        )
        .first()
    )
    if grant is None or grant.activation_authorized_at is None:
        raise HTTPException(status_code=404, detail=ACTIVATION_RECOVERY_NOT_FOUND)
    if not is_user_activation_pending(applicant):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "account_already_activated",
                "message": "This membership is already activated. Sign in or use verified account recovery.",
                "next_action": "login",
                "login_path": "/login?force=1",
            },
        )
    return req, applicant, grant


@router.post(
    "/join-requests/{join_request_id}/activation-continuation",
    response_model=dict[str, Any],
)
def refresh_join_activation_continuation(
    join_request_id: int,
    status_token: str = Header(
        ...,
        alias="X-Join-Status-Token",
        min_length=32,
        max_length=256,
    ),
    db: Session = Depends(get_db),
):
    grant = require_status_grant(
        db,
        join_request_id=int(join_request_id),
        status_token=status_token,
    )
    req = db.get(ClanJoinRequest, int(join_request_id))
    applicant = db.get(User, int(grant.user_id))
    if (
        req is None
        or applicant is None
        or int(req.applicant_user_id) != int(applicant.id)
        or _safe_str(req.status).lower() != "approved"
    ):
        raise HTTPException(status_code=404, detail=ACTIVATION_RECOVERY_NOT_FOUND)
    if not is_user_activation_pending(applicant):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "account_already_activated",
                "message": "This membership is already activated. Sign in instead.",
                "next_action": "login",
                "login_path": "/login?force=1",
            },
        )
    activation_token = rotate_authorized_activation_token(db, grant=grant)
    db.commit()
    return {
        "ok": True,
        "request_id": int(req.id),
        "gmfn_id": _safe_str(applicant.gmfn_id),
        "activation_token": activation_token,
        "expires_in_seconds": 3600,
    }


@router.post(
    "/join-requests/{join_request_id}/activation-assistance/confirm",
    response_model=dict[str, Any],
)
def confirm_join_activation_assistance(
    join_request_id: int,
    payload: ActivationAssistanceConfirmIn,
    db: Session = Depends(get_db),
):
    req, applicant, grant = _activation_recovery_context(
        db,
        join_request_id=join_request_id,
        gmfn_id=payload.gmfn_id,
    )
    result = confirm_assisted_activation_challenge(
        db,
        grant=grant,
        applicant_user_id=int(applicant.id),
        code=payload.code,
    )
    if not result.activation_token:
        db.commit()
        raise HTTPException(
            status_code=400,
            detail={
                "code": "activation_assistance_invalid_or_expired",
                "message": "This private activation code is incorrect, expired, or already used. Ask the community administrator for a new code.",
            },
        )

    challenge = result.row
    log_trust_event(
        db,
        event_type="account_activation.assistance_confirmed",
        clan_id=int(req.clan_id),
        actor_user_id=int(challenge.issued_by_user_id),
        subject_user_id=int(applicant.id),
        meta={
            "reason": "approved_applicant_used_admin_assisted_code",
            "join_request_id": int(req.id),
            "challenge_id": int(challenge.id),
            "phone_verified": False,
        },
        dedupe_key=f"activation-assistance-confirmed:{int(challenge.id)}",
        commit=False,
        refresh=False,
    )
    db.commit()
    return {
        "ok": True,
        "request_id": int(req.id),
        "gmfn_id": _safe_str(applicant.gmfn_id),
        "activation_token": result.activation_token,
        "expires_in_seconds": 3600,
        "phone_verified": False,
        "message": "Private code accepted. Create your password to finish activation.",
    }

@router.post(
    "/join-requests/{join_request_id}/activation-phone/start",
    response_model=dict[str, Any],
    status_code=status.HTTP_201_CREATED,
)
def start_join_activation_phone_recovery(
    join_request_id: int,
    payload: ActivationPhoneStartIn,
    db: Session = Depends(get_db),
):
    req, applicant, _grant = _activation_recovery_context(
        db,
        join_request_id=join_request_id,
        gmfn_id=payload.gmfn_id,
    )
    phone = _normalize_activation_phone(payload.phone_e164)
    recorded_phone = _normalize_activation_phone(applicant.phone_e164)
    if not phone or phone != recorded_phone:
        raise HTTPException(status_code=404, detail=ACTIVATION_RECOVERY_NOT_FOUND)

    delivery_mode = _activation_phone_delivery_mode()
    if delivery_mode == "unavailable":
        raise HTTPException(
            status_code=503,
            detail={
                "code": "activation_sms_unavailable",
                "message": "Phone-code recovery is not available yet. Reopen the original approval browser or ask the community administrator for activation help.",
            },
        )

    verification = EntryPhoneVerification(
        display_name=_safe_str(getattr(applicant, "display_name", None)) or "GSN member",
        phone_e164=recorded_phone,
        email=_safe_str(getattr(applicant, "email", None)) or None,
        owner_user_id=int(applicant.id),
        activation_join_request_id=int(req.id),
        code=None,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
        verified_at=None,
        consumed_at=None,
    )
    db.add(verification)
    db.flush()

    preview_code = None
    if delivery_mode == "preview":
        preview_code = prepare_preview_code(db, verification, commit=False)
        db.commit()
        db.refresh(verification)
        provider_context = {
            "provider_key": None,
            "provider_delivery_status": "preview_created",
        }
    else:
        db.commit()
        db.refresh(verification)
        try:
            provider_context = begin_live_phone_verification(
                db,
                verification,
                user_id=int(applicant.id),
                clan_id=int(req.clan_id),
            )
        except PhoneVerificationServiceError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail=exc.detail(),
                headers=exc.response_headers(),
            ) from exc

    return {
        "ok": True,
        "verification_id": int(verification.id),
        "expires_at": verification.expires_at.isoformat(),
        "delivery_mode": delivery_mode,
        "otp_preview": preview_code if delivery_mode == "preview" else None,
        **provider_context,
        "message": "A one-time activation code was prepared for the phone on this approved request.",
    }


@router.post(
    "/join-requests/{join_request_id}/activation-phone/confirm",
    response_model=dict[str, Any],
)
def confirm_join_activation_phone_recovery(
    join_request_id: int,
    payload: ActivationPhoneConfirmIn,
    db: Session = Depends(get_db),
):
    req, applicant, grant = _activation_recovery_context(
        db,
        join_request_id=join_request_id,
        gmfn_id=payload.gmfn_id,
    )
    verification = (
        db.query(EntryPhoneVerification)
        .filter(
            EntryPhoneVerification.id == int(payload.verification_id),
            EntryPhoneVerification.owner_user_id == int(applicant.id),
            EntryPhoneVerification.activation_join_request_id == int(req.id),
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    expires_at = getattr(verification, "expires_at", None) if verification else None
    if expires_at is not None and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if (
        verification is None
        or verification.consumed_at is not None
        or verification.verified_at is not None
        or expires_at is None
        or expires_at <= now
    ):
        raise HTTPException(status_code=400, detail="Activation code is expired or already used")
    if _normalize_activation_phone(verification.phone_e164) != _normalize_activation_phone(
        applicant.phone_e164
    ):
        raise HTTPException(
            status_code=409,
            detail="The approved phone changed. Request a new activation code.",
        )
    try:
        approved = (
            confirm_live_phone_verification(db, verification, payload.code)
            if verification.provider_key
            else confirm_preview_code(db, verification, payload.code)
        )
    except PhoneVerificationServiceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.detail(),
            headers=exc.response_headers(),
        ) from exc
    if not approved:
        raise HTTPException(status_code=400, detail="Activation code is not correct")

    parallel_challenges = (
        db.query(EntryPhoneVerification)
        .filter(
            EntryPhoneVerification.activation_join_request_id == int(req.id),
            EntryPhoneVerification.consumed_at.is_(None),
        )
        .with_for_update()
        .all()
    )
    for challenge in parallel_challenges:
        challenge.consumed_at = now
        db.add(challenge)
    verification.verified_at = now
    verification.code = None
    verification.code_digest = None
    applicant.phone_verified_at = now
    activation_token = rotate_authorized_activation_token(db, grant=grant)
    db.add(verification)
    db.add(applicant)
    db.commit()
    return {
        "ok": True,
        "request_id": int(req.id),
        "gmfn_id": _safe_str(applicant.gmfn_id),
        "activation_token": activation_token,
        "expires_in_seconds": 3600,
        "message": "Phone confirmed. Create your password to finish activation.",
    }


@router.post("/join-requests/{join_request_id}/activation-opened", response_model=dict[str, Any])
def mark_join_request_activation_opened(
    join_request_id: int,
    payload: ActivationOpenedIn,
    db: Session = Depends(get_db),
):
    req = db.query(ClanJoinRequest).filter(ClanJoinRequest.id == int(join_request_id)).first()
    if not req:
        raise HTTPException(status_code=404, detail="Join request not found")

    grant, applicant = require_activation_grant(
        db,
        activation_token=payload.activation_token,
    )
    if (
        grant.join_request_id != int(req.id)
        or int(grant.user_id) != int(req.applicant_user_id)
        or not _gmfn_id_matches_user(payload.gmfn_id, applicant)
    ):
        raise HTTPException(status_code=404, detail="Join request not found")

    req = _mark_activation_opened_if_needed(db, req=req)
    return {
        "ok": True,
        "request_id": int(req.id),
        "gmfn_id": _safe_str(getattr(applicant, "gmfn_id", None)) or None,
        "status": req.status,
        "activation_delivery_status": req.activation_delivery_status,
        "activation_delivered_at": (
            req.activation_delivered_at.isoformat()
            if getattr(req, "activation_delivered_at", None)
            else None
        ),
    }


@router.get("/{clan_id}/member-verifications/summary", response_model=dict[str, Any])
def get_member_verification_summary(
    clan_id: int,
    subject_user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, membership, _current_user = clan_ctx
    if (
        membership is None
        or getattr(membership, "left_at", None) is not None
        or not _is_activation_ready_user(db, int(current_user.id))
    ):
        raise HTTPException(status_code=403, detail="Only active community members can view this summary")
    _require_member_witness_active_community(clan)

    subject_membership = _is_active_membership(
        db,
        clan_id=int(clan.id),
        user_id=int(subject_user_id),
    )
    if subject_membership is None:
        raise HTTPException(status_code=404, detail="Subject is not an active member of this community")
    if not _is_activation_ready_user(db, int(subject_user_id)):
        raise HTTPException(status_code=404, detail="Subject is not an active member of this community")

    return {
        "ok": True,
        "membership": _member_row(db, subject_membership),
        "verification_summary": _member_verification_summary(
            db,
            clan_id=int(clan.id),
            subject_user_id=int(subject_user_id),
        ),
    }


@router.post("/{clan_id}/member-verification-requests", response_model=dict[str, Any])
def create_member_verification_request(
    clan_id: int,
    payload: CommunityMemberVerificationRequestIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, subject_membership, _current_user = clan_ctx
    if (
        subject_membership is None
        or getattr(subject_membership, "left_at", None) is not None
        or not _is_activation_ready_user(db, int(current_user.id))
    ):
        raise HTTPException(status_code=403, detail="Only active community members can request member verification")
    _require_member_witness_active_community(clan)

    verifier_user_id = int(payload.verifier_user_id)
    subject_user_id = int(current_user.id)
    if verifier_user_id == subject_user_id:
        raise HTTPException(status_code=400, detail="A member cannot request self-verification")

    verifier_membership = _is_active_membership(
        db,
        clan_id=int(clan.id),
        user_id=verifier_user_id,
    )
    if verifier_membership is None or not _is_activation_ready_user(db, verifier_user_id):
        raise HTTPException(status_code=404, detail="Verifier is not an active member of this community")

    now = datetime.now(timezone.utc)
    verifier_role = _safe_str(getattr(verifier_membership, "role", None)).lower()
    if verifier_role != "admin" and not _has_current_member_witness_standing(
        db,
        clan_id=int(clan.id),
        user_id=verifier_user_id,
        now=now,
    ):
        raise HTTPException(
            status_code=403,
            detail=(
                "This verifier must have current community witness standing before "
                "they can verify another member. Ask a community admin or already "
                "verified member to stand for this person."
            ),
        )

    existing_verification = (
        db.query(CommunityMemberVerification)
        .filter(CommunityMemberVerification.clan_id == int(clan.id))
        .filter(CommunityMemberVerification.subject_user_id == subject_user_id)
        .filter(CommunityMemberVerification.verifier_user_id == verifier_user_id)
        .first()
    )
    existing_valid_until = (
        _aware_utc(getattr(existing_verification, "valid_until", None))
        if existing_verification is not None
        else None
    )
    if (
        existing_verification is not None
        and _safe_str(existing_verification.status, "active").lower() == "active"
        and existing_verification.withdrawn_at is None
        and (existing_valid_until is None or existing_valid_until >= now)
        and not _member_witness_can_renew(existing_valid_until, now=now)
    ):
        raise HTTPException(
            status_code=409,
            detail=(
                "This verifier already has a current witness confirmation for this member. "
                "Renew it when the current witness window is due or expired."
            ),
        )
    existing = (
        db.query(CommunityMemberVerificationRequest)
        .filter(CommunityMemberVerificationRequest.clan_id == int(clan.id))
        .filter(CommunityMemberVerificationRequest.subject_user_id == subject_user_id)
        .filter(CommunityMemberVerificationRequest.verifier_user_id == verifier_user_id)
        .filter(CommunityMemberVerificationRequest.status == "pending")
        .order_by(
            CommunityMemberVerificationRequest.created_at.desc(),
            CommunityMemberVerificationRequest.id.desc(),
        )
        .first()
    )
    if existing is not None and _aware_utc(existing.expires_at) and _aware_utc(existing.expires_at) < now:
        existing.status = "expired"
        existing.updated_at = now
        db.flush()
        existing = None

    reserved_this_year = _member_witness_reserved_count(
        db,
        clan_id=int(clan.id),
        verifier_user_id=verifier_user_id,
        year=int(now.year),
        now=now,
        exclude_subject_user_id=subject_user_id
        if existing_verification is not None or existing is not None
        else None,
    )
    if reserved_this_year >= _member_witness_yearly_limit(verifier_role):
        raise HTTPException(
            status_code=409,
            detail=(
                "This verifier has reached the current yearly member-witness limit. "
                "Ask another active community member with witness standing to stand for this person."
            ),
        )

    if existing is not None:
        return {
            "ok": True,
            "message": "A pending witness request already exists for this verifier.",
            "request": _member_verification_request_payload(
                db,
                existing,
                include_one_time_code=True,
            ),
        }

    row = CommunityMemberVerificationRequest(
        clan_id=int(clan.id),
        subject_user_id=subject_user_id,
        verifier_user_id=verifier_user_id,
        requested_by_user_id=subject_user_id,
        public_token=_member_witness_approval_token(),
        one_time_code=_member_witness_one_time_code(),
        status="pending",
        claim_label=_safe_str(payload.claim_label)[:160] or None,
        request_note=_safe_str(payload.request_note)[:500] or None,
        expires_at=now + timedelta(hours=72),
    )
    db.add(row)
    db.flush()
    log_trust_event(
        db,
        event_type=TrustEventType.COMMUNITY_MEMBER_VERIFICATION_REQUESTED,
        clan_id=int(clan.id),
        actor_user_id=subject_user_id,
        subject_user_id=subject_user_id,
        meta={
            "reason": "community_member_witness_requested",
            "request_id": int(row.id),
            "verifier_user_id": verifier_user_id,
            "claim_label": row.claim_label,
            "expires_at": _aware_utc(row.expires_at).isoformat() if row.expires_at else None,
        },
        dedupe_key=f"community-member-verification-requested-{int(row.id)}",
        commit=False,
        refresh=False,
    )
    _notify_member_witness_request_created(db, row)
    try:
        db.commit()
        db.refresh(row)
    except IntegrityError as exc:
        db.rollback()
        existing_after_race = (
            db.query(CommunityMemberVerificationRequest)
            .filter(CommunityMemberVerificationRequest.clan_id == int(clan.id))
            .filter(CommunityMemberVerificationRequest.subject_user_id == subject_user_id)
            .filter(CommunityMemberVerificationRequest.verifier_user_id == verifier_user_id)
            .filter(CommunityMemberVerificationRequest.status == "pending")
            .order_by(
                CommunityMemberVerificationRequest.created_at.desc(),
                CommunityMemberVerificationRequest.id.desc(),
            )
            .first()
        )
        if existing_after_race is not None:
            return {
                "ok": True,
                "message": "A pending witness request already exists for this verifier.",
                "request": _member_verification_request_payload(
                    db,
                    existing_after_race,
                    include_one_time_code=True,
                ),
            }
        raise HTTPException(
            status_code=409,
            detail="GSN could not reserve this witness request. Try again.",
        ) from exc
    return {
        "ok": True,
        "message": "Member witness request created. Share the approval link or one-time code with the verifier.",
        "request": _member_verification_request_payload(
            db,
            row,
            include_one_time_code=True,
        ),
    }


@router.get("/{clan_id}/member-verification-requests/{public_token}", response_model=dict[str, Any])
def get_member_verification_request(
    clan_id: int,
    public_token: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, membership, _current_user = clan_ctx
    if (
        membership is None
        or getattr(membership, "left_at", None) is not None
        or not _is_activation_ready_user(db, int(current_user.id))
    ):
        raise HTTPException(status_code=403, detail="Only active community members can view this request")
    _require_member_witness_active_community(clan)
    row = (
        db.query(CommunityMemberVerificationRequest)
        .filter(CommunityMemberVerificationRequest.clan_id == int(clan.id))
        .filter(CommunityMemberVerificationRequest.public_token == _safe_str(public_token))
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Member witness request not found")

    is_admin = _safe_str(getattr(membership, "role", None)).lower() == "admin"
    if int(current_user.id) not in {int(row.subject_user_id), int(row.verifier_user_id)} and not is_admin:
        raise HTTPException(status_code=403, detail="Only the subject, verifier, or community admin can view this request")

    now = datetime.now(timezone.utc)
    if _safe_str(row.status).lower() == "pending" and _aware_utc(row.expires_at) and _aware_utc(row.expires_at) < now:
        row.status = "expired"
        row.updated_at = now
        db.commit()
        db.refresh(row)

    return {
        "ok": True,
        "request": _member_verification_request_payload(
            db,
            row,
            include_one_time_code=int(current_user.id)
            in {int(row.subject_user_id), int(row.requested_by_user_id)},
        ),
    }


@router.post("/{clan_id}/member-verification-requests/{public_token}/decision", response_model=dict[str, Any])
def decide_member_verification_request(
    clan_id: int,
    public_token: str,
    payload: CommunityMemberVerificationRequestDecisionIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, verifier_membership, _current_user = clan_ctx
    _require_member_witness_active_community(clan)
    row = (
        db.query(CommunityMemberVerificationRequest)
        .filter(CommunityMemberVerificationRequest.clan_id == int(clan.id))
        .filter(CommunityMemberVerificationRequest.public_token == _safe_str(public_token))
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Member witness request not found")
    if int(row.verifier_user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Only the assigned verifier can decide this request")
    if (
        verifier_membership is None
        or getattr(verifier_membership, "left_at", None) is not None
        or not _is_activation_ready_user(db, int(current_user.id))
    ):
        raise HTTPException(status_code=403, detail="Only active community members can verify another member")
    if not _is_activation_ready_user(db, int(row.subject_user_id)):
        raise HTTPException(status_code=404, detail="Subject is not an active member of this community")

    now = datetime.now(timezone.utc)
    if _safe_str(row.status).lower() != "pending":
        return {
            "ok": True,
            "message": f"This witness request is already {row.status}.",
            "request": _member_verification_request_payload(db, row),
            "verification_summary": _member_verification_summary(
                db,
                clan_id=int(clan.id),
                subject_user_id=int(row.subject_user_id),
            ),
        }
    if _aware_utc(row.expires_at) and _aware_utc(row.expires_at) < now:
        row.status = "expired"
        row.updated_at = now
        db.commit()
        db.refresh(row)
        raise HTTPException(status_code=410, detail="This member witness request has expired")

    provided_code = _safe_str(payload.one_time_code)
    if provided_code != _safe_str(row.one_time_code):
        raise HTTPException(status_code=400, detail="The one-time witness code is incorrect")

    decision = _safe_str(payload.decision).lower()
    response_note = _safe_str(payload.response_note)[:500] or None
    if decision not in {"approve", "approved", "decline", "declined", "reject", "rejected"}:
        raise HTTPException(status_code=400, detail="Decision must be approve or decline")

    if decision in {"decline", "declined", "reject", "rejected"}:
        row.status = "declined"
        row.response_note = response_note
        row.decided_at = now
        row.updated_at = now
        log_trust_event(
            db,
            event_type=TrustEventType.COMMUNITY_MEMBER_VERIFICATION_DECLINED,
            clan_id=int(clan.id),
            actor_user_id=int(current_user.id),
            subject_user_id=int(row.subject_user_id),
            meta={
                "reason": "community_member_witness_declined",
                "request_id": int(row.id),
                "response_note_present": bool(response_note),
            },
            dedupe_key=f"community-member-verification-declined-{int(row.id)}",
            commit=False,
            refresh=False,
        )
        _mark_member_witness_request_notification_read(db, row)
        _notify_member_witness_requester_result(db, row, status="declined")
        db.commit()
        db.refresh(row)
        return {
            "ok": True,
            "message": "Member witness request declined.",
            "request": _member_verification_request_payload(db, row),
            "verification_summary": _member_verification_summary(
                db,
                clan_id=int(clan.id),
                subject_user_id=int(row.subject_user_id),
            ),
        }

    verification, message = _record_member_verification_for_verifier(
        db,
        clan=clan,
        subject_user_id=int(row.subject_user_id),
        verifier_user_id=int(current_user.id),
        verifier_membership=verifier_membership,
        claim_label=row.claim_label,
        verification_note=response_note or row.request_note,
        source="member_witness_request",
    )
    row.status = "approved"
    row.response_note = response_note
    row.decided_at = now
    row.updated_at = now
    row.resulting_verification_id = int(verification.id)
    log_trust_event(
        db,
        event_type=TrustEventType.COMMUNITY_MEMBER_VERIFICATION_APPROVED,
        clan_id=int(clan.id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(row.subject_user_id),
        meta={
            "reason": "community_member_witness_request_approved",
            "request_id": int(row.id),
            "verification_id": int(verification.id),
            "response_note_present": bool(response_note),
        },
        dedupe_key=f"community-member-verification-approved-{int(row.id)}",
        commit=False,
        refresh=False,
    )
    _mark_member_witness_request_notification_read(db, row)
    _notify_member_witness_requester_result(db, row, status="approved")
    db.commit()
    db.refresh(row)
    db.refresh(verification)
    return {
        "ok": True,
        "message": message,
        "request": _member_verification_request_payload(db, row),
        "verification": _member_verification_payload(
            db,
            verification,
            include_private_fields=True,
        ),
        "verification_summary": _member_verification_summary(
            db,
            clan_id=int(clan.id),
            subject_user_id=int(row.subject_user_id),
        ),
    }


@router.post("/{clan_id}/member-verifications", response_model=dict[str, Any])
def record_member_verification(
    clan_id: int,
    payload: CommunityMemberVerificationIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, verifier_membership, _current_user = clan_ctx
    if (
        verifier_membership is None
        or getattr(verifier_membership, "left_at", None) is not None
        or not _is_activation_ready_user(db, int(current_user.id))
    ):
        raise HTTPException(status_code=403, detail="Only active community members can verify another member")

    subject_user_id = int(payload.subject_user_id)
    row, message = _record_member_verification_for_verifier(
        db,
        clan=clan,
        subject_user_id=subject_user_id,
        verifier_user_id=int(current_user.id),
        verifier_membership=verifier_membership,
        claim_label=payload.claim_label,
        verification_note=payload.verification_note,
        source="member_witness",
    )
    db.commit()
    db.refresh(row)

    return {
        "ok": True,
        "message": message,
        "verification": _member_verification_payload(
            db,
            row,
            include_private_fields=True,
        ),
        "verification_summary": _member_verification_summary(
            db,
            clan_id=int(clan.id),
            subject_user_id=subject_user_id,
        ),
    }


@router.post("/{clan_id}/member-verifications/{verification_id}/withdraw", response_model=dict[str, Any])
def withdraw_member_verification(
    clan_id: int,
    verification_id: int,
    payload: CommunityMemberVerificationWithdrawIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, membership, _current_user = clan_ctx
    if (
        membership is None
        or getattr(membership, "left_at", None) is not None
        or not _is_activation_ready_user(db, int(current_user.id))
    ):
        raise HTTPException(status_code=403, detail="Only active community members can withdraw verification")

    row = db.get(CommunityMemberVerification, int(verification_id))
    if row is None or int(row.clan_id) != int(clan.id):
        raise HTTPException(status_code=404, detail="Member verification not found")

    is_admin = _safe_str(getattr(membership, "role", None)).lower() == "admin"
    if int(row.verifier_user_id) != int(current_user.id) and not is_admin:
        raise HTTPException(status_code=403, detail="Only the verifier or a community admin can withdraw this record")

    if _safe_str(row.status).lower() != "withdrawn":
        now = datetime.now(timezone.utc)
        row.status = "withdrawn"
        row.withdrawn_at = now
        row.updated_at = now
        row.withdrawal_reason = _safe_str(payload.reason)[:500] or "Verifier withdrew support."
        log_trust_event(
            db,
            event_type=TrustEventType.COMMUNITY_MEMBER_VERIFICATION_WITHDRAWN,
            clan_id=int(clan.id),
            actor_user_id=int(current_user.id),
            subject_user_id=int(row.subject_user_id),
            meta={
                "reason": "community_member_witness_withdrawn",
                "verification_id": int(row.id),
                "withdrawal_reason": row.withdrawal_reason,
            },
            dedupe_key=f"community-member-verification-withdrawn-{int(row.id)}",
            commit=False,
            refresh=False,
        )
        db.commit()
        db.refresh(row)

    return {
        "ok": True,
        "message": "Member witness confirmation withdrawn.",
        "verification": _member_verification_payload(
            db,
            row,
            include_private_fields=True,
        ),
        "verification_summary": _member_verification_summary(
            db,
            clan_id=int(clan.id),
            subject_user_id=int(row.subject_user_id),
        ),
    }


@router.get("/{clan_id}/domain-affiliations", response_model=dict[str, Any])
def list_domain_affiliations(
    clan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, _membership, _current_user = _require_active_domain_admin(
        db,
        clan_ctx,
        action_label="domain affiliation listing",
    )

    incoming = (
        db.query(CommunityDomainAffiliation)
        .filter(CommunityDomainAffiliation.parent_clan_id == int(clan.id))
        .order_by(CommunityDomainAffiliation.created_at.desc(), CommunityDomainAffiliation.id.desc())
        .all()
    )
    outgoing = (
        db.query(CommunityDomainAffiliation)
        .filter(CommunityDomainAffiliation.affiliate_clan_id == int(clan.id))
        .order_by(CommunityDomainAffiliation.created_at.desc(), CommunityDomainAffiliation.id.desc())
        .all()
    )

    return {
        "ok": True,
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "incoming": [_community_affiliation_payload(row) for row in incoming],
        "outgoing": [_community_affiliation_payload(row) for row in outgoing],
    }


@router.post("/{affiliate_clan_id}/domain-affiliation-requests", response_model=dict[str, Any])
def request_domain_affiliation(
    affiliate_clan_id: int,
    payload: CommunityAffiliationRequestIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(affiliate_clan_id),
        current_user=current_user,
    )
    affiliate, _membership, _current_user = _require_active_domain_admin(
        db,
        clan_ctx,
        action_label="domain affiliation request",
    )

    parent = _clan_from_community_key(db, payload.parent_community_key)
    if parent is None or _is_default_clan_name(getattr(parent, "name", None)):
        raise HTTPException(status_code=404, detail="Parent community domain not found")
    if not _community_domain_is_active(parent):
        raise HTTPException(status_code=403, detail="Parent community domain is not active")
    if int(parent.id) == int(affiliate.id):
        raise HTTPException(status_code=400, detail="A community cannot affiliate under itself")

    existing = (
        db.query(CommunityDomainAffiliation)
        .filter(CommunityDomainAffiliation.parent_clan_id == int(parent.id))
        .filter(CommunityDomainAffiliation.affiliate_clan_id == int(affiliate.id))
        .first()
    )
    now = datetime.now(timezone.utc)
    note = _safe_str(payload.request_note)[:500] or None

    if existing is None:
        row = CommunityDomainAffiliation(
            parent_clan_id=int(parent.id),
            affiliate_clan_id=int(affiliate.id),
            requested_by_user_id=int(current_user.id),
            status="pending",
            request_note=note,
        )
        db.add(row)
    else:
        row = existing
        if _safe_str(row.status).lower() == "approved":
            return {
                "ok": True,
                "message": "This group is already an acknowledged affiliate under the parent domain.",
                "affiliation": _community_affiliation_payload(row),
            }
        row.status = "pending"
        row.request_note = note
        row.requested_by_user_id = int(current_user.id)
        row.decided_by_user_id = None
        row.decision_note = None
        row.decided_at = None
        row.updated_at = now

    db.commit()
    db.refresh(row)
    return {
        "ok": True,
        "message": "Affiliation request sent to the parent community domain.",
        "affiliation": _community_affiliation_payload(row),
    }


@router.post("/{parent_clan_id}/domain-affiliation-requests/{affiliation_id}/decision", response_model=dict[str, Any])
def decide_domain_affiliation(
    parent_clan_id: int,
    affiliation_id: int,
    payload: CommunityAffiliationDecisionIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(parent_clan_id),
        current_user=current_user,
    )
    parent, _membership, _current_user = _require_active_domain_admin(
        db,
        clan_ctx,
        action_label="domain affiliation decision",
    )

    row = db.get(CommunityDomainAffiliation, int(affiliation_id))
    if row is None or int(row.parent_clan_id) != int(parent.id):
        raise HTTPException(status_code=404, detail="Affiliation request not found")

    decision = _safe_str(payload.decision).lower().replace("-", "_")
    if decision in {"approve", "approved"}:
        status = "approved"
        affiliate = db.get(Clan, int(row.affiliate_clan_id))
        if affiliate is None or not _community_domain_is_active(affiliate):
            raise HTTPException(status_code=403, detail="Affiliate community domain is not active")
    elif decision in {"reject", "rejected", "decline", "declined"}:
        status = "rejected"
    elif decision in {"revoke", "revoked", "suspend", "suspended"}:
        status = "revoked"
    else:
        raise HTTPException(status_code=400, detail="Decision must be approve, reject, or revoke")

    now = datetime.now(timezone.utc)
    row.status = status
    row.decided_by_user_id = int(current_user.id)
    row.decision_note = _safe_str(payload.decision_note)[:500] or None
    row.decided_at = now
    row.updated_at = now
    db.commit()
    db.refresh(row)

    return {
        "ok": True,
        "message": f"Affiliation {status}.",
        "affiliation": _community_affiliation_payload(row),
    }


@router.get("/{clan_id}/external-registration-records", response_model=dict[str, Any])
def list_external_registration_evidence(
    clan_id: int,
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, _membership, _current_user = _require_clan_admin(clan_ctx)
    if not _is_activation_ready_user(db, int(current_user.id)):
        raise HTTPException(status_code=403, detail="Only activated community admins can list external registration evidence")
    safe_limit = max(1, min(int(limit or 20), 100))
    rows = (
        db.query(TrustEvent)
        .filter(TrustEvent.clan_id == int(clan.id))
        .filter(TrustEvent.event_type == TrustEventType.COMMUNITY_EXTERNAL_REGISTRATION_RECORDED)
        .order_by(TrustEvent.created_at.desc(), TrustEvent.id.desc())
        .limit(safe_limit)
        .all()
    )
    return {
        "ok": True,
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "items": [_external_registration_record_payload(row) for row in rows],
        "boundary": (
            "External registration records are supporting evidence only. "
            "They do not verify the community, prove current leadership, or prove member belonging."
        ),
    }


@router.post("/{clan_id}/external-registration-records", response_model=dict[str, Any])
def record_external_registration_evidence(
    clan_id: int,
    payload: CommunityExternalRegistrationRecordIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, _membership, _current_user = _require_active_domain_admin(
        db,
        clan_ctx,
        action_label="external registration evidence record",
    )

    registration_type = _safe_str(payload.registration_type, "CAC")[:40] or "CAC"
    registration_reference = _safe_str(payload.registration_reference)[:120] or None
    registered_name = _safe_str(payload.registered_name)[:180] or None
    issuing_body = _safe_str(payload.issuing_body)[:120] or None
    note = _safe_str(payload.note)[:500] or None

    if not any([registration_reference, registered_name, issuing_body, note]):
        raise HTTPException(
            status_code=400,
            detail=(
                "Record at least one external registration detail. "
                "This records supporting evidence only; it does not verify the community."
            ),
        )

    evidence_fingerprint = _external_registration_fingerprint(
        registration_type=registration_type,
        registration_reference=registration_reference,
        registered_name=registered_name,
        issuing_body=issuing_body,
    )
    has_structured_registration_detail = any(
        [registration_reference, registered_name, issuing_body]
    )
    dedupe_key = (
        f"external-registration:{int(clan.id)}:{evidence_fingerprint}"
        if evidence_fingerprint and has_structured_registration_detail
        else None
    )

    meta = {
        "reason": "community_external_registration_recorded",
        "registration_type": registration_type,
        "registration_reference_present": bool(registration_reference),
        "registered_name_present": bool(registered_name),
        "issuing_body": issuing_body,
        "note_present": bool(note),
        "evidence_fingerprint": evidence_fingerprint,
        "raw_reference_stored": False,
        "record_detail_storage": "fingerprint_and_presence_only",
        "record_purpose": "supporting_domain_claim_evidence",
        "status": "recorded",
        "verification_effect": "none",
        "public_exposure": "private_admin_record_only",
        "boundary": (
            "Recorded supporting evidence only. Not GSN verification, current leadership evidence, "
            "community consent, shop ownership, or member belonging."
        ),
    }

    event = log_trust_event(
        db,
        event_type=TrustEventType.COMMUNITY_EXTERNAL_REGISTRATION_RECORDED,
        clan_id=int(clan.id),
        actor_user_id=int(current_user.id),
        subject_user_id=int(current_user.id),
        meta=meta,
        dedupe_key=dedupe_key,
        commit=True,
        refresh=True,
    )

    return {
        "ok": True,
        "message": (
            "External registration evidence recorded. "
            "This is not GSN verification and is not public Community ID evidence."
        ),
        "community_id": int(clan.id),
        "community_code": _community_code(clan.id, clan=clan),
        "record": _external_registration_record_payload(event),
    }


@router.get("/{clan_id}/invite/settings", response_model=dict[str, Any])
def get_invite_settings(
    clan_id: int,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, _current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    clan = _ensure_invite_expiry(db, clan, days=None)

    return {
        "clan_id": int(clan.id),
        "community_code": _community_code(clan.id),
        "invite_code": clan.invite_code,
        "invite_created_at": clan.invite_created_at,
        "invite_expires_at": clan.invite_expires_at,
        "invite_max_uses": getattr(clan, "invite_max_uses", None),
        "invite_uses": int(getattr(clan, "invite_uses", 0) or 0),
        "is_expired": _is_invite_expired(clan),
    }


@router.patch("/{clan_id}/invite/settings", response_model=dict[str, Any])
def update_invite_settings(
    clan_id: int,
    payload: InviteSettingsUpdateIn,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, _current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    days_n = _normalize_invite_days(payload.days)
    max_uses_n = _normalize_invite_max_uses(payload.max_uses)

    now = datetime.now(timezone.utc)

    clan = _ensure_invite_expiry(db, clan, days=days_n)

    clan.invite_max_uses = max_uses_n
    clan.invite_created_at = now
    clan.invite_expires_at = now + timedelta(days=days_n)

    if payload.rotate:
        clan.invite_code = secrets.token_urlsafe(16)
        clan.invite_uses = 0

    db.commit()
    db.refresh(clan)

    return {
        "ok": True,
        "clan_id": int(clan.id),
        "community_code": _community_code(clan.id),
        "invite_code": clan.invite_code,
        "invite_created_at": clan.invite_created_at,
        "invite_expires_at": clan.invite_expires_at,
        "invite_max_uses": getattr(clan, "invite_max_uses", None),
        "invite_uses": int(getattr(clan, "invite_uses", 0) or 0),
    }


@router.get("/{clan_id}/members", response_model=dict[str, Any])
def list_members(
    clan_id: int,
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan, _membership, _current_user = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )

    member_query = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.created_at.asc(), ClanMembership.id.asc())
    )
    active_membership_total = int(member_query.order_by(None).count())
    if limit is not None:
        member_query = member_query.limit(int(limit))
    member_rows = member_query.all()
    reviewer_members = [
        membership
        for membership, _user in _active_reviewer_memberships(db, clan_id=int(clan_id))
    ]

    member_shop_summaries = _active_marketplace_shop_summaries_by_owner(
        db,
        clan_id=int(clan_id),
    )
    items = [
        _member_row(
            db,
            m,
            marketplace_shop=member_shop_summaries.get(int(m.user_id)),
        )
        for m in member_rows
    ]
    reviewer_items = [_member_row(db, m) for m in reviewer_members]
    capacity = _community_member_capacity_snapshot(db, clan_id=int(clan_id))
    return {
        "items": items,
        "total": active_membership_total,
        "returned": len(items),
        "active_membership_total": active_membership_total,
        "reviewer_items": reviewer_items,
        "reviewer_total": len(reviewer_items),
        "community_code": _community_code(clan_id),
        "member_capacity_included": capacity["included"],
        "member_capacity_extra": capacity["extra"],
        "member_capacity_total": capacity["total"],
        "member_capacity_used": capacity["used"],
        "member_capacity_remaining": capacity["remaining"],
    }


@router.post("/{clan_id}/members", status_code=201, response_model=dict[str, Any])
def add_member(
    clan_id: int,
    payload: AddMemberIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, _membership, _current_user = _require_clan_admin(clan_ctx)

    u = db.get(User, payload.user_id)
    if not u:
        raise HTTPException(status_code=404, detail="User not found")

    exists = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == clan_id,
            ClanMembership.user_id == payload.user_id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if exists:
        raise HTTPException(status_code=409, detail="User already in community")

    _assert_community_member_capacity_available(db, clan_id=int(clan_id))

    role = payload.role if payload.role in ("user", "admin") else "user"

    m = ClanMembership(
        clan_id=clan_id,
        user_id=payload.user_id,
        role=role,
        personal_pool_balance=Decimal("0"),
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return _member_row(db, m)


@router.delete("/{clan_id}/members/{user_id}", response_model=dict[str, Any])
def remove_member(
    clan_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, _membership, _current_user = _require_clan_admin(clan_ctx)

    m = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == clan_id,
            ClanMembership.user_id == user_id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not m:
        raise HTTPException(status_code=404, detail="Member not found")

    if (m.role or "").lower() == "admin" and _is_last_admin(db, clan_id=clan_id):
        raise HTTPException(status_code=400, detail="Cannot remove the last admin")

    m.left_at = datetime.now(timezone.utc)
    db.add(m)
    db.commit()
    return {"ok": True, "community_code": _community_code(clan_id)}


@router.post("/{clan_id}/members/{user_id}/toggle-role", response_model=dict[str, Any])
def toggle_member_role(
    clan_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, _membership, _current_user = _require_clan_admin(clan_ctx)

    m = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == clan_id,
            ClanMembership.user_id == user_id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not m:
        raise HTTPException(status_code=404, detail="Member not found")

    if (m.role or "").lower() == "admin" and _is_last_admin(db, clan_id=clan_id):
        raise HTTPException(status_code=400, detail="Cannot demote the last admin")

    m.role = "admin" if (m.role or "").lower() != "admin" else "user"
    db.commit()
    db.refresh(m)
    return _member_row(db, m)


@router.patch("/{clan_id}/members/{user_id}/pool", response_model=dict[str, Any])
def patch_member_pool_balance_compat(
    clan_id: int,
    user_id: int,
    payload: PatchMemberPoolIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    clan_ctx = _resolve_target_clan_membership(
        db,
        clan_id=int(clan_id),
        current_user=current_user,
    )
    clan, _membership, _current_user = _require_clan_admin(clan_ctx)

    if payload.pool_balance < 0:
        raise HTTPException(status_code=400, detail="pool_balance must be >= 0")

    m = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == clan_id,
            ClanMembership.user_id == user_id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not m:
        raise HTTPException(status_code=404, detail="Member not found")

    m.personal_pool_balance = payload.pool_balance
    db.commit()
    db.refresh(m)

    return {
        "pool_balance": float(m.personal_pool_balance or Decimal("0")),
        "community_code": _community_code(clan_id),
    }


@router.post("/{clan_id}/members/pool/set", response_model=dict[str, Any])
def set_member_pool_balance(
    clan_id: int,
    payload: SetMemberPoolIn,
    db: Session = Depends(get_db),
    clan_ctx: tuple = Depends(get_current_clan_membership),
):
    clan, _membership, _current_user = _require_clan_admin(clan_ctx)
    if int(clan.id) != int(clan_id):
        raise HTTPException(status_code=403, detail="Not allowed")

    if payload.balance < 0:
        raise HTTPException(status_code=400, detail="balance must be >= 0")

    m = (
        db.query(ClanMembership)
        .filter(
            ClanMembership.clan_id == clan_id,
            ClanMembership.user_id == payload.user_id,
            ClanMembership.left_at.is_(None),
        )
        .first()
    )
    if not m:
        raise HTTPException(status_code=404, detail="Member not found")

    m.personal_pool_balance = payload.balance
    db.commit()
    db.refresh(m)

    return {
        "user_id": payload.user_id,
        "clan_id": clan_id,
        "community_code": _community_code(clan_id),
        "personal_pool_balance": str(m.personal_pool_balance or Decimal("0")),
    }
