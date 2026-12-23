from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import text

from app.core.auth import get_current_user
from app.db.database import SessionLocal, engine
from app.db.models import MarketplaceRequest, MarketplaceRequestResponse
from app.services.private_conversation_service import ensure_private_conversation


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
                    (1, 'private-one@example.com', 'hashed', 'Private One', 'user', 'GMFN-U-PRIVATEONE'),
                    (2, 'private-two@example.com', 'hashed', 'Private Two', 'user', 'GMFN-U-PRIVATETWO')
                """
            )
        )


def test_private_conversation_projection_preserves_contexts_and_public_boundaries(client):
    _seed_users()
    selected = {"user": Obj(id=1, email="private-one@example.com", display_name="Private One", role="user")}

    def current_user():
        return selected["user"]

    from app.main import app

    app.dependency_overrides[get_current_user] = current_user
    try:
        direct = client.post(
            "/direct-chats",
            json={
                "recipient_gmfn_id": "GMFN-U-PRIVATETWO",
                "client_request_id": "private-conversation-root",
            },
        )
        assert direct.status_code == 200, direct.text
        direct_data = direct.json()
        conversation_id = int(direct_data["private_conversation_id"])

        with SessionLocal() as db:
            protected = MarketplaceRequest(
                user_id=1,
                direct_recipient_user_id=2,
                client_request_id="private-conversation-product",
                conversation_kind="demand",
                title="Product enquiry",
                description="A private product question",
                visibility_scope="protected_target",
                category="buying",
                urgency="low",
                status="open",
                created_at=datetime.now(timezone.utc),
            )
            public = MarketplaceRequest(
                user_id=1,
                direct_recipient_user_id=2,
                client_request_id="private-conversation-public",
                conversation_kind="demand",
                title="Public community need",
                description="This must remain outside My Chats",
                visibility_scope="community_visible",
                category="general",
                urgency="low",
                status="open",
                created_at=datetime.now(timezone.utc),
            )
            db.add_all([protected, public])
            db.flush()
            protected_id = int(protected.id)
            public_id = int(public.id)
            ensure_private_conversation(db, request=protected)
            db.add(
                MarketplaceRequestResponse(
                    marketplace_request_id=protected_id,
                    private_conversation_id=conversation_id,
                    author_user_id=2,
                    recipient_user_id=1,
                    client_response_id="private-conversation-message",
                    text="The product context remains protected.",
                    created_at=datetime.now(timezone.utc),
                )
            )
            db.commit()

        listing = client.get("/private-conversations")
        assert listing.status_code == 200, listing.text
        rows = listing.json()
        assert len(rows) == 1
        projection = rows[0]
        assert projection["private_conversation_id"] == conversation_id
        assert projection["direct_chat_id"] == direct_data["id"]
        assert set(projection["context_request_ids"]) == {direct_data["id"], protected_id}
        assert all(context["request_id"] != public_id for context in projection["contexts"])
        assert projection["latest_message"] == "The product context remains protected."

        messages = client.get(f"/private-conversations/{conversation_id}/messages")
        assert messages.status_code == 200, messages.text
        assert [row["text"] for row in messages.json()] == ["The product context remains protected."]

        marked = client.post(f"/private-conversations/{conversation_id}/read")
        assert marked.status_code == 200, marked.text
        assert marked.json()["marked_read"] == 1
    finally:
        app.dependency_overrides.pop(get_current_user, None)
