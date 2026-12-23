from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path as ApiPath
from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.rate_limit import rate_limiter
from app.db.database import get_db
from app.db.models import (
    ClanMembership,
    MarketplaceRequest,
    MarketplaceRequestActivity,
    MarketplaceRequestResponse,
    User,
    utcnow,
)
from app.schemas.marketplace_requests import DirectChatCreate, DirectChatModerationCreate, DirectChatOut
from app.services.notification_service import (
    create_notification,
    dispatch_notification_channels,
    ensure_notification,
)
from app.services.private_conversation_service import ensure_private_conversation

router = APIRouter(prefix="/direct-chats", tags=["direct-chats"])


def _active_member(db: Session, *, user_id: int, clan_id: int) -> bool:
    return db.query(ClanMembership.id).filter(
        ClanMembership.user_id == int(user_id),
        ClanMembership.clan_id == int(clan_id),
        ClanMembership.left_at.is_(None),
    ).first() is not None


def _display_name(user: User | None) -> str:
    if not user:
        return "GSN member"
    return str(getattr(user, "display_name", None) or getattr(user, "email", None) or "GSN member").strip()


def _is_direct(row: MarketplaceRequest) -> bool:
    return str(getattr(row, "conversation_kind", "demand") or "demand") == "general_chat"


def _get_direct(db: Session, chat_id: int, current_user: User) -> MarketplaceRequest:
    row = db.get(MarketplaceRequest, int(chat_id))
    if not row or not _is_direct(row):
        raise HTTPException(status_code=404, detail="Chat not found")
    if int(row.user_id) != int(current_user.id) and int(getattr(row, "direct_recipient_user_id", 0) or 0) != int(current_user.id):
        raise HTTPException(status_code=404, detail="Chat not found")
    return row


def _out(db: Session, row: MarketplaceRequest, current_user: User) -> DirectChatOut:
    owner = db.get(User, int(row.user_id))
    recipient = db.get(User, int(row.direct_recipient_user_id))
    is_owner = int(row.user_id) == int(current_user.id)
    peer = recipient if is_owner else owner
    unread_count = db.query(func.count(MarketplaceRequestResponse.id)).filter(
        MarketplaceRequestResponse.marketplace_request_id == int(row.id),
        MarketplaceRequestResponse.recipient_user_id == int(current_user.id),
        MarketplaceRequestResponse.read_at.is_(None),
    ).scalar() or 0
    direct_status = str(getattr(row, "direct_status", None) or "pending")
    if direct_status == "pending":
        direct_status = "accepted"
    return DirectChatOut(
        id=int(row.id), clan_id=getattr(row, "clan_id", None), user_id=int(row.user_id),
        direct_recipient_user_id=int(row.direct_recipient_user_id),
        status=direct_status,
        role="sender" if is_owner else "recipient", peer_user_id=int(peer.id),
        peer_display_name=_display_name(peer), peer_gmfn_id=getattr(peer, "gmfn_id", None),
        peer_profile_image_url=getattr(peer, "profile_image_url", None),
        unread_count=int(unread_count),
        created_at=row.created_at, title=str(row.title or "General chat"),
        private_conversation_id=(
            int(row.private_conversation_id)
            if getattr(row, "private_conversation_id", None) is not None
            else None
        ),
    )


@router.post("", response_model=DirectChatOut)
def create_direct_chat(payload: DirectChatCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    target_id = str(payload.recipient_gmfn_id or "").strip().upper()
    if target_id.startswith("GSN-"):
        target_id = "GMFN-" + target_id[4:]
    recipient = db.query(User).filter(func.upper(User.gmfn_id) == target_id).first()
    if not recipient:
        raise HTTPException(status_code=404, detail="No GSN member was found with that ID. They must join GSN before a private chat can start.")
    if int(recipient.id) == int(current_user.id):
        raise HTTPException(status_code=400, detail="You cannot start a chat with yourself.")
    if payload.clan_id is not None and (
        not _active_member(db, user_id=int(current_user.id), clan_id=int(payload.clan_id))
        or not _active_member(db, user_id=int(recipient.id), clan_id=int(payload.clan_id))
    ):
        raise HTTPException(status_code=403, detail="Both members must belong to that community.")
    existing = db.query(MarketplaceRequest).filter(
        MarketplaceRequest.conversation_kind == "general_chat",
        MarketplaceRequest.status == "open",
        MarketplaceRequest.direct_status.in_(("pending", "accepted", "declined", "blocked")),
        or_(
            and_(MarketplaceRequest.user_id == int(current_user.id), MarketplaceRequest.direct_recipient_user_id == int(recipient.id)),
            and_(MarketplaceRequest.user_id == int(recipient.id), MarketplaceRequest.direct_recipient_user_id == int(current_user.id)),
        ),
    ).order_by(MarketplaceRequest.id.desc()).first()
    if existing:
        if str(getattr(existing, "direct_status", None) or "") == "pending":
            sender = db.get(User, int(existing.user_id))
            notification = ensure_notification(
                db,
                user_id=int(existing.direct_recipient_user_id),
                kind="direct_chat_request",
                title="New chat introduction",
                message=f"{_display_name(sender)} opened a chat with you on GSN.",
                action_url=f"/app/chat?chat_id={int(existing.id)}",
                action_label="Open chat",
                commit=False,
            )
            if notification.id is None:
                db.commit()
                db.refresh(notification)
                dispatch_notification_channels(db, notification)
        return _out(db, existing, current_user)
    rate = rate_limiter.check(
        key=f"direct-chat-create:{int(current_user.id)}",
        max_requests=10,
        window_seconds=600,
    )
    if not rate.ok:
        raise HTTPException(status_code=429, detail="Too many chat introductions. Please wait before starting another chat.")
    row = MarketplaceRequest(
        clan_id=payload.clan_id, user_id=int(current_user.id), client_request_id=payload.client_request_id,
        conversation_kind="general_chat", direct_recipient_user_id=int(recipient.id), direct_status="pending",
        created_at=utcnow(), title=f"Chat with {_display_name(recipient)}", description="Private GSN member chat request.",
        category="general_chat", urgency="low", status="open",
    )
    db.add(row)
    db.flush()
    ensure_private_conversation(db, request=row)
    db.add(MarketplaceRequestActivity(
        marketplace_request_id=int(row.id), actor_user_id=int(current_user.id),
        event_type="direct_chat_requested", detail="Private member chat requested.",
    ))
    notification = create_notification(
        db, user_id=int(recipient.id), kind="direct_chat_request", title="New chat introduction",
        message=f"{_display_name(current_user)} opened a chat with you on GSN.",
        action_url=f"/app/chat?chat_id={int(row.id)}", action_label="Open chat",
        commit=False,
    )
    db.commit()
    db.refresh(row)
    db.refresh(notification)
    dispatch_notification_channels(db, notification)
    return _out(db, row, current_user)


@router.get("", response_model=list[DirectChatOut])
def list_direct_chats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.query(MarketplaceRequest).filter(
        MarketplaceRequest.conversation_kind == "general_chat",
        or_(MarketplaceRequest.status == "open", MarketplaceRequest.status == "closed"),
        or_(MarketplaceRequest.user_id == int(current_user.id), MarketplaceRequest.direct_recipient_user_id == int(current_user.id)),
    ).order_by(MarketplaceRequest.created_at.desc(), MarketplaceRequest.id.desc()).all()
    return [_out(db, row, current_user) for row in rows]


def _decide_chat(db: Session, chat_id: int, current_user: User, decision: str) -> DirectChatOut:
    row = _get_direct(db, chat_id, current_user)
    if int(row.direct_recipient_user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Only the recipient can decide this chat request.")
    current = str(getattr(row, "direct_status", None) or "pending")
    if current == decision:
        notification = ensure_notification(
            db,
            user_id=int(row.user_id),
            kind="direct_chat_decision",
            title="Chat request updated",
            message=f"{_display_name(current_user)} {decision} your GSN chat request.",
            action_url=f"/app/chat?chat_id={int(row.id)}",
            action_label="Open chat",
            commit=False,
        )
        if notification.id is None:
            db.commit()
            db.refresh(notification)
            dispatch_notification_channels(db, notification)
        return _out(db, row, current_user)
    if current != "pending" and not (current == "accepted" and decision == "declined"):
        raise HTTPException(status_code=409, detail="This chat request has already been decided.")
    row.direct_status = decision
    db.add(MarketplaceRequestActivity(
        marketplace_request_id=int(row.id), actor_user_id=int(current_user.id),
        event_type=f"direct_chat_{decision}", detail=f"Private chat request {decision}.",
    ))
    notification = create_notification(
        db, user_id=int(row.user_id), kind="direct_chat_decision", title="Chat request updated",
        message=f"{_display_name(current_user)} {decision} your GSN chat request.",
        action_url=f"/app/chat?chat_id={int(row.id)}", action_label="Open chat",
        commit=False,
    )
    db.commit()
    db.refresh(row)
    db.refresh(notification)
    dispatch_notification_channels(db, notification)
    return _out(db, row, current_user)


@router.post("/{chat_id}/accept", response_model=DirectChatOut)
def accept_direct_chat(chat_id: int = ApiPath(..., ge=1), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return _decide_chat(db, chat_id, current_user, "accepted")


@router.post("/{chat_id}/decline", response_model=DirectChatOut)
def decline_direct_chat(chat_id: int = ApiPath(..., ge=1), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return _decide_chat(db, chat_id, current_user, "declined")
@router.post("/{chat_id}/block", response_model=DirectChatOut)
def block_direct_chat(chat_id: int = ApiPath(..., ge=1), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    row = _get_direct(db, chat_id, current_user)
    if str(getattr(row, "direct_status", "") or "") == "blocked":
        return _out(db, row, current_user)
    if str(getattr(row, "direct_status", "") or "") == "terminated":
        raise HTTPException(status_code=409, detail="This chat has already ended.")
    row.direct_status = "blocked"
    row.direct_blocked_by_user_id = int(current_user.id)
    db.add(MarketplaceRequestActivity(
        marketplace_request_id=int(row.id), actor_user_id=int(current_user.id),
        event_type="direct_chat_blocked", detail="Private chat blocked by a participant.",
    ))
    db.commit(); db.refresh(row)
    return _out(db, row, current_user)


@router.post("/{chat_id}/terminate", response_model=DirectChatOut)
def terminate_direct_chat(chat_id: int = ApiPath(..., ge=1), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    row = _get_direct(db, chat_id, current_user)
    if str(getattr(row, "direct_status", "") or "") == "terminated":
        return _out(db, row, current_user)
    if str(getattr(row, "direct_status", "") or "") == "blocked":
        raise HTTPException(status_code=409, detail="Unblock the chat before ending it.")
    row.direct_status = "terminated"
    row.status = "closed"
    db.add(MarketplaceRequestActivity(
        marketplace_request_id=int(row.id), actor_user_id=int(current_user.id),
        event_type="direct_chat_terminated", detail="Private chat ended by a participant.",
    ))
    db.commit(); db.refresh(row)
    return _out(db, row, current_user)


@router.post("/{chat_id}/report")
def report_direct_chat(
    payload: DirectChatModerationCreate | None = None,
    chat_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = _get_direct(db, chat_id, current_user)
    reason = str((payload.reason if payload else None) or "No reason supplied").strip()[:220]
    db.add(MarketplaceRequestActivity(
        marketplace_request_id=int(row.id), actor_user_id=int(current_user.id),
        event_type="direct_chat_reported", detail=f"Private chat reported: {reason}",
    ))
    db.commit()
    return {"reported": True, "chat_id": int(row.id)}
