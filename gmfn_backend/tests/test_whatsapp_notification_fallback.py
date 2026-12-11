from __future__ import annotations

from datetime import datetime, timedelta, timezone
from threading import Barrier, Event, Thread

from app.db.database import SessionLocal
from app.db.models import User, UserSettings
from app.db.notification_models import Notification, WhatsAppNotificationDelivery
from app.services.notification_service import create_notification
from app.services.whatsapp_notification_service import (
    WHATSAPP_CANCELLED,
    WHATSAPP_DELIVERED,
    WHATSAPP_FAILED,
    WHATSAPP_READ,
    WHATSAPP_SENT,
    apply_webhook_statuses,
    dispatch_due_whatsapp_fallbacks,
    enqueue_whatsapp_fallback_for_notification,
    enqueue_whatsapp_fallbacks_for_unread_notifications,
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


def _create_general_chat_notification(db, user_id: int = 1, chat_id: int = 84) -> Notification:
    return create_notification(
        db,
        user_id=user_id,
        kind="direct_chat_message",
        title="New private chat message",
        message="Member One sent you a message.",
        action_url=f"/app/chat?chat_id={chat_id}",
        action_label="Open chat",
    )

def test_accepted_general_chat_message_queues_whatsapp_fallback():
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_general_chat_notification(db)
        delivery = db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification.id,
        ).one()
        assert delivery.status == "queued"
        assert delivery.recipient_phone_e164 == "+447700900123"
    finally:
        db.close()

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

def test_burst_for_one_unread_demand_conversation_queues_one_fallback():
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        first = create_notification(
            db,
            user_id=1,
            kind="demand_tagged",
            title="Demand update",
            message="First update.",
            action_url="/app/marketplace/demand-box?demand_id=77&focus=first",
            action_label="Open demand",
        )
        second = create_notification(
            db,
            user_id=1,
            kind="demand_tagged",
            title="Demand update",
            message="Second update.",
            action_url="/app/marketplace/demand-box?demand_id=77&focus=second",
            action_label="Open demand",
        )
        deliveries = db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.user_id == 1,
        ).all()
        assert len(deliveries) == 1
        assert deliveries[0].notification_id == first.id
        assert second.id != first.id

        third = create_notification(
            db,
            user_id=1,
            kind="demand_tagged",
            title="Another demand update",
            message="A separate demand has an update.",
            action_url="/app/marketplace/demand-box?demand_id=78",
            action_label="Open demand",
        )
        deliveries = db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.user_id == 1,
        ).order_by(WhatsAppNotificationDelivery.id.asc()).all()
        assert len(deliveries) == 2
        assert deliveries[1].notification_id == third.id
        duplicate = enqueue_whatsapp_fallback_for_notification(db, second)
        assert duplicate.id == deliveries[0].id
        assert db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.user_id == 1,
        ).count() == 2
    finally:
        db.close()


def test_opt_in_backfills_existing_unread_demand_notification():
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        settings = db.query(UserSettings).filter(UserSettings.user_id == 1).one()
        settings.whatsapp_alerts_enabled = False
        db.commit()
        notification = _create_demand_notification(db)
        assert db.query(WhatsAppNotificationDelivery).count() == 0
        settings.whatsapp_alerts_enabled = True
        db.commit()
        assert enqueue_whatsapp_fallbacks_for_unread_notifications(db, user_id=1) == 1
        delivery = db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification.id,
        ).one()
        assert delivery.status == "queued"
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

def test_opt_out_before_dispatch_cancels_queued_fallback(monkeypatch):
    monkeypatch.setenv("GSN_WHATSAPP_FALLBACK_DELAY_SECONDS", "0")
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_demand_notification(db)
        settings = db.query(UserSettings).filter(UserSettings.user_id == 1).one()
        settings.whatsapp_alerts_enabled = False
        db.commit()

        result = dispatch_due_whatsapp_fallbacks(db)
        delivery = db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification.id,
        ).one()
        assert result["cancelled"] == 1
        assert delivery.status == WHATSAPP_CANCELLED
        assert delivery.last_error == "recipient_not_opted_in_or_verified"
    finally:
        db.close()


def test_provider_failures_never_become_delivered(monkeypatch):
    for name, value in {
        "GSN_WHATSAPP_ACCESS_TOKEN": "token",
        "GSN_WHATSAPP_PHONE_NUMBER_ID": "123",
        "GSN_WHATSAPP_TEMPLATE_NAME": "gsn_demand_alert",
        "GSN_WHATSAPP_TEMPLATE_LANGUAGE": "en_GB",
        "GSN_WHATSAPP_GRAPH_VERSION": "v23.0",
        "GSN_PUBLIC_APP_URL": "https://gsn.example",
        "GSN_WHATSAPP_FALLBACK_DELAY_SECONDS": "0",
    }.items():
        monkeypatch.setenv(name, value)

    import app.services.whatsapp_notification_service as whatsapp_service

    def fail_send(notification, phone):
        raise RuntimeError("provider rejected test request")

    monkeypatch.setattr(whatsapp_service, "_send_meta_template", fail_send)
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_demand_notification(db)
        for _ in range(3):
            delivery = db.query(WhatsAppNotificationDelivery).filter(
                WhatsAppNotificationDelivery.notification_id == notification.id,
            ).one()
            delivery.next_attempt_at = datetime.now(timezone.utc) - timedelta(seconds=1)
            db.commit()
            dispatch_due_whatsapp_fallbacks(db)

        delivery = db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification.id,
        ).one()
        assert delivery.status == WHATSAPP_FAILED
        assert delivery.provider_message_id is None
        assert delivery.delivered_at is None
    finally:
        db.close()


def test_stale_sending_row_is_recovered_after_worker_restart(monkeypatch):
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
        lambda notification, phone: "wamid.recovered",
    )
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_demand_notification(db)
        delivery = db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification.id,
        ).one()
        delivery.status = "sending"
        delivery.updated_at = datetime.now(timezone.utc) - timedelta(minutes=11)
        notification_id = notification.id
        db.commit()
    finally:
        db.close()

    restarted_db = SessionLocal()
    try:
        result = dispatch_due_whatsapp_fallbacks(restarted_db)
        delivery = restarted_db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification_id,
        ).one()
        assert result["sent"] == 1
        assert delivery.status == WHATSAPP_SENT
        assert delivery.provider_message_id == "wamid.recovered"
    finally:
        restarted_db.close()


def _set_meta_test_environment(monkeypatch):
    for name, value in {
        "GSN_WHATSAPP_ACCESS_TOKEN": "token",
        "GSN_WHATSAPP_PHONE_NUMBER_ID": "123",
        "GSN_WHATSAPP_TEMPLATE_NAME": "gsn_demand_alert",
        "GSN_WHATSAPP_TEMPLATE_LANGUAGE": "en_GB",
        "GSN_WHATSAPP_GRAPH_VERSION": "v23.0",
        "GSN_PUBLIC_APP_URL": "https://gsn.example",
        "GSN_WHATSAPP_FALLBACK_DELAY_SECONDS": "0",
    }.items():
        monkeypatch.setenv(name, value)


def test_two_workers_only_one_claims_and_sends(monkeypatch):
    _set_meta_test_environment(monkeypatch)
    import app.services.whatsapp_notification_service as whatsapp_service

    provider_started = Event()
    release_provider = Event()
    calls = []

    def send(notification, phone):
        calls.append(notification.id)
        provider_started.set()
        assert release_provider.wait(5)
        return "wamid.one-worker"

    monkeypatch.setattr(whatsapp_service, "_send_meta_template", send)
    setup_db = SessionLocal()
    try:
        _seed_opted_in_user(setup_db)
        notification = _create_demand_notification(setup_db)
        delivery = db_delivery = setup_db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification.id,
        ).one()
        db_delivery.next_attempt_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        setup_db.commit()
        notification_id = notification.id
    finally:
        setup_db.close()

    results = []

    def worker():
        db = SessionLocal()
        try:
            results.append(dispatch_due_whatsapp_fallbacks(db))
        finally:
            db.close()

    first = Thread(target=worker)
    first.start()
    assert provider_started.wait(5)
    second = Thread(target=worker)
    second.start()
    second.join(5)
    release_provider.set()
    first.join(5)

    assert not first.is_alive()
    assert not second.is_alive()
    assert len(calls) == 1
    assert sum(result["sent"] for result in results) == 1
    assert sum(result["claimed"] for result in results) == 1
    verify_db = SessionLocal()
    try:
        delivery = verify_db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification_id,
        ).one()
        assert delivery.status == WHATSAPP_SENT
        assert delivery.attempt_count == 1
    finally:
        verify_db.close()


def test_concurrent_enqueue_for_one_conversation_creates_one_delivery():
    setup_db = SessionLocal()
    try:
        _seed_opted_in_user(setup_db)
        settings = setup_db.query(UserSettings).filter(UserSettings.user_id == 1).one()
        settings.whatsapp_alerts_enabled = False
        setup_db.commit()
        first = _create_demand_notification(setup_db)
        second = create_notification(
            setup_db,
            user_id=1,
            kind="demand_tagged",
            title="Another demand update",
            message="A second update.",
            action_url="/app/marketplace/demand-box?demand_id=42&focus=second",
            action_label="Open demand",
        )
        settings.whatsapp_alerts_enabled = True
        setup_db.commit()
        notification_ids = (first.id, second.id)
    finally:
        setup_db.close()

    barrier = Barrier(2)
    results = []

    def enqueue_in_worker(notification_id):
        db = SessionLocal()
        try:
            notification = db.get(Notification, notification_id)
            barrier.wait(5)
            results.append(enqueue_whatsapp_fallback_for_notification(db, notification))
        finally:
            db.close()

    workers = [Thread(target=enqueue_in_worker, args=(notification_id,)) for notification_id in notification_ids]
    for worker in workers:
        worker.start()
    for worker in workers:
        worker.join(5)

    assert all(not worker.is_alive() for worker in workers)
    verify_db = SessionLocal()
    try:
        deliveries = verify_db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.user_id == 1,
        ).all()
        assert len(deliveries) == 1
        assert deliveries[0].notification_id in notification_ids
    finally:
        verify_db.close()


def test_worker_crash_after_claim_is_recovered(monkeypatch):
    _set_meta_test_environment(monkeypatch)
    import app.services.whatsapp_notification_service as whatsapp_service

    def crash_after_claim(notification, phone):
        raise KeyboardInterrupt("simulated worker crash")

    monkeypatch.setattr(whatsapp_service, "_send_meta_template", crash_after_claim)
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_demand_notification(db)
        try:
            dispatch_due_whatsapp_fallbacks(db)
        except KeyboardInterrupt:
            pass
        delivery = db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification.id,
        ).one()
        assert delivery.status == "sending"
        assert delivery.attempt_count == 1
    finally:
        db.close()

    monkeypatch.setattr(
        whatsapp_service,
        "_send_meta_template",
        lambda notification, phone: "wamid.recovered-after-crash",
    )
    restarted_db = SessionLocal()
    try:
        delivery = restarted_db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification.id,
        ).one()
        delivery.updated_at = datetime.now(timezone.utc) - timedelta(minutes=11)
        restarted_db.commit()
        result = dispatch_due_whatsapp_fallbacks(restarted_db)
        assert result["sent"] == 1
        assert delivery.status == WHATSAPP_SENT
        assert delivery.attempt_count == 2
    finally:
        restarted_db.close()

def test_serious_policy_excludes_routine_and_chat_request_notifications():
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        serious = create_notification(
            db,
            user_id=1,
            kind="approval_request",
            title="Membership approval needed",
            message="A membership request needs your review.",
            action_url="/app/community/approvals",
            action_label="Review request",
        )
        create_notification(
            db,
            user_id=1,
            kind="demand_posted",
            title="New demand",
            message="A new demand was posted.",
            action_url="/app/marketplace/demand-box",
            action_label="Open DemandBox",
        )
        create_notification(
            db,
            user_id=1,
            kind="direct_chat_request",
            title="Chat request",
            message="A member wants to chat.",
            action_url="/app/chat",
            action_label="Review request",
        )
        deliveries = db.query(WhatsAppNotificationDelivery).all()
        assert len(deliveries) == 1
        assert deliveries[0].notification_id == serious.id
    finally:
        db.close()


def test_template_uses_generic_gsn_message(monkeypatch):
    monkeypatch.setenv("GSN_PUBLIC_APP_URL", "https://gsn.example")
    from app.services.whatsapp_notification_service import _template_payload

    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        notification = _create_demand_notification(db)
        payload = _template_payload(notification, "+447700900123")
        parameters = payload["template"]["components"][0]["parameters"]
        assert [item["text"] for item in parameters] == [
            "You have a message on GSN.",
            "Open GSN to read it.",
            "https://gsn.example/app/marketplace/demand-box?demand_id=42",
        ]
    finally:
        db.close()


def test_worker_backfills_serious_unread_notification(monkeypatch):
    monkeypatch.setenv("GSN_WHATSAPP_FALLBACK_DELAY_SECONDS", "0")
    db = SessionLocal()
    try:
        _seed_opted_in_user(db)
        settings = db.query(UserSettings).filter(UserSettings.user_id == 1).one()
        settings.whatsapp_alerts_enabled = False
        db.commit()
        notification = create_notification(
            db,
            user_id=1,
            kind="approval_request",
            title="Membership approval needed",
            message="A membership request needs your review.",
            action_url="/app/community/approvals",
            action_label="Review request",
        )
        settings.whatsapp_alerts_enabled = True
        db.commit()
        assert db.query(WhatsAppNotificationDelivery).count() == 0
        result = dispatch_due_whatsapp_fallbacks(db)
        assert result["skipped"] == 1
        assert db.query(WhatsAppNotificationDelivery).filter(
            WhatsAppNotificationDelivery.notification_id == notification.id,
        ).count() == 1
    finally:
        db.close()
