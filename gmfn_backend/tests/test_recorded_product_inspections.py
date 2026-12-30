import os
from types import SimpleNamespace
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from sqlalchemy import inspect, text

from app.api.routes import recorded_product_inspections as inspection_routes
from app.core.auth import get_current_user
from app.db.database import SessionLocal, engine
from app.db.models import (
    MarketplaceRequestResponse,
    RecordedProductInspection,
    RecordedProductInspectionEvent,
)
from app.db.notification_models import Notification
from app.main import app
from app.services.demand_media_service import (
    StoredDemandMedia,
    compact_expired_recorded_inspection_media,
    notify_expiring_recorded_inspections,
    recorded_inspection_media_path,
)
from app.services import demand_media_service
from app.services.notification_service import notification_attention_actionable


def _seed_conversation() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users
                    (id, email, hashed_password, display_name, role, gmfn_id)
                VALUES
                    (1, 'inspection-buyer@example.com', 'hashed', 'Buyer', 'member', 'GSN-U-INSPECTION-BUYER'),
                    (2, 'inspection-seller@example.com', 'hashed', 'Seller', 'member', 'GSN-U-INSPECTION-SELLER'),
                    (3, 'inspection-outsider@example.com', 'hashed', 'Outsider', 'member', 'GSN-U-INSPECTION-OUTSIDER')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_requests
                    (id, user_id, conversation_kind, direct_recipient_user_id,
                     direct_status, title, status, created_at)
                VALUES
                    (1, 1, 'general_chat', 2, 'accepted',
                     'Inspection test chat', 'open', CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_request_responses
                    (id, marketplace_request_id, author_user_id, recipient_user_id,
                     client_response_id, text, show_sender_photo, created_at)
                VALUES
                    (1, 1, 1, 2, 'inspection-message-0001', 'Please inspect this item', 0, CURRENT_TIMESTAMP)
                """
            )
        )


def _seed_second_seller_conversations() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users
                    (id, email, hashed_password, display_name, role, gmfn_id)
                VALUES
                    (4, 'inspection-seller-two@example.com', 'hashed', 'Seller Two', 'member', 'GSN-U-INSPECTION-SELLER-TWO'),
                    (5, 'inspection-seller-three@example.com', 'hashed', 'Seller Three', 'member', 'GSN-U-INSPECTION-SELLER-THREE')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_requests
                    (id, user_id, conversation_kind, direct_recipient_user_id,
                     direct_status, title, status, created_at)
                VALUES
                    (2, 1, 'general_chat', 4, 'accepted',
                     'Second seller inspection chat', 'open', CURRENT_TIMESTAMP),
                    (3, 1, 'general_chat', 5, 'accepted',
                     'Third seller inspection chat', 'open', CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_request_responses
                    (id, marketplace_request_id, author_user_id, recipient_user_id,
                     client_response_id, text, show_sender_photo, created_at)
                VALUES
                    (2, 2, 1, 4, 'inspection-message-0002', 'Please inspect seller two item', 0, CURRENT_TIMESTAMP),
                    (3, 3, 1, 5, 'inspection-message-0003', 'Please inspect seller three item', 0, CURRENT_TIMESTAMP)
                """
            )
        )


@pytest.fixture()
def acting_user():
    users = {
        1: type("UserStub", (), {"id": 1, "role": "member"})(),
        2: type("UserStub", (), {"id": 2, "role": "member"})(),
        3: type("UserStub", (), {"id": 3, "role": "member"})(),
        4: type("UserStub", (), {"id": 4, "role": "member"})(),
        5: type("UserStub", (), {"id": 5, "role": "member"})(),
    }
    selected = {"user": users[1]}

    def current_user():
        return selected["user"]

    app.dependency_overrides[get_current_user] = current_user
    old_enabled = os.environ.get("GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED")
    old_retention = os.environ.get("GMFN_RECORDED_INSPECTION_RETENTION_DAYS")
    os.environ["GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED"] = "true"
    os.environ["GMFN_RECORDED_INSPECTION_RETENTION_DAYS"] = "7"

    def select(user_id: int) -> None:
        selected["user"] = users[user_id]

    yield select
    if old_enabled is None:
        os.environ.pop("GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED", None)
    else:
        os.environ["GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED"] = old_enabled
    if old_retention is None:
        os.environ.pop("GMFN_RECORDED_INSPECTION_RETENTION_DAYS", None)
    else:
        os.environ["GMFN_RECORDED_INSPECTION_RETENTION_DAYS"] = old_retention
    app.dependency_overrides.pop(get_current_user, None)


def test_inspection_migration_has_additive_tables_and_audit_indexes():
    inspector = inspect(engine)
    assert "recorded_product_inspections" in inspector.get_table_names()
    assert "recorded_product_inspection_events" in inspector.get_table_names()
    unique_constraints = inspector.get_unique_constraints("recorded_product_inspections")
    assert any(
        item.get("name") == "uq_recorded_inspection_requester_client_id_v1"
        and item.get("column_names") == ["requesting_user_id", "client_request_id"]
        for item in unique_constraints
    )
    assert any(
        item.get("name") == "ix_recorded_inspection_conversation_status_v1"
        for item in inspector.get_indexes("recorded_product_inspections")
    )


def test_browser_webm_duration_falls_back_to_ffmpeg_progress_time(monkeypatch, tmp_path: Path):
    monkeypatch.setattr(
        demand_media_service.subprocess,
        "run",
        lambda *args, **kwargs: SimpleNamespace(
            returncode=0,
            stdout="",
            stderr="Duration: N/A\nframe=58 time=00:00:01.92 bitrate=N/A",
        ),
    )

    assert demand_media_service._verified_video_duration(
        tmp_path / "browser-camera.webm",
        maximum_seconds=60.0,
    ) == 1.92


def test_inspection_is_fail_closed_without_explicit_feature_enablement(client, acting_user):
    _seed_conversation()
    os.environ.pop("GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED", None)
    blocked = client.post(
        "/protected-sales/inspections/requests",
        json={"request_id": 1, "client_request_id": "inspection-disabled-1"},
    )
    assert blocked.status_code == 404


def test_buyer_request_is_idempotent_and_outsider_cannot_read(client, acting_user):
    _seed_conversation()
    first = client.post(
        "/protected-sales/inspections/requests",
        json={
            "request_id": 1,
            "response_id": 1,
            "client_request_id": "inspection-request-1",
            "instruction": "Show the item from each side.",
        },
    )
    assert first.status_code == 201, first.text
    assert first.json()["status"] == "requested"
    assert first.json()["media_status"] == "unavailable"

    duplicate = client.post(
        "/protected-sales/inspections/requests",
        json={
            "request_id": 1,
            "response_id": 1,
            "client_request_id": "inspection-request-1",
        },
    )
    assert duplicate.status_code == 201, duplicate.text
    assert duplicate.json()["id"] == first.json()["id"]

    with SessionLocal() as db:
        request_cards = (
            db.query(MarketplaceRequestResponse)
            .filter(
                MarketplaceRequestResponse.marketplace_request_id == 1,
                MarketplaceRequestResponse.text.like("GSN_VIDEO_EVIDENCE_V1:%"),
            )
            .all()
        )
        assert len(request_cards) == 1
        assert request_cards[0].author_user_id == 1
        assert request_cards[0].recipient_user_id == 2

    cancelled = client.post(f"/protected-sales/inspections/{first.json()['id']}/cancel")
    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["status"] == "cancelled"

    acting_user(3)
    denied = client.get(f"/protected-sales/inspections/{first.json()['id']}")
    assert denied.status_code == 404


def test_inspection_transaction_binding_is_enforced_for_creation_access_and_reuse(
    client,
    acting_user,
):
    _seed_conversation()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_requests
                    (id, user_id, conversation_kind, direct_recipient_user_id,
                     direct_status, title, status, created_at)
                VALUES
                    (2, 1, 'general_chat', 2, 'accepted',
                     'Second inspection chat', 'open', CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO protected_trade_records
                    (id, trade_code, creator_user_id, seller_user_id, buyer_user_id,
                     item_title, amount, currency, status, payment_status,
                     release_status, receipt_status, dispute_status, meta_json, created_at, updated_at)
                VALUES
                    (21, 'GSN-TRADE-21', 2, 2, 1, 'First chat trade', 10.00, 'GBP',
                     'agreed', 'not_started', 'not_requested', 'not_confirmed', 'none',
                     json_object('source', 'general_chat_conversation', 'conversation_request_id', 1), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                    (22, 'GSN-TRADE-22', 2, 2, 1, 'Second chat trade', 10.00, 'GBP',
                     'agreed', 'not_started', 'not_requested', 'not_confirmed', 'none',
                     json_object('source', 'general_chat_conversation', 'conversation_request_id', 2), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
                    (23, 'GSN-TRADE-23', 2, 2, 1, 'Another first chat trade', 11.00, 'GBP',
                     'agreed', 'not_started', 'not_requested', 'not_confirmed', 'none',
                     json_object('source', 'general_chat_conversation', 'conversation_request_id', 1), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """
            )
        )

    created = client.post(
        "/protected-sales/inspections/requests",
        json={
            "request_id": 1,
            "protected_trade_id": 21,
            "client_request_id": "inspection-binding-reuse",
        },
    )
    assert created.status_code == 201, created.text
    inspection_id = created.json()["id"]

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO recorded_product_inspections
                    (marketplace_request_id, protected_trade_id, requesting_user_id,
                     seller_user_id, client_request_id, status, media_status, created_at, updated_at)
                VALUES
                    (1, 23, 1, 2, 'inspection-binding-second-trade', 'requested', 'unavailable', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """
            )
        )

    scoped = client.get(
        "/protected-sales/inspections/requests/1",
        params={"protected_trade_id": 21},
    )
    assert scoped.status_code == 200, scoped.text
    assert [item["protected_trade_id"] for item in scoped.json()] == [21]

    duplicate = client.post(
        "/protected-sales/inspections/requests",
        json={
            "request_id": 1,
            "protected_trade_id": 23,
            "client_request_id": "inspection-binding-reuse",
        },
    )
    assert duplicate.status_code == 409, duplicate.text

    cross_conversation = client.post(
        "/protected-sales/inspections/requests",
        json={
            "request_id": 1,
            "protected_trade_id": 22,
            "client_request_id": "inspection-binding-cross-chat",
        },
    )
    assert cross_conversation.status_code == 404, cross_conversation.text

    wrong_trade_listing = client.get(
        "/protected-sales/inspections/requests/1",
        params={"protected_trade_id": 22},
    )
    assert wrong_trade_listing.status_code == 404, wrong_trade_listing.text

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                UPDATE recorded_product_inspections
                SET protected_trade_id = 22, storage_key = 'cross-conversation.mp4',
                    status = 'submitted', media_status = 'available'
                WHERE id = :inspection_id
                """
            ),
            {"inspection_id": inspection_id},
        )

    cross_conversation_media = client.get(f"/protected-sales/inspections/{inspection_id}/media")
    assert cross_conversation_media.status_code == 404, cross_conversation_media.text
    cross_conversation_decision = client.post(f"/protected-sales/inspections/{inspection_id}/accept")
    assert cross_conversation_decision.status_code == 404, cross_conversation_decision.text

    acting_user(3)
    unauthorized_listing = client.get(
        "/protected-sales/inspections/requests/1",
        params={"protected_trade_id": 21},
    )
    assert unauthorized_listing.status_code == 404, unauthorized_listing.text


def test_two_eligible_sellers_are_bound_to_separate_real_api_inspections_and_outsider_is_denied(
    client,
    acting_user,
    monkeypatch,
    tmp_path: Path,
):
    _seed_conversation()
    _seed_second_seller_conversations()
    monkeypatch.setenv("GMFN_UPLOADS_DIR", str(tmp_path))
    storage_counter = {"value": 0}

    async def fake_store(_upload):
        storage_counter["value"] += 1
        storage_key = f"real-api-inspection-{storage_counter['value']}.webm"
        path = recorded_inspection_media_path(storage_key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"isolated-real-api-camera-recording")
        return StoredDemandMedia(
            storage_key=storage_key,
            original_filename="camera.webm",
            mime_type="video/webm",
            byte_size=path.stat().st_size,
            duration_seconds=3.0,
        )

    monkeypatch.setattr(inspection_routes, "store_recorded_inspection_media", fake_store)

    first = client.post(
        "/protected-sales/inspections/requests",
        json={
            "request_id": 2,
            "response_id": 2,
            "client_request_id": "real-api-two-sellers-one",
            "instruction": "Show seller two's item from each side.",
        },
    )
    second = client.post(
        "/protected-sales/inspections/requests",
        json={
            "request_id": 3,
            "response_id": 3,
            "client_request_id": "real-api-two-sellers-two",
            "instruction": "Show seller three's item from each side.",
        },
    )
    assert first.status_code == 201, first.text
    assert second.status_code == 201, second.text
    first_id = int(first.json()["id"])
    second_id = int(second.json()["id"])
    assert first.json()["seller_user_id"] == 4
    assert second.json()["seller_user_id"] == 5

    acting_user(4)
    seller_two_first = client.get("/protected-sales/inspections/requests/2")
    seller_two_second = client.get("/protected-sales/inspections/requests/3")
    assert seller_two_first.status_code == 200, seller_two_first.text
    assert [item["id"] for item in seller_two_first.json()] == [first_id]
    assert seller_two_second.status_code == 404, seller_two_second.text
    seller_two_submit = client.post(
        f"/protected-sales/inspections/{first_id}/recording",
        data={"capture_mode": "browser_mediarecorder"},
        files={"file": ("seller-two.webm", b"ignored", "video/webm")},
    )
    assert seller_two_submit.status_code == 200, seller_two_submit.text

    acting_user(5)
    seller_three_first = client.get("/protected-sales/inspections/requests/3")
    seller_three_second = client.get("/protected-sales/inspections/requests/2")
    assert seller_three_first.status_code == 200, seller_three_first.text
    assert [item["id"] for item in seller_three_first.json()] == [second_id]
    assert seller_three_second.status_code == 404, seller_three_second.text
    seller_three_submit = client.post(
        f"/protected-sales/inspections/{second_id}/recording",
        data={"capture_mode": "browser_mediarecorder"},
        files={"file": ("seller-three.webm", b"ignored", "video/webm")},
    )
    assert seller_three_submit.status_code == 200, seller_three_submit.text

    acting_user(3)
    outsider_first = client.get("/protected-sales/inspections/requests/2")
    outsider_second = client.get("/protected-sales/inspections/requests/3")
    assert outsider_first.status_code == 404, outsider_first.text
    assert outsider_second.status_code == 404, outsider_second.text


def test_inspection_lifecycle_preserves_evidence_and_routes_companion_notifications(
    client,
    acting_user,
    monkeypatch,
    tmp_path: Path,
):
    _seed_conversation()
    monkeypatch.setenv("GMFN_UPLOADS_DIR", str(tmp_path))

    requested = client.post(
        "/protected-sales/inspections/requests",
        json={
            "request_id": 1,
            "response_id": 1,
            "client_request_id": "inspection-lifecycle-1",
            "instruction": "Show the item from each side.",
        },
    )
    assert requested.status_code == 201, requested.text
    inspection_id = requested.json()["id"]

    with SessionLocal() as db:
        notice = (
            db.query(Notification)
            .filter(
                Notification.user_id == 2,
                Notification.kind == "protected_sales_inspection",
            )
            .one()
        )
        assert notice.action_url == "/app/demand-box?demand_id=1"
        assert notification_attention_actionable(db, notice) is True

    async def fake_store(_upload):
        storage_key = "inspection-lifecycle-1.webm"
        path = recorded_inspection_media_path(storage_key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"synthetic-private-inspection-evidence")
        return StoredDemandMedia(
            storage_key=storage_key,
            original_filename="inspection.webm",
            mime_type="video/webm",
            byte_size=path.stat().st_size,
            duration_seconds=4.0,
        )

    monkeypatch.setattr(inspection_routes, "store_recorded_inspection_media", fake_store)
    acting_user(2)
    submitted = client.post(
        f"/protected-sales/inspections/{inspection_id}/recording",
        data={"capture_mode": "browser_mediarecorder"},
        files={"file": ("inspection.webm", b"ignored-by-test-double", "video/webm")},
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["status"] == "submitted"

    with SessionLocal() as db:
        response_cards = (
            db.query(MarketplaceRequestResponse)
            .filter(
                MarketplaceRequestResponse.marketplace_request_id == 1,
                MarketplaceRequestResponse.text.like("GSN_VIDEO_EVIDENCE_V1:%"),
                MarketplaceRequestResponse.author_user_id == 2,
            )
            .all()
        )
        assert len(response_cards) == 1
        assert response_cards[0].recipient_user_id == 1

    with SessionLocal() as db:
        buyer_notice = (
            db.query(Notification)
            .filter(
                Notification.user_id == 1,
                Notification.kind == "protected_sales_inspection",
            )
            .order_by(Notification.id.desc())
            .first()
        )
        assert buyer_notice is not None
        assert "recording" in buyer_notice.message.lower()

    acting_user(1)
    media = client.get(f"/protected-sales/inspections/{inspection_id}/media")
    assert media.status_code == 200
    assert media.headers["cache-control"] == "no-store, private"

    accepted = client.post(f"/protected-sales/inspections/{inspection_id}/accept")
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["status"] == "accepted"

    with SessionLocal() as db:
        row = db.get(RecordedProductInspection, inspection_id)
        events = (
            db.query(RecordedProductInspectionEvent.event_type)
            .filter(RecordedProductInspectionEvent.inspection_id == inspection_id)
            .order_by(RecordedProductInspectionEvent.id.asc())
            .all()
        )
        assert row is not None
        assert row.sha256
        assert submitted.json()["sha256"] == row.sha256
        assert [event_type for (event_type,) in events] == ["requested", "submitted", "accepted"]
        seller_notice = (
            db.query(Notification)
            .filter(
                Notification.user_id == 2,
                Notification.kind == "protected_sales_inspection",
            )
            .order_by(Notification.id.desc())
            .first()
        )
        assert seller_notice is not None
        assert "accepted" in seller_notice.message.lower()

        row.expires_at = datetime.now(timezone.utc) + timedelta(hours=23)
        db.commit()
        warning = notify_expiring_recorded_inspections(db, limit=10)
        assert warning == {"scanned": 1, "notified": 1, "skipped": 0}
        repeat_warning = notify_expiring_recorded_inspections(db, limit=10)
        assert repeat_warning == {"scanned": 1, "notified": 0, "skipped": 1}
        expiry_event = (
            db.query(RecordedProductInspectionEvent)
            .filter(
                RecordedProductInspectionEvent.inspection_id == inspection_id,
                RecordedProductInspectionEvent.event_type == "expiry_notice_sent",
            )
            .one()
        )
        assert expiry_event.detail
        expiry_notices = (
            db.query(Notification.user_id)
            .filter(
                Notification.kind == "protected_sales_inspection",
                Notification.message == "This protected inspection recording expires within 24 hours. Review it before access ends.",
            )
            .all()
        )
        assert {user_id for (user_id,) in expiry_notices} == {1, 2}


def test_rejected_inspection_can_be_repeated_and_expired_media_is_physically_confirmed_deleted(
    client,
    acting_user,
    monkeypatch,
    tmp_path: Path,
):
    _seed_conversation()
    monkeypatch.setenv("GMFN_UPLOADS_DIR", str(tmp_path))

    async def fake_store(_upload):
        storage_key = f"inspection-{datetime.now(timezone.utc).timestamp()}.webm"
        path = recorded_inspection_media_path(storage_key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"synthetic-private-inspection-evidence")
        return StoredDemandMedia(storage_key, "inspection.webm", "video/webm", path.stat().st_size, 3.0)

    monkeypatch.setattr(inspection_routes, "store_recorded_inspection_media", fake_store)

    first = client.post(
        "/protected-sales/inspections/requests",
        json={"request_id": 1, "response_id": 1, "client_request_id": "inspection-repeat-1"},
    )
    assert first.status_code == 201, first.text
    first_id = first.json()["id"]
    acting_user(2)
    submitted = client.post(
        f"/protected-sales/inspections/{first_id}/recording",
        data={"capture_mode": "browser_mediarecorder"},
        files={"file": ("inspection.webm", b"ignored", "video/webm")},
    )
    assert submitted.status_code == 200
    acting_user(1)
    rejected = client.post(
        f"/protected-sales/inspections/{first_id}/reject",
        json={"reason": "Show the underside as well."},
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"

    second = client.post(
        "/protected-sales/inspections/requests",
        json={"request_id": 1, "response_id": 1, "client_request_id": "inspection-repeat-2"},
    )
    assert second.status_code == 201, second.text
    assert second.json()["id"] != first_id

    with SessionLocal() as db:
        row = db.get(RecordedProductInspection, first_id)
        row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
        storage_path = recorded_inspection_media_path(row.storage_key)
        assert storage_path.is_file()
        result = compact_expired_recorded_inspection_media(db, limit=10)
        assert result == {"scanned": 1, "deleted": 1, "failed": 0}
        db.refresh(row)
        assert row.media_status == "deleted"
        event_types = {
            event_type
            for (event_type,) in db.query(RecordedProductInspectionEvent.event_type)
            .filter(RecordedProductInspectionEvent.inspection_id == first_id)
            .all()
        }
        assert {"access_expired", "deletion_confirmed"}.issubset(event_types)
        assert not storage_path.exists()

    acting_user(1)
    expired = client.get(f"/protected-sales/inspections/{first_id}/media")
    assert expired.status_code == 410


def test_inspection_recording_rejects_imported_or_unsupported_media(client, acting_user):
    _seed_conversation()
    requested = client.post(
        "/protected-sales/inspections/requests",
        json={"request_id": 1, "response_id": 1, "client_request_id": "inspection-capture-1"},
    )
    assert requested.status_code == 201, requested.text
    inspection_id = requested.json()["id"]
    acting_user(2)

    imported = client.post(
        f"/protected-sales/inspections/{inspection_id}/recording",
        data={"capture_mode": "file_upload"},
        files={"file": ("inspection.mp4", b"not-used", "video/mp4")},
    )
    assert imported.status_code == 400
    assert "browser recording" in imported.json()["detail"].lower()

    unsupported = client.post(
        f"/protected-sales/inspections/{inspection_id}/recording",
        data={"capture_mode": "browser_mediarecorder"},
        files={"file": ("inspection.txt", b"not-a-video", "text/plain")},
    )
    assert unsupported.status_code == 400
    assert "mp4" in unsupported.json()["detail"].lower()
