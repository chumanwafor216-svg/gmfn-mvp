from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.services.ai_writing_assistance_service import (
    AIAssistanceError,
    request_shop_update_assistance,
    writing_fidelity_issues,
)


def _seed_shop() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT OR IGNORE INTO users (id, email, hashed_password, role, gmfn_id)
                VALUES (1, 'ai-shop-owner@example.test', 'hashed', 'user', 'GSN-U-AI-OWNER')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, description, is_active, created_at
                ) VALUES (101, 1, 1, 'AI Test Shop', 'Isolated writing test', 1, CURRENT_TIMESTAMP)
                """
            )
        )


def _payload(request_id: str, text_value: str) -> dict[str, object]:
    return {
        "shop_id": 101,
        "client_request_id": request_id,
        "original_text": text_value,
    }


def test_shop_update_assistance_preserves_original_and_duplicate_identity(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    monkeypatch.setenv("GMFN_AI_ASSISTANCE_ENABLED", "1")
    monkeypatch.setenv("GMFN_AI_SHOP_UPDATE_ENABLED", "1")
    _seed_shop()
    original = "Shoes ₦5,000 per pair. Ask about sizes first. Pickup Friday. Delivery costs extra."

    first = client.post("/shop-diaries/writing-assistance", json=_payload("request-safe-001", original))
    duplicate = client.post("/shop-diaries/writing-assistance", json=_payload("request-safe-001", original))

    assert first.status_code == 200, first.text
    assert first.json()["status"] == "succeeded"
    assert first.json()["original_text"] == original
    assert first.json()["suggestion_text"].startswith("Shop update:")
    assert first.json()["publishes_automatically"] is False
    assert first.json()["member_charge"] is None
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["duplicate"] is True
    assert duplicate.json()["attempt_id"] == first.json()["attempt_id"]
    with engine.begin() as conn:
        assert conn.execute(text("SELECT COUNT(*) FROM ai_assistance_attempts")).scalar_one() == 1
        assert conn.execute(text("SELECT SUM(used_count) FROM ai_assistance_allowances")).scalar_one() == 2


def test_shop_update_assistance_rejects_invented_claims_and_keeps_draft(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    monkeypatch.setenv("GMFN_AI_ASSISTANCE_ENABLED", "1")
    monkeypatch.setenv("GMFN_AI_SHOP_UPDATE_ENABLED", "1")
    _seed_shop()
    original = "[FAKE:INVENT] Shoes ₦5,000. Ask about sizes. Delivery costs extra."

    response = client.post("/shop-diaries/writing-assistance", json=_payload("request-invent-001", original))

    assert response.status_code == 200, response.text
    assert response.json()["status"] == "rejected"
    assert response.json()["rejection_code"] == "meaning_changed"
    assert response.json()["suggestion_text"] is None
    assert response.json()["original_text"] == original


def test_unknown_outcome_is_durable_and_not_blindly_retried(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    monkeypatch.setenv("GMFN_AI_ASSISTANCE_ENABLED", "1")
    monkeypatch.setenv("GMFN_AI_SHOP_UPDATE_ENABLED", "1")
    _seed_shop()
    original = "[FAKE:UNKNOWN] Fresh bread available after 4pm."

    first = client.post("/shop-diaries/writing-assistance", json=_payload("request-unknown-001", original))
    replay = client.post("/shop-diaries/writing-assistance", json=_payload("request-unknown-001", original))

    assert first.status_code == 200
    assert first.json()["status"] == "unknown"
    assert first.json()["provider_attempt_count"] == 1
    assert replay.json()["duplicate"] is True
    assert replay.json()["provider_attempt_count"] == 1


def test_expired_result_is_not_returned_as_current_suggestion(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    monkeypatch.setenv("GMFN_AI_ASSISTANCE_ENABLED", "1")
    monkeypatch.setenv("GMFN_AI_SHOP_UPDATE_ENABLED", "1")
    _seed_shop()
    original = "Fresh bread available today. Pickup after 4pm."

    first = client.post("/shop-diaries/writing-assistance", json=_payload("request-expired-001", original))
    assert first.status_code == 200
    assert first.json()["status"] == "succeeded"

    with engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE ai_assistance_attempts SET result_expires_at = :expired "
                "WHERE id = :attempt_id"
            ),
            {
                "expired": datetime.now(timezone.utc) - timedelta(minutes=1),
                "attempt_id": first.json()["attempt_id"],
            },
        )

    replay = client.post("/shop-diaries/writing-assistance", json=_payload("request-expired-001", original))

    assert replay.status_code == 200
    assert replay.json()["status"] == "expired"
    assert replay.json()["suggestion_text"] is None
    assert replay.json()["duplicate"] is True
    assert replay.json()["provider_attempt_count"] == 1


def test_private_result_cleanup_preserves_attempt_identity(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    monkeypatch.setenv("GMFN_AI_ASSISTANCE_ENABLED", "1")
    monkeypatch.setenv("GMFN_AI_SHOP_UPDATE_ENABLED", "1")
    _seed_shop()
    original = "Fresh bread available today."

    first = client.post("/shop-diaries/writing-assistance", json=_payload("request-purge-001", original))
    assert first.status_code == 200

    with engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE ai_assistance_attempts SET content_purge_after = :expired "
                "WHERE id = :attempt_id"
            ),
            {
                "expired": datetime.now(timezone.utc) - timedelta(minutes=1),
                "attempt_id": first.json()["attempt_id"],
            },
        )

    replay = client.post("/shop-diaries/writing-assistance", json=_payload("request-purge-001", original))

    assert replay.status_code == 200
    assert replay.json()["attempt_id"] == first.json()["attempt_id"]
    assert replay.json()["duplicate"] is True
    assert replay.json()["original_text"] is None
    assert replay.json()["suggestion_text"] is None
    assert replay.json()["provider_attempt_count"] == 1


def test_fidelity_checker_accepts_safe_pidgin_and_rejects_false_claims():
    original = "Bread na ₦2,500. Abeg ask first. Pickup Friday. Delivery costs extra."
    safe = "Shop update: Bread na ₦2,500. Abeg ask first. Pickup Friday. Delivery has an extra charge."
    invented = "Bread na ₦2,500. Free delivery. All sizes available."

    assert writing_fidelity_issues(original, safe) == []
    assert "invented_claim:free delivery" in writing_fidelity_issues(original, invented)


def test_concurrent_allowance_reservation_never_exceeds_member_limit(monkeypatch):
    monkeypatch.setenv("GMFN_AI_ASSISTANCE_ENABLED", "1")
    monkeypatch.setenv("GMFN_AI_SHOP_UPDATE_ENABLED", "1")
    monkeypatch.setenv("GMFN_AI_MEMBER_DAILY_LIMIT", "1")
    monkeypatch.setenv("GMFN_AI_GLOBAL_DAILY_LIMIT", "10")
    _seed_shop()

    def run(request_id: str) -> str:
        db = SessionLocal()
        try:
            result = request_shop_update_assistance(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id=request_id,
                original_text="Fresh bread available today.",
            )
            return str(result["status"])
        except AIAssistanceError as exc:
            db.rollback()
            return exc.code
        finally:
            db.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(pool.map(run, ("concurrent-001", "concurrent-002")))

    assert sorted(outcomes) == ["allowance_exhausted", "succeeded"]
    with engine.begin() as conn:
        member_used = conn.execute(
            text(
                "SELECT used_count FROM ai_assistance_allowances "
                "WHERE feature_key = 'shop_update_writing' AND scope_type = 'member' AND scope_id = 1"
            )
        ).scalar_one()
    assert member_used == 1
