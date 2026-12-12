from __future__ import annotations

import io
import json
import wave
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text

from app.core.auth import get_current_user
from app.db.database import engine
from app.main import app
import app.api.routes.direct_chats as direct_chats
import app.services.notification_service as notification_service


class Obj:
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


def _seed_users() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users
                    (id, email, hashed_password, display_name, role, gmfn_id)
                VALUES
                    (1, 'chat-one@example.com', 'hashed', 'Chat One', 'user', 'GMFN-U-CHATONE'),
                    (2, 'chat-two@example.com', 'hashed', 'Chat Two', 'user', 'GMFN-U-CHATTWO'),
                    (3, 'chat-three@example.com', 'hashed', 'Chat Three', 'user', 'GMFN-U-CHATTHREE')
                """
            )
        )


@pytest.fixture()
def acting_user():
    selected = {"user": Obj(id=1, email="chat-one@example.com", display_name="Chat One", role="user", gmfn_id="GMFN-U-CHATONE")}
    users = {
        1: Obj(id=1, email="chat-one@example.com", display_name="Chat One", role="user", gmfn_id="GMFN-U-CHATONE"),
        2: Obj(id=2, email="chat-two@example.com", display_name="Chat Two", role="user", gmfn_id="GMFN-U-CHATTWO"),
        3: Obj(id=3, email="chat-three@example.com", display_name="Chat Three", role="user", gmfn_id="GMFN-U-CHATTHREE"),
    }

    def current_user():
        return selected["user"]

    def select(user_id: int) -> None:
        selected["user"] = users[user_id]

    app.dependency_overrides[get_current_user] = current_user
    yield select
    app.dependency_overrides.pop(get_current_user, None)


def _wav_bytes(seconds: float = 0.25, sample_rate: int = 8000) -> bytes:
    frame_count = max(1, int(seconds * sample_rate))
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(sample_rate)
        audio.writeframes(b"\x00\x00" * frame_count)
    return output.getvalue()


def _send(client, request_id: int, text_value: str, key: str):
    return client.post(
        f"/demand-box/requests/{request_id}/responses",
        data={
            "payload_json": json.dumps(
                {"text": text_value, "client_response_id": key, "show_sender_photo": False}
            )
        },
    )


def _send_voice(client, request_id: int, key: str):
    return client.post(
        f"/demand-box/requests/{request_id}/responses",
        data={
            "payload_json": json.dumps(
                {"text": "", "client_response_id": key, "show_sender_photo": False}
            )
        },
        files={"audio": ("note.wav", _wav_bytes(), "audio/wav")},
    )


def _send_media(client, request_id: int):
    return client.post(
        f"/demand-box/requests/{request_id}/media",
        data={"kind": "link", "link": "https://example.com/private-chat-media"},
    )


def test_general_chat_opens_without_prior_acceptance_and_hides_private_thread(client, acting_user):
    _seed_users()

    created = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GSN-U-CHATTWO", "client_request_id": "chat-request-0001"},
    )
    assert created.status_code == 200, created.text
    chat = created.json()
    assert chat["status"] == "accepted"
    assert chat["role"] == "sender"

    duplicate = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GMFN-U-CHATTWO", "client_request_id": "chat-request-0002"},
    )
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["id"] == chat["id"]

    first_message = _send(client, chat["id"], "First introduction", "chat-response-before-accept")
    assert first_message.status_code == 200, first_message.text
    assert first_message.json()["delivered_at"]
    voice_before_accept = _send_voice(client, chat["id"], "chat-voice-before-accept")
    assert voice_before_accept.status_code == 200, voice_before_accept.text
    voice_response_id = voice_before_accept.json()["id"]
    assert _send_media(client, chat["id"]).status_code == 200

    acting_user(2)
    pending = client.get("/direct-chats")
    assert pending.status_code == 200, pending.text
    assert pending.json()[0]["role"] == "recipient"
    assert pending.json()[0]["status"] == "accepted"

    voice_played = client.post(
        f"/demand-box/responses/{voice_response_id}/voice-played"
    )
    assert voice_played.status_code == 200, voice_played.text
    voice_played_at = voice_played.json()["played_at"]

    sent_by_recipient = _send(client, chat["id"], "Hello from Chat Two", "chat-response-0001")
    assert sent_by_recipient.json()["delivered_at"]
    assert sent_by_recipient.status_code == 200, sent_by_recipient.text
    assert sent_by_recipient.json()["recipient_user_id"] == 1

    acting_user(1)
    thread = client.get(f"/demand-box/requests/{chat['id']}/responses")
    assert thread.status_code == 200, thread.text
    thread_rows = thread.json()
    thread_texts = [item["text"] for item in thread_rows if item.get("text")]
    assert thread_texts[-1] == "Hello from Chat Two"
    recipient_reply = next(item for item in thread_rows if item.get("text") == "Hello from Chat Two")
    assert recipient_reply["is_mine"] is False
    voice_row = next(item for item in thread_rows if item["id"] == voice_response_id)
    assert voice_row["recipient_voice_played_at"] == voice_played_at

    acting_user(2)
    sender_thread = client.get(f"/demand-box/requests/{chat['id']}/responses")
    assert sender_thread.status_code == 200, sender_thread.text
    sender_voice_row = next(item for item in sender_thread.json() if item["id"] == voice_response_id)
    assert sender_voice_row["recipient_voice_played_at"] is None

    acting_user(1)
    marked = client.post(
        f"/demand-box/requests/{chat['id']}/responses/read",
        json={"peer_user_id": 2},
    )
    assert marked.status_code == 200, marked.text
    assert marked.json()["marked_read"] == 1

    acting_user(3)
    private_thread = client.get(f"/demand-box/requests/{chat['id']}/responses")
    assert private_thread.status_code == 404
    assert client.get("/direct-chats").json() == []


def test_general_chat_retrieves_complete_ordered_history_media_and_consented_photos(
    client,
    acting_user,
):
    _seed_users()
    with engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE users SET profile_image_url = CASE id "
                "WHEN 1 THEN '/uploads/profile/users/chat-one.jpg' "
                "WHEN 2 THEN '/uploads/profile/users/chat-two.jpg' "
                "END WHERE id IN (1, 2)"
            )
        )

    created = client.post(
        "/direct-chats",
        json={
            "recipient_gmfn_id": "GMFN-U-CHATTWO",
            "client_request_id": "chat-history-0001",
        },
    )
    assert created.status_code == 200, created.text
    chat_id = created.json()["id"]

    first = client.post(
        f"/demand-box/requests/{chat_id}/responses",
        data={
            "payload_json": json.dumps(
                {
                    "text": "First retained message",
                    "client_response_id": "chat-history-message-01",
                    "show_sender_photo": True,
                }
            )
        },
    )
    second = client.post(
        f"/demand-box/requests/{chat_id}/responses",
        data={
            "payload_json": json.dumps(
                {
                    "text": "Second retained message",
                    "client_response_id": "chat-history-message-02",
                    "show_sender_photo": False,
                }
            )
        },
    )
    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text
    second_id = second.json()["id"]

    first_attachment = client.post(
        f"/demand-box/responses/{second_id}/media",
        data={"kind": "link", "link": "https://example.com/first-attachment"},
    )
    second_attachment = client.post(
        f"/demand-box/responses/{second_id}/media",
        data={"kind": "link", "link": "https://example.com/second-attachment"},
    )
    assert first_attachment.status_code == 200, first_attachment.text
    assert second_attachment.status_code == 200, second_attachment.text

    acting_user(2)
    third = client.post(
        f"/demand-box/requests/{chat_id}/responses",
        data={
            "payload_json": json.dumps(
                {
                    "text": "Reply retained from the other member",
                    "client_response_id": "chat-history-message-03",
                    "show_sender_photo": True,
                }
            )
        },
    )
    assert third.status_code == 200, third.text

    listed = client.get(f"/demand-box/requests/{chat_id}/responses")
    assert listed.status_code == 200, listed.text
    rows = listed.json()
    assert [row["text"] for row in rows] == [
        "First retained message",
        "Second retained message",
        "Reply retained from the other member",
    ]
    assert rows[0]["author_profile_image_url"] == "/uploads/profile/users/chat-one.jpg"
    assert rows[1]["author_profile_image_url"] is None
    assert rows[2]["author_profile_image_url"] == "/uploads/profile/users/chat-two.jpg"
    assert [item["url"] for item in rows[1]["media_attachments"]] == [
        "https://example.com/first-attachment",
        "https://example.com/second-attachment",
    ]

    acting_user(3)
    assert client.get(f"/demand-box/requests/{chat_id}/responses").status_code == 404

def test_general_chat_decline_is_terminal_and_deduplicated(client, acting_user):
    _seed_users()

    created = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GSN-U-CHATTWO", "client_request_id": "chat-decline-0001"},
    )
    assert created.status_code == 200, created.text
    chat = created.json()

    duplicate = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GMFN-U-CHATTWO", "client_request_id": "chat-decline-0002"},
    )
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["id"] == chat["id"]

    with engine.begin() as conn:
        assert conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM notifications
                WHERE user_id = 2
                  AND kind = 'direct_chat_request'
                  AND action_url = :action_url
                """
            ),
            {"action_url": f"/app/chat?chat_id={chat['id']}"},
        ).scalar_one() == 1

    acting_user(2)
    declined = client.post(f"/direct-chats/{chat['id']}/decline")
    assert declined.status_code == 200, declined.text
    assert declined.json()["status"] == "declined"
    assert _send(client, chat["id"], "Must not send after decline", "chat-decline-message-01").status_code == 409
    assert _send_voice(client, chat["id"], "chat-decline-voice-01").status_code == 409
    assert _send_media(client, chat["id"]).status_code == 409

    acting_user(1)
    assert _send(client, chat["id"], "Must not send from requester", "chat-decline-message-02").status_code == 409
    repeated_after_decline = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GMFN-U-CHATTWO", "client_request_id": "chat-decline-0003"},
    )
    assert repeated_after_decline.status_code == 200, repeated_after_decline.text
    assert repeated_after_decline.json()["id"] == chat["id"]
    assert repeated_after_decline.json()["status"] == "declined"

    with engine.begin() as conn:
        decision_notifications = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM notifications
                WHERE user_id = 1
                  AND kind = 'direct_chat_decision'
                  AND action_url = :action_url
                """
            ),
            {"action_url": f"/app/chat?chat_id={chat['id']}"},
        ).scalar_one()
    assert decision_notifications == 1
def test_general_chat_creation_throttles_new_recipients_but_preserves_duplicate_retry(client, acting_user, monkeypatch):
    _seed_users()

    created = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GSN-U-CHATTWO", "client_request_id": "chat-limit-0001"},
    )
    assert created.status_code == 200, created.text

    monkeypatch.setattr(direct_chats.rate_limiter, "check", lambda **kwargs: Obj(ok=False))
    blocked_new_recipient = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GSN-U-CHATTHREE", "client_request_id": "chat-limit-0002"},
    )
    assert blocked_new_recipient.status_code == 429, blocked_new_recipient.text

    duplicate_retry = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GSN-U-CHATTWO", "client_request_id": "chat-limit-0003"},
    )
    assert duplicate_retry.status_code == 200, duplicate_retry.text
    assert duplicate_retry.json()["id"] == created.json()["id"]
def test_general_chat_moderation_and_message_notifications_are_private_and_consistent(client, acting_user):
    _seed_users()

    created = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GMFN-U-CHATTWO", "client_request_id": "chat-safety-0001"},
    )
    assert created.status_code == 200, created.text
    chat_id = created.json()["id"]

    acting_user(2)
    assert client.post(f"/direct-chats/{chat_id}/accept").status_code == 200

    first = _send(client, chat_id, "First message", "chat-safety-message-01")
    second = _send(client, chat_id, "Second message", "chat-safety-message-02")
    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text

    with engine.begin() as conn:
        notification_rows = conn.execute(
            text(
                """
                SELECT COUNT(*), MAX(message)
                FROM notifications
                WHERE user_id = 1
                  AND kind = 'direct_chat_message'
                  AND action_url = :action_url
                  AND is_read = 0
                """
            ),
            {"action_url": f"/app/chat?chat_id={chat_id}"},
        ).one()
    assert notification_rows[0] == 1
    assert "sent you a message" in str(notification_rows[1] or "")

    acting_user(1)
    marked = client.post(
        f"/demand-box/requests/{chat_id}/responses/read",
        json={"peer_user_id": 2},
    )
    assert marked.status_code == 200, marked.text
    with engine.begin() as conn:
        assert conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM notifications
                WHERE user_id = 1
                  AND kind = 'direct_chat_message'
                  AND action_url = :action_url
                  AND is_read = 0
                """
            ),
            {"action_url": f"/app/chat?chat_id={chat_id}"},
        ).scalar_one() == 0

    acting_user(1)
    blocked = client.post(f"/direct-chats/{chat_id}/block")
    assert blocked.status_code == 200, blocked.text
    assert blocked.json()["status"] == "blocked"
    assert _send(client, chat_id, "Must be blocked", "chat-safety-message-03").status_code == 409
    assert _send_voice(client, chat_id, "chat-safety-voice-03").status_code == 409
    assert _send_media(client, chat_id).status_code == 409
    assert client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GMFN-U-CHATTWO", "client_request_id": "chat-safety-0002"},
    ).json()["status"] == "blocked"

    report = client.post(
        f"/direct-chats/{chat_id}/report",
        json={"reason": "Test report"},
    )
    assert report.status_code == 200, report.text
    with engine.begin() as conn:
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM marketplace_request_activities "
                "WHERE marketplace_request_id = :request_id AND event_type = 'direct_chat_reported'"
            ),
            {"request_id": chat_id},
        ).scalar_one() == 1

    acting_user(3)
    other_chat = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GMFN-U-CHATONE", "client_request_id": "chat-safety-0003"},
    )
    assert other_chat.status_code == 200, other_chat.text
    other_chat_id = other_chat.json()["id"]
    acting_user(1)
    assert client.post(f"/direct-chats/{other_chat_id}/accept").status_code == 200
    acting_user(3)
    terminated = client.post(f"/direct-chats/{other_chat_id}/terminate")
    assert terminated.status_code == 200, terminated.text
    assert terminated.json()["status"] == "terminated"
    assert client.post(f"/direct-chats/{other_chat_id}/terminate").json()["status"] == "terminated"
    assert _send(client, other_chat_id, "Must be ended", "chat-safety-message-04").status_code == 409


def test_general_chat_requires_both_members_for_community_bound_entry(client, acting_user):
    _seed_users()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO clans (id, name, invite_code, community_code, status, invite_uses, created_at)
                VALUES (1, 'Chat Safety Community', 'chat-safety', 'GMFN-C-000001', 'active', 0, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                "INSERT INTO clan_memberships (clan_id, user_id, role, personal_pool_balance) "
                "VALUES (1, 1, 'admin', 0)"
            )
        )

    denied = client.post(
        "/direct-chats",
        json={
            "recipient_gmfn_id": "GMFN-U-CHATTWO",
            "clan_id": 1,
            "client_request_id": "chat-community-0001",
        },
    )
    assert denied.status_code == 403, denied.text

    with engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO clan_memberships (clan_id, user_id, role, personal_pool_balance) "
                "VALUES (1, 2, 'member', 0)"
            )
        )
    allowed = client.post(
        "/direct-chats",
        json={
            "recipient_gmfn_id": "GMFN-U-CHATTWO",
            "clan_id": 1,
            "client_request_id": "chat-community-0002",
        },
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.json()["clan_id"] == 1


def test_general_chat_does_not_change_demandbox_unread_behavior(client, acting_user):
    _seed_users()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO clans (id, name, invite_code, community_code, status, invite_uses, created_at)
                VALUES (1, 'Demand Safety Community', 'demand-safety', 'GMFN-C-000002', 'active', 0, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                "INSERT INTO clan_memberships (clan_id, user_id, role, personal_pool_balance) "
                "VALUES (1, 1, 'admin', 0), (1, 2, 'member', 0)"
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_requests
                    (id, clan_id, user_id, title, description, urgency, status, created_at)
                VALUES (90, 1, 1, 'Demand regression', 'Existing DemandBox flow', 'medium', 'open', CURRENT_TIMESTAMP)
                """
            )
        )

    acting_user(2)
    reply = _send(client, 90, "Demand reply remains available", "demand-regression-0001")
    assert reply.status_code == 200, reply.text
    acting_user(1)
    unread = client.get("/demand-box/responses/unread-summary")
    assert unread.status_code == 200, unread.text
    assert {item["marketplace_request_id"] for item in unread.json()["requests"]} == {90}


def test_direct_chat_requires_authentication(client, monkeypatch):
    existing_overrides = app.dependency_overrides.copy()
    app.dependency_overrides.clear()
    monkeypatch.delenv("GMFN_DEV_MODE", raising=False)
    try:
        response = client.get("/direct-chats")
    finally:
        app.dependency_overrides.update(existing_overrides)
    assert response.status_code in {401, 403}


def test_general_chat_migration_preserves_rows_and_rolls_back_safety_column():
    backend_root = Path(__file__).resolve().parents[1]
    database_path = backend_root / ".tmp-general-chat-safety.db"
    if database_path.exists():
        database_path.unlink()
    isolated_engine = create_engine(f"sqlite:///{database_path.as_posix()}")
    config = Config(str(backend_root / "alembic.ini"))
    config.set_main_option("script_location", str(backend_root / "alembic"))

    try:
        with isolated_engine.begin() as conn:
            config.attributes["connection"] = conn
            command.upgrade(config, "20261209_marketplace_conversation_activity")
            conn.execute(
                text(
                    "INSERT INTO users (id, email, hashed_password, role, gmfn_id) "
                    "VALUES (1, 'migration-chat@example.invalid', 'hashed', 'user', 'GMFN-U-MIGRATION')"
                )
            )
            conn.execute(
                text(
                    "INSERT INTO marketplace_requests (id, user_id, title, description, urgency, status, created_at) "
                    "VALUES (1, 1, 'Existing request', 'Must survive', 'medium', 'open', CURRENT_TIMESTAMP)"
                )
            )
        with isolated_engine.begin() as conn:
            config.attributes["connection"] = conn
            command.upgrade(config, "20261211_general_chat_safety")
        assert "direct_blocked_by_user_id" in {
            column["name"] for column in inspect(isolated_engine).get_columns("marketplace_requests")
        }
        with isolated_engine.connect() as conn:
            assert conn.execute(text("SELECT title FROM marketplace_requests WHERE id = 1")).scalar_one() == "Existing request"

        with isolated_engine.begin() as conn:
            config.attributes["connection"] = conn
            command.downgrade(config, "20261210_general_chat")
        assert "direct_blocked_by_user_id" not in {
            column["name"] for column in inspect(isolated_engine).get_columns("marketplace_requests")
        }
        with isolated_engine.connect() as conn:
            assert conn.execute(text("SELECT title FROM marketplace_requests WHERE id = 1")).scalar_one() == "Existing request"
    finally:
        isolated_engine.dispose()
        if database_path.exists():
            database_path.unlink()


def test_general_chat_shared_message_endpoints_allow_open_contact_and_preserve_closed_safety(client, acting_user):
    _seed_users()

    def send_voice(chat_id: int, key: str):
        return client.post(
            f"/demand-box/requests/{chat_id}/responses",
            data={
                "payload_json": json.dumps(
                    {"client_response_id": key, "show_sender_photo": False}
                )
            },
            files={"audio": ("note.webm", b"not-stored-before-auth-check", "audio/webm")},
        )

    def add_request_media(chat_id: int):
        return client.post(
            f"/demand-box/requests/{chat_id}/media",
            data={"kind": "link", "link": "https://example.com/private"},
        )

    pending = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GMFN-U-CHATTWO", "client_request_id": "chat-endpoint-pending"},
    ).json()
    assert client.get(f"/demand-box/requests/{pending['id']}/responses").status_code == 200
    assert send_voice(pending["id"], "chat-endpoint-pending-voice").status_code != 409
    assert add_request_media(pending["id"]).status_code == 200

    acting_user(2)
    assert client.post(f"/direct-chats/{pending['id']}/decline").status_code == 200
    acting_user(1)
    assert client.get(f"/demand-box/requests/{pending['id']}/responses").status_code == 409
    assert send_voice(pending["id"], "chat-endpoint-declined-voice").status_code == 409
    assert add_request_media(pending["id"]).status_code == 409

    blocked = client.post(
        "/direct-chats",
        json={"recipient_gmfn_id": "GMFN-U-CHATTHREE", "client_request_id": "chat-endpoint-blocked"},
    ).json()
    acting_user(3)
    assert client.post(f"/direct-chats/{blocked['id']}/accept").status_code == 200
    acting_user(1)
    existing_response = _send(client, blocked["id"], "Before block", "chat-endpoint-before-block")
    assert existing_response.status_code == 200, existing_response.text
    response_id = existing_response.json()["id"]
    assert client.post(f"/direct-chats/{blocked['id']}/block").status_code == 200
    assert client.get(f"/demand-box/requests/{blocked['id']}/responses").status_code == 409
    assert send_voice(blocked["id"], "chat-endpoint-blocked-voice").status_code == 409
    assert client.post(
        f"/demand-box/responses/{response_id}/media",
        data={"kind": "link", "link": "https://example.com/after-block"},
    ).status_code == 409

def test_general_chat_notification_persistence_is_atomic_and_retryable(
    client,
    acting_user,
    monkeypatch,
):
    _seed_users()

    def fail_notification(*args, **kwargs):
        raise RuntimeError("injected notification persistence failure")

    monkeypatch.setattr(direct_chats, "create_notification", fail_notification)
    with pytest.raises(RuntimeError, match="injected notification persistence failure"):
        client.post(
            "/direct-chats",
            json={
                "recipient_gmfn_id": "GMFN-U-CHATTWO",
                "client_request_id": "chat-fault-0001",
            },
        )

    with engine.begin() as conn:
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM marketplace_requests "
                "WHERE conversation_kind = 'general_chat'"
            )
        ).scalar_one() == 0
        assert conn.execute(text("SELECT COUNT(*) FROM notifications")).scalar_one() == 0

    monkeypatch.setattr(direct_chats, "create_notification", notification_service.create_notification)
    created = client.post(
        "/direct-chats",
        json={
            "recipient_gmfn_id": "GMFN-U-CHATTWO",
            "client_request_id": "chat-fault-0001",
        },
    )
    assert created.status_code == 200, created.text

    with engine.begin() as conn:
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM marketplace_requests "
                "WHERE conversation_kind = 'general_chat'"
            )
        ).scalar_one() == 1
        assert conn.execute(text("SELECT COUNT(*) FROM notifications")).scalar_one() == 1


def test_general_chat_provider_delivery_failure_does_not_block_in_app_record(
    client,
    acting_user,
    monkeypatch,
):
    _seed_users()

    def fail_provider(*args, **kwargs):
        raise RuntimeError("injected provider failure")

    monkeypatch.setattr(
        notification_service,
        "dispatch_web_push_for_notification",
        fail_provider,
    )
    monkeypatch.setattr(
        notification_service,
        "enqueue_whatsapp_fallback_for_notification",
        fail_provider,
    )

    created = client.post(
        "/direct-chats",
        json={
            "recipient_gmfn_id": "GMFN-U-CHATTWO",
            "client_request_id": "chat-provider-0001",
        },
    )
    assert created.status_code == 200, created.text

    with engine.begin() as conn:
        assert conn.execute(text("SELECT COUNT(*) FROM marketplace_requests")).scalar_one() == 1
        assert conn.execute(text("SELECT COUNT(*) FROM notifications")).scalar_one() == 1


def test_general_chat_duplicate_repairs_missing_request_notification(
    client,
    acting_user,
):
    _seed_users()
    created = client.post(
        "/direct-chats",
        json={
            "recipient_gmfn_id": "GMFN-U-CHATTWO",
            "client_request_id": "chat-repair-0001",
        },
    )
    assert created.status_code == 200, created.text
    chat_id = created.json()["id"]

    with engine.begin() as conn:
        conn.execute(
            text(
                "DELETE FROM notifications "
                "WHERE user_id = 2 AND kind = 'direct_chat_request' "
                "AND action_url = :action_url"
            ),
            {"action_url": f"/app/chat?chat_id={chat_id}"},
        )

    repaired = client.post(
        "/direct-chats",
        json={
            "recipient_gmfn_id": "GMFN-U-CHATTWO",
            "client_request_id": "chat-repair-0002",
        },
    )
    assert repaired.status_code == 200, repaired.text
    assert repaired.json()["id"] == chat_id

    with engine.begin() as conn:
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM marketplace_requests "
                "WHERE conversation_kind = 'general_chat'"
            )
        ).scalar_one() == 1
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM notifications "
                "WHERE user_id = 2 AND kind = 'direct_chat_request' "
                "AND action_url = :action_url"
            ),
            {"action_url": f"/app/chat?chat_id={chat_id}"},
        ).scalar_one() == 1
def test_general_chat_acceptance_notification_is_atomic_and_retryable(
    client,
    acting_user,
    monkeypatch,
):
    _seed_users()
    created = client.post(
        "/direct-chats",
        json={
            "recipient_gmfn_id": "GMFN-U-CHATTWO",
            "client_request_id": "chat-accept-fault-0001",
        },
    )
    assert created.status_code == 200, created.text
    chat_id = created.json()["id"]

    acting_user(2)

    def fail_notification(*args, **kwargs):
        raise RuntimeError("injected acceptance notification persistence failure")

    monkeypatch.setattr(direct_chats, "create_notification", fail_notification)
    with pytest.raises(
        RuntimeError,
        match="injected acceptance notification persistence failure",
    ):
        client.post(f"/direct-chats/{chat_id}/accept")

    with engine.begin() as conn:
        assert conn.execute(
            text(
                "SELECT direct_status FROM marketplace_requests WHERE id = :chat_id"
            ),
            {"chat_id": chat_id},
        ).scalar_one() == "pending"
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM notifications "
                "WHERE kind = 'direct_chat_decision' "
                "AND action_url = :action_url"
            ),
            {"action_url": f"/app/chat?chat_id={chat_id}"},
        ).scalar_one() == 0

    monkeypatch.setattr(direct_chats, "create_notification", notification_service.create_notification)
    accepted = client.post(f"/direct-chats/{chat_id}/accept")
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["status"] == "accepted"

    with engine.begin() as conn:
        assert conn.execute(
            text(
                "SELECT COUNT(*) FROM notifications "
                "WHERE kind = 'direct_chat_decision' "
                "AND action_url = :action_url"
            ),
            {"action_url": f"/app/chat?chat_id={chat_id}"},
        ).scalar_one() == 1
