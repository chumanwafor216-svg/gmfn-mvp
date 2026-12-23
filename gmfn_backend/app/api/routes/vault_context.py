from __future__ import annotations

import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.parse import urlparse
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.rate_limit import rate_limiter
from app.db.database import get_db
from app.db.models import (
    MarketplaceRequest,
    MarketplaceRequestActivity,
    MarketplaceRequestResponse,
    MarketplaceShop,
    TrustEvent,
    User,
    VaultBlock,
    VaultEducationalResource,
)
from app.services.community_meeting_service import (
    cancel_meeting,
    create_meeting_reminder,
    list_community_meetings,
    reschedule_meeting,
)
from app.services.demand_box_access_service import public_description, stored_description
from app.services.notification_service import create_notification, dispatch_notification_channels
from app.services.storage_service import (
    StorageServiceError,
    create_presigned_download,
    delete_r2_object,
    r2_configured,
    upload_file_to_r2,
)
from app.services.vault_access_service import resolve_vault_access_view
from app.services.trust_events_services import log_trust_event
from app.services.marketplace_media_quality_service import (
    VAULT_MAX_NORMALIZED_VIDEO_BYTES,
    VAULT_MAX_SOURCE_VIDEO_BYTES,
    normalize_marketplace_video,
)
from app.services.private_conversation_service import ensure_private_conversation


router = APIRouter(prefix="/vault", tags=["vault-context"])

RESOURCE_KINDS = {"document", "spreadsheet", "template", "image", "audio", "video", "link"}
RESOURCE_ACCESS_MODES = {"free", "protected"}
MAX_RESOURCE_BYTES = 25 * 1024 * 1024
MAX_RESOURCE_TITLE = 180
VAULT_MEETING_BOOKING_EVENT = "vault.meeting.booking"
VAULT_JOIN_WINDOW_BEFORE = timedelta(minutes=15)
VAULT_JOIN_WINDOW_AFTER = timedelta(hours=2)


def _safe_text(value: Any, default: str = "") -> str:
    text = str(value or "").strip()
    return text if text else default


def _owner_name(user: Optional[User]) -> str:
    return _safe_text(getattr(user, "display_name", None) if user else None, "GSN creator")


def _https_url(value: str) -> str:
    parsed = urlparse(_safe_text(value))
    if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password:
        raise HTTPException(status_code=400, detail="Use an HTTPS meeting or resource link.")
    return value.strip()


def _active_vault_view(db: Session, token: str) -> Dict[str, Any]:
    view = resolve_vault_access_view(db, token=_safe_text(token), increment_view=False)
    if not bool(view.get("ok")) or _safe_text(view.get("status")) != "active":
        raise HTTPException(status_code=403, detail="This Vault access link is not active.")
    if not view.get("shop") or not view.get("block_id"):
        raise HTTPException(status_code=403, detail="This Vault access scope is incomplete.")
    return view


def _require_owner(view: Dict[str, Any], current_user: User) -> None:
    if int(view["shop"].get("owner_user_id") or 0) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Only the Vault shop owner can manage this item.")


def _owner_vault_view(
    db: Session,
    *,
    shop_id: int,
    block_id: int,
    current_user: User,
) -> Dict[str, Any]:
    shop = (
        db.query(MarketplaceShop)
        .filter(MarketplaceShop.id == int(shop_id))
        .filter(MarketplaceShop.is_active.is_(True))
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Vault shop not found.")
    if int(shop.owner_user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Only the Vault shop owner can manage this item.")
    block = None
    if block_id is not None:
        block = (
            db.query(VaultBlock)
            .filter(VaultBlock.id == int(block_id))
            .filter(VaultBlock.shop_id == int(shop.id))
            .filter(VaultBlock.state == "active")
            .first()
        )
        if not block:
            raise HTTPException(status_code=409, detail="Select an active Vault position first.")
    return {
        "block_id": int(block.id) if block is not None else None,
        "shop": {
            "id": int(shop.id),
            "owner_user_id": int(shop.owner_user_id),
            "clan_id": int(shop.clan_id) if shop.clan_id is not None else None,
        },
        "restrictions": {"allow_download": True},
    }


def _context_view(
    db: Session,
    *,
    token: str,
    current_user: User,
    shop_id: Optional[int] = None,
    block_id: Optional[int] = None,
) -> Dict[str, Any]:
    if _safe_text(token).lower() == "owner":
        if shop_id is None:
            raise HTTPException(status_code=400, detail="Owner Vault context requires a shop.")
        return _owner_vault_view(
            db,
            shop_id=int(shop_id),
            block_id=int(block_id),
            current_user=current_user,
        )
    return _active_vault_view(db, token)


class VaultCreatorConversationIn(BaseModel):
    action: str = Field(..., pattern="^(comment|ask_creator)$")
    message: str = Field(..., min_length=1, max_length=2000)
    client_request_id: str = Field(..., min_length=8, max_length=80)


class VaultMeetingIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=140)
    scheduled_at: Optional[datetime] = None
    purpose: Optional[str] = Field(default=None, max_length=700)
    attendee_user_ids: list[int] = Field(default_factory=list, max_length=100)
    provider: str = Field(default="external_link", pattern="^(external_link|zoom|microsoft_teams)$")
    provider_url: str = Field(..., min_length=12, max_length=2000)
    poster_url: Optional[str] = Field(default=None, max_length=2000)
    teaser_video_url: Optional[str] = Field(default=None, max_length=2000)
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("attendee_user_ids", mode="before")
    @classmethod
    def _reject_boolean_ids(cls, value: Any) -> Any:
        if value is None:
            return []
        if not isinstance(value, list) or any(isinstance(item, bool) for item in value):
            raise ValueError("attendee_user_ids must be a list of integer user ids.")
        return value


class VaultMeetingRescheduleIn(BaseModel):
    scheduled_at: datetime
    provider_url: Optional[str] = Field(default=None, min_length=12, max_length=2000)
    note: Optional[str] = Field(default=None, max_length=500)


class VaultMeetingBookingIn(BaseModel):
    reminder_opt_in: bool = True

class VaultResourceMetaIn(BaseModel):
    title: str = Field(..., min_length=2, max_length=MAX_RESOURCE_TITLE)
    description: Optional[str] = Field(default=None, max_length=1000)
    resource_kind: str = Field(..., pattern="^(document|spreadsheet|template|image|audio|video|link)$")
    access_mode: str = Field(default="protected", pattern="^(free|protected|paid)$")
    external_url: Optional[str] = Field(default=None, max_length=2000)
    allow_download: bool = False


def _comment_payload(db: Session, row: MarketplaceRequest) -> Dict[str, Any]:
    author = db.get(User, int(row.user_id))
    responses = (
        db.query(MarketplaceRequestResponse)
        .filter(MarketplaceRequestResponse.marketplace_request_id == int(row.id))
        .order_by(MarketplaceRequestResponse.created_at.asc(), MarketplaceRequestResponse.id.asc())
        .all()
    )
    return {
        "id": int(row.id),
        "message": public_description(row),
        "author_display_name": _owner_name(author),
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "responses": [
            {
                "id": int(response.id),
                "message": response.text,
                "author_display_name": _owner_name(db.get(User, int(response.author_user_id))),
                "created_at": response.created_at.isoformat() if response.created_at else None,
            }
            for response in responses
        ],
    }


def _resource_payload(
    resource: VaultEducationalResource,
    *,
    allow_download: bool = False,
) -> Dict[str, Any]:
    delivery_url = resource.external_url
    if resource.storage_ref:
        try:
            delivery_url = create_presigned_download(resource.storage_ref, expires=600)
        except StorageServiceError:
            delivery_url = None
    return {
        "id": int(resource.id),
        "title": str(resource.title),
        "description": resource.description,
        "resource_kind": str(resource.resource_kind),
        "access_mode": str(resource.access_mode),
        "status": str(resource.status),
        "original_filename": resource.original_filename,
        "mime_type": resource.mime_type,
        "byte_size": resource.byte_size,
        "allow_download": bool(resource.allow_download),
        "delivery_url": delivery_url,
        "download_url": delivery_url if allow_download and bool(resource.allow_download) else None,
        "created_at": resource.created_at.isoformat() if resource.created_at else None,
    }


def _meeting_time(value: Any) -> Optional[datetime]:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _meeting_join_available(scheduled_at: Any, meeting_status: Any) -> bool:
    if _safe_text(meeting_status).lower() in {"cancelled", "ended"}:
        return False
    scheduled = _meeting_time(scheduled_at)
    if scheduled is None:
        return False
    now = datetime.now(timezone.utc)
    return scheduled - VAULT_JOIN_WINDOW_BEFORE <= now <= scheduled + VAULT_JOIN_WINDOW_AFTER


def _vault_booking(db: Session, *, meeting_id: str, user_id: int) -> Optional[TrustEvent]:
    return (
        db.query(TrustEvent)
        .filter(TrustEvent.event_type == VAULT_MEETING_BOOKING_EVENT)
        .filter(TrustEvent.actor_user_id == int(user_id))
        .filter(TrustEvent.dedupe_key == f"vault-meeting-booking:{meeting_id}:{int(user_id)}")
        .first()
    )


def _vault_meeting_for_visitor(db: Session, view: Dict[str, Any], meeting_id: str) -> Dict[str, Any]:
    clan_id = int(view["shop"].get("clan_id") or 0)
    meetings = list_community_meetings(db, clan_id=clan_id, limit=50)
    meeting = next((item for item in meetings if str(item.get("meeting_id")) == str(meeting_id)), None)
    if not meeting:
        raise HTTPException(status_code=404, detail="Vault teaching session not found.")
    view_block_id = int(view.get("block_id") or 0)
    if int(meeting.get("vault_shop_id") or 0) != int(view["shop"].get("id") or 0) or (view_block_id and int(meeting.get("vault_block_id") or 0) != view_block_id):
        raise HTTPException(status_code=404, detail="Vault teaching session not found.")
    return meeting


@router.post("/{token}/creator-conversations")
def create_vault_creator_conversation(
    token: str,
    payload: VaultCreatorConversationIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    view = _active_vault_view(db, token)
    owner_user_id = int(view["shop"].get("owner_user_id") or 0)
    if owner_user_id <= 0 or owner_user_id == int(current_user.id):
        raise HTTPException(status_code=400, detail="The Vault owner cannot open a creator conversation with themselves.")

    existing = (
        db.query(MarketplaceRequest)
        .filter(
            MarketplaceRequest.user_id == int(current_user.id),
            MarketplaceRequest.client_request_id == payload.client_request_id.strip(),
        )
        .first()
    )
    if existing:
        if existing.conversation_kind == "vault_discussion":
            return {"ok": True, "comment_id": int(existing.id), "reused": True, "shared": True}
        return {"ok": True, "chat_id": int(existing.id), "response_id": None, "reused": True}

    rate = rate_limiter.check(
        key=f"vault-context-message:{int(current_user.id)}:{owner_user_id}",
        max_requests=10,
        window_seconds=600,
    )
    if not rate.ok:
        raise HTTPException(status_code=429, detail="Too many Vault messages. Please wait before sending another.")

    if payload.action == "comment":
        row = MarketplaceRequest(
            clan_id=view["shop"].get("clan_id"),
            user_id=int(current_user.id),
            client_request_id=payload.client_request_id.strip(),
            conversation_kind="vault_discussion",
            direct_recipient_user_id=owner_user_id,
            vault_block_id=int(view["block_id"]) if view.get("block_id") else None,
            direct_status="accepted",
            show_sender_photo=False,
            title=f"Vault learning comment: {_safe_text(view['shop'].get('name'), 'GSN Vault')}"[:180],
            description=stored_description(payload.message.strip(), "protected_target"),
            category="vault_shared_comment",
            urgency="low",
            visibility_scope="vault_shared",
            status="open",
        )
        db.add(row)
        db.flush()
        db.add(
            MarketplaceRequestActivity(
                marketplace_request_id=int(row.id),
                actor_user_id=int(current_user.id),
                event_type="vault_shared_comment_created",
                detail=f"vault_context:v2:comment:block:{int(view['block_id'])}",
            )
        )
        notification = create_notification(
            db,
            user_id=owner_user_id,
            kind="vault_shared_comment",
            title="New Vault learning comment",
            message=f"{_owner_name(current_user)} added a comment to your protected lesson.",
            action_url=f"/app/demand-box?request_id={int(row.id)}",
            action_label="Open learning comment",
            commit=False,
        )
        db.commit()
        db.refresh(row)
        if notification.id is not None:
            dispatch_notification_channels(db, notification)
        return {"ok": True, "comment_id": int(row.id), "reused": False, "shared": True}

    product_id = int(view.get("product_id") or 0)
    action_label = "Ask Creator"
    title = f"Vault {action_label}: {_safe_text(view['shop'].get('name'), 'GSN Vault') }"[:180]
    row = MarketplaceRequest(
        clan_id=view["shop"].get("clan_id"),
        user_id=int(current_user.id),
        client_request_id=payload.client_request_id.strip(),
        conversation_kind="general_chat",
        direct_recipient_user_id=owner_user_id,
        direct_status="accepted",
        show_sender_photo=False,
        title=title,
        description=(
            f"Protected Vault {payload.action} for product {product_id or 'the shared lesson'}; "
            "the access token is intentionally not stored in the conversation."
        ),
        category="vault_creator",
        urgency="low",
        visibility_scope="protected_target",
        status="open",
    )
    db.add(row)
    db.flush()
    conversation = ensure_private_conversation(db, request=row)
    response = MarketplaceRequestResponse(
        marketplace_request_id=int(row.id),
        author_user_id=int(current_user.id),
        recipient_user_id=owner_user_id,
        client_response_id=(payload.client_request_id.strip() + "-message")[:80],
        text=payload.message.strip(),
        show_sender_photo=False,
        delivered_at=datetime.now().astimezone(),
        private_conversation_id=(int(conversation.id) if conversation else None),
    )
    db.add(response)
    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=int(row.id),
            actor_user_id=int(current_user.id),
            event_type="vault_context_message_created",
            detail=f"vault_context:v1:{payload.action}:shop:{int(view['shop']['id'])}:product:{product_id or 0}",
        )
    )
    notification = create_notification(
        db,
        user_id=owner_user_id,
        kind="direct_chat_message",
        title=f"New Vault {action_label.lower()}",
        message=f"{_owner_name(current_user)} sent a protected Vault message.",
        action_url=f"/app/chat?chat_id={int(row.id)}",
        action_label="Open Vault message",
        commit=False,
    )
    db.commit()
    db.refresh(row)
    db.refresh(response)
    if notification.id is not None:
        dispatch_notification_channels(db, notification)
    return {"ok": True, "chat_id": int(row.id), "response_id": int(response.id), "reused": False}


@router.get("/{token}/comments")
def list_vault_comments(
    token: str,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    view = _active_vault_view(db, token)
    rows = (
        db.query(MarketplaceRequest)
        .filter(MarketplaceRequest.vault_block_id == int(view["block_id"]))
        .filter(MarketplaceRequest.conversation_kind == "vault_discussion")
        .filter(MarketplaceRequest.status == "open")
        .order_by(MarketplaceRequest.created_at.asc(), MarketplaceRequest.id.asc())
        .all()
    )
    return {
        "ok": True,
        "comments": [_comment_payload(db, row) for row in rows],
        "visibility": "active_vault_access_only",
        "private_ask_creator_is_excluded": True,
    }


@router.post("/{token}/meetings")
def create_vault_meeting(
    token: str,
    payload: VaultMeetingIn,
    shop_id: Optional[int] = None,
    block_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    view = _context_view(db, token=token, current_user=current_user, shop_id=shop_id, block_id=block_id)
    _require_owner(view, current_user)
    clan_id = int(view["shop"].get("clan_id") or 0)
    if clan_id <= 0:
        raise HTTPException(status_code=409, detail="This Vault shop is not connected to a community meeting context.")
    try:
        result = create_meeting_reminder(
            db,
            clan_id=clan_id,
            actor_user_id=int(current_user.id),
            title=payload.title,
            scheduled_at=payload.scheduled_at,
            purpose=payload.purpose,
            attendee_user_ids=payload.attendee_user_ids,
            note=payload.note,
            meeting_provider=payload.provider,
            external_meeting_url=_https_url(payload.provider_url),
            poster_url=_https_url(payload.poster_url) if payload.poster_url else None,
            teaser_video_url=_https_url(payload.teaser_video_url) if payload.teaser_video_url else None,
            source_context="vault_creator",
            vault_shop_id=int(view["shop"]["id"]),
            vault_block_id=int(view["block_id"]) if view.get("block_id") else None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409 if "credit" in str(exc).lower() else 400, detail=str(exc)) from exc
    return {"ok": True, "native_streaming": False, "meeting": result.get("meeting"), "result": result}


def _vault_meeting_for_owner(db: Session, view: Dict[str, Any], current_user: User, meeting_id: str) -> Dict[str, Any]:
    clan_id = int(view["shop"].get("clan_id") or 0)
    meetings = list_community_meetings(db, clan_id=clan_id, limit=50, viewer_user_id=int(current_user.id))
    meeting = next((item for item in meetings if str(item.get("meeting_id")) == str(meeting_id)), None)
    if not meeting:
        raise HTTPException(status_code=404, detail="Vault teaching session not found.")
    view_block_id = int(view.get("block_id") or 0)
    if int(meeting.get("vault_shop_id") or 0) != int(view["shop"].get("id") or 0) or (view_block_id and int(meeting.get("vault_block_id") or 0) != view_block_id):
        raise HTTPException(status_code=404, detail="Vault teaching session not found.")
    return meeting


@router.get("/{token}/meetings")
def list_vault_meetings(
    token: str,
    shop_id: Optional[int] = None,
    block_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    view = _context_view(db, token=token, current_user=current_user, shop_id=shop_id, block_id=block_id)
    owner_view = _safe_text(token).lower() == "owner"
    if owner_view:
        _require_owner(view, current_user)
    clan_id = int(view["shop"].get("clan_id") or 0)
    meetings = [
        item
        for item in list_community_meetings(db, clan_id=clan_id, limit=50, viewer_user_id=int(current_user.id))
        if int(item.get("vault_shop_id") or 0) == int(view["shop"].get("id") or 0)
        and (not int(view.get("block_id") or 0) or int(item.get("vault_block_id") or 0) == int(view["block_id"]))
    ]
    if not owner_view:
        visitor_meetings = []
        for item in meetings:
            meeting_id = _safe_text(item.get("meeting_id"))
            booking = _vault_booking(db, meeting_id=meeting_id, user_id=int(current_user.id)) if meeting_id else None
            booked = booking is not None
            join_available = booked and _meeting_join_available(item.get("scheduled_at"), item.get("meeting_status") or item.get("status"))
            visitor_meetings.append(
                {
                    key: item.get(key)
                    for key in (
                        "meeting_id",
                        "title",
                        "purpose",
                        "scheduled_at",
                        "meeting_provider",
                        "meeting_status",
                        "status",
                        "poster_url",
                        "teaser_video_url",
                        "source_context",
                    )
                }
                | {
                    "booking_status": "confirmed" if booked else "available",
                    "booking_id": int(booking.id) if booking else None,
                    "reminder_opt_in": bool((booking.meta or {}).get("reminder_opt_in")) if booking else None,
                    "join_available": join_available,
                    "external_meeting_url": item.get("external_meeting_url") if join_available else None,
                }
            )
        meetings = visitor_meetings
    return {"ok": True, "native_streaming": False, "meetings": meetings}


@router.post("/{token}/meetings/{meeting_id}/book")
def book_vault_meeting(
    token: str,
    meeting_id: str,
    payload: VaultMeetingBookingIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    view = _active_vault_view(db, token)
    meeting = _vault_meeting_for_visitor(db, view, meeting_id)
    meeting_status = _safe_text(meeting.get("meeting_status") or meeting.get("status") or "scheduled").lower()
    if meeting_status in {"cancelled", "ended"}:
        raise HTTPException(status_code=409, detail="This teaching session is no longer accepting bookings.")
    scheduled = _meeting_time(meeting.get("scheduled_at"))
    if scheduled is not None and scheduled <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="This teaching session has already started or passed.")

    existing = _vault_booking(db, meeting_id=meeting_id, user_id=int(current_user.id))
    if existing:
        return {
            "ok": True,
            "booking_id": int(existing.id),
            "meeting_id": meeting_id,
            "booking_status": "confirmed",
            "scheduled_at": meeting.get("scheduled_at"),
            "join_available": _meeting_join_available(meeting.get("scheduled_at"), meeting_status),
            "message": "You are already booked for this teaching session.",
            "reused": True,
        }

    owner_user_id = int(view["shop"].get("owner_user_id") or 0)
    if owner_user_id <= 0 or owner_user_id == int(current_user.id):
        raise HTTPException(status_code=400, detail="The Vault owner cannot book their own teaching session.")
    booking = log_trust_event(
        db,
        event_type=VAULT_MEETING_BOOKING_EVENT,
        clan_id=int(view["shop"].get("clan_id") or 0) or None,
        actor_user_id=int(current_user.id),
        subject_user_id=owner_user_id,
        meta={
            "engine_version": "vault_meeting_booking_adapter_v1",
            "source": "vault_context",
            "reason": "vault_teaching_booking",
            "meeting_id": meeting_id,
            "title": _safe_text(meeting.get("title"), "Vault teaching session"),
            "scheduled_at": meeting.get("scheduled_at"),
            "booking_status": "confirmed",
            "reminder_opt_in": bool(payload.reminder_opt_in),
            "vault_shop_id": int(view["shop"].get("id") or 0),
            "vault_block_id": int(view["block_id"]),
            "meeting_provider": _safe_text(meeting.get("meeting_provider")),
            "source_context": "vault_creator",
        },
        dedupe_key=f"vault-meeting-booking:{meeting_id}:{int(current_user.id)}",
        commit=False,
        refresh=False,
    )
    visitor_notification = create_notification(
        db,
        user_id=int(current_user.id),
        kind="vault_meeting_booking",
        title="Your Vault teaching place is booked",
        message=f"{_safe_text(meeting.get('title'), 'The teaching session')} is scheduled for {meeting.get('scheduled_at') or 'a time to be confirmed'}.",
        action_url="/app/dashboard",
        action_label="Open notifications",
        commit=False,
        refresh=False,
    )
    owner_notification = create_notification(
        db,
        user_id=owner_user_id,
        kind="vault_meeting_booking",
        title="A learner booked your Vault session",
        message=f"A learner booked { _safe_text(meeting.get('title'), 'your teaching session') }.",
        action_url="/app/vault-control",
        action_label="Open Vault control",
        commit=False,
        refresh=False,
    )
    db.commit()
    for notification in (visitor_notification, owner_notification):
        if notification.id is not None:
            dispatch_notification_channels(db, notification)
    return {
        "ok": True,
        "booking_id": int(booking.id),
        "meeting_id": meeting_id,
        "booking_status": "confirmed",
        "scheduled_at": meeting.get("scheduled_at"),
        "join_available": False,
        "message": "You are booked. The join link will appear during the permitted joining window.",
        "reused": False,
    }


@router.post("/{token}/meetings/{meeting_id}/cancel")
def cancel_vault_meeting(
    token: str,
    meeting_id: str,
    shop_id: Optional[int] = None,
    block_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    view = _context_view(db, token=token, current_user=current_user, shop_id=shop_id, block_id=block_id)
    _require_owner(view, current_user)
    _vault_meeting_for_owner(db, view, current_user, meeting_id)
    try:
        result = cancel_meeting(db, clan_id=int(view["shop"].get("clan_id") or 0), meeting_id=meeting_id, actor_user_id=int(current_user.id))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {"ok": True, "meeting": result.get("meeting"), "message": result.get("message")}


@router.post("/{token}/meetings/{meeting_id}/reschedule")
def reschedule_vault_meeting(
    token: str,
    meeting_id: str,
    payload: VaultMeetingRescheduleIn,
    shop_id: Optional[int] = None,
    block_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    view = _context_view(db, token=token, current_user=current_user, shop_id=shop_id, block_id=block_id)
    _require_owner(view, current_user)
    _vault_meeting_for_owner(db, view, current_user, meeting_id)
    try:
        result = reschedule_meeting(
            db,
            clan_id=int(view["shop"].get("clan_id") or 0),
            meeting_id=meeting_id,
            actor_user_id=int(current_user.id),
            scheduled_at=payload.scheduled_at,
            provider_url=payload.provider_url,
            note=payload.note,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {"ok": True, "meeting": result.get("meeting"), "message": result.get("message")}


@router.get("/{token}/resources")
def list_vault_resources(
    token: str,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    view = _active_vault_view(db, token)
    rows = (
        db.query(VaultEducationalResource)
        .filter(VaultEducationalResource.block_id == int(view["block_id"]))
        .filter(VaultEducationalResource.shop_id == int(view["shop"]["id"]))
        .filter(VaultEducationalResource.status == "published")
        .order_by(VaultEducationalResource.created_at.asc(), VaultEducationalResource.id.asc())
        .all()
    )
    return {
        "ok": True,
        "resources": [
            _resource_payload(row, allow_download=bool(view.get("restrictions", {}).get("allow_download")))
            for row in rows
        ],
        "paid_sales_enabled": False,
        "commercial_boundary": "Protected educational sales reuse Protected Sales but remain disabled until separately approved.",
    }


@router.post("/{token}/resources")
async def publish_vault_resource(
    token: str,
    payload_json: str = Form(...),
    file: UploadFile | None = File(default=None),
    shop_id: Optional[int] = Form(default=None),
    block_id: Optional[int] = Form(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    view = _context_view(db, token=token, current_user=current_user, shop_id=shop_id, block_id=block_id)
    _require_owner(view, current_user)
    try:
        payload = VaultResourceMetaIn.model_validate_json(payload_json)
    except Exception as exc:
        raise HTTPException(status_code=422, detail="The resource metadata is invalid.") from exc
    if payload.access_mode == "paid":
        raise HTTPException(status_code=409, detail="Paid educational resource sales are not activated in this release.")
    if payload.resource_kind == "link":
        if file is not None or not payload.external_url:
            raise HTTPException(status_code=400, detail="A link resource requires an HTTPS URL and no uploaded file.")
        if payload.access_mode == "protected":
            raise HTTPException(
                status_code=400,
                detail="External links cannot be presented as protected resources; upload the material to protected R2 instead.",
            )
        external_url = _https_url(payload.external_url)
        storage_ref = None
        filename = None
        mime_type = None
        byte_size = None
    else:
        if file is None:
            raise HTTPException(status_code=400, detail="Upload a file for this resource type.")
        if not r2_configured():
            raise HTTPException(status_code=503, detail="Protected R2 storage is not configured; the resource was not published.")
        content_type = str(file.content_type or "application/octet-stream").split(";", 1)[0].lower()
        suffix = Path(file.filename or "").suffix.lower()
        allowed_prefixes = {
            "document": {"application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"},
            "spreadsheet": {"text/csv", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
            "template": {"application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"},
            "image": {"image/jpeg", "image/png", "image/webp"},
            "audio": {"audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/webm", "audio/x-m4a"},
            "video": {"video/mp4", "video/webm", "video/quicktime"},
        }
        if content_type not in allowed_prefixes.get(payload.resource_kind, set()):
            raise HTTPException(status_code=400, detail="The uploaded file type does not match the selected resource type.")
        input_path: Path | None = None
        output_path: Path | None = None
        stored_object_key: str | None = None
        try:
            maximum_bytes = (
                VAULT_MAX_SOURCE_VIDEO_BYTES
                if payload.resource_kind == "video"
                else MAX_RESOURCE_BYTES
            )
            with tempfile.NamedTemporaryFile(prefix="gsn-vault-resource-", suffix=suffix, delete=False) as handle:
                total_bytes = 0
                while True:
                    chunk = await file.read(min(1024 * 1024, maximum_bytes + 1 - total_bytes))
                    if not chunk:
                        break
                    total_bytes += len(chunk)
                    if total_bytes > maximum_bytes:
                        raise HTTPException(
                            status_code=400,
                            detail=f"This supplementary resource exceeds the {maximum_bytes // (1024 * 1024)} MiB source limit.",
                        )
                    handle.write(chunk)
                if total_bytes <= 0:
                    raise HTTPException(status_code=400, detail="The supplementary resource is empty.")
                input_path = Path(handle.name)
            upload_path = input_path
            upload_type = content_type
            if payload.resource_kind == "video":
                output_path = input_path.with_suffix(".normalized.mp4")
                normalized = normalize_marketplace_video(
                    input_path,
                    output_path,
                    delivery_profile="vault",
                )
                if normalized.size_bytes > VAULT_MAX_NORMALIZED_VIDEO_BYTES:
                    raise HTTPException(status_code=400, detail="The processed educational video exceeds the Vault output limit.")
                upload_path = output_path
                upload_type = "video/mp4"
            object_key = f"vault/private/resources/{int(view['block_id'])}/{uuid4().hex}{upload_path.suffix.lower() or '.bin'}"
            stored = upload_file_to_r2(
                source_path=upload_path,
                object_key=object_key,
                content_type=upload_type,
                db=db,
                reference_type="vault_resource_upload",
                reference_id=f"vault-resource:{int(current_user.id)}:{object_key}",
                clan_id=int(view["shop"].get("clan_id") or 0) or None,
                user_id=int(current_user.id),
                meta={"resource_kind": payload.resource_kind, "block_id": int(view["block_id"])},
            )
            stored_object_key = str(stored["object_key"])
            external_url = None
            storage_ref = stored["storage_ref"]
            filename = Path(file.filename).name if file.filename else None
            mime_type = upload_type
            byte_size = int(stored["size_bytes"])
        except StorageServiceError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        finally:
            if input_path is not None:
                input_path.unlink(missing_ok=True)
            if output_path is not None:
                output_path.unlink(missing_ok=True)
    resource = VaultEducationalResource(
        block_id=int(view["block_id"]),
        shop_id=int(view["shop"]["id"]),
        owner_user_id=int(current_user.id),
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        resource_kind=payload.resource_kind,
        access_mode="protected" if payload.access_mode == "protected" else "free",
        status="published",
        external_url=external_url,
        storage_ref=storage_ref,
        original_filename=filename,
        mime_type=mime_type,
        byte_size=byte_size,
        allow_download=bool(payload.allow_download),
    )
    db.add(resource)
    try:
        db.commit()
    except Exception:
        db.rollback()
        if stored_object_key:
            try:
                delete_r2_object(object_key=stored_object_key)
            except Exception:
                pass
        raise
    db.refresh(resource)
    return {"ok": True, "resource": _resource_payload(resource, allow_download=True), "paid_sales_enabled": False}


@router.delete("/{token}/resources/{resource_id}")
def withdraw_vault_resource(
    token: str,
    resource_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    view = _active_vault_view(db, token)
    _require_owner(view, current_user)
    resource = (
        db.query(VaultEducationalResource)
        .filter(VaultEducationalResource.id == int(resource_id))
        .filter(VaultEducationalResource.block_id == int(view["block_id"]))
        .filter(VaultEducationalResource.shop_id == int(view["shop"]["id"]))
        .first()
    )
    if not resource:
        raise HTTPException(status_code=404, detail="Vault resource not found.")
    resource.status = "withdrawn"
    db.add(resource)
    db.commit()
    return {"ok": True, "resource_id": int(resource.id), "status": resource.status}
