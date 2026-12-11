from __future__ import annotations

import io
import json
import subprocess
import wave
from datetime import datetime, timedelta, timezone

import pytest
import imageio_ffmpeg
from sqlalchemy import text

from app.core.auth import get_current_user
from app.db.database import engine
from app.db.models import DemandAudioAttachment, ProtectedTradeRecord
from app.db.database import SessionLocal
from app.main import app
from app.services.marketplace_media_cleanup_service import (
    process_marketplace_media_deletion_tasks,
)
import app.api.routes.demand_box_interactions as demand_box_interactions
import app.services.notification_service as notification_service


class Obj:
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


def _wav_bytes(seconds: float = 0.25, sample_rate: int = 8000) -> bytes:
    frame_count = max(1, int(seconds * sample_rate))
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(sample_rate)
        audio.writeframes(b"\x00\x00" * frame_count)
    return output.getvalue()


def _durationless_webm_bytes(tmp_path) -> bytes:
    output_path = tmp_path / "android-live-voice.webm"
    result = subprocess.run(
        [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=880:duration=1.2",
            "-c:a",
            "libopus",
            "-f",
            "webm",
            "-live",
            "1",
            str(output_path),
        ],
        capture_output=True,
        timeout=20,
        check=False,
    )
    assert result.returncode == 0, result.stderr.decode(errors="replace")
    return output_path.read_bytes()


def _seed_demand_community() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users
                    (id, email, hashed_password, display_name, profile_image_url, role, gmfn_id)
                VALUES
                    (1, 'owner@example.com', 'hashed', 'Owner One', '/uploads/profile/users/owner.jpg', 'admin', 'GSN-U-OWNER'),
                    (2, 'responder@example.com', 'hashed', 'Responder Two', '/uploads/profile/users/responder.jpg', 'member', 'GSN-U-RESPONDER'),
                    (3, 'other@example.com', 'hashed', 'Other Three', NULL, 'member', 'GSN-U-OTHER'),
                    (4, 'outsider@example.com', 'hashed', 'Outsider Four', NULL, 'member', 'GSN-U-OUTSIDER')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clans
                    (
                        id,
                        name,
                        marketplace_name,
                        community_code,
                        status,
                        invite_code,
                        invite_uses,
                        created_at
                    )
                VALUES (
                    1,
                    'Voice Test Clan',
                    'Voice Test Marketplace',
                    'GMFN-C-000001',
                    'active',
                    'voice-test-invite',
                    0,
                    CURRENT_TIMESTAMP
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships
                    (clan_id, user_id, role, personal_pool_balance)
                VALUES
                    (1, 1, 'admin', 0),
                    (1, 2, 'member', 0),
                    (1, 3, 'member', 0)
                """
            )
        )


@pytest.fixture()
def acting_user():
    selected = {
        "user": Obj(
            id=1,
            email="owner@example.com",
            display_name="Owner One",
            profile_image_url="/uploads/profile/users/owner.jpg",
            role="admin",
            gmfn_id="GSN-U-OWNER",
        )
    }

    def current_user():
        return selected["user"]

    app.dependency_overrides[get_current_user] = current_user

    def select(user_id: int) -> None:
        users = {
            1: Obj(
                id=1,
                email="owner@example.com",
                display_name="Owner One",
                profile_image_url="/uploads/profile/users/owner.jpg",
                role="admin",
                gmfn_id="GSN-U-OWNER",
            ),
            2: Obj(
                id=2,
                email="responder@example.com",
                display_name="Responder Two",
                profile_image_url="/uploads/profile/users/responder.jpg",
                role="member",
                gmfn_id="GSN-U-RESPONDER",
            ),
            3: Obj(
                id=3,
                email="other@example.com",
                display_name="Other Three",
                profile_image_url=None,
                role="member",
                gmfn_id="GSN-U-OTHER",
            ),
            4: Obj(
                id=4,
                email="outsider@example.com",
                display_name="Outsider Four",
                profile_image_url=None,
                role="member",
                gmfn_id="GSN-U-OUTSIDER",
            ),
        }
        selected["user"] = users[user_id]

    yield select
    app.dependency_overrides.pop(get_current_user, None)


def _post_voice_request(client, *, client_request_id: str, seconds: float = 0.25):
    payload = {
        "clan_id": 1,
        "title": "Taxi needed",
        "description": "Please take me to the clinic.",
        "category": "Transport",
        "area": "Town centre",
        "client_request_id": client_request_id,
        "show_sender_photo": True,
    }
    return client.post(
        "/demand-box/requests/voice",
        data={"payload_json": json.dumps(payload)},
        files={"audio": ("request.wav", _wav_bytes(seconds), "audio/wav")},
    )


def test_voice_request_is_protected_and_photo_requires_explicit_consent(
    client,
    acting_user,
    monkeypatch,
    tmp_path,
):
    monkeypatch.setenv("GMFN_UPLOADS_DIR", str(tmp_path))
    _seed_demand_community()

    created = _post_voice_request(
        client,
        client_request_id="voice-request-0001",
    )
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["audio_attachment_id"]
    assert 0 < body["audio_duration_seconds"] <= 60
    assert body["requester_profile_image_url"] == "/uploads/profile/users/owner.jpg"
    request_id = body["id"]
    attachment_id = body["audio_attachment_id"]

    duplicate = _post_voice_request(
        client,
        client_request_id="voice-request-0001",
    )
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["id"] == request_id
    assert duplicate.json()["audio_attachment_id"] == attachment_id

    with SessionLocal() as db:
        attachment = db.get(DemandAudioAttachment, attachment_id)
        assert attachment is not None
        storage_key = attachment.storage_key

    direct_static = client.get(f"/uploads/.private-demandbox/{storage_key}")
    assert direct_static.status_code == 404

    acting_user(2)
    member_playback = client.get(f"/demand-box/audio/{attachment_id}")
    assert member_playback.status_code == 200
    assert member_playback.content[:4] == b"RIFF"

    acting_user(4)
    outsider_playback = client.get(f"/demand-box/audio/{attachment_id}")
    assert outsider_playback.status_code == 404

    acting_user(1)
    missing_confirmation = client.post(
        f"/demand-box/audio/{attachment_id}/delete",
        json={"confirmation": "delete"},
    )
    assert missing_confirmation.status_code == 422

    deleted = client.post(
        f"/demand-box/audio/{attachment_id}/delete",
        json={"confirmation": "DELETE VOICE NOTE"},
    )
    assert deleted.status_code == 200, deleted.text
    assert deleted.json()["status"] == "deleted"
    assert (tmp_path / ".private-demandbox" / storage_key).is_file()
    assert client.get(f"/demand-box/audio/{attachment_id}").status_code == 404

    listed = client.get(f"/marketplace/requests/{request_id}")
    assert listed.status_code == 200, listed.text
    assert listed.json()["audio_attachment_id"] is None
    assert listed.json()["audio_deleted_at"]

    duplicate_after_delete = _post_voice_request(
        client,
        client_request_id="voice-request-0001",
    )
    assert duplicate_after_delete.status_code == 200, duplicate_after_delete.text
    assert duplicate_after_delete.json()["id"] == request_id
    assert duplicate_after_delete.json()["audio_attachment_id"] is None
    assert duplicate_after_delete.json()["audio_deleted_at"]

    with SessionLocal() as db:
        cleanup_results = process_marketplace_media_deletion_tasks(db, limit=10)
    assert cleanup_results == [
        {
            "media_url": f"/uploads/.private-demandbox/{storage_key}",
            "status": "deleted",
            "provider": "local",
        }
    ]
    assert not (tmp_path / ".private-demandbox" / storage_key).exists()

    deleted_again = client.post(
        f"/demand-box/audio/{attachment_id}/delete",
        json={"confirmation": "DELETE VOICE NOTE"},
    )
    assert deleted_again.status_code == 200
    assert deleted_again.json()["status"] == "already_deleted"

    history = client.get(f"/demand-box/requests/{request_id}/history")
    assert history.status_code == 200
    assert "voice_deleted" in {
        activity["event_type"] for activity in history.json()["activities"]
    }

    plain = client.post(
        "/marketplace/requests",
        json={
            "clan_id": 1,
            "title": "Books needed",
            "category": "Books",
            "client_request_id": "plain-request-0002",
            "show_sender_photo": False,
        },
    )
    assert plain.status_code == 200, plain.text
    assert plain.json()["requester_profile_image_url"] is None


def test_voice_request_accepts_durationless_android_webm(
    client,
    acting_user,
    monkeypatch,
    tmp_path,
):
    monkeypatch.setenv("GMFN_UPLOADS_DIR", str(tmp_path))
    _seed_demand_community()
    acting_user(1)
    payload = {
        "clan_id": 1,
        "title": "Taxi needed",
        "category": "Transport",
        "client_request_id": "android-webm-voice-0001",
    }

    created = client.post(
        "/demand-box/requests/voice",
        data={"payload_json": json.dumps(payload)},
        files={
            "audio": (
                "android-live-voice.webm",
                _durationless_webm_bytes(tmp_path),
                "audio/webm;codecs=opus",
            )
        },
    )

    assert created.status_code == 200, created.text
    assert created.json()["audio_attachment_id"]
    assert 1.0 <= created.json()["audio_duration_seconds"] <= 1.3


def test_private_response_exchange_and_linked_repost(
    client,
    acting_user,
    monkeypatch,
    tmp_path,
):
    monkeypatch.setenv("GMFN_UPLOADS_DIR", str(tmp_path))
    _seed_demand_community()
    created = _post_voice_request(
        client,
        client_request_id="voice-request-1001",
    )
    assert created.status_code == 200, created.text
    request_id = created.json()["id"]

    acting_user(2)
    responder_reply = client.post(
        f"/demand-box/requests/{request_id}/responses",
        data={
            "payload_json": json.dumps(
                {
                    "text": "I can help after 3pm.",
                    "client_response_id": "response-key-1001",
                    "show_sender_photo": True,
                }
            )
        },
        files={"audio": ("reply.wav", _wav_bytes(), "audio/wav")},
    )
    assert responder_reply.status_code == 200, responder_reply.text
    response_body = responder_reply.json()
    response_attachment_id = response_body["audio_attachment_id"]
    assert response_attachment_id
    assert response_body["author_profile_image_url"] == (
        "/uploads/profile/users/responder.jpg"
    )
    assert response_body["author_gmfn_id"] == "GSN-U-RESPONDER"
    assert response_body["is_unread"] is False
    assert response_body["delivered_at"]
    assert response_body["recipient_voice_played_at"] is None

    acting_user(1)
    recipient_view = client.get(f"/demand-box/requests/{request_id}/responses")
    assert recipient_view.status_code == 200, recipient_view.text
    assert recipient_view.json()[0]["recipient_voice_played_at"] is None
    played = client.post(
        f"/demand-box/responses/{response_body['id']}/voice-played"
    )
    assert played.status_code == 200, played.text
    played_at = played.json()["played_at"]
    replayed = client.post(
        f"/demand-box/responses/{response_body['id']}/voice-played"
    )
    assert replayed.status_code == 200, replayed.text
    assert replayed.json()["played_at"] == played_at

    acting_user(1)
    recipient_view_after_playback = client.get(
        f"/demand-box/requests/{request_id}/responses"
    )
    assert recipient_view_after_playback.status_code == 200
    assert recipient_view_after_playback.json()[0]["recipient_voice_played_at"] is None

    acting_user(2)
    sender_view_after_playback = client.get(
        f"/demand-box/requests/{request_id}/responses"
    )
    assert sender_view_after_playback.status_code == 200
    assert sender_view_after_playback.json()[0]["recipient_voice_played_at"] == played_at
    assert client.post(
        f"/demand-box/responses/{response_body['id']}/voice-played"
    ).status_code == 404

    acting_user(2)

    one_way_trade = client.post(
        "/protected-trades",
        json={
            "participant_role": "seller",
            "source_demand_response_id": response_body["id"],
            "item_title": "Afternoon transport help",
            "terms_summary": "Agree the collection time and completion in this conversation.",
            "amount": "5000.00",
            "currency": "NGN",
        },
    )
    assert one_way_trade.status_code == 403, one_way_trade.text
    assert "buyer must reply" in one_way_trade.json()["detail"].lower()

    acting_user(1)
    owner_unread = client.get("/demand-box/responses/unread-summary")
    assert owner_unread.status_code == 200, owner_unread.text
    assert owner_unread.json() == {
        "total_unread": 1,
        "requests": [
            {
                "marketplace_request_id": request_id,
                "unread_count": 1,
            }
        ],
    }
    owner_marked_read = client.post(
        f"/demand-box/requests/{request_id}/responses/read",
        json={"peer_user_id": 2},
    )
    assert owner_marked_read.status_code == 200, owner_marked_read.text
    assert owner_marked_read.json()["marked_read"] == 1
    assert client.get("/demand-box/responses/unread-summary").json()["total_unread"] == 0

    acting_user(2)

    duplicate_reply = client.post(
        f"/demand-box/requests/{request_id}/responses",
        data={
            "payload_json": json.dumps(
                {
                    "text": "This duplicate must not create a second row.",
                    "client_response_id": "response-key-1001",
                    "show_sender_photo": False,
                }
            )
        },
    )
    assert duplicate_reply.status_code == 200
    assert duplicate_reply.json()["id"] == response_body["id"]

    acting_user(3)
    unrelated_thread = client.get(
        f"/demand-box/requests/{request_id}/responses"
    )
    assert unrelated_thread.status_code == 200
    assert unrelated_thread.json() == []

    acting_user(1)
    recipient_cannot_delete = client.post(
        f"/demand-box/audio/{response_attachment_id}/delete",
        json={"confirmation": "DELETE VOICE NOTE"},
    )
    assert recipient_cannot_delete.status_code == 404

    acting_user(2)
    response_deleted = client.post(
        f"/demand-box/audio/{response_attachment_id}/delete",
        json={"confirmation": "DELETE VOICE NOTE"},
    )
    assert response_deleted.status_code == 200, response_deleted.text
    assert response_deleted.json()["status"] == "deleted"

    acting_user(1)
    owner_thread = client.get(f"/demand-box/requests/{request_id}/responses")
    assert owner_thread.status_code == 200
    assert len(owner_thread.json()) == 1
    assert owner_thread.json()[0]["audio_attachment_id"] is None
    assert owner_thread.json()[0]["audio_deleted_at"]

    owner_reply = client.post(
        f"/demand-box/requests/{request_id}/responses",
        data={
            "payload_json": json.dumps(
                {
                    "text": "Thank you. Please message me here.",
                    "client_response_id": "response-key-1002",
                    "recipient_user_id": 2,
                    "show_sender_photo": False,
                }
            )
        },
    )
    assert owner_reply.status_code == 200, owner_reply.text
    assert owner_reply.json()["recipient_user_id"] == 2
    assert owner_reply.json()["author_gmfn_id"] == "GSN-U-OWNER"
    assert owner_reply.json()["author_profile_image_url"] is None

    acting_user(2)
    wrong_buyer = client.post(
        "/protected-trades",
        json={
            "participant_role": "seller",
            "buyer_user_id": 3,
            "source_demand_response_id": response_body["id"],
            "item_title": "Afternoon transport help",
            "terms_summary": "Agree the collection time and completion in this conversation.",
            "amount": "5000.00",
            "currency": "NGN",
        },
    )
    assert wrong_buyer.status_code == 403, wrong_buyer.text
    assert "request owner" in wrong_buyer.json()["detail"].lower()

    trade_payload = {
        "participant_role": "seller",
        "source_demand_response_id": response_body["id"],
        "item_title": "Afternoon transport help",
        "terms_summary": "Agree the collection time and completion in this conversation.",
        "amount": "5000.00",
        "currency": "NGN",
        "meta": {"quantity": "one trip"},
    }
    created_trade = client.post("/protected-trades", json=trade_payload)
    assert created_trade.status_code == 201, created_trade.text
    created_trade_body = created_trade.json()
    assert created_trade_body["seller_user_id"] == 2
    assert created_trade_body["buyer_user_id"] == 1
    assert created_trade_body["clan_id"] == 1
    assert created_trade_body["shop_id"] is None
    assert created_trade_body["product_id"] is None
    assert created_trade_body["source_demand_response_id"] == response_body["id"]
    assert created_trade_body["meta"]["source"] == "demand_box_private_conversation"
    assert created_trade_body["meta"]["two_way_conversation_verified"] is True
    assert created_trade_body["meta"]["source_trade_identity"] == (
        f"demand-response:{response_body['id']}"
    )

    repeated_trade = client.post("/protected-trades", json=trade_payload)
    assert repeated_trade.status_code == 201, repeated_trade.text
    assert repeated_trade.json()["id"] == created_trade_body["id"]
    assert repeated_trade.json()["trade_code"] == created_trade_body["trade_code"]
    with SessionLocal() as db:
        assert db.query(ProtectedTradeRecord).count() == 1

    acting_user(3)
    wrong_seller = client.post(
        "/protected-trades",
        json={
            **trade_payload,
            "seller_user_id": 3,
        },
    )
    assert wrong_seller.status_code == 403, wrong_seller.text
    assert "seller who started" in wrong_seller.json()["detail"].lower()

    acting_user(2)
    responder_unread = client.get("/demand-box/responses/unread-summary")
    assert responder_unread.status_code == 200, responder_unread.text
    assert responder_unread.json()["total_unread"] == 1
    responder_marked_read = client.post(
        f"/demand-box/requests/{request_id}/responses/read",
        json={"peer_user_id": 1},
    )
    assert responder_marked_read.status_code == 200, responder_marked_read.text
    assert responder_marked_read.json()["marked_read"] == 1

    acting_user(1)

    with engine.begin() as conn:
        notifications = conn.execute(
            text(
                """
                SELECT message, action_url
                FROM notifications
                WHERE user_id = 2
                ORDER BY id ASC
                """
            )
        ).mappings().all()
    assert notifications
    assert all(
        "owner@example.com" not in notification["message"]
        for notification in notifications
    )
    assert any(
        str(notification["action_url"] or "").endswith(
            f"demand_id={request_id}&focus=conversation"
        )
        for notification in notifications
    )

    closed = client.post(
        f"/marketplace/requests/{request_id}/status",
        json={"status": "fulfilled"},
    )
    assert closed.status_code == 200, closed.text

    repost = client.post(
        f"/demand-box/requests/{request_id}/repost",
        json={"client_request_id": "repost-key-1001"},
    )
    assert repost.status_code == 200, repost.text
    repost_body = repost.json()
    assert repost_body["id"] != request_id
    assert repost_body["reposted_from_request_id"] == request_id
    assert repost_body["relay_consent_granted"] is False
    assert repost_body["requester_profile_image_url"] is None
    assert repost_body["audio_attachment_id"]

    duplicate_repost = client.post(
        f"/demand-box/requests/{request_id}/repost",
        json={"client_request_id": "repost-key-1001"},
    )
    assert duplicate_repost.status_code == 200
    assert duplicate_repost.json()["id"] == repost_body["id"]

    history = client.get(f"/demand-box/requests/{request_id}/history")
    assert history.status_code == 200
    event_types = {
        activity["event_type"] for activity in history.json()["activities"]
    }
    assert {"created", "voice_added", "response_added", "fulfilled", "reposted"} <= event_types


def test_voice_request_rejects_unplayable_and_overlong_audio(
    client,
    acting_user,
    monkeypatch,
    tmp_path,
):
    monkeypatch.setenv("GMFN_UPLOADS_DIR", str(tmp_path))
    _seed_demand_community()
    payload = {
        "clan_id": 1,
        "title": "Transport needed",
        "category": "Transport",
        "client_request_id": "invalid-voice-0001",
    }
    invalid = client.post(
        "/demand-box/requests/voice",
        data={"payload_json": json.dumps(payload)},
        files={"audio": ("fake.wav", b"not-audio", "audio/wav")},
    )
    assert invalid.status_code == 400

    payload["client_request_id"] = "mismatched-voice-0002"
    mismatched = client.post(
        "/demand-box/requests/voice",
        data={"payload_json": json.dumps(payload)},
        files={"audio": ("claimed.mp3", _wav_bytes(), "audio/mpeg")},
    )
    assert mismatched.status_code == 400

    payload["client_request_id"] = "overlong-voice-0003"
    overlong = client.post(
        "/demand-box/requests/voice",
        data={"payload_json": json.dumps(payload)},
        files={"audio": ("long.wav", _wav_bytes(61), "audio/wav")},
    )
    assert overlong.status_code == 400
    assert "60 seconds" in overlong.json()["detail"]


def test_request_expiry_does_not_delete_or_queue_voice_audio(
    client,
    acting_user,
    monkeypatch,
    tmp_path,
):
    monkeypatch.setenv("GMFN_UPLOADS_DIR", str(tmp_path))
    _seed_demand_community()
    created = _post_voice_request(
        client,
        client_request_id="voice-request-expiry-0001",
    )
    assert created.status_code == 200, created.text
    request_id = int(created.json()["id"])
    attachment_id = int(created.json()["audio_attachment_id"])

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                UPDATE marketplace_requests
                SET expires_at = :expires_at
                WHERE id = :request_id
                """
            ),
            {
                "expires_at": datetime.now(timezone.utc) - timedelta(hours=1),
                "request_id": request_id,
            },
        )

    listed = client.get(
        "/marketplace/requests",
        params={"clan_id": 1, "mine_only": True},
    )
    assert listed.status_code == 200, listed.text
    assert client.get(f"/demand-box/audio/{attachment_id}").status_code == 200

    with engine.begin() as conn:
        attachment = conn.execute(
            text(
                """
                SELECT deleted_at
                FROM demand_audio_attachments
                WHERE id = :attachment_id
                """
            ),
            {"attachment_id": attachment_id},
        ).one()
        queued = conn.execute(
            text("SELECT COUNT(*) FROM marketplace_media_deletion_tasks")
        ).scalar_one()
    assert attachment.deleted_at is None
    assert queued == 0

def test_response_notification_persistence_is_atomic_and_duplicate_retry_repairs(
    client,
    acting_user,
    monkeypatch,
):
    _seed_demand_community()
    created = client.post(
        "/marketplace/requests",
        json={
            "clan_id": 1,
            "title": "Notification fault test",
            "description": "A request for controlled notification testing.",
            "category": "Transport",
            "client_request_id": "notification-fault-request-01",
            "show_sender_photo": False,
        },
    )
    assert created.status_code == 200, created.text
    request_id = created.json()["id"]

    acting_user(2)

    def fail_notification(*args, **kwargs):
        raise RuntimeError("injected notification persistence failure")

    monkeypatch.setattr(demand_box_interactions, "create_notification", fail_notification)
    with pytest.raises(RuntimeError, match="injected notification persistence failure"):
        client.post(
            f"/demand-box/requests/{request_id}/responses",
            data={
                "payload_json": json.dumps(
                    {
                        "text": "This must retry safely.",
                        "client_response_id": "notification-fault-response-01",
                        "show_sender_photo": False,
                    }
                )
            },
        )

    with engine.begin() as conn:
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM marketplace_request_responses "
                "WHERE marketplace_request_id = :request_id"
            ),
            {"request_id": request_id},
        ).scalar_one() == 0
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM notifications "
                "WHERE user_id = 1 AND kind = 'demand_response' "
                "AND action_url LIKE :action_prefix"
            ),
            {"action_prefix": f"%demand_id={request_id}%"},
        ).scalar_one() == 0

    monkeypatch.setattr(
        demand_box_interactions,
        "create_notification",
        notification_service.create_notification,
    )
    sent = client.post(
        f"/demand-box/requests/{request_id}/responses",
        data={
            "payload_json": json.dumps(
                {
                    "text": "This must retry safely.",
                    "client_response_id": "notification-fault-response-01",
                    "show_sender_photo": False,
                }
            )
        },
    )
    assert sent.status_code == 200, sent.text
    response_id = sent.json()["id"]

    with engine.begin() as conn:
        conn.execute(
            text(
                "DELETE FROM notifications "
                "WHERE user_id = 1 AND kind = 'demand_response' "
                "AND action_url LIKE :action_prefix"
            ),
            {"action_prefix": f"%demand_id={request_id}%"},
        )

    duplicate = client.post(
        f"/demand-box/requests/{request_id}/responses",
        data={
            "payload_json": json.dumps(
                {
                    "text": "The duplicate must repair only its notification.",
                    "client_response_id": "notification-fault-response-01",
                    "show_sender_photo": False,
                }
            )
        },
    )
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["id"] == response_id

    with engine.begin() as conn:
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM marketplace_request_responses "
                "WHERE marketplace_request_id = :request_id"
            ),
            {"request_id": request_id},
        ).scalar_one() == 1
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM notifications "
                "WHERE user_id = 1 AND kind = 'demand_response' "
                "AND action_url LIKE :action_prefix"
            ),
            {"action_prefix": f"%demand_id={request_id}%"},
        ).scalar_one() == 1