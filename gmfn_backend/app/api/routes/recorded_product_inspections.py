from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import os

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.routes.demand_box_interactions import _require_request_access
from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import (
    MarketplaceProduct,
    MarketplaceRequest,
    MarketplaceRequestResponse,
    ProtectedTradeRecord,
    RecordedProductInspection,
    RecordedProductInspectionEvent,
    User,
    utcnow,
)
from app.schemas.recorded_product_inspection import (
    RecordedProductInspectionCreate,
    RecordedProductInspectionDecision,
    RecordedProductInspectionOut,
)
from app.services.demand_media_service import (
    delete_recorded_inspection_media,
    recorded_inspection_media_path,
    store_recorded_inspection_media,
)
from app.services.private_conversation_service import ensure_private_conversation


router = APIRouter(
    prefix="/protected-sales/inspections",
    tags=["recorded-product-inspections"],
)

RECORDED_INSPECTION_CONVERSATION_PREFIX = "GSN_VIDEO_EVIDENCE_V1:"


def _truthy(value: str | None) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def _retention_days() -> int:
    try:
        value = int(str(os.getenv("GMFN_RECORDED_INSPECTION_RETENTION_DAYS", "") or "").strip())
    except ValueError:
        return 0
    return value if 1 <= value <= 90 else 0


def _require_feature_enabled() -> int:
    if not _truthy(os.getenv("GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED")):
        raise HTTPException(status_code=404, detail="Recorded product inspection is not enabled.")
    retention_days = _retention_days()
    if not retention_days:
        raise HTTPException(
            status_code=503,
            detail="Recorded product inspection retention is not configured.",
        )
    return retention_days


def _require_participant(
    db: Session,
    *,
    row: RecordedProductInspection,
    current_user: User,
) -> MarketplaceRequest:
    request = _require_request_access(
        db,
        request_id=int(row.marketplace_request_id),
        current_user=current_user,
    )
    if int(current_user.id) not in {
        int(row.requesting_user_id),
        int(row.seller_user_id),
    }:
        raise HTTPException(status_code=404, detail="Inspection not found")
    if row.protected_trade_id:
        _require_trade_context(
            db,
            request=request,
            protected_trade_id=int(row.protected_trade_id),
            current_user=current_user,
            response_id=(int(row.source_response_id) if row.source_response_id else None),
            product_id=(int(row.product_id) if row.product_id else None),
        )
    return request


def _effective_media_status(row: RecordedProductInspection) -> str:
    if row.media_status in {"deleted", "deletion_failed", "preservation_hold"}:
        return str(row.media_status)
    if row.media_status == "available" and row.expires_at is not None:
        expires_at = row.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= datetime.now(timezone.utc):
            return "access_expired"
    return str(row.media_status or "unavailable")


def _inspection_out(row: RecordedProductInspection) -> RecordedProductInspectionOut:
    media_status = _effective_media_status(row)
    return RecordedProductInspectionOut(
        id=int(row.id),
        marketplace_request_id=int(row.marketplace_request_id),
        source_response_id=(int(row.source_response_id) if row.source_response_id else None),
        product_id=(int(row.product_id) if row.product_id else None),
        protected_trade_id=(int(row.protected_trade_id) if row.protected_trade_id else None),
        requesting_user_id=int(row.requesting_user_id),
        seller_user_id=int(row.seller_user_id),
        client_request_id=str(row.client_request_id),
        instruction=row.instruction,
        status=str(row.status),
        media_status=media_status,
        media_url=(
            f"/protected-sales/inspections/{int(row.id)}/media"
            if media_status == "available" and row.storage_key
            else None
        ),
        original_filename=row.original_filename,
        mime_type=row.mime_type,
        byte_size=row.byte_size,
        duration_seconds=(float(row.duration_seconds) if row.duration_seconds is not None else None),
        sha256=row.sha256,
        submitted_at=row.submitted_at,
        decided_at=row.decided_at,
        expires_at=row.expires_at,
        created_at=row.created_at,
    )


def _add_event(
    db: Session,
    *,
    inspection_id: int,
    actor_user_id: int | None,
    event_type: str,
    detail: str | None = None,
) -> None:
    db.add(
        RecordedProductInspectionEvent(
            inspection_id=int(inspection_id),
            actor_user_id=(int(actor_user_id) if actor_user_id is not None else None),
            event_type=event_type,
            detail=detail,
        )
    )


def _inspection_notification(
    db: Session,
    *,
    user_id: int,
    title: str,
    message: str,
    request_id: int,
):
    from app.services.notification_service import create_notification

    return create_notification(
        db,
        user_id=int(user_id),
        kind="protected_sales_inspection",
        title=title,
        message=message,
        action_url=f"/app/demand-box?demand_id={int(request_id)}",
        action_label="Open conversation",
        commit=False,
    )


def _inspection_conversation_marker(*, inspection_id: int, kind: str) -> str:
    return (
        f'{RECORDED_INSPECTION_CONVERSATION_PREFIX}{{"inspectionId":{int(inspection_id)},'
        f'"kind":"{str(kind)}"}}'
    )


def _ensure_inspection_conversation_card(
    db: Session,
    *,
    request: MarketplaceRequest,
    inspection: RecordedProductInspection,
    author_user_id: int,
    recipient_user_id: int,
    kind: str,
) -> MarketplaceRequestResponse:
    marker = _inspection_conversation_marker(
        inspection_id=int(inspection.id),
        kind=kind,
    )
    existing = (
        db.query(MarketplaceRequestResponse)
        .filter(
            MarketplaceRequestResponse.author_user_id == int(author_user_id),
            MarketplaceRequestResponse.client_response_id == marker,
        )
        .first()
    )
    if existing:
        return existing
    conversation = ensure_private_conversation(db, request=request)
    row = MarketplaceRequestResponse(
        marketplace_request_id=int(request.id),
        private_conversation_id=(int(conversation.id) if conversation else None),
        author_user_id=int(author_user_id),
        recipient_user_id=int(recipient_user_id),
        client_response_id=marker,
        text=marker,
        show_sender_photo=False,
        delivered_at=datetime.now(timezone.utc),
    )
    db.add(row)
    db.flush()
    return row


def _seller_for_request(
    db: Session,
    *,
    request: MarketplaceRequest,
    response: MarketplaceRequestResponse | None,
    current_user_id: int,
) -> int:
    if int(request.user_id) != int(current_user_id):
        raise HTTPException(status_code=403, detail="Only the buyer can request an inspection.")
    if response is not None:
        if int(response.marketplace_request_id) != int(request.id):
            raise HTTPException(status_code=404, detail="Conversation not found")
        if int(current_user_id) not in {
            int(response.author_user_id),
            int(response.recipient_user_id),
        }:
            raise HTTPException(status_code=404, detail="Conversation not found")
        seller_id = (
            int(response.recipient_user_id)
            if int(response.author_user_id) == int(current_user_id)
            else int(response.author_user_id)
        )
    else:
        seller_id = int(getattr(request, "direct_recipient_user_id", 0) or 0)
    if seller_id <= 0 or seller_id == int(current_user_id) or db.get(User, seller_id) is None:
        raise HTTPException(status_code=409, detail="A specific seller conversation is required.")
    return seller_id


def _require_trade_context(
    db: Session,
    *,
    request: MarketplaceRequest,
    protected_trade_id: int,
    current_user: User,
    response_id: int | None = None,
    product_id: int | None = None,
) -> ProtectedTradeRecord:
    trade = db.get(ProtectedTradeRecord, int(protected_trade_id))
    if trade is None:
        raise HTTPException(status_code=404, detail="Trade context is not part of this conversation.")

    buyer_id = int(getattr(trade, "buyer_user_id", 0) or 0)
    seller_id = int(getattr(trade, "seller_user_id", 0) or 0)
    request_participants = {
        int(getattr(request, "user_id", 0) or 0),
        int(getattr(request, "direct_recipient_user_id", 0) or 0),
    }
    if (
        not buyer_id
        or not seller_id
        or int(current_user.id) not in {buyer_id, seller_id}
        or {buyer_id, seller_id} != request_participants
    ):
        raise HTTPException(status_code=404, detail="Trade context is not part of this conversation.")
    if product_id is not None and int(getattr(trade, "product_id", 0) or 0) != int(product_id):
        raise HTTPException(status_code=404, detail="Trade context is not part of this conversation.")

    trade_response_id = int(getattr(trade, "source_demand_response_id", 0) or 0)
    if trade_response_id:
        source_response = db.get(MarketplaceRequestResponse, trade_response_id)
        if (
            source_response is None
            or int(source_response.marketplace_request_id) != int(request.id)
            or int(source_response.author_user_id) != seller_id
            or int(source_response.recipient_user_id) != buyer_id
            or (response_id is not None and int(response_id) != trade_response_id)
        ):
            raise HTTPException(status_code=404, detail="Trade context is not part of this conversation.")
    elif response_id is not None:
        conversation_response = db.get(MarketplaceRequestResponse, int(response_id))
        if (
            conversation_response is None
            or int(conversation_response.marketplace_request_id) != int(request.id)
            or {
                int(conversation_response.author_user_id),
                int(conversation_response.recipient_user_id),
            } != {buyer_id, seller_id}
        ):
            raise HTTPException(status_code=404, detail="Trade context is not part of this conversation.")
    else:
        meta = trade.meta if isinstance(trade.meta, dict) else {}
        source = str(meta.get("source") or "").strip().lower()
        conversation_request_id = int(meta.get("conversation_request_id") or 0)
        source_demand_id = int(meta.get("source_demand_id") or 0)
        if source == "general_chat_conversation":
            bound_request_id = conversation_request_id
        elif source == "demand_supply_match":
            bound_request_id = source_demand_id
        else:
            bound_request_id = 0
        if bound_request_id != int(request.id):
            raise HTTPException(status_code=404, detail="Trade context is not part of this conversation.")
    return trade


def _bound_row_is_visible(
    db: Session,
    *,
    request: MarketplaceRequest,
    row: RecordedProductInspection,
    current_user: User,
) -> bool:
    try:
        _require_trade_context(
            db,
            request=request,
            protected_trade_id=int(row.protected_trade_id),
            current_user=current_user,
            response_id=(int(row.source_response_id) if row.source_response_id else None),
            product_id=(int(row.product_id) if row.product_id else None),
        )
    except HTTPException:
        return False
    return True


@router.post("/requests", response_model=RecordedProductInspectionOut, status_code=201)
def create_inspection_request(
    payload: RecordedProductInspectionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_feature_enabled()
    request = _require_request_access(
        db,
        request_id=int(payload.request_id),
        current_user=current_user,
    )
    response = (
        db.get(MarketplaceRequestResponse, int(payload.response_id))
        if payload.response_id is not None
        else None
    )
    seller_id = _seller_for_request(
        db,
        request=request,
        response=response,
        current_user_id=int(current_user.id),
    )
    if payload.product_id is not None:
        product = db.get(MarketplaceProduct, int(payload.product_id))
        if (
            product is None
            or int(getattr(product, "seller_user_id", 0) or 0) != seller_id
            or int(getattr(product, "clan_id", 0) or 0) != int(getattr(request, "clan_id", 0) or 0)
        ):
            raise HTTPException(status_code=404, detail="Product is not part of this seller context.")
    if payload.protected_trade_id is not None:
        trade = _require_trade_context(
            db,
            request=request,
            protected_trade_id=int(payload.protected_trade_id),
            current_user=current_user,
            response_id=(int(response.id) if response is not None else None),
            product_id=(int(payload.product_id) if payload.product_id is not None else None),
        )

    existing = (
        db.query(RecordedProductInspection)
        .filter(
            RecordedProductInspection.requesting_user_id == int(current_user.id),
            RecordedProductInspection.client_request_id == payload.client_request_id.strip(),
        )
        .first()
    )
    if existing:
        if int(existing.marketplace_request_id) != int(request.id):
            raise HTTPException(status_code=409, detail="Inspection request key is already in use.")
        if (
            int(existing.protected_trade_id or 0) != int(payload.protected_trade_id or 0)
            or int(existing.source_response_id or 0) != int(response.id if response is not None else 0)
        ):
            raise HTTPException(status_code=409, detail="Inspection request key is already in use for another transaction.")
        _ensure_inspection_conversation_card(
            db,
            request=request,
            inspection=existing,
            author_user_id=int(existing.requesting_user_id),
            recipient_user_id=int(existing.seller_user_id),
            kind="request",
        )
        db.commit()
        return _inspection_out(existing)

    row = RecordedProductInspection(
        marketplace_request_id=int(request.id),
        source_response_id=(int(response.id) if response is not None else None),
        product_id=(int(payload.product_id) if payload.product_id is not None else None),
        protected_trade_id=(int(payload.protected_trade_id) if payload.protected_trade_id is not None else None),
        requesting_user_id=int(current_user.id),
        seller_user_id=seller_id,
        client_request_id=payload.client_request_id.strip(),
        instruction=(payload.instruction.strip() if payload.instruction else None),
        status="requested",
        media_status="unavailable",
    )
    db.add(row)
    db.flush()
    _add_event(
        db,
        inspection_id=int(row.id),
        actor_user_id=int(current_user.id),
        event_type="requested",
        detail="Product inspection requested.",
    )
    _ensure_inspection_conversation_card(
        db,
        request=request,
        inspection=row,
        author_user_id=int(row.requesting_user_id),
        recipient_user_id=int(row.seller_user_id),
        kind="request",
    )
    notification = _inspection_notification(
        db,
        user_id=seller_id,
        title="Product inspection requested",
        message="A buyer requested a short product inspection in your protected conversation.",
        request_id=int(request.id),
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(RecordedProductInspection)
            .filter(
                RecordedProductInspection.requesting_user_id == int(current_user.id),
                RecordedProductInspection.client_request_id == payload.client_request_id.strip(),
            )
            .first()
        )
        if existing:
            _ensure_inspection_conversation_card(
                db,
                request=request,
                inspection=existing,
                author_user_id=int(existing.requesting_user_id),
                recipient_user_id=int(existing.seller_user_id),
                kind="request",
            )
            db.commit()
            return _inspection_out(existing)
        raise
    from app.services.notification_service import dispatch_notification_channels

    dispatch_notification_channels(db, notification)
    db.refresh(row)
    return _inspection_out(row)


@router.get("/{inspection_id}", response_model=RecordedProductInspectionOut)
def get_inspection(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_feature_enabled()
    row = db.get(RecordedProductInspection, int(inspection_id))
    if not row:
        raise HTTPException(status_code=404, detail="Inspection not found")
    _require_participant(db, row=row, current_user=current_user)
    return _inspection_out(row)


@router.get("/requests/{request_id}", response_model=list[RecordedProductInspectionOut])
def list_inspections(
    request_id: int,
    protected_trade_id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_feature_enabled()
    request = _require_request_access(
        db,
        request_id=int(request_id),
        current_user=current_user,
    )
    if protected_trade_id is not None:
        _require_trade_context(
            db,
            request=request,
            protected_trade_id=int(protected_trade_id),
            current_user=current_user,
        )
    query = (
        db.query(RecordedProductInspection)
        .filter(RecordedProductInspection.marketplace_request_id == int(request.id))
        .filter(
            (RecordedProductInspection.requesting_user_id == int(current_user.id))
            | (RecordedProductInspection.seller_user_id == int(current_user.id))
        )
    )
    if protected_trade_id is not None:
        query = query.filter(
            RecordedProductInspection.protected_trade_id == int(protected_trade_id)
        )
    rows = query.order_by(
        RecordedProductInspection.created_at.asc(), RecordedProductInspection.id.asc()
    ).all()
    rows = [
        row
        for row in rows
        if not row.protected_trade_id
        or _bound_row_is_visible(
            db,
            request=request,
            row=row,
            current_user=current_user,
        )
    ]
    return [_inspection_out(row) for row in rows]


@router.post("/{inspection_id}/recording", response_model=RecordedProductInspectionOut)
async def submit_inspection_recording(
    inspection_id: int,
    capture_mode: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    retention_days = _require_feature_enabled()
    if capture_mode.strip().lower() != "browser_mediarecorder":
        raise HTTPException(
            status_code=400,
            detail="Inspection recordings must come from the browser recording flow.",
        )
    row = (
        db.query(RecordedProductInspection)
        .filter(RecordedProductInspection.id == int(inspection_id))
        .with_for_update()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Inspection not found")
    _require_participant(db, row=row, current_user=current_user)
    if int(current_user.id) != int(row.seller_user_id):
        raise HTTPException(status_code=403, detail="Only the seller can submit the inspection recording.")
    if row.status != "requested":
        raise HTTPException(status_code=409, detail="This inspection is no longer awaiting a recording.")

    stored = await store_recorded_inspection_media(file)
    try:
        content_path = recorded_inspection_media_path(stored.storage_key)
        digest = hashlib.sha256(content_path.read_bytes()).hexdigest()
        now = datetime.now(timezone.utc)
        row.status = "submitted"
        row.media_status = "available"
        row.storage_key = stored.storage_key
        row.original_filename = stored.original_filename
        row.mime_type = stored.mime_type
        row.byte_size = stored.byte_size
        row.duration_seconds = stored.duration_seconds
        row.sha256 = digest
        row.submitted_by_user_id = int(current_user.id)
        row.submitted_at = now
        row.expires_at = now + timedelta(days=retention_days)
        _add_event(
            db,
            inspection_id=int(row.id),
            actor_user_id=int(current_user.id),
            event_type="submitted",
            detail="Inspection recording submitted.",
        )
        _ensure_inspection_conversation_card(
            db,
            request=(
                db.get(MarketplaceRequest, int(row.marketplace_request_id))
                or _require_request_access(
                    db,
                    request_id=int(row.marketplace_request_id),
                    current_user=current_user,
                )
            ),
            inspection=row,
            author_user_id=int(row.seller_user_id),
            recipient_user_id=int(row.requesting_user_id),
            kind="response",
        )
        notification = _inspection_notification(
            db,
            user_id=int(row.requesting_user_id),
            title="Product inspection recording ready",
            message="The seller submitted a protected product inspection recording for your review.",
            request_id=int(row.marketplace_request_id),
        )
        db.commit()
    except Exception:
        db.rollback()
        delete_recorded_inspection_media(stored.storage_key)
        raise
    from app.services.notification_service import dispatch_notification_channels

    dispatch_notification_channels(db, notification)
    db.refresh(row)
    return _inspection_out(row)


@router.post("/{inspection_id}/cancel", response_model=RecordedProductInspectionOut)
def cancel_inspection(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_feature_enabled()
    row = (
        db.query(RecordedProductInspection)
        .filter(RecordedProductInspection.id == int(inspection_id))
        .with_for_update()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Inspection not found")
    _require_participant(db, row=row, current_user=current_user)
    if int(current_user.id) != int(row.requesting_user_id):
        raise HTTPException(status_code=403, detail="Only the requesting member can cancel this request.")
    if row.status != "requested":
        raise HTTPException(status_code=409, detail="Only a pending inspection can be cancelled.")
    row.status = "cancelled"
    row.decided_at = datetime.now(timezone.utc)
    _add_event(
        db,
        inspection_id=int(row.id),
        actor_user_id=int(current_user.id),
        event_type="cancelled",
        detail="Inspection request cancelled before recording.",
    )
    notification = _inspection_notification(
        db,
        user_id=int(row.seller_user_id),
        title="Video evidence request cancelled",
        message="The requester cancelled the pending protected video evidence request.",
        request_id=int(row.marketplace_request_id),
    )
    db.commit()
    from app.services.notification_service import dispatch_notification_channels

    dispatch_notification_channels(db, notification)
    db.refresh(row)
    return _inspection_out(row)


@router.post("/{inspection_id}/accept", response_model=RecordedProductInspectionOut)
def accept_inspection(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_feature_enabled()
    row = (
        db.query(RecordedProductInspection)
        .filter(RecordedProductInspection.id == int(inspection_id))
        .with_for_update()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Inspection not found")
    _require_participant(db, row=row, current_user=current_user)
    if int(current_user.id) != int(row.requesting_user_id):
        raise HTTPException(status_code=403, detail="Only the requesting buyer can accept an inspection.")
    if row.status != "submitted" or _effective_media_status(row) != "available":
        raise HTTPException(status_code=409, detail="Only an available submitted inspection can be accepted.")
    row.status = "accepted"
    row.accepted_by_user_id = int(current_user.id)
    row.decided_at = datetime.now(timezone.utc)
    _add_event(
        db,
        inspection_id=int(row.id),
        actor_user_id=int(current_user.id),
        event_type="accepted",
        detail="Inspection evidence accepted by the buyer.",
    )
    notification = _inspection_notification(
        db,
        user_id=int(row.seller_user_id),
        title="Product inspection accepted",
        message="The buyer accepted the protected product inspection recording.",
        request_id=int(row.marketplace_request_id),
    )
    db.commit()
    from app.services.notification_service import dispatch_notification_channels

    dispatch_notification_channels(db, notification)
    db.refresh(row)
    return _inspection_out(row)


@router.post("/{inspection_id}/reject", response_model=RecordedProductInspectionOut)
def reject_inspection(
    inspection_id: int,
    payload: RecordedProductInspectionDecision | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_feature_enabled()
    row = (
        db.query(RecordedProductInspection)
        .filter(RecordedProductInspection.id == int(inspection_id))
        .with_for_update()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Inspection not found")
    _require_participant(db, row=row, current_user=current_user)
    if int(current_user.id) != int(row.requesting_user_id):
        raise HTTPException(status_code=403, detail="Only the requesting buyer can reject an inspection.")
    if row.status != "submitted":
        raise HTTPException(status_code=409, detail="Only a submitted inspection can be rejected.")
    row.status = "rejected"
    row.rejection_reason = (payload.reason.strip() if payload and payload.reason else None)
    row.decided_at = datetime.now(timezone.utc)
    _add_event(
        db,
        inspection_id=int(row.id),
        actor_user_id=int(current_user.id),
        event_type="rejected",
        detail="Inspection evidence rejected by the buyer.",
    )
    notification = _inspection_notification(
        db,
        user_id=int(row.seller_user_id),
        title="Product inspection needs another view",
        message="The buyer requested another protected product inspection recording.",
        request_id=int(row.marketplace_request_id),
    )
    db.commit()
    from app.services.notification_service import dispatch_notification_channels

    dispatch_notification_channels(db, notification)
    db.refresh(row)
    return _inspection_out(row)


@router.get("/{inspection_id}/media")
def get_inspection_media(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_feature_enabled()
    row = db.get(RecordedProductInspection, int(inspection_id))
    if not row or not row.storage_key:
        raise HTTPException(status_code=404, detail="Inspection recording not found")
    _require_participant(db, row=row, current_user=current_user)
    if _effective_media_status(row) != "available":
        raise HTTPException(status_code=410, detail="Inspection recording is no longer available.")
    path = recorded_inspection_media_path(row.storage_key)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Inspection recording not found")
    return FileResponse(
        path=path,
        media_type=row.mime_type or "video/mp4",
        filename=(os.path.basename(row.original_filename) if row.original_filename else path.name),
        headers={
            "Cache-Control": "no-store, private",
            "X-Content-Type-Options": "nosniff",
        },
    )
