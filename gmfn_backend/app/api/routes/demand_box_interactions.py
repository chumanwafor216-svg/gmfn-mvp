from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Path as ApiPath, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, ValidationError
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.routes.marketplace_requests import (
    _public_description,
    _public_requester_display_name,
    _request_action_url,
    _request_visibility_scope,
    _to_out,
    create_marketplace_request,
)
from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.notification_models import Notification
from app.db.models import (
    ClanMembership,
    DemandAudioAttachment,
    DemandMediaAttachment,
    MarketplaceConversationActivity,
    MarketplaceRequest,
    MarketplaceRequestActivity,
    MarketplaceRequestResponse,
    MarketplaceRequestResponseReaction,
    MarketplaceShop,
    User,
)
from app.schemas.marketplace_requests import (
    MarketplaceRequestActivityOut,
    DemandAudioDeleteCreate,
    DemandAudioDeleteOut,
    MarketplaceRequestAttachmentOut,
    MarketplaceRequestCreate,
    MarketplaceRequestHistoryOut,
    MarketplaceRequestOut,
    MarketplaceRequestRepostCreate,
    MarketplaceRequestResponseCreate,
    MarketplaceRequestResponseReactionOut,
    MarketplaceRequestResponseReactionUpdate,
    MarketplaceRequestResponseOut,
    MarketplaceRequestResponseReadCreate,
    MarketplaceRequestResponseReadOut,
    MarketplaceRequestResponsePlaybackOut,
    DemandResponseUnreadRequestOut,
    DemandResponseUnreadSummaryOut,
)
from app.services.demand_audio_service import (
    PRIVATE_DEMAND_AUDIO_DIRECTORY,
    clone_demand_audio,
    delete_demand_audio,
    demand_audio_path,
    store_demand_audio,
)
from app.services.demand_media_service import (
    delete_demand_media,
    demand_media_path,
    store_demand_media,
    validate_demand_media_link,
)
from app.services.demand_box_access_service import request_visible_to_user
from app.services.demand_supply_intelligence_service import resolve_demand_supply_trade_handoff
from app.services.marketplace_media_cleanup_service import (
    queue_marketplace_media_deletions,
)
from app.services.notification_service import (
    create_notification,
    dispatch_notification_channels,
    ensure_notification,
)
from app.services.private_conversation_service import ensure_private_conversation


router = APIRouter(prefix="/demand-box", tags=["demand-box-interactions"])


def _active_member(db: Session, *, user_id: int, clan_id: int | None) -> bool:
    if not clan_id:
        return False
    return (
        db.query(ClanMembership.id)
        .filter(
            ClanMembership.user_id == int(user_id),
            ClanMembership.clan_id == int(clan_id),
            ClanMembership.left_at.is_(None),
        )
        .first()
        is not None
    )


def _require_request_access(
    db: Session,
    *,
    request_id: int,
    current_user: User,
) -> MarketplaceRequest:
    row = db.get(MarketplaceRequest, int(request_id))
    if not row:
        raise HTTPException(status_code=404, detail="Request not found")
    if str(getattr(row, "conversation_kind", "demand") or "demand") == "general_chat":
        if int(row.user_id) != int(current_user.id) and int(getattr(row, "direct_recipient_user_id", 0) or 0) != int(current_user.id):
            raise HTTPException(status_code=404, detail="Request not found")
        direct_status = str(getattr(row, "direct_status", "") or "")
        if direct_status not in {"pending", "accepted"}:
            raise HTTPException(status_code=409, detail="This chat is not open for messages.")
        return row
    if int(row.user_id) == int(current_user.id):
        return row
    if int(getattr(row, "direct_recipient_user_id", 0) or 0) == int(current_user.id):
        return row
    if not _active_member(
        db,
        user_id=int(current_user.id),
        clan_id=getattr(row, "clan_id", None),
    ):
        raise HTTPException(status_code=404, detail="Request not found")
    if not request_visible_to_user(
        db,
        row,
        current_user_id=int(current_user.id),
    ):
        raise HTTPException(status_code=404, detail="Request not found")
    return row


def _request_audio(
    db: Session,
    *,
    request_id: int,
    include_deleted: bool = True,
) -> DemandAudioAttachment | None:
    query = db.query(DemandAudioAttachment).filter(
        DemandAudioAttachment.marketplace_request_id == int(request_id)
    )
    if not include_deleted:
        query = query.filter(DemandAudioAttachment.deleted_at.is_(None))
    return query.first()


def _response_audio(
    db: Session,
    *,
    response_id: int,
    include_deleted: bool = True,
) -> DemandAudioAttachment | None:
    query = db.query(DemandAudioAttachment).filter(
        DemandAudioAttachment.response_id == int(response_id)
    )
    if not include_deleted:
        query = query.filter(DemandAudioAttachment.deleted_at.is_(None))
    return query.first()



def _media_out(attachment: DemandMediaAttachment) -> MarketplaceRequestAttachmentOut:
    return MarketplaceRequestAttachmentOut(
        id=int(attachment.id),
        kind=str(attachment.kind),
        url=(
            f"/demand-box/media/{int(attachment.id)}"
            if attachment.storage_key
            else str(attachment.external_url)
        ),
        original_filename=attachment.original_filename,
        mime_type=attachment.mime_type,
        byte_size=attachment.byte_size,
        duration_seconds=(
            float(attachment.duration_seconds)
            if attachment.duration_seconds is not None
            else None
        ),
        created_by_user_id=int(attachment.created_by_user_id),
        created_at=attachment.created_at,
    )


def _response_media(
    db: Session,
    *,
    response_id: int,
    include_deleted: bool = False,
) -> list[DemandMediaAttachment]:
    query = db.query(DemandMediaAttachment).filter(
        DemandMediaAttachment.response_id == int(response_id)
    )
    if not include_deleted:
        query = query.filter(DemandMediaAttachment.deleted_at.is_(None))
    return query.order_by(
        DemandMediaAttachment.created_at.asc(),
        DemandMediaAttachment.id.asc(),
    ).all()


def _validate_media_request(
    *,
    kind: str,
    link: str | None,
    file: UploadFile | None,
) -> tuple[str, str | None]:
    normalized_kind = str(kind or "").strip().lower()
    normalized_link = str(link or "").strip() or None
    if normalized_kind == "link":
        if file is not None or not normalized_link:
            raise HTTPException(status_code=400, detail="Add one web link.")
        return normalized_kind, validate_demand_media_link(normalized_link)
    if normalized_kind not in {"image", "video", "document"} or file is None or normalized_link:
        raise HTTPException(status_code=400, detail="Add one photo, short video, document, or link.")
    return normalized_kind, None


async def _add_media(
    db: Session,
    *,
    request: MarketplaceRequest,
    response: MarketplaceRequestResponse | None,
    kind: str,
    link: str | None,
    file: UploadFile | None,
    current_user: User,
) -> MarketplaceRequestAttachmentOut:
    parent_filter = (
        DemandMediaAttachment.response_id == int(response.id)
        if response is not None
        else DemandMediaAttachment.marketplace_request_id == int(request.id)
    )
    existing_count = (
        db.query(DemandMediaAttachment.id)
        .filter(parent_filter, DemandMediaAttachment.deleted_at.is_(None))
        .count()
    )
    if existing_count >= 4:
        raise HTTPException(status_code=400, detail="You can add up to four attachments.")
    normalized_kind, normalized_link = _validate_media_request(
        kind=kind,
        link=link,
        file=file,
    )
    stored = (
        await store_demand_media(file, kind=normalized_kind)
        if file is not None
        else None
    )
    try:
        attachment = DemandMediaAttachment(
            marketplace_request_id=(None if response is not None else int(request.id)),
            response_id=(int(response.id) if response is not None else None),
            kind=normalized_kind,
            storage_key=stored.storage_key if stored else None,
            external_url=normalized_link,
            original_filename=stored.original_filename if stored else None,
            mime_type=stored.mime_type if stored else None,
            byte_size=stored.byte_size if stored else None,
            duration_seconds=stored.duration_seconds if stored else None,
            created_by_user_id=int(current_user.id),
        )
        db.add(attachment)
        db.add(
            MarketplaceRequestActivity(
                marketplace_request_id=int(request.id),
                actor_user_id=int(current_user.id),
                event_type="media_added",
                detail="Private media attachment added.",
            )
        )
        db.flush()
        output = _media_out(attachment)
        db.commit()
        return output
    except Exception:
        db.rollback()
        if stored:
            delete_demand_media(stored.storage_key)
        raise

def _utc_response_timestamp(value):
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def _response_out(
    db: Session,
    row: MarketplaceRequestResponse,
    *,
    current_user_id: int,
) -> MarketplaceRequestResponseOut:
    author = db.get(User, int(row.author_user_id))
    recipient = db.get(User, int(row.recipient_user_id))
    audio = _response_audio(db, response_id=int(row.id))
    active_audio = audio if audio and audio.deleted_at is None else None
    reactions_by_emoji: dict[str, dict[str, int | bool]] = {}
    for reaction in (
        db.query(MarketplaceRequestResponseReaction)
        .filter(MarketplaceRequestResponseReaction.response_id == int(row.id))
        .order_by(MarketplaceRequestResponseReaction.id.asc())
        .all()
    ):
        emoji = str(reaction.emoji)
        summary = reactions_by_emoji.setdefault(
            emoji,
            {"emoji": emoji, "count": 0, "reacted_by_me": False},
        )
        summary["count"] = int(summary["count"]) + 1
        if int(reaction.user_id) == int(current_user_id):
            summary["reacted_by_me"] = True
    return MarketplaceRequestResponseOut(
        id=int(row.id),
        marketplace_request_id=int(row.marketplace_request_id),
        author_user_id=int(row.author_user_id),
        recipient_user_id=int(row.recipient_user_id),
        author_display_name=_public_requester_display_name(author),
        author_gmfn_id=getattr(author, "gmfn_id", None),
        author_profile_image_url=(
            getattr(author, "profile_image_url", None)
            if bool(getattr(row, "show_sender_photo", False))
            else None
        ),
        recipient_display_name=_public_requester_display_name(recipient),
        recipient_gmfn_id=getattr(recipient, "gmfn_id", None),
        text=str(row.text or "").strip() or None,
        audio_attachment_id=int(active_audio.id) if active_audio else None,
        audio_duration_seconds=(
            float(active_audio.duration_seconds) if active_audio else None
        ),
        audio_deleted_at=audio.deleted_at if audio else None,
        media_attachments=[_media_out(item) for item in _response_media(db, response_id=int(row.id))],
        reactions=[
            MarketplaceRequestResponseReactionOut.model_validate(item)
            for item in reactions_by_emoji.values()
        ],
        created_at=row.created_at,
        delivered_at=_utc_response_timestamp(row.delivered_at),
        read_at=_utc_response_timestamp(row.read_at),
        recipient_voice_played_at=(
            _utc_response_timestamp(row.voice_played_at)
            if int(row.author_user_id) == int(current_user_id)
            else None
        ),
        is_unread=(
            int(row.recipient_user_id) == int(current_user_id)
            and row.read_at is None
        ),
        is_mine=int(row.author_user_id) == int(current_user_id),
    )


def _parse_request_payload(payload_json: str) -> MarketplaceRequestCreate:
    try:
        return MarketplaceRequestCreate.model_validate_json(payload_json)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.errors()) from exc


def _parse_response_payload(payload_json: str) -> MarketplaceRequestResponseCreate:
    try:
        return MarketplaceRequestResponseCreate.model_validate_json(payload_json)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.errors()) from exc


@router.post("/requests/voice", response_model=MarketplaceRequestOut)
async def create_voice_request(
    payload_json: str = Form(...),
    audio: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    payload = _parse_request_payload(payload_json)
    existing = None
    if payload.client_request_id:
        existing = (
            db.query(MarketplaceRequest)
            .filter(
                MarketplaceRequest.user_id == int(current_user.id),
                MarketplaceRequest.client_request_id == payload.client_request_id,
            )
            .first()
        )
        if existing and _request_audio(db, request_id=int(existing.id)):
            return _to_out(
                db,
                existing,
                current_user,
                current_user_id=int(current_user.id),
            )

    stored = await store_demand_audio(audio)
    try:
        created = create_marketplace_request(
            payload=payload,
            db=db,
            current_user=current_user,
        )
        row = db.get(MarketplaceRequest, int(created.id))
        if not row:
            raise HTTPException(status_code=500, detail="Voice request was not saved.")
        current_audio = _request_audio(db, request_id=int(row.id))
        if current_audio:
            delete_demand_audio(stored.storage_key)
            return _to_out(
                db,
                row,
                current_user,
                current_user_id=int(current_user.id),
            )
        db.add(
            DemandAudioAttachment(
                marketplace_request_id=int(row.id),
                response_id=None,
                storage_key=stored.storage_key,
                original_filename=stored.original_filename,
                mime_type=stored.mime_type,
                byte_size=stored.byte_size,
                duration_seconds=stored.duration_seconds,
                created_by_user_id=int(current_user.id),
            )
        )
        db.add(
            MarketplaceRequestActivity(
                marketplace_request_id=int(row.id),
                actor_user_id=int(current_user.id),
                event_type="voice_added",
                detail="Voice note attached.",
            )
        )
        db.flush()
        output = _to_out(
            db,
            row,
            current_user,
            current_user_id=int(current_user.id),
        )
        db.commit()
        return output
    except Exception:
        db.rollback()
        delete_demand_audio(stored.storage_key)
        raise


class MarketplaceConversationActivityCreate(BaseModel):
    peer_user_id: int
    state: Literal["active", "typing", "offline"]


def _require_conversation_participant(
    db: Session,
    *,
    request_id: int,
    peer_user_id: int,
    current_user: User,
) -> MarketplaceRequest:
    demand = _require_request_access(
        db,
        request_id=request_id,
        current_user=current_user,
    )
    if peer_user_id <= 0 or peer_user_id == int(current_user.id):
        raise HTTPException(status_code=400, detail="Choose the other participant.")
    exchange = (
        db.query(MarketplaceRequestResponse.id)
        .filter(
            MarketplaceRequestResponse.marketplace_request_id == int(demand.id),
            or_(
                (MarketplaceRequestResponse.author_user_id == int(current_user.id))
                & (MarketplaceRequestResponse.recipient_user_id == peer_user_id),
                (MarketplaceRequestResponse.author_user_id == peer_user_id)
                & (MarketplaceRequestResponse.recipient_user_id == int(current_user.id)),
            ),
        )
        .first()
    )
    if not exchange:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return demand


@router.post("/requests/{request_id}/activity")
def publish_conversation_activity(
    payload: MarketplaceConversationActivityCreate,
    request_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    demand = _require_conversation_participant(
        db,
        request_id=request_id,
        peer_user_id=int(payload.peer_user_id),
        current_user=current_user,
    )
    now = datetime.now(timezone.utc)
    expiry_seconds = {"typing": 5, "active": 90, "offline": 1}[payload.state]
    row = (
        db.query(MarketplaceConversationActivity)
        .filter(
            MarketplaceConversationActivity.marketplace_request_id == int(demand.id),
            MarketplaceConversationActivity.user_id == int(current_user.id),
        )
        .first()
    )
    if row is None:
        row = MarketplaceConversationActivity(
            marketplace_request_id=int(demand.id),
            user_id=int(current_user.id),
        )
        db.add(row)
    row.state = payload.state
    row.updated_at = now
    row.expires_at = now + timedelta(seconds=expiry_seconds)
    db.commit()
    return {"request_id": int(demand.id), "state": payload.state, "expires_at": row.expires_at}


@router.get("/requests/{request_id}/activity")
def get_conversation_activity(
    peer_user_id: int,
    request_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    demand = _require_conversation_participant(
        db,
        request_id=request_id,
        peer_user_id=int(peer_user_id),
        current_user=current_user,
    )
    now = datetime.now(timezone.utc)
    row = (
        db.query(MarketplaceConversationActivity)
        .filter(
            MarketplaceConversationActivity.marketplace_request_id == int(demand.id),
            MarketplaceConversationActivity.user_id == int(peer_user_id),
        )
        .first()
    )
    state = "unavailable"
    if row and row.expires_at and row.expires_at > now:
        if row.state == "typing":
            state = "typing"
        elif row.state == "active":
            state = "in_chat"
        elif row.state == "offline":
            state = "offline"
    return {"request_id": int(demand.id), "peer_user_id": int(peer_user_id), "status": state}


@router.get(
    "/requests/{request_id}/responses",
    response_model=list[MarketplaceRequestResponseOut],
)
def list_request_responses(
    request_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    demand = _require_request_access(
        db,
        request_id=request_id,
        current_user=current_user,
    )
    query = db.query(MarketplaceRequestResponse).filter(
        MarketplaceRequestResponse.marketplace_request_id == int(demand.id)
    )
    if int(demand.user_id) != int(current_user.id):
        query = query.filter(
            or_(
                MarketplaceRequestResponse.author_user_id == int(current_user.id),
                MarketplaceRequestResponse.recipient_user_id == int(current_user.id),
            )
        )
    rows = query.order_by(
        MarketplaceRequestResponse.created_at.asc(),
        MarketplaceRequestResponse.id.asc(),
    ).all()
    return [
        _response_out(db, row, current_user_id=int(current_user.id))
        for row in rows
    ]


def _require_response_reaction_access(
    db: Session,
    *,
    response_id: int,
    current_user: User,
) -> MarketplaceRequestResponse:
    row = db.get(MarketplaceRequestResponse, int(response_id))
    if not row:
        raise HTTPException(status_code=404, detail="Message not found")
    _require_request_access(
        db,
        request_id=int(row.marketplace_request_id),
        current_user=current_user,
    )
    if int(current_user.id) not in {
        int(row.author_user_id),
        int(row.recipient_user_id),
    }:
        raise HTTPException(status_code=404, detail="Message not found")
    return row


@router.put(
    "/responses/{response_id}/reaction",
    response_model=MarketplaceRequestResponseOut,
)
def set_response_reaction(
    payload: MarketplaceRequestResponseReactionUpdate,
    response_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = _require_response_reaction_access(
        db,
        response_id=response_id,
        current_user=current_user,
    )
    reaction = (
        db.query(MarketplaceRequestResponseReaction)
        .filter(
            MarketplaceRequestResponseReaction.response_id == int(row.id),
            MarketplaceRequestResponseReaction.user_id == int(current_user.id),
        )
        .first()
    )
    if reaction is None:
        reaction = MarketplaceRequestResponseReaction(
            response_id=int(row.id),
            user_id=int(current_user.id),
            emoji=payload.emoji,
        )
        db.add(reaction)
        try:
            db.flush()
        except IntegrityError:
            # A concurrent request may have inserted the single permitted row.
            # Roll back only this transaction, then apply the same idempotent set.
            db.rollback()
            row = _require_response_reaction_access(
                db,
                response_id=response_id,
                current_user=current_user,
            )
            reaction = (
                db.query(MarketplaceRequestResponseReaction)
                .filter(
                    MarketplaceRequestResponseReaction.response_id == int(row.id),
                    MarketplaceRequestResponseReaction.user_id == int(current_user.id),
                )
                .one()
            )
            reaction.emoji = payload.emoji
    else:
        reaction.emoji = payload.emoji
    db.commit()
    db.refresh(row)
    return _response_out(db, row, current_user_id=int(current_user.id))


@router.delete(
    "/responses/{response_id}/reaction",
    response_model=MarketplaceRequestResponseOut,
)
def remove_response_reaction(
    response_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = _require_response_reaction_access(
        db,
        response_id=response_id,
        current_user=current_user,
    )
    reaction = (
        db.query(MarketplaceRequestResponseReaction)
        .filter(
            MarketplaceRequestResponseReaction.response_id == int(row.id),
            MarketplaceRequestResponseReaction.user_id == int(current_user.id),
        )
        .first()
    )
    if reaction is not None:
        db.delete(reaction)
        db.commit()
    return _response_out(db, row, current_user_id=int(current_user.id))


@router.get(
    "/responses/unread-summary",
    response_model=DemandResponseUnreadSummaryOut,
)
def get_response_unread_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(MarketplaceRequestResponse)
        .join(
            MarketplaceRequest,
            MarketplaceRequest.id == MarketplaceRequestResponse.marketplace_request_id,
        )
        .filter(
            MarketplaceRequestResponse.recipient_user_id == int(current_user.id),
            MarketplaceRequestResponse.read_at.is_(None),
            MarketplaceRequest.conversation_kind != "general_chat",
        )
        .order_by(MarketplaceRequestResponse.marketplace_request_id.asc())
        .all()
    )
    counts: dict[int, int] = {}
    for row in rows:
        request_id = int(row.marketplace_request_id)
        counts[request_id] = counts.get(request_id, 0) + 1
    return DemandResponseUnreadSummaryOut(
        total_unread=sum(counts.values()),
        requests=[
            DemandResponseUnreadRequestOut(
                marketplace_request_id=request_id,
                unread_count=count,
            )
            for request_id, count in counts.items()
        ],
    )


@router.post(
    "/responses/{response_id}/voice-played",
    response_model=MarketplaceRequestResponsePlaybackOut,
)
def mark_response_voice_played(
    response_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    response = db.get(MarketplaceRequestResponse, int(response_id))
    if not response or int(response.recipient_user_id) != int(current_user.id):
        raise HTTPException(status_code=404, detail="Voice note not found.")
    _require_request_access(
        db,
        request_id=int(response.marketplace_request_id),
        current_user=current_user,
    )
    audio = _response_audio(db, response_id=int(response.id))
    if not audio or audio.deleted_at is not None:
        raise HTTPException(status_code=409, detail="This voice note is no longer available.")
    played_at = response.voice_played_at
    if played_at is None:
        played_at = datetime.now(timezone.utc)
        response.voice_played_at = played_at
        db.commit()
    elif played_at.tzinfo is None:
        played_at = played_at.replace(tzinfo=timezone.utc)
    return MarketplaceRequestResponsePlaybackOut(
        response_id=int(response.id),
        played_at=played_at,
    )


@router.post(
    "/requests/{request_id}/responses/read",
    response_model=MarketplaceRequestResponseReadOut,
)
def mark_request_responses_read(
    payload: MarketplaceRequestResponseReadCreate,
    request_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    demand = _require_request_access(
        db,
        request_id=request_id,
        current_user=current_user,
    )
    peer_user_id = int(payload.peer_user_id or 0)
    if peer_user_id == int(current_user.id):
        raise HTTPException(status_code=400, detail="Choose the other participant.")
    query = db.query(MarketplaceRequestResponse).filter(
        MarketplaceRequestResponse.marketplace_request_id == int(demand.id),
        MarketplaceRequestResponse.recipient_user_id == int(current_user.id),
        MarketplaceRequestResponse.read_at.is_(None),
    )
    if peer_user_id > 0:
        query = query.filter(
            MarketplaceRequestResponse.author_user_id == peer_user_id,
        )
    marked_read = query.update(
        {MarketplaceRequestResponse.read_at: datetime.now(timezone.utc)},
        synchronize_session=False,
    )
    is_general_chat = str(getattr(demand, "conversation_kind", "demand") or "demand") == "general_chat"
    notification_action_url = (
        f"/app/chat?chat_id={int(demand.id)}"
        if is_general_chat
        else _request_action_url(demand, focus_conversation=True)
    )
    notification_kind = "direct_chat_message" if is_general_chat else "demand_response"
    db.query(Notification).filter(
        Notification.user_id == int(current_user.id),
        Notification.kind == notification_kind,
        Notification.action_url == notification_action_url,
        Notification.is_read.is_(False),
    ).update(
        {Notification.is_read: True, Notification.read_at: datetime.now(timezone.utc)},
        synchronize_session=False,
    )
    db.commit()
    return MarketplaceRequestResponseReadOut(
        marketplace_request_id=int(demand.id),
        peer_user_id=peer_user_id or None,
        marked_read=int(marked_read or 0),
    )


@router.post(
    "/requests/{request_id}/responses",
    response_model=MarketplaceRequestResponseOut,
)
async def create_request_response(
    request_id: int = ApiPath(..., ge=1),
    payload_json: str = Form(...),
    audio: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    demand = _require_request_access(
        db,
        request_id=request_id,
        current_user=current_user,
    )
    if str(demand.status or "").lower() != "open":
        raise HTTPException(status_code=409, detail="This request is already closed.")

    payload = _parse_response_payload(payload_json)
    conversation = ensure_private_conversation(db, request=demand)
    existing = (
        db.query(MarketplaceRequestResponse)
        .filter(
            MarketplaceRequestResponse.author_user_id == int(current_user.id),
            MarketplaceRequestResponse.client_response_id == payload.client_response_id,
        )
        .first()
    )
    if existing:
        if conversation is not None and existing.private_conversation_id is None:
            existing.private_conversation_id = int(conversation.id)
            db.flush()
        if int(existing.marketplace_request_id) != int(demand.id):
            raise HTTPException(status_code=409, detail="Reply key already used.")
        is_general_chat = str(getattr(demand, "conversation_kind", "demand") or "demand") == "general_chat"
        notification = ensure_notification(
            db,
            user_id=int(existing.recipient_user_id),
            kind="direct_chat_message" if is_general_chat else "demand_response",
            title="New private chat message" if is_general_chat else "New private DemandBox reply",
            message=(
                f"{_public_requester_display_name(current_user)} sent you a message."
                if is_general_chat
                else f"{_public_requester_display_name(current_user)} replied to '{demand.title}'."
            ),
            action_url=(
                f"/app/chat?chat_id={int(demand.id)}"
                if is_general_chat
                else _request_action_url(demand, focus_conversation=True)
            ),
            action_label="Open chat" if is_general_chat else "Open reply",
            commit=False,
        )
        if notification.id is None:
            db.commit()
            db.refresh(notification)
            dispatch_notification_channels(db, notification)
        return _response_out(db, existing, current_user_id=int(current_user.id))

    is_owner = int(demand.user_id) == int(current_user.id)
    is_general_chat = str(getattr(demand, "conversation_kind", "demand") or "demand") == "general_chat"
    if is_general_chat:
        direct_status = str(getattr(demand, "direct_status", "") or "")
        if direct_status not in {"pending", "accepted"}:
            raise HTTPException(status_code=409, detail="This chat is not open for messages.")
        recipient_user_id = (
            int(demand.direct_recipient_user_id)
            if is_owner
            else int(demand.user_id)
        )
    elif is_owner:
        recipient_user_id = int(payload.recipient_user_id or 0)
        if recipient_user_id <= 0:
            raise HTTPException(status_code=400, detail="Choose the member to reply to.")
        prior_exchange = (
            db.query(MarketplaceRequestResponse.id)
            .filter(
                MarketplaceRequestResponse.marketplace_request_id == int(demand.id),
                or_(
                    MarketplaceRequestResponse.author_user_id == recipient_user_id,
                    MarketplaceRequestResponse.recipient_user_id == recipient_user_id,
                ),
            )
            .first()
        )
        if recipient_user_id == int(current_user.id):
            raise HTTPException(status_code=403, detail="You cannot message yourself here.")
        if not prior_exchange:
            product_id = int(payload.supply_product_id or 0)
            shop_id = int(payload.supply_shop_id or 0)
            handoff = (
                resolve_demand_supply_trade_handoff(
                    db,
                    demand_id=int(demand.id),
                    product_id=product_id,
                    shop_id=shop_id,
                    current_user_id=int(current_user.id),
                )
                if product_id > 0 and shop_id > 0
                else None
            )
            shop = db.get(MarketplaceShop, shop_id) if handoff else None
            if (
                not handoff
                or int(handoff.get("requester_user_id") or 0) != int(current_user.id)
                or not shop
                or not bool(getattr(shop, "is_active", False))
                or int(getattr(shop, "owner_user_id", 0) or 0) != recipient_user_id
            ):
                raise HTTPException(status_code=403, detail="That member has not replied here.")
    else:
        recipient_user_id = int(demand.user_id)

    response_text = str(payload.text or "").strip() or None
    if not response_text and audio is None:
        raise HTTPException(status_code=400, detail="Add a message or voice note.")

    stored = await store_demand_audio(audio) if audio is not None else None
    try:
        row = MarketplaceRequestResponse(
            marketplace_request_id=int(demand.id),
            author_user_id=int(current_user.id),
            recipient_user_id=recipient_user_id,
            client_response_id=payload.client_response_id,
            text=response_text,
            show_sender_photo=bool(payload.show_sender_photo),
            delivered_at=datetime.now(timezone.utc),
            private_conversation_id=(int(conversation.id) if conversation else None),
        )
        db.add(row)
        db.flush()
        if stored:
            db.add(
                DemandAudioAttachment(
                    marketplace_request_id=None,
                    response_id=int(row.id),
                    storage_key=stored.storage_key,
                    original_filename=stored.original_filename,
                    mime_type=stored.mime_type,
                    byte_size=stored.byte_size,
                    duration_seconds=stored.duration_seconds,
                    created_by_user_id=int(current_user.id),
                )
            )
        db.add(
            MarketplaceRequestActivity(
                marketplace_request_id=int(demand.id),
                actor_user_id=int(current_user.id),
                event_type="response_added",
                detail="Private reply added.",
            )
        )
        notification = create_notification(
            db,
            user_id=recipient_user_id,
            kind="direct_chat_message" if is_general_chat else "demand_response",
            title=(
                "New private chat message"
                if is_general_chat
                else "New private DemandBox reply"
            ),
            message=(
                f"{_public_requester_display_name(current_user)} sent you a message."
                if is_general_chat
                else f"{_public_requester_display_name(current_user)} replied to '{demand.title}'."
            ),
            action_url=(
                f"/app/chat?chat_id={int(demand.id)}"
                if is_general_chat
                else _request_action_url(demand, focus_conversation=True)
            ),
            action_label="Open chat" if is_general_chat else "Open reply",
            commit=False,
        )
        db.commit()
        db.refresh(row)
        db.refresh(notification)
    except Exception:
        db.rollback()
        if stored:
            delete_demand_audio(stored.storage_key)
        raise

    dispatch_notification_channels(db, notification)
    return _response_out(db, row, current_user_id=int(current_user.id))


@router.post(
    "/requests/{request_id}/media",
    response_model=MarketplaceRequestAttachmentOut,
)
async def add_request_media(
    request_id: int = ApiPath(..., ge=1),
    kind: str = Form(...),
    link: str | None = Form(default=None),
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    request = _require_request_access(
        db,
        request_id=request_id,
        current_user=current_user,
    )
    if int(request.user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Only the requester can add request media.")
    if str(request.status or "").lower() != "open":
        raise HTTPException(status_code=409, detail="This request is already closed.")
    return await _add_media(
        db,
        request=request,
        response=None,
        kind=kind,
        link=link,
        file=file,
        current_user=current_user,
    )


@router.post(
    "/responses/{response_id}/media",
    response_model=MarketplaceRequestAttachmentOut,
)
async def add_response_media(
    response_id: int = ApiPath(..., ge=1),
    kind: str = Form(...),
    link: str | None = Form(default=None),
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    response = db.get(MarketplaceRequestResponse, int(response_id))
    if not response:
        raise HTTPException(status_code=404, detail="Reply not found")
    request = _require_request_access(
        db,
        request_id=int(response.marketplace_request_id),
        current_user=current_user,
    )
    if int(response.author_user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Only the reply author can add reply media.")
    if str(request.status or "").lower() != "open":
        raise HTTPException(status_code=409, detail="This request is already closed.")
    return await _add_media(
        db,
        request=request,
        response=response,
        kind=kind,
        link=link,
        file=file,
        current_user=current_user,
    )


@router.get("/media/{attachment_id}")
def get_protected_demand_media(
    attachment_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attachment = db.get(DemandMediaAttachment, int(attachment_id))
    if not attachment or attachment.deleted_at is not None or not attachment.storage_key:
        raise HTTPException(status_code=404, detail="Media not found")
    if attachment.marketplace_request_id is not None:
        _require_request_access(
            db,
            request_id=int(attachment.marketplace_request_id),
            current_user=current_user,
        )
    else:
        response = db.get(MarketplaceRequestResponse, int(attachment.response_id or 0))
        if not response or int(current_user.id) not in {
            int(response.author_user_id),
            int(response.recipient_user_id),
        }:
            raise HTTPException(status_code=404, detail="Media not found")
    path = demand_media_path(attachment.storage_key)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Media not found")
    return FileResponse(
        path=path,
        media_type=attachment.mime_type or "application/octet-stream",
        filename=Path(attachment.original_filename or path.name).name,
        headers={
            "Cache-Control": "no-store, private",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/media/{attachment_id}/delete")
def delete_own_demand_media(
    attachment_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attachment = db.get(DemandMediaAttachment, int(attachment_id))
    if not attachment or int(attachment.created_by_user_id) != int(current_user.id):
        raise HTTPException(status_code=404, detail="Media not found")
    if attachment.deleted_at is not None:
        return {"attachment_id": int(attachment.id), "status": "already_deleted"}
    attachment.deleted_at = datetime.now(timezone.utc)
    attachment.deleted_by_user_id = int(current_user.id)
    storage_key = attachment.storage_key
    db.commit()
    if storage_key:
        delete_demand_media(storage_key)
    return {
        "attachment_id": int(attachment.id),
        "status": "deleted",
        "deleted_at": attachment.deleted_at,
    }

@router.get("/audio/{attachment_id}")
def get_protected_voice_note(
    attachment_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attachment = db.get(DemandAudioAttachment, int(attachment_id))
    if not attachment or attachment.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Voice note not found")

    if attachment.marketplace_request_id is not None:
        _require_request_access(
            db,
            request_id=int(attachment.marketplace_request_id),
            current_user=current_user,
        )
    else:
        response = db.get(
            MarketplaceRequestResponse,
            int(attachment.response_id or 0),
        )
        if not response or int(current_user.id) not in {
            int(response.author_user_id),
            int(response.recipient_user_id),
        }:
            raise HTTPException(status_code=404, detail="Voice note not found")

    path = demand_audio_path(attachment.storage_key)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Voice note not found")
    return FileResponse(
        path=path,
        media_type=attachment.mime_type,
        filename=Path(attachment.original_filename or path.name).name,
        headers={
            "Cache-Control": "no-store, private",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post(
    "/audio/{attachment_id}/delete",
    response_model=DemandAudioDeleteOut,
)
def delete_own_voice_note(
    payload: DemandAudioDeleteCreate,
    attachment_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    attachment = db.get(DemandAudioAttachment, int(attachment_id))
    if not attachment or int(attachment.created_by_user_id) != int(current_user.id):
        raise HTTPException(status_code=404, detail="Voice note not found")
    if attachment.deleted_at is not None:
        return DemandAudioDeleteOut(
            attachment_id=int(attachment.id),
            status="already_deleted",
            deleted_at=attachment.deleted_at,
        )

    request_id = int(attachment.marketplace_request_id or 0)
    if not request_id:
        response = db.get(
            MarketplaceRequestResponse,
            int(attachment.response_id or 0),
        )
        request_id = int(response.marketplace_request_id) if response else 0
    if request_id <= 0:
        raise HTTPException(status_code=409, detail="Voice note parent is unavailable.")

    deleted_at = datetime.now(timezone.utc)
    storage_key = str(attachment.storage_key or "").strip()
    queued = queue_marketplace_media_deletions(
        db,
        media_urls=[
            f"/uploads/{PRIVATE_DEMAND_AUDIO_DIRECTORY}/{storage_key}"
        ],
        source="demand_audio_owner_delete",
    )
    if not queued["task_ids"]:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Voice note could not be queued for permanent deletion.",
        )

    attachment.deleted_at = deleted_at
    attachment.deleted_by_user_id = int(current_user.id)
    attachment.original_filename = None
    db.add(attachment)
    db.add(
        MarketplaceRequestActivity(
            marketplace_request_id=request_id,
            actor_user_id=int(current_user.id),
            event_type="voice_deleted",
            detail="Voice note permanently deleted by its sender.",
        )
    )
    db.commit()
    return DemandAudioDeleteOut(
        attachment_id=int(attachment.id),
        status="deleted",
        deleted_at=deleted_at,
    )


@router.get(
    "/requests/{request_id}/history",
    response_model=MarketplaceRequestHistoryOut,
)
def get_request_history(
    request_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    demand = db.get(MarketplaceRequest, int(request_id))
    if not demand:
        raise HTTPException(status_code=404, detail="Request not found")
    if int(demand.user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Only the requester can view history.")
    activities = (
        db.query(MarketplaceRequestActivity)
        .filter(MarketplaceRequestActivity.marketplace_request_id == int(demand.id))
        .order_by(
            MarketplaceRequestActivity.created_at.asc(),
            MarketplaceRequestActivity.id.asc(),
        )
        .all()
    )
    return MarketplaceRequestHistoryOut(
        request=_to_out(
            db,
            demand,
            current_user,
            current_user_id=int(current_user.id),
        ),
        activities=[
            MarketplaceRequestActivityOut(
                id=int(activity.id),
                event_type=activity.event_type,
                actor_user_id=activity.actor_user_id,
                detail=activity.detail,
                created_at=activity.created_at,
            )
            for activity in activities
        ],
    )


@router.post(
    "/requests/{request_id}/repost",
    response_model=MarketplaceRequestOut,
)
def repost_request(
    payload: MarketplaceRequestRepostCreate,
    request_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    original = db.get(MarketplaceRequest, int(request_id))
    if not original:
        raise HTTPException(status_code=404, detail="Request not found")
    if int(original.user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="You can only repost your own request.")
    if str(original.status or "").lower() == "open":
        raise HTTPException(status_code=409, detail="Close this request before posting it again.")

    existing = (
        db.query(MarketplaceRequest)
        .filter(
            MarketplaceRequest.user_id == int(current_user.id),
            MarketplaceRequest.client_request_id == payload.client_request_id,
        )
        .first()
    )
    if existing:
        return _to_out(
            db,
            existing,
            current_user,
            current_user_id=int(current_user.id),
        )

    created = create_marketplace_request(
        payload=MarketplaceRequestCreate(
            clan_id=original.clan_id,
            title=original.title,
            description=_public_description(original),
            category=original.category,
            urgency=original.urgency,
            area=original.area,
            whatsapp_number=original.whatsapp_number,
            expires_in_hours=48,
            payment_mode=original.payment_mode,
            allow_trust_credit=bool(original.allow_trust_credit),
            allow_one_hop_relay=False,
            visibility_scope=_request_visibility_scope(original),
            external_publication_authorized=bool(
                getattr(original, "external_publication_authorized", False)
            ),
            show_sender_photo=False,
            client_request_id=payload.client_request_id,
        ),
        db=db,
        current_user=current_user,
    )
    reposted = db.get(MarketplaceRequest, int(created.id))
    if not reposted:
        raise HTTPException(status_code=500, detail="Repost was not saved.")
    reposted.reposted_from_request_id = int(original.id)
    original_audio = _request_audio(
        db,
        request_id=int(original.id),
        include_deleted=False,
    )
    cloned_storage_key: str | None = None
    try:
        if original_audio:
            cloned_storage_key = clone_demand_audio(original_audio.storage_key)
            db.add(
                DemandAudioAttachment(
                    marketplace_request_id=int(reposted.id),
                    response_id=None,
                    storage_key=cloned_storage_key,
                    original_filename=original_audio.original_filename,
                    mime_type=original_audio.mime_type,
                    byte_size=original_audio.byte_size,
                    duration_seconds=original_audio.duration_seconds,
                    created_by_user_id=int(current_user.id),
                )
            )
        db.add(
            MarketplaceRequestActivity(
                marketplace_request_id=int(original.id),
                actor_user_id=int(current_user.id),
                event_type="reposted",
                detail=f"Posted again as request {int(reposted.id)}.",
            )
        )
        db.add(
            MarketplaceRequestActivity(
                marketplace_request_id=int(reposted.id),
                actor_user_id=int(current_user.id),
                event_type="repost_created",
                detail=f"Linked to request {int(original.id)}.",
            )
        )
        db.commit()
        db.refresh(reposted)
    except Exception:
        db.rollback()
        if cloned_storage_key:
            delete_demand_audio(cloned_storage_key)
        raise
    return _to_out(
        db,
        reposted,
        current_user,
        current_user_id=int(current_user.id),
    )
