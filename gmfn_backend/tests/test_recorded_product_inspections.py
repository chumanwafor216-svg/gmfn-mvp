import os

import pytest
from sqlalchemy import inspect, text

from app.core.auth import get_current_user
from app.db.database import engine
from app.main import app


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


@pytest.fixture()
def acting_user():
    users = {
        1: type("UserStub", (), {"id": 1, "role": "member"})(),
        2: type("UserStub", (), {"id": 2, "role": "member"})(),
        3: type("UserStub", (), {"id": 3, "role": "member"})(),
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

    acting_user(3)
    denied = client.get(f"/protected-sales/inspections/{first.json()['id']}")
    assert denied.status_code == 404

