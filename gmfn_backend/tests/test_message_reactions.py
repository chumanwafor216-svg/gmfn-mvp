import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError

from app.core.auth import get_current_user
from app.db.database import SessionLocal, engine
from app.db.models import MarketplaceRequestResponseReaction
from app.main import app


@pytest.fixture(autouse=True)
def reactions_enabled_by_default(monkeypatch):
    # The rollback artifact defaults the emergency gate to off. Keep the
    # candidate's normal reaction contract enabled for its existing tests;
    # the rollback-specific test below explicitly disables it.
    monkeypatch.setenv("GSN_MESSAGE_REACTIONS_ENABLED", "1")


@pytest.fixture()
def acting_user():
    users = {
        1: type("UserStub", (), {"id": 1, "display_name": "Owner", "gmfn_id": "GSN-U-REACTION-OWNER", "role": "admin"})(),
        2: type("UserStub", (), {"id": 2, "display_name": "Member", "gmfn_id": "GSN-U-REACTION-MEMBER", "role": "member"})(),
        3: type("UserStub", (), {"id": 3, "display_name": "Outsider", "gmfn_id": "GSN-U-REACTION-OUTSIDER", "role": "member"})(),
    }
    selected = {"user": users[1]}

    def current_user():
        return selected["user"]

    app.dependency_overrides[get_current_user] = current_user

    def select(user_id: int) -> None:
        selected["user"] = users[user_id]

    yield select
    app.dependency_overrides.pop(get_current_user, None)


def _seed_reaction_conversation() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users
                    (id, email, hashed_password, display_name, role, gmfn_id)
                VALUES
                    (1, 'reaction-owner@example.com', 'hashed', 'Owner', 'admin', 'GSN-U-REACTION-OWNER'),
                    (2, 'reaction-member@example.com', 'hashed', 'Member', 'member', 'GSN-U-REACTION-MEMBER'),
                    (3, 'reaction-outsider@example.com', 'hashed', 'Outsider', 'member', 'GSN-U-REACTION-OUTSIDER')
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
                     'Reaction test chat', 'open', CURRENT_TIMESTAMP)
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
                    (1, 1, 1, 2, 'reaction-message-0001', 'A message to react to', 0, CURRENT_TIMESTAMP)
                """
            )
        )


def test_reaction_migration_is_additive_and_enforces_one_member_per_message():
    inspector = inspect(engine)
    assert "marketplace_request_responses" in inspector.get_table_names()
    assert "marketplace_request_response_reactions" in inspector.get_table_names()
    unique_constraints = inspector.get_unique_constraints(
        "marketplace_request_response_reactions"
    )
    assert any(
        constraint.get("name") == "uq_marketplace_response_reaction_member_v1"
        and constraint.get("column_names") == ["response_id", "user_id"]
        for constraint in unique_constraints
    )


def test_authorized_members_can_add_replace_remove_and_see_persisted_reactions(
    client,
    acting_user,
):
    _seed_reaction_conversation()

    owner_view = client.get("/demand-box/requests/1/responses")
    assert owner_view.status_code == 200, owner_view.text
    assert owner_view.json()[0]["reactions"] == []

    added = client.put("/demand-box/responses/1/reaction", json={"emoji": "👍"})
    assert added.status_code == 200, added.text
    assert added.json()["reactions"] == [
        {"emoji": "👍", "count": 1, "reacted_by_me": True}
    ]

    duplicate = client.put("/demand-box/responses/1/reaction", json={"emoji": "👍"})
    assert duplicate.status_code == 200, duplicate.text
    with SessionLocal() as db:
        assert db.query(MarketplaceRequestResponseReaction).count() == 1

    replaced = client.put("/demand-box/responses/1/reaction", json={"emoji": "❤️"})
    assert replaced.status_code == 200, replaced.text
    assert replaced.json()["reactions"] == [
        {"emoji": "❤️", "count": 1, "reacted_by_me": True}
    ]

    acting_user(2)
    recipient_view = client.get("/demand-box/requests/1/responses")
    assert recipient_view.status_code == 200, recipient_view.text
    assert recipient_view.json()[0]["reactions"] == [
        {"emoji": "❤️", "count": 1, "reacted_by_me": False}
    ]
    recipient_added = client.put("/demand-box/responses/1/reaction", json={"emoji": "😂"})
    assert recipient_added.status_code == 200, recipient_added.text
    assert recipient_added.json()["reactions"] == [
        {"emoji": "❤️", "count": 1, "reacted_by_me": False},
        {"emoji": "😂", "count": 1, "reacted_by_me": True},
    ]

    acting_user(1)
    both_members = client.get("/demand-box/requests/1/responses")
    assert both_members.status_code == 200, both_members.text
    assert both_members.json()[0]["reactions"] == [
        {"emoji": "❤️", "count": 1, "reacted_by_me": True},
        {"emoji": "😂", "count": 1, "reacted_by_me": False},
    ]

    removed = client.delete("/demand-box/responses/1/reaction")
    assert removed.status_code == 200, removed.text
    assert removed.json()["reactions"] == [
        {"emoji": "😂", "count": 1, "reacted_by_me": False}
    ]


def test_reaction_mutation_requires_message_participation_and_valid_value(
    client,
    acting_user,
):
    _seed_reaction_conversation()

    acting_user(3)
    outsider = client.put("/demand-box/responses/1/reaction", json={"emoji": "👍"})
    assert outsider.status_code == 404

    acting_user(1)
    malformed = client.put("/demand-box/responses/1/reaction", json={"emoji": "\n"})
    assert malformed.status_code == 422
    non_emoji = client.put("/demand-box/responses/1/reaction", json={"emoji": "hello"})
    assert non_emoji.status_code == 422


def test_database_constraint_rejects_duplicate_member_reactions():
    _seed_reaction_conversation()
    with SessionLocal() as db:
        db.add_all(
            [
                MarketplaceRequestResponseReaction(response_id=1, user_id=1, emoji="👍"),
                MarketplaceRequestResponseReaction(response_id=1, user_id=1, emoji="😂"),
            ]
        )
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()


def test_disabled_reaction_mutations_preserve_existing_rows(
    client,
    acting_user,
    monkeypatch,
):
    _seed_reaction_conversation()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_request_response_reactions
                    (response_id, user_id, emoji)
                VALUES (1, 1, 'ðŸ‘')
                """
            )
        )

    monkeypatch.setenv("GSN_MESSAGE_REACTIONS_ENABLED", "0")
    blocked_add = client.put(
        "/demand-box/responses/1/reaction",
        json={"emoji": "â¤ï¸"},
    )
    assert blocked_add.status_code == 503, blocked_add.text

    blocked_remove = client.delete("/demand-box/responses/1/reaction")
    assert blocked_remove.status_code == 503, blocked_remove.text

    with SessionLocal() as db:
        stored = db.query(MarketplaceRequestResponseReaction).all()
        assert len(stored) == 1
        assert stored[0].response_id == 1
        assert stored[0].user_id == 1
        assert stored[0].emoji == "ðŸ‘"
