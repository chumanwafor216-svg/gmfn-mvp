from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.db.database import SessionLocal
from app.db.models import User, UserSettings
from app.db.notification_models import Notification, WhatsAppNotificationDelivery
from app.services.notification_service import create_notification
from app.services.whatsapp_notification_service import (
    WHATSAPP_CANCELLED,
    WHATSAPP_DELIVERED,
    WHATSAPP_READ,
    WHATSAPP_SENT,
    apply_webhook_statuses,
    dispatch_due_whatsapp_fallbacks,
)


def _seed_opted_in_user(db, user_id: int = 1) -> User:
    user = User(
        id=user_id,
        email=f"wa-{user_id}@example.com",
        hashed_password="hashed",
        phone_e164="+447700900123",
        phone_verified_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.flush()
    db.add(UserSettings(user_id=user_id, whatsapp_alerts_enabled=True))
    db.commit()
    return user


def _create_demand_notification(db, user_id: int = 1) -> Notification:
    return create_notification(
        db,
        user_id=user_id,
        kind="demand_response",
        title="New DemandBox reply",
        message="A seller replied to your beans request.",
        action_url="/app/marketplace/demand-box?demand_id=42",
        action_label="Open reply",
    )


def test_demand_notification_queues_only_for_verified_opt_in_user(monkeypatch):
    monkeypatch.setenv("GSN_WHATSAPP_FALLBACK_DELAY_SECONDS", "0")
    for name in (
        "GSN_WHATSAPP_ACCESS_TOKEN",
        "GSN_WHATSAPP_PHONE_NUMBER_ID",
        "GSN_WHATSAPP_TEMPLATE_NAME",
        "GSN_WHATSAPP_TEMPLATE_LANGUAGE",
        "GSN_WHATSAPP_GRAPH_VERSION",
        "GSN_PUBLIC_APP_URL",
    ):
        monkeypatch.delenv(name, raising=False)

    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_demand_notification(db)
        delivery = (
            db.query(WhatsAppNotificationDelivery)
            .filter(WhatsAppNotificationDelivery.notification_id == notification.id)
            .one()
        )
        assert delivery.status == "queued"
        result = dispatch_due_whatsapp_fallbacks(db)
        assert result["skipped"] == 1
        assert delivery.status == "queued"
        assert delivery.last_error == "provider_not_configured"
    finally:
        db.close()


def test_read_notification_cancels_due_whatsapp_fallback(monkeypatch):
    monkeypatch.setenv("GSN_WHATSAPP_FALLBACK_DELAY_SECONDS", "0")
    for name, value in {
        "GSN_WHATSAPP_ACCESS_TOKEN": "token",
        "GSN_WHATSAPP_PHONE_NUMBER_ID": "123",
        "GSN_WHATSAPP_TEMPLATE_NAME": "gsn_demand_alert",
        "GSN_WHATSAPP_TEMPLATE_LANGUAGE": "en_GB",
        "GSN_WHATSAPP_GRAPH_VERSION": "v23.0",
        "GSN_PUBLIC_APP_URL": "https://gsn.example",
    }.items():
        monkeypatch.setenv(name, value)

    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_demand_notification(db)
        notification.is_read = True
        db.commit()
        result = dispatch_due_whatsapp_fallbacks(db)
        assert result["cancelled"] == 1
        delivery = (
            db.query(WhatsAppNotificationDelivery)
            .filter(WhatsAppNotificationDelivery.notification_id == notification.id)
            .one()
        )
        assert delivery.status == WHATSAPP_CANCELLED
    finally:
        db.close()


def test_due_fallback_sends_once_and_records_provider_id(monkeypatch):
    for name, value in {
        "GSN_WHATSAPP_ACCESS_TOKEN": "token",
        "GSN_WHATSAPP_PHONE_NUMBER_ID": "123",
        "GSN_WHATSAPP_TEMPLATE_NAME": "gsn_demand_alert",
        "GSN_WHATSAPP_TEMPLATE_LANGUAGE": "en_GB",
        "GSN_WHATSAPP_GRAPH_VERSION": "v23.0",
        "GSN_PUBLIC_APP_URL": "https://gsn.example",
    }.items():
        monkeypatch.setenv(name, value)

    import app.services.whatsapp_notification_service as whatsapp_service

    monkeypatch.setattr(
        whatsapp_service,
        "_send_meta_template",
        lambda notification, phone: "wamid.test-123",
    )

    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_demand_notification(db)
        delivery = (
            db.query(WhatsAppNotificationDelivery)
            .filter(WhatsAppNotificationDelivery.notification_id == notification.id)
            .one()
        )
        delivery.next_attempt_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()
        result = dispatch_due_whatsapp_fallbacks(db)
        assert result["sent"] == 1
        db.refresh(delivery)
        assert delivery.status == WHATSAPP_SENT
        assert delivery.provider_message_id == "wamid.test-123"
        assert delivery.attempt_count == 1
    finally:
        db.close()
def test_webhook_statuses_do_not_regress_read_delivery():
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_demand_notification(db)
        delivery = (
            db.query(WhatsAppNotificationDelivery)
            .filter(WhatsAppNotificationDelivery.notification_id == notification.id)
            .one()
        )
        delivery.status = WHATSAPP_SENT
        delivery.provider_message_id = "wamid.status-order"
        db.commit()

        read_payload = {
            "entry": [
                {
                    "changes": [
                        {
                            "value": {
                                "statuses": [
                                    {"id": "wamid.status-order", "status": "read"}
                                ]
                            }
                        }
                    ]
                }
            ]
        }
        assert apply_webhook_statuses(db, read_payload) == 1
        db.refresh(delivery)
        assert delivery.status == WHATSAPP_READ

        delivered_payload = {
            "entry": [
                {
                    "changes": [
                        {
                            "value": {
                                "statuses": [
                                    {"id": "wamid.status-order", "status": "delivered"}
                                ]
                            }
                        }
                    ]
                }
            ]
        }
        assert apply_webhook_statuses(db, delivered_payload) == 0
        db.refresh(delivery)
        assert delivery.status == WHATSAPP_READ
    finally:
        db.close()