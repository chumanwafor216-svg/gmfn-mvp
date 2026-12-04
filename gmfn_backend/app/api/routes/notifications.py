from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.db.database import get_db
from app.db.models import User, UserSettings
from app.services.notification_service import (
    NOTIFICATION_VISIBLE_LIMIT_DEFAULT,
    ensure_join_review_notifications,
    get_unread_count,
    list_my_notifications,
    mark_all_notifications_read,
    mark_notification_read,
    seed_assistance_notifications,
)

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("/whatsapp/webhook")
def verify_whatsapp_webhook(
    mode: str = Query("", alias="hub.mode"),
    verify_token: str = Query("", alias="hub.verify_token"),
    challenge: str = Query("", alias="hub.challenge"),
):
    """Meta webhook handshake; no WhatsApp messages are sent by this route."""

    import os

    expected = str(os.getenv("GSN_WHATSAPP_VERIFY_TOKEN", "") or "").strip()
    if mode == "subscribe" and expected and verify_token == expected:
        return Response(content=challenge, media_type="text/plain")
    raise HTTPException(status_code=403, detail="WhatsApp webhook verification failed")


@router.post("/whatsapp/webhook")
async def receive_whatsapp_webhook(
    request: Request,
    x_hub_signature_256: str | None = Header(None, alias="X-Hub-Signature-256"),
    db: Session = Depends(get_db),
):
    from app.services.whatsapp_notification_service import (
        apply_webhook_statuses,
        verify_webhook_signature,
        webhook_is_configured,
    )

    if not webhook_is_configured():
        raise HTTPException(status_code=503, detail="WhatsApp webhook is not configured")
    body = await request.body()
    if not verify_webhook_signature(body, str(x_hub_signature_256 or "")):
        raise HTTPException(status_code=403, detail="Invalid WhatsApp webhook signature")
    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid WhatsApp webhook JSON") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Invalid WhatsApp webhook payload")
    return {"ok": True, "updated": apply_webhook_statuses(db, payload)}


@router.get("/whatsapp/status")
def whatsapp_notification_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.services.whatsapp_notification_service import (
        masked_phone,
        whatsapp_runtime_status,
    )

    settings = (
        db.query(UserSettings)
        .filter(UserSettings.user_id == int(current_user.id))
        .first()
    )
    return {
        "enabled": bool(settings and getattr(settings, "whatsapp_alerts_enabled", False)),
        "eligible": bool(
            getattr(current_user, "phone_e164", None)
            and getattr(current_user, "phone_verified_at", None) is not None
        ),
        "phone": masked_phone(getattr(current_user, "phone_e164", None)),
        "provider": whatsapp_runtime_status(),
    }


@router.get("/me")
def my_notifications(
    limit: int = Query(NOTIFICATION_VISIBLE_LIMIT_DEFAULT, ge=1, le=200),
    unread_only: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ensure_join_review_notifications(
        db,
        reviewer_user=current_user,
    )
    return list_my_notifications(
        db,
        user_id=int(current_user.id),
        limit=int(limit),
        unread_only=bool(unread_only),
    )


@router.get("/me/unread-count")
def my_unread_count(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ensure_join_review_notifications(
        db,
        reviewer_user=current_user,
    )
    return get_unread_count(
        db,
        user_id=int(current_user.id),
    )


@router.post("/me/read-all")
def read_all_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return mark_all_notifications_read(
        db,
        user_id=int(current_user.id),
    )


@router.post("/me/{notification_id}/read")
def read_notification(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        row = mark_notification_read(
            db,
            user_id=int(current_user.id),
            notification_id=int(notification_id),
        )
        return {
            "id": int(row.id),
            "is_read": bool(row.is_read),
            "read_at": row.read_at.isoformat() if row.read_at else None,
        }
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/me/seed-assistant")
def seed_my_assistant_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return seed_assistance_notifications(
        db,
        user_id=int(current_user.id),
    )
