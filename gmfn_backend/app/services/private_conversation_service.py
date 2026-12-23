from __future__ import annotations

from typing import Any

from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.db.models import (
    MarketplacePrivateConversation,
    MarketplaceRequest,
    MarketplaceRequestResponse,
    User,
    utcnow,
)


PRIVATE_REQUEST_CATEGORIES = frozenset(
    {
        "buying",
        "spotlight",
        "vault_creator",
        "product_enquiry",
    }
)


def _safe_text(value: Any) -> str:
    return str(value or "").strip()


def private_request_is_compatible(row: MarketplaceRequest) -> bool:
    kind = _safe_text(getattr(row, "conversation_kind", None)).lower()
    if kind == "vault_discussion":
        return False
    if kind == "general_chat":
        return bool(getattr(row, "direct_recipient_user_id", None))
    visibility = _safe_text(getattr(row, "visibility_scope", None)).lower()
    category = _safe_text(getattr(row, "category", None)).lower()
    return bool(getattr(row, "direct_recipient_user_id", None)) and (
        visibility == "protected_target" or category in PRIVATE_REQUEST_CATEGORIES
    )


def private_request_is_active(row: MarketplaceRequest) -> bool:
    direct_status = _safe_text(getattr(row, "direct_status", None)).lower()
    if direct_status in {"blocked", "terminated"}:
        return False
    return _safe_text(getattr(row, "status", None)).lower() in {"open", "closed"}


def _pair_for_request(row: MarketplaceRequest) -> tuple[int, int] | None:
    owner_id = int(getattr(row, "user_id", 0) or 0)
    recipient_id = int(getattr(row, "direct_recipient_user_id", 0) or 0)
    if owner_id <= 0 or recipient_id <= 0 or owner_id == recipient_id:
        return None
    return tuple(sorted((owner_id, recipient_id)))


def _scope_key(clan_id: int | None) -> str:
    return f"clan:{int(clan_id)}" if clan_id else "global"


def ensure_private_conversation(
    db: Session,
    *,
    request: MarketplaceRequest,
    allow_inactive: bool = False,
) -> MarketplacePrivateConversation | None:
    """Attach one compatible private request to the canonical conversation shell.

    Public/community-visible requests and Vault shared comments deliberately do
    not enter this path. Linking is additive: request and response identifiers
    remain valid for DemandBox and Protected Trade source checks.
    """

    if not private_request_is_compatible(request):
        return None
    pair = _pair_for_request(request)
    if pair is None:
        return None
    if not allow_inactive and not private_request_is_active(request):
        return None

    existing = (
        db.query(MarketplacePrivateConversation)
        .filter(
            MarketplacePrivateConversation.participant_low_user_id == pair[0],
            MarketplacePrivateConversation.participant_high_user_id == pair[1],
            MarketplacePrivateConversation.scope_key == _scope_key(getattr(request, "clan_id", None)),
            MarketplacePrivateConversation.status == "active",
        )
        .first()
    )
    if existing is None:
        existing = MarketplacePrivateConversation(
            participant_low_user_id=pair[0],
            participant_high_user_id=pair[1],
            clan_id=getattr(request, "clan_id", None),
            scope_key=_scope_key(getattr(request, "clan_id", None)),
            status="active",
            created_at=utcnow(),
            updated_at=utcnow(),
        )
        db.add(existing)
        db.flush()

    request.private_conversation_id = int(existing.id)
    existing.updated_at = utcnow()

    candidates = (
        db.query(MarketplaceRequest)
        .filter(
            MarketplaceRequest.private_conversation_id.is_(None),
            MarketplaceRequest.clan_id == getattr(request, "clan_id", None),
            or_(
                and_(
                    MarketplaceRequest.user_id == pair[0],
                    MarketplaceRequest.direct_recipient_user_id == pair[1],
                ),
                and_(
                    MarketplaceRequest.user_id == pair[1],
                    MarketplaceRequest.direct_recipient_user_id == pair[0],
                ),
            ),
        )
        .all()
    )
    for candidate in candidates:
        if private_request_is_compatible(candidate) and (
            allow_inactive or private_request_is_active(candidate)
        ):
            candidate.private_conversation_id = int(existing.id)

    return existing


def ensure_response_conversation_link(
    db: Session,
    *,
    request: MarketplaceRequest,
    response: MarketplaceRequestResponse,
) -> MarketplacePrivateConversation | None:
    conversation = ensure_private_conversation(db, request=request)
    if conversation is not None:
        response.private_conversation_id = int(conversation.id)
    return conversation


def conversation_requests(
    db: Session,
    *,
    conversation_id: int,
) -> list[MarketplaceRequest]:
    return (
        db.query(MarketplaceRequest)
        .filter(MarketplaceRequest.private_conversation_id == int(conversation_id))
        .order_by(MarketplaceRequest.created_at.asc(), MarketplaceRequest.id.asc())
        .all()
    )


def conversation_response_query(
    db: Session,
    *,
    conversation_id: int,
    request_ids: list[int] | None = None,
):
    query = db.query(MarketplaceRequestResponse).filter(
        or_(
            MarketplaceRequestResponse.private_conversation_id == int(conversation_id),
            MarketplaceRequestResponse.marketplace_request_id.in_(request_ids or [0]),
        )
    )
    return query.order_by(
        MarketplaceRequestResponse.created_at.asc(),
        MarketplaceRequestResponse.id.asc(),
    )


def context_kind(row: MarketplaceRequest) -> str:
    kind = _safe_text(getattr(row, "conversation_kind", None)).lower()
    category = _safe_text(getattr(row, "category", None)).lower()
    if kind == "general_chat":
        return "conversation"
    if category == "spotlight":
        return "spotlight"
    if category == "vault_creator":
        return "lesson"
    if category in {"buying", "product_enquiry"}:
        return "product"
    return "need"


def conversation_projection(
    db: Session,
    *,
    conversation: MarketplacePrivateConversation,
    current_user_id: int,
) -> dict[str, Any]:
    rows = conversation_requests(db, conversation_id=int(conversation.id))
    if not rows:
        return {}
    visible_rows = [row for row in rows if private_request_is_compatible(row)]
    if not visible_rows:
        return {}
    root = next(
        (row for row in visible_rows if _safe_text(getattr(row, "conversation_kind", None)).lower() == "general_chat"),
        visible_rows[0],
    )
    direct_rows = [
        row for row in visible_rows
        if _safe_text(getattr(row, "conversation_kind", None)).lower() == "general_chat"
    ]
    peer_id = (
        int(conversation.participant_high_user_id)
        if int(current_user_id) == int(conversation.participant_low_user_id)
        else int(conversation.participant_low_user_id)
    )
    peer = db.get(User, peer_id)
    response_rows = conversation_response_query(
        db,
        conversation_id=int(conversation.id),
        request_ids=[int(row.id) for row in rows],
    ).all()
    latest = response_rows[-1] if response_rows else None
    unread_count = sum(
        1
        for row in response_rows
        if int(row.recipient_user_id) == int(current_user_id) and row.read_at is None
    )
    direct_status = _safe_text(getattr(root, "direct_status", None)).lower()
    status = "accepted" if direct_status in {"pending", "accepted", ""} else direct_status
    if not direct_rows and _safe_text(getattr(root, "status", None)).lower() == "closed":
        status = "terminated"
    return {
        "id": int(root.id),
        "private_conversation_id": int(conversation.id),
        "root_request_id": int(root.id),
        "direct_chat_id": int(direct_rows[-1].id) if direct_rows else None,
        "context_request_ids": [int(row.id) for row in visible_rows],
        "clan_id": getattr(conversation, "clan_id", None),
        "user_id": int(root.user_id),
        "direct_recipient_user_id": int(root.direct_recipient_user_id or peer_id),
        "status": status,
        "role": "sender" if int(root.user_id) == int(current_user_id) else "recipient",
        "peer_user_id": peer_id,
        "peer_display_name": _safe_text(getattr(peer, "display_name", None)) or "GSN member",
        "peer_gmfn_id": getattr(peer, "gmfn_id", None),
        "peer_profile_image_url": getattr(peer, "profile_image_url", None),
        "unread_count": unread_count,
        "created_at": root.created_at,
        "title": _safe_text(getattr(root, "title", None)) or "Private conversation",
        "latest_message": _safe_text(getattr(latest, "text", None)) or ("Voice note" if latest else ""),
        "latest_message_at": latest.created_at if latest else root.created_at,
        "contexts": [
            {
                "request_id": int(row.id),
                "kind": context_kind(row),
                "title": _safe_text(getattr(row, "title", None)) or "Private context",
                "category": getattr(row, "category", None),
                "conversation_kind": getattr(row, "conversation_kind", None),
                "path": (
                    f"/app/chat?chat_id={int(row.id)}"
                    if _safe_text(getattr(row, "conversation_kind", None)).lower() == "general_chat"
                    else f"/app/demand-box?demand_id={int(row.id)}&focus=conversation"
                ),
            }
            for row in visible_rows
            if int(row.id) != int(root.id)
        ],
    }
