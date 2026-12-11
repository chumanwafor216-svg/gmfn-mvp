from __future__ import annotations

import hashlib
import hmac
import json
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterable, Optional
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import parse_qs, urlparse

from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.db.models import User, UserSettings
from app.db.notification_models import Notification, WhatsAppNotificationDelivery

WHATSAPP_SERIOUS_NOTIFICATION_KINDS = frozenset(
    {
        "activation",
        "approval_rejected",
        "approval_request",
        "approval_success",
        "community.meeting_reminder",
        "community_confirmation.outcome_updated",
        "community_confirmation.request_expired",
        "community_confirmation.request_to_respond",
        "community_member_witness.outcome_updated",
        "community_member_witness.request_to_respond",
        "community_verification.request_confirmation",
        "demand_response",
        "demand_tagged",
        "direct_chat_message",
        "guarantor.request",
        "loan.repaid",
        "loan_repayment",
        "member_credit_internal",
        "opportunity_relay.offer",
        "pipeline_credit_topup",
        "pool.deposit_confirmed",
        "pool_contribution",
        "participant_rosca.invitation",
        "public_discovery_guest_enquiry",
        "rosca.contribution_confirmed",
        "rosca.cycle_started",
        "rosca.payout_recorded",
        "rosca.round_ready",
        "support_case.admin_attachment",
        "support_case.admin_reply",
        "support_case.opened",
        "support_case.status_updated",
        "trust.region-review",
        "trust.verification-results",
    }
)
WHATSAPP_FALLBACK_NOTIFICATION_KINDS = WHATSAPP_SERIOUS_NOTIFICATION_KINDS
WHATSAPP_QUEUED = "queued"
WHATSAPP_SENDING = "sending"
WHATSAPP_SENT = "sent"
WHATSAPP_DELIVERED = "delivered"
WHATSAPP_READ = "read"
WHATSAPP_FAILED = "failed"
WHATSAPP_CANCELLED = "cancelled"


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _truthy(value: Any) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def _env(name: str) -> str:
    return str(os.getenv(name, "") or "").strip()


def whatsapp_fallback_kind(kind: Any) -> bool:
    return str(kind or "").strip().lower() in WHATSAPP_SERIOUS_NOTIFICATION_KINDS


def whatsapp_fallback_delay_seconds() -> int:
    raw = _env("GSN_WHATSAPP_FALLBACK_DELAY_SECONDS") or "300"
    try:
        value = int(raw)
    except ValueError:
        value = 300
    return max(0, min(value, 86400))


def whatsapp_sending_recovery_seconds() -> int:
    raw = _env("GSN_WHATSAPP_SENDING_RECOVERY_SECONDS") or "600"
    try:
        value = int(raw)
    except ValueError:
        value = 600
    return max(60, min(value, 86400))


def _normalise_phone(value: Any) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    if raw.startswith("+"):
        digits = "+" + "".join(char for char in raw[1:] if char.isdigit())
    else:
        digits = "".join(char for char in raw if char.isdigit())
    return digits if len(digits.lstrip("+")) >= 8 else ""


def _public_app_url() -> str:
    return (_env("GSN_PUBLIC_APP_URL") or _env("GMFN_FRONTEND_URL")).rstrip("/")


def _absolute_action_url(notification: Notification) -> str:
    action_url = str(notification.action_url or "/app/notifications").strip()
    if action_url.startswith("http://") or action_url.startswith("https://"):
        return action_url
    base = _public_app_url()
    return f"{base}/{action_url.lstrip('/')}" if base else action_url


def whatsapp_runtime_status() -> Dict[str, Any]:
    required = {
        "access_token": _env("GSN_WHATSAPP_ACCESS_TOKEN"),
        "phone_number_id": _env("GSN_WHATSAPP_PHONE_NUMBER_ID"),
        "template_name": _env("GSN_WHATSAPP_TEMPLATE_NAME"),
        "template_language": _env("GSN_WHATSAPP_TEMPLATE_LANGUAGE"),
        "graph_version": _env("GSN_WHATSAPP_GRAPH_VERSION"),
        "public_app_url": _public_app_url(),
    }
    missing = sorted(key for key, value in required.items() if not value)
    return {
        "configured": not missing,
        "missing": missing,
        "provider": "meta_cloud_api",
        "fallback_delay_seconds": whatsapp_fallback_delay_seconds(),
        "enabled_by_loop": _truthy(os.getenv("GSN_ENABLE_WHATSAPP_FALLBACK_LOOP")),
    }


def user_can_receive_whatsapp_fallback(db: Session, user_id: int) -> bool:
    user = db.get(User, int(user_id))
    if not user or not _normalise_phone(getattr(user, "phone_e164", None)):
        return False
    if getattr(user, "phone_verified_at", None) is None:
        return False
    settings = (
        db.query(UserSettings)
        .filter(UserSettings.user_id == int(user_id))
        .first()
    )
    return bool(settings and getattr(settings, "whatsapp_alerts_enabled", False))


def _conversation_key(notification: Notification) -> str:
    action_url = str(notification.action_url or "").strip()
    query = parse_qs(urlparse(action_url).query)
    demand_id = (query.get("demand_id") or [""])[0].strip()
    if demand_id:
        return f"demand:{demand_id}"
    enquiry_id = (query.get("enquiry_id") or [""])[0].strip()
    if enquiry_id:
        return f"public-enquiry:{enquiry_id}"
    return f"url:{action_url}"


def _active_unread_delivery_for_conversation(
    db: Session,
    notification: Notification,
) -> Optional[WhatsAppNotificationDelivery]:
    active_statuses = (
        WHATSAPP_QUEUED,
        WHATSAPP_SENDING,
        WHATSAPP_SENT,
        WHATSAPP_DELIVERED,
        WHATSAPP_READ,
    )
    candidates = (
        db.query(WhatsAppNotificationDelivery)
        .join(Notification, Notification.id == WhatsAppNotificationDelivery.notification_id)
        .filter(
            WhatsAppNotificationDelivery.user_id == int(notification.user_id),
            WhatsAppNotificationDelivery.status.in_(active_statuses),
            Notification.is_read.is_(False),
        )
        .order_by(WhatsAppNotificationDelivery.created_at.asc())
        .all()
    )
    for delivery in candidates:
        candidate_notification = db.get(Notification, int(delivery.notification_id))
        if candidate_notification and _conversation_key(candidate_notification) == _conversation_key(notification):
            return delivery
    return None


def enqueue_whatsapp_fallback_for_notification(
    db: Session,
    notification: Notification,
) -> Optional[WhatsAppNotificationDelivery]:
    """Queue an opted-in Demand alert; never sends synchronously."""

    if not whatsapp_fallback_kind(notification.kind):
        return None

    user = (
        db.query(User)
        .filter(User.id == int(notification.user_id))
        .with_for_update()
        .first()
    )
    if not user or getattr(user, "phone_verified_at", None) is None:
        return None
    if getattr(getattr(db, "bind", None), "dialect", None) is not None and db.bind.dialect.name == "sqlite":
        db.query(User).filter(User.id == int(notification.user_id)).update(
            {User.phone_e164: User.phone_e164},
            synchronize_session=False,
        )
    phone = _normalise_phone(getattr(user, "phone_e164", None))
    if not phone:
        return None

    settings = (
        db.query(UserSettings)
        .filter(UserSettings.user_id == int(notification.user_id))
        .first()
    )
    if not settings or not bool(getattr(settings, "whatsapp_alerts_enabled", False)):
        return None

    existing = (
        db.query(WhatsAppNotificationDelivery)
        .filter(
            WhatsAppNotificationDelivery.notification_id == int(notification.id),
            WhatsAppNotificationDelivery.user_id == int(notification.user_id),
        )
        .first()
    )
    if existing:
        return existing

    existing_episode = _active_unread_delivery_for_conversation(db, notification)
    if existing_episode:
        return existing_episode

    now = _now_utc()
    row = WhatsAppNotificationDelivery(
        notification_id=int(notification.id),
        user_id=int(notification.user_id),
        recipient_phone_e164=phone,
        status=WHATSAPP_QUEUED,
        next_attempt_at=now + timedelta(seconds=whatsapp_fallback_delay_seconds()),
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def enqueue_whatsapp_fallbacks_for_unread_notifications(
    db: Session,
    *,
    user_id: Optional[int] = None,
    limit: int = 50,
) -> int:
    query = (
        db.query(Notification)
        .join(User, User.id == Notification.user_id)
        .join(UserSettings, UserSettings.user_id == Notification.user_id)
        .filter(
            Notification.is_read.is_(False),
            Notification.kind.in_(tuple(WHATSAPP_SERIOUS_NOTIFICATION_KINDS)),
            User.phone_verified_at.isnot(None),
            User.phone_e164.isnot(None),
            UserSettings.whatsapp_alerts_enabled.is_(True),
        )
    )
    if user_id is not None:
        query = query.filter(Notification.user_id == int(user_id))
    notifications = query.order_by(Notification.created_at.asc()).limit(max(1, min(int(limit), 200))).all()
    created = 0
    for notification in notifications:
        before = db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == int(notification.id),
            WhatsAppNotificationDelivery.user_id == int(notification.user_id),
        ).first()
        delivery = enqueue_whatsapp_fallback_for_notification(db, notification)
        if delivery is not None and before is None:
            created += 1
    return created


def _template_payload(notification: Notification, phone: str) -> Dict[str, Any]:
    return {
        "messaging_product": "whatsapp",
        "to": phone.lstrip("+"),
        "type": "template",
        "template": {
            "name": _env("GSN_WHATSAPP_TEMPLATE_NAME"),
            "language": {"code": _env("GSN_WHATSAPP_TEMPLATE_LANGUAGE")},
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {"type": "text", "text": "You have a message on GSN."},
                        {"type": "text", "text": "Open GSN to read it."},
                        {"type": "text", "text": _absolute_action_url(notification)[:800]},
                    ],
                }
            ],
        },
    }


def _send_meta_template(notification: Notification, phone: str) -> str:
    status = whatsapp_runtime_status()
    if not status["configured"]:
        raise RuntimeError("WhatsApp provider is not configured: " + ", ".join(status["missing"]))

    endpoint = (
        f"https://graph.facebook.com/{status['graph_version']}"
        f"/{status['phone_number_id']}/messages"
    )
    body = json.dumps(_template_payload(notification, phone)).encode("utf-8")
    request = Request(
        endpoint,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {status['access_token']}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urlopen(request, timeout=15) as response:
            raw = response.read().decode("utf-8")
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:1000]
        raise RuntimeError(f"Meta WhatsApp API returned HTTP {exc.code}: {detail}") from exc
    except URLError as exc:
        raise RuntimeError(f"Meta WhatsApp API request failed: {exc.reason}") from exc

    try:
        payload = json.loads(raw or "{}")
    except json.JSONDecodeError as exc:
        raise RuntimeError("Meta WhatsApp API returned invalid JSON") from exc
    messages = payload.get("messages") or []
    provider_id = str((messages[0] or {}).get("id") or "").strip() if messages else ""
    if not provider_id:
        raise RuntimeError("Meta WhatsApp API response did not include a message id")
    return provider_id


def _next_retry(now: datetime, attempt_count: int) -> datetime:
    delay = min(3600, max(60, 60 * (2 ** max(0, attempt_count - 1))))
    return now + timedelta(seconds=delay)


def dispatch_due_whatsapp_fallbacks(db: Session, *, limit: int = 50) -> Dict[str, int]:
    """Send due fallbacks without delaying the request that created the notification."""

    enqueue_whatsapp_fallbacks_for_unread_notifications(db, limit=limit)
    now = _now_utc()
    rows = (
        db.query(WhatsAppNotificationDelivery)
        .filter(
            or_(
                and_(
                    WhatsAppNotificationDelivery.status == WHATSAPP_QUEUED,
                    WhatsAppNotificationDelivery.next_attempt_at <= now,
                ),
                and_(
                    WhatsAppNotificationDelivery.status == WHATSAPP_SENDING,
                    WhatsAppNotificationDelivery.updated_at
                    <= now - timedelta(seconds=whatsapp_sending_recovery_seconds()),
                ),
            )
        )
        .order_by(WhatsAppNotificationDelivery.next_attempt_at.asc(), WhatsAppNotificationDelivery.id.asc())
        .limit(max(1, min(int(limit), 200)))
        .all()
    )
    result = {"claimed": 0, "sent": 0, "cancelled": 0, "failed": 0, "skipped": 0}
    status = whatsapp_runtime_status()

    for delivery in rows:
        notification = db.get(Notification, int(delivery.notification_id))
        if not notification or bool(notification.is_read):
            delivery.status = WHATSAPP_CANCELLED
            delivery.updated_at = now
            db.commit()
            result["cancelled"] += 1
            continue
        if not user_can_receive_whatsapp_fallback(db, int(delivery.user_id)):
            delivery.status = WHATSAPP_CANCELLED
            delivery.last_error = "recipient_not_opted_in_or_verified"
            delivery.updated_at = now
            db.commit()
            result["cancelled"] += 1
            continue
        if not status["configured"]:
            delivery.last_error = "provider_not_configured"
            delivery.next_attempt_at = _next_retry(now, int(delivery.attempt_count or 0) + 1)
            delivery.updated_at = now
            db.commit()
            result["skipped"] += 1
            continue

        recovery_cutoff = now - timedelta(seconds=whatsapp_sending_recovery_seconds())
        claimed = (
            db.query(WhatsAppNotificationDelivery)
            .filter(
                WhatsAppNotificationDelivery.id == int(delivery.id),
                or_(
                    and_(
                        WhatsAppNotificationDelivery.status == WHATSAPP_QUEUED,
                        WhatsAppNotificationDelivery.next_attempt_at <= now,
                    ),
                    and_(
                        WhatsAppNotificationDelivery.status == WHATSAPP_SENDING,
                        WhatsAppNotificationDelivery.updated_at <= recovery_cutoff,
                    ),
                ),
            )
            .update(
                {
                    WhatsAppNotificationDelivery.status: WHATSAPP_SENDING,
                    WhatsAppNotificationDelivery.attempt_count:
                        WhatsAppNotificationDelivery.attempt_count + 1,
                    WhatsAppNotificationDelivery.updated_at: now,
                },
                synchronize_session=False,
            )
        )
        if claimed != 1:
            continue
        db.commit()
        result["claimed"] += 1

        # Re-check after the claim so a read or opt-out already committed by
        # another request cannot turn into an external provider call.
        notification = db.get(Notification, int(delivery.notification_id))
        delivery = db.get(WhatsAppNotificationDelivery, int(delivery.id))
        if not notification or bool(notification.is_read) or not user_can_receive_whatsapp_fallback(
            db, int(delivery.user_id)
        ):
            delivery.status = WHATSAPP_CANCELLED
            delivery.last_error = (
                "notification_read" if notification and notification.is_read
                else "recipient_not_opted_in_or_verified"
            )
            delivery.updated_at = _now_utc()
            db.commit()
            result["cancelled"] += 1
            continue

        try:
            provider_id = _send_meta_template(notification, delivery.recipient_phone_e164)
        except Exception as exc:
            delivery.last_error = str(exc)[:2000]
            delivery.updated_at = _now_utc()
            if int(delivery.attempt_count) >= 3:
                delivery.status = WHATSAPP_FAILED
                delivery.failed_at = delivery.updated_at
                result["failed"] += 1
            else:
                delivery.status = WHATSAPP_QUEUED
                delivery.next_attempt_at = _next_retry(delivery.updated_at, int(delivery.attempt_count))
                result["failed"] += 1
            db.commit()
            continue

        delivery.status = WHATSAPP_SENT
        delivery.provider_message_id = provider_id
        delivery.sent_at = _now_utc()
        delivery.updated_at = delivery.sent_at
        delivery.last_error = None
        db.commit()
        result["sent"] += 1

    return result


def _webhook_signature_valid(body: bytes, signature: str) -> bool:
    secret = _env("GSN_WHATSAPP_APP_SECRET")
    if not secret or not signature.startswith("sha256="):
        return False
    expected = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(signature.split("=", 1)[1], expected)


def webhook_is_configured() -> bool:
    return bool(_env("GSN_WHATSAPP_VERIFY_TOKEN") and _env("GSN_WHATSAPP_APP_SECRET"))


def verify_webhook_signature(body: bytes, signature: str) -> bool:
    return _webhook_signature_valid(body, signature)


def _iter_statuses(payload: Dict[str, Any]) -> Iterable[Dict[str, Any]]:
    for entry in payload.get("entry") or []:
        for change in (entry or {}).get("changes") or []:
            value = (change or {}).get("value") or {}
            for status in value.get("statuses") or []:
                if isinstance(status, dict):
                    yield status


def apply_webhook_statuses(db: Session, payload: Dict[str, Any]) -> int:
    changed = 0
    now = _now_utc()
    for status_payload in _iter_statuses(payload):
        provider_id = str(status_payload.get("id") or "").strip()
        status = str(status_payload.get("status") or "").strip().lower()
        if not provider_id or status not in {WHATSAPP_SENT, WHATSAPP_DELIVERED, WHATSAPP_READ, WHATSAPP_FAILED}:
            continue
        row = (
            db.query(WhatsAppNotificationDelivery)
            .filter(WhatsAppNotificationDelivery.provider_message_id == provider_id)
            .first()
        )
        if not row:
            continue
        if row.status == WHATSAPP_CANCELLED:
            continue
        if row.status == WHATSAPP_READ and status != WHATSAPP_READ:
            continue
        if row.status == WHATSAPP_FAILED and status != WHATSAPP_FAILED:
            continue
        status_rank = {
            WHATSAPP_QUEUED: 1,
            WHATSAPP_SENDING: 2,
            WHATSAPP_SENT: 3,
            WHATSAPP_DELIVERED: 4,
            WHATSAPP_READ: 5,
        }
        if status != WHATSAPP_FAILED and status_rank.get(status, 0) < status_rank.get(row.status, 0):
            continue
        row.updated_at = now
        if status == WHATSAPP_DELIVERED:
            row.status = WHATSAPP_DELIVERED
            row.delivered_at = now
        elif status == WHATSAPP_READ:
            row.status = WHATSAPP_READ
            row.read_at = now
        elif status == WHATSAPP_FAILED:
            row.status = WHATSAPP_FAILED
            row.failed_at = now
            errors = status_payload.get("errors") or []
            row.last_error = json.dumps(errors[:2])[:2000]
        else:
            row.status = WHATSAPP_SENT
            row.sent_at = row.sent_at or now
        changed += 1
    if changed:
        db.commit()
    return changed


def masked_phone(value: Any) -> Optional[str]:
    phone = _normalise_phone(value)
    if not phone:
        return None
    return f"{phone[:4]}••••{phone[-3:]}"
