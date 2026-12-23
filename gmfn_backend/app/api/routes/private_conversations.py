from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Path as ApiPath
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import MarketplacePrivateConversation, MarketplaceRequest, MarketplaceRequestResponse, User
from app.schemas.marketplace_requests import MarketplaceRequestResponseOut
from app.services.private_conversation_service import (
    conversation_projection,
    conversation_requests,
    conversation_response_query,
    ensure_private_conversation,
)

from app.api.routes.demand_box_interactions import _response_out


router = APIRouter(prefix="/private-conversations", tags=["private-conversations"])


def _require_conversation(
    db: Session,
    *,
    conversation_id: int,
    current_user: User,
) -> MarketplacePrivateConversation:
    row = db.get(MarketplacePrivateConversation, int(conversation_id))
    if row is None or int(current_user.id) not in {
        int(row.participant_low_user_id),
        int(row.participant_high_user_id),
    }:
        raise HTTPException(status_code=404, detail="Private conversation not found")
    return row


def _link_legacy_responses(db: Session, conversation_id: int) -> list[int]:
    requests = conversation_requests(db, conversation_id=conversation_id)
    request_ids = [int(row.id) for row in requests]
    if not request_ids:
        return []
    responses = (
        db.query(MarketplaceRequestResponse)
        .filter(MarketplaceRequestResponse.marketplace_request_id.in_(request_ids))
        .filter(MarketplaceRequestResponse.private_conversation_id.is_(None))
        .all()
    )
    for response in responses:
        response.private_conversation_id = int(conversation_id)
    if responses:
        db.flush()
    return request_ids


@router.get("")
def list_private_conversations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    legacy_rows = (
        db.query(MarketplaceRequest)
        .filter(
            (
                (MarketplaceRequest.user_id == int(current_user.id))
                | (MarketplaceRequest.direct_recipient_user_id == int(current_user.id))
            ),
            MarketplaceRequest.private_conversation_id.is_(None),
        )
        .order_by(MarketplaceRequest.created_at.asc(), MarketplaceRequest.id.asc())
        .all()
    )
    for request in legacy_rows:
        ensure_private_conversation(db, request=request, allow_inactive=True)
    rows = (
        db.query(MarketplacePrivateConversation)
        .filter(
            MarketplacePrivateConversation.status == "active",
            (
                (MarketplacePrivateConversation.participant_low_user_id == int(current_user.id))
                | (MarketplacePrivateConversation.participant_high_user_id == int(current_user.id))
            ),
        )
        .order_by(
            MarketplacePrivateConversation.updated_at.desc(),
            MarketplacePrivateConversation.id.desc(),
        )
        .all()
    )
    output = []
    for conversation in rows:
        projection = conversation_projection(
            db,
            conversation=conversation,
            current_user_id=int(current_user.id),
        )
        if projection:
            output.append(projection)
    db.commit()
    return output


@router.get(
    "/{conversation_id}/messages",
    response_model=list[MarketplaceRequestResponseOut],
)
def list_private_conversation_messages(
    conversation_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conversation = _require_conversation(
        db,
        conversation_id=conversation_id,
        current_user=current_user,
    )
    request_ids = _link_legacy_responses(db, int(conversation.id))
    rows = conversation_response_query(
        db,
        conversation_id=int(conversation.id),
        request_ids=request_ids,
    ).all()
    visible = [
        row
        for row in rows
        if int(row.author_user_id) == int(current_user.id)
        or int(row.recipient_user_id) == int(current_user.id)
    ]
    db.commit()
    return [
        _response_out(db, row, current_user_id=int(current_user.id))
        for row in visible
    ]


@router.post("/{conversation_id}/read")
def mark_private_conversation_read(
    conversation_id: int = ApiPath(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conversation = _require_conversation(
        db,
        conversation_id=conversation_id,
        current_user=current_user,
    )
    request_ids = _link_legacy_responses(db, int(conversation.id))
    marked = (
        db.query(MarketplaceRequestResponse)
        .filter(
            MarketplaceRequestResponse.marketplace_request_id.in_(request_ids or [0]),
            MarketplaceRequestResponse.recipient_user_id == int(current_user.id),
            MarketplaceRequestResponse.read_at.is_(None),
        )
        .update(
            {MarketplaceRequestResponse.read_at: datetime.now(timezone.utc)},
            synchronize_session=False,
        )
    )
    db.commit()
    return {"private_conversation_id": int(conversation.id), "marked_read": int(marked or 0)}
