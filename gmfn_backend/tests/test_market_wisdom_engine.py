from __future__ import annotations

from datetime import datetime, timezone
from types import SimpleNamespace

from sqlalchemy import text

from app.db.database import engine
from app.services import daily_insight_service
from app.services.daily_insight_service import (
    LEGACY_MENTOR_LANGUAGE_MARKERS,
    LEGACY_MENTOR_VISIBLE_FIELDS,
    MARKET_WISDOM_SEED_COPY_VERSION,
    REVIEWED_CONTEXT_WISDOM_PUBLIC_IDS,
    SEED_WISDOM_ENTRIES,
    _build_market_wisdom_mentorship_context,
    _legacy_think_apply,
    _reviewed_context_wisdom_is_due,
    _select_daily_market_wisdom_entry,
    _select_reviewed_context_wisdom_entry,
    public_market_wisdom_entry,
)


def _review_pattern_entry():
    return SimpleNamespace(
        public_id="MW-PILOT-FINANCE-REVIEW",
        version=1,
        title="Review The Pattern",
        principle="Repeated behaviour is easier to improve when it is reviewed as a pattern.",
        short_message="Look for the pattern before judging the latest event.",
        explanation=(
            "One event may be noise; a pattern can show where process, support, or repair is needed."
        ),
        when_to_apply="Use when the same issue appears more than once.",
        action_prompt="Review the last three related records in Community Finance.",
        warning="A pattern describes behaviour; it is not a character label.",
        category="Finance",
        subcategory="Pattern review",
        source_type="research_field",
        source_title="small business cash discipline",
        source_author="",
        confidence_level="reviewed",
        evidence_level="practical",
        related_gsn_modules_json='["Community Finance"]',
    )


def test_review_pattern_action_always_explains_why_without_migrating_old_rows():
    entry = _review_pattern_entry()

    public = public_market_wisdom_entry(entry)
    mentorship = _build_market_wisdom_mentorship_context(
        entry,
        commerce_signal={"available": False, "state": "no_owned_shop"},
        context_key="finance-review",
    )

    expected_reason = (
        "One record can mislead you. Three records help you see if the same problem "
        "keeps happening, so you know what to fix first."
    )
    assert public["explanation"] == expected_reason
    assert public["action_reason"] == expected_reason
    assert mentorship["action"]["text"] == (
        "Review the last three related records in Community Finance."
    )
    assert mentorship["action"]["reason"] == expected_reason


def test_reviewed_context_library_covers_roots_regions_economics_and_motivation():
    entries = {
        item["public_id"]: item
        for item in SEED_WISDOM_ENTRIES
        if item["public_id"] in REVIEWED_CONTEXT_WISDOM_PUBLIC_IDS
    }

    assert entries.keys() == REVIEWED_CONTEXT_WISDOM_PUBLIC_IDS
    assert any(public_id.startswith("MW-ROOTS-") for public_id in entries)
    assert any(public_id.startswith("MW-REGION-") for public_id in entries)
    assert any(public_id.startswith("MW-ECON-") for public_id in entries)
    assert any(public_id.startswith("MW-GSN-MOTIVATION-") for public_id in entries)
    assert all(item["action_prompt"] for item in entries.values())
    assert all(item["explanation"] for item in entries.values())
    assert all(item["source_note"] for item in entries.values())


def test_reviewed_context_rotation_is_bounded_and_deterministic():
    monday = datetime(2026, 11, 30, 12, tzinfo=timezone.utc)
    tuesday = datetime(2026, 12, 1, 12, tzinfo=timezone.utc)
    thursday = datetime(2026, 12, 3, 12, tzinfo=timezone.utc)
    sunday = datetime(2026, 12, 6, 12, tzinfo=timezone.utc)
    entries = [
        SimpleNamespace(public_id=item["public_id"])
        for item in SEED_WISDOM_ENTRIES
    ]

    assert _reviewed_context_wisdom_is_due(monday) is False
    assert _reviewed_context_wisdom_is_due(tuesday) is True
    assert _reviewed_context_wisdom_is_due(thursday) is True
    assert _reviewed_context_wisdom_is_due(sunday) is True

    first = _select_reviewed_context_wisdom_entry(entries, day=tuesday)
    second = _select_reviewed_context_wisdom_entry(entries, day=tuesday)
    assert first is not None
    assert first.public_id in REVIEWED_CONTEXT_WISDOM_PUBLIC_IDS
    assert second is not None
    assert second.public_id == first.public_id


def test_daily_rotation_does_not_pin_the_first_decision_case(monkeypatch):
    entries = [
        SimpleNamespace(public_id="MW-CASE-SELLER-ONE-TAP-AWAY", case_status="pilot"),
        SimpleNamespace(public_id="MW-SEED-TRUST-001", case_status=None),
    ]
    monday = datetime(2026, 11, 30, 12, tzinfo=timezone.utc)

    monkeypatch.setattr(daily_insight_service, "_today_seed", lambda day=None: 1)
    monkeypatch.setattr(
        daily_insight_service,
        "_reviewed_context_wisdom_is_due",
        lambda day=None: False,
    )

    selected = _select_daily_market_wisdom_entry(entries, day=monday)

    assert selected is not None
    assert selected.public_id == "MW-SEED-TRUST-001"


def test_every_governed_legacy_lesson_uses_beginner_copy_and_one_real_life_question():
    for payload in SEED_WISDOM_ENTRIES:
        visible_copy = " ".join(
            str(payload.get(field) or "").lower()
            for field in LEGACY_MENTOR_VISIBLE_FIELDS
        )
        blocked_terms = {
            marker
            for marker in LEGACY_MENTOR_LANGUAGE_MARKERS
            if marker in visible_copy
        }
        challenge = _legacy_think_apply(
            SimpleNamespace(
                public_id=payload["public_id"],
                category=payload["category"],
            )
        )

        assert payload["version"] == MARKET_WISDOM_SEED_COPY_VERSION
        assert blocked_terms == set(), payload["public_id"]
        assert challenge["scenario"]
        assert challenge["question"].count("?") == 1
        assert challenge["question"].lower().startswith(("how would", "what would"))
        assert not challenge["question"].lower().startswith(("what is", "define", "is it"))
        assert challenge["evaluation_dimensions"] == [
            "Name the problem",
            "Use today's lesson",
            "Choose one first step",
            "Explain why it helps",
        ]
        assert challenge["evaluation_available"] is False
        assert "does not send, save, or grade" in challenge["evaluation_boundary"]


def test_information_gap_lesson_uses_the_founder_approved_business_challenge():
    challenge = _legacy_think_apply(
        SimpleNamespace(
            public_id="MW-ECON-INFORMATION-GAP-001",
            category="Finance",
        )
    )

    assert "Chika" in challenge["scenario"]
    assert "used freezer" in challenge["scenario"]
    assert "NGN 180,000" in challenge["scenario"]
    assert "repaired last month" in challenge["scenario"]
    assert "should not hide the repair" in challenge["mentor_explanation"]
    assert "receipt or guarantee" in challenge["mentor_explanation"]
    assert "buyer may still say no" in challenge["mentor_explanation"]
    assert "What would you tell the buyer" in challenge["question"]
    assert "why would that information help" in challenge["question"]
    assert challenge["question"].count("?") == 1


def test_governed_seed_copy_refreshes_existing_old_rows(client):
    client.get("/public/daily-insight")

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                UPDATE market_wisdom_entries
                SET title = 'Make The Next Step Small In Governance',
                    short_message = 'Operational alignment supports governance evidence.',
                    explanation = 'Small finished steps create cleaner evidence than large plans that never move.',
                    action_prompt = 'Create one small next step in Admin.',
                    version = 1
                WHERE public_id = 'MW-PILOT-GOVERNANCE-SMALL'
                """
            )
        )

    client.get("/public/daily-insight")

    with engine.begin() as conn:
        refreshed = conn.execute(
            text(
                """
                SELECT title, short_message, explanation, action_prompt, version
                FROM market_wisdom_entries
                WHERE public_id = 'MW-PILOT-GOVERNANCE-SMALL'
                """
            )
        ).mappings().one()

    assert refreshed["title"] == "Start With One Small Step"
    assert refreshed["short_message"] == (
        "Choose one small community decision job you can finish today."
    )
    assert refreshed["explanation"] == (
        "Big plans can feel hard. One finished job shows you what works and "
        "makes the next step easier to see."
    )
    assert refreshed["action_prompt"] == (
        "Open Admin, choose one small job, and write down when you will finish it."
    )
    assert refreshed["version"] == MARKET_WISDOM_SEED_COPY_VERSION

def test_public_daily_insight_is_mounted_and_governed(client):
    res = client.get("/public/daily-insight")

    assert res.status_code == 200
    body = res.json()
    assert body["date"]
    assert body["text"]
    assert body["source"]
    assert body["public_id"].startswith("MW-")
    assert body["market_wisdom_entry"] is True
    assert body["source_attribution"].startswith(("Source context:", "Inspired by"))
    assert "confidence_level" in body
    assert body["legacy_structure"]["product_name"] == "Legacy"
    assert body["legacy_structure"]["tagline"] == "Bridging the Gap"
    assert body["legacy_structure"]["department"]["key"] in {
        "business-enterprise",
        "economics-finance",
        "leadership-management",
        "psychology-personal-growth",
        "community-society-values",
    }
    assert body["legacy_structure"]["source_stream"]["key"] in {
        "gsn-activity",
        "practical-knowledge",
        "research-knowledge",
        "cultural-wisdom",
        "faith-wisdom",
    }


def test_market_wisdom_tables_are_created_by_migration(client):
    client.get("/public/daily-insight")

    with engine.begin() as conn:
        tables = {
            row[0]
            for row in conn.execute(
                text(
                    """
                    SELECT name
                    FROM sqlite_master
                    WHERE type='table'
                    """
                )
            ).fetchall()
        }

    assert "market_wisdom_entries" in tables
    assert "market_wisdom_sources" in tables
    assert "market_wisdom_exposures" in tables
    assert "market_wisdom_generation_runs" in tables


def test_admin_market_wisdom_review_requires_admin(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    res = client.get("/admin/market-wisdom/entries")

    assert res.status_code == 403


def test_admin_can_list_seeded_approved_market_wisdom(
    client,
    override_current_user,
    seed_clan_admin_membership,
):
    res = client.get("/admin/market-wisdom/entries?status=approved&limit=250")

    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["items"]
    assert len(body["items"]) >= 100
    assert body["items"][0]["status"] == "approved"
    assert body["items"][0]["originality_hash"]
    assert body["items"][0]["semantic_fingerprint"]


def test_seeded_market_wisdom_library_has_pilot_depth(client):
    client.get("/public/daily-insight")

    with engine.begin() as conn:
        total = conn.execute(text("SELECT COUNT(*) FROM market_wisdom_entries")).scalar_one()
        approved = conn.execute(
            text("SELECT COUNT(*) FROM market_wisdom_entries WHERE status = 'approved'")
        ).scalar_one()
        review_required = conn.execute(
            text("SELECT COUNT(*) FROM market_wisdom_entries WHERE status = 'review_required'")
        ).scalar_one()
        pilot_entries = conn.execute(
            text("SELECT COUNT(*) FROM market_wisdom_entries WHERE public_id LIKE 'MW-PILOT-%'")
        ).scalar_one()
        seeded_runs = conn.execute(
            text("SELECT COUNT(*) FROM market_wisdom_generation_runs WHERE category = 'pilot-library'")
        ).scalar_one()

    assert total >= 100
    assert approved >= 100
    assert review_required == 0
    assert pilot_entries >= 100
    assert seeded_runs >= 1


def test_admin_create_rejects_prohibited_or_character_judgement_language(
    client,
    override_current_user,
    seed_clan_admin_membership,
):
    payload = {
        "title": "Bad pressure",
        "principle": "Humiliate the weak person until they comply.",
        "short_message": "Use psychological pressure to dominate the room.",
        "category": "Leadership",
        "source_type": "general_practical_wisdom",
    }

    res = client.post("/admin/market-wisdom/entries", json=payload)

    assert res.status_code == 400
    assert "prohibited" in res.json()["detail"].lower() or "character" in res.json()["detail"].lower()


def test_admin_create_named_source_requires_author(
    client,
    override_current_user,
    seed_clan_admin_membership,
):
    payload = {
        "title": "Clarify the ask",
        "principle": "A request is easier to answer when the real ask is named.",
        "short_message": "Name the request before deciding.",
        "category": "Negotiation",
        "source_type": "named_source",
        "source_title": "Negotiation book",
    }

    res = client.post("/admin/market-wisdom/entries", json=payload)

    assert res.status_code == 400
    assert "source_author" in res.json()["detail"]


def test_admin_create_legacy_source_stream_requires_a_named_source(
    client,
    override_current_user,
    seed_clan_admin_membership,
):
    payload = {
        "title": "Carry the lesson carefully",
        "principle": "A tradition should be named before it is taught.",
        "short_message": "Name the tradition and explain the lesson.",
        "explanation": "This helps the reader understand where the lesson came from.",
        "action_prompt": "Write down the tradition before publishing the lesson.",
        "category": "Community values",
        "source_type": "cultural_tradition",
    }

    res = client.post("/admin/market-wisdom/entries", json=payload)

    assert res.status_code == 400
    assert "source_title" in res.json()["detail"]


def test_admin_approved_computer_copy_is_held_for_mentor_review(
    client,
    override_current_user,
    seed_clan_admin_membership,
):
    payload = {
        "public_id": "MW-TEST-LEGACY-MENTOR-LANGUAGE",
        "title": "Review the next step calmly",
        "principle": "Community context is shaping this reading.",
        "short_message": "Operational alignment supports governance evidence.",
        "category": "Leadership",
        "source_type": "general_practical_wisdom",
        "status": "approved",
    }

    res = client.post("/admin/market-wisdom/entries", json=payload)

    assert res.status_code == 200
    entry = res.json()["entry"]
    assert entry["status"] == "review_required"
    assert entry["validation"]["requires_review"] is True
    assert entry["validation"]["mentor_language_markers"]
    assert len(entry["validation"]["mentor_review_reasons"]) >= 3


def test_faith_tradition_maps_to_the_legacy_faith_source_stream():
    entry = _review_pattern_entry()
    entry.public_id = "MW-TEST-FAITH-STREAM"
    entry.category = "Community values"
    entry.source_type = "faith_tradition"
    entry.source_title = "Reviewed faith teaching"
    entry.source_note = "A reviewed teaching presented without requiring agreement."

    public = public_market_wisdom_entry(entry)

    assert public["legacy_structure"]["source_stream"] == {
        "key": "faith-wisdom",
        "name": "Faith and religious traditions",
    }
    assert public["legacy_structure"]["department"]["key"] == "community-society-values"


def test_recommendation_returns_policy_and_no_character_scoring(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    res = client.get("/market-wisdom/recommendation?context=missed+repayment&signals=loan")

    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["recommendation"]["public_id"].startswith("MW-")
    assert body["why_selected"]
    assert body["trigger_signal"]
    assert body["policy"]["describes_behaviour_not_character"] is True
    assert body["policy"]["no_social_scoring"] is True
    assert body["policy"]["no_public_behavioural_surveillance"] is True
    joined = str(body).lower()
    assert "dishonest person" not in joined
    assert "untrustworthy person" not in joined


def test_recommendation_reports_missing_owned_shop_without_manufacturing_zero_activity(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    res = client.get("/market-wisdom/recommendation?context=dashboard&clan_id=1")

    assert res.status_code == 200
    signal = res.json()["commerce_signal"]
    assert signal["available"] is False
    assert signal["state"] == "no_owned_shop"
    assert signal["evidence_counts"] == {}
    assert signal["first_action_route"] == ""
    assert "Missing commerce data is not a zero-activity finding." in signal["boundaries"]


def test_recommendation_uses_owner_and_community_scoped_shop_setup_signal(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, is_active, created_at
                )
                VALUES (11, 1, 1, 'Owner Shop', 1, CURRENT_TIMESTAMP)
                """
            )
        )

    res = client.get("/market-wisdom/recommendation?context=dashboard&clan_id=1")

    assert res.status_code == 200
    body = res.json()
    signal = body["commerce_signal"]
    assert body["signal_basis"] == "server_commerce"
    assert signal["available"] is True
    assert signal["state"] == "setup_needed"
    assert signal["shop_id"] == 11
    assert signal["clan_id"] == 1
    assert signal["evidence_counts"]["active_products"] == 0
    assert signal["first_action_label"] == "Add a shop item"
    assert signal["first_action_route"] == "/app/shop-assets"


def test_recommendation_treats_attention_and_demand_as_bounded_evidence(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, is_active, created_at
                )
                VALUES (11, 1, 1, 'Owner Shop', 1, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_products (
                    id, clan_id, shop_id, seller_user_id, title,
                    visibility_mode, is_active, created_at
                )
                VALUES (
                    21, 1, 11, 1, 'Visible service',
                    'community_visible', 1, CURRENT_TIMESTAMP
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_requests (
                    id, clan_id, user_id, title, status, created_at
                )
                VALUES (31, 1, 1, 'Current community request', 'open', CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_attention_events (
                    id, event_type, shop_id, clan_id, shop_owner_user_id,
                    source, dedupe_key, created_at
                )
                VALUES (
                    41, 'contact_tap', 11, 1, 1,
                    'public_shop', 'market-wisdom-contact-1', CURRENT_TIMESTAMP
                )
                """
            )
        )

    res = client.get("/market-wisdom/recommendation?context=dashboard&clan_id=1")

    assert res.status_code == 200
    signal = res.json()["commerce_signal"]
    assert signal["available"] is True
    assert signal["state"] == "intent_recorded"
    assert signal["evidence_counts"]["active_products"] == 1
    assert signal["evidence_counts"]["contact_taps_7d"] == 1
    assert signal["evidence_counts"]["open_community_demands"] == 1
    assert signal["first_action_route"] == "/app/shop-control#shop-control-counts"
    joined = " ".join(signal["boundaries"]).lower()
    assert "not buyers" in joined
    assert "not confirmed matches" in joined


def test_recommendation_does_not_cross_selected_community_boundary(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, is_active, created_at
                )
                VALUES (11, NULL, 1, 'Unscoped Owner Shop', 1, CURRENT_TIMESTAMP)
                """
            )
        )

    res = client.get("/market-wisdom/recommendation?context=dashboard&clan_id=1")

    assert res.status_code == 200
    signal = res.json()["commerce_signal"]
    assert signal["available"] is False
    assert signal["state"] == "community_mismatch"
    assert signal["evidence_counts"] == {}
    assert signal["first_action_route"] == ""


def test_marketplace_recommendation_prefers_marketplace_tagged_entries(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    res = client.get(
        "/market-wisdom/recommendation"
        "?context=marketplace"
        "&signals=marketplace"
        "&signals=shop"
        "&signals=trade"
        "&signals=support"
        "&signals=demand"
        "&signals=rosca"
    )

    assert res.status_code == 200
    body = res.json()
    recommendation = body["recommendation"]
    searchable = " ".join(
        [
            recommendation.get("public_id", ""),
            recommendation.get("title", ""),
            recommendation.get("category", ""),
            recommendation.get("subcategory", ""),
            recommendation.get("short_message", ""),
            recommendation.get("action_prompt", ""),
        ]
    ).lower()

    assert recommendation["public_id"].startswith("MW-")
    assert "negotiation" not in searchable
    assert any(
        marker in searchable
        for marker in ("marketplace", "merchant", "shop", "trade", "demand", "spotlight")
    )


def test_feedback_updates_the_exact_exposure_without_creating_a_duplicate(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    daily = client.get("/public/daily-insight").json()

    shown = client.post(
        "/market-wisdom/exposures",
        json={"public_id": daily["public_id"], "action": "shown", "clan_id": 1},
    )
    exposure_id = shown.json()["exposure_id"]
    feedback = client.post(
        "/market-wisdom/feedback",
        json={
            "exposure_id": exposure_id,
            "public_id": daily["public_id"],
            "clan_id": 1,
            "feedback": "helpful",
            "outcome_signal": "mentorship-context:test",
        },
    )

    assert shown.status_code == 200
    assert feedback.status_code == 200
    assert feedback.json()["feedback"] == "helpful"
    assert feedback.json()["exposure_id"] == exposure_id
    assert feedback.json()["suppression_scope"] == "none"

    with engine.begin() as conn:
        rows = conn.execute(
            text(
                """
                SELECT id, feedback, outcome_signal, opened_at
                FROM market_wisdom_exposures
                """
            )
        ).mappings().all()
    assert len(rows) == 1
    assert rows[0]["id"] == exposure_id
    assert rows[0]["feedback"] == "helpful"
    assert rows[0]["outcome_signal"] == (
        f"mwv:{MARKET_WISDOM_SEED_COPY_VERSION}|ctx:mentorship-context:test"
    )
    assert rows[0]["opened_at"] is not None


def test_recommendation_returns_one_bounded_mentorship_context(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    response = client.get("/market-wisdom/recommendation?context=dashboard&clan_id=1")

    assert response.status_code == 200
    body = response.json()
    context = body["mentorship_context"]
    assert context["public_id"] == body["recommendation"]["public_id"]
    assert context["content_version"] == body["recommendation"]["content_version"]
    assert context["observation_basis"] == "reviewed_general"
    assert "does not say that you or your Shop did anything wrong" in context["observation"]
    assert context["lesson"]
    assert context["reflection_question"].endswith("?")
    assert context["action"]["text"]
    assert context["action"]["optional"] is True
    assert context["presentation_mapping"] == {
        "market": "observation",
        "guide": "lesson_and_reflection_question",
        "now": "action",
    }
    feedback = context["feedback"]
    assert feedback["requires_exposure_id"] is True
    assert feedback["requires_content_version"] is True
    assert feedback["reversible"] is True
    assert [option["value"] for option in feedback["options"]] == [
        "helpful",
        "already_doing",
        "not_relevant",
        "wrong_context",
    ]
    assert "never changes access, visibility, trust, credit, or standing" in feedback["boundary"]


def test_feedback_rejects_an_exposure_after_reviewed_content_changes(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    first = client.get("/market-wisdom/recommendation?context=dashboard&clan_id=1").json()
    public_id = first["recommendation"]["public_id"]
    shown = client.post(
        "/market-wisdom/exposures",
        json={"public_id": public_id, "action": "shown", "clan_id": 1},
    )

    with engine.begin() as conn:
        conn.execute(
            text(
                "UPDATE market_wisdom_entries SET version = version + 1 WHERE public_id = :public_id"
            ),
            {"public_id": public_id},
        )

    feedback = client.post(
        "/market-wisdom/feedback",
        json={
            "exposure_id": shown.json()["exposure_id"],
            "public_id": public_id,
            "clan_id": 1,
            "feedback": "helpful",
            "outcome_signal": first["mentorship_context"]["feedback"]["context_key"],
        },
    )

    assert feedback.status_code == 400
    assert "changed after it was shown" in feedback.json()["detail"]


def test_feedback_can_be_replaced_on_the_same_versioned_exposure(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    first = client.get("/market-wisdom/recommendation?context=dashboard&clan_id=1").json()
    public_id = first["recommendation"]["public_id"]
    context_key = first["mentorship_context"]["feedback"]["context_key"]
    shown = client.post(
        "/market-wisdom/exposures",
        json={"public_id": public_id, "action": "shown", "clan_id": 1},
    )
    exposure_id = shown.json()["exposure_id"]

    first_feedback = client.post(
        "/market-wisdom/feedback",
        json={
            "exposure_id": exposure_id,
            "public_id": public_id,
            "clan_id": 1,
            "feedback": "not_relevant",
            "outcome_signal": context_key,
        },
    )
    replacement = client.post(
        "/market-wisdom/feedback",
        json={
            "exposure_id": exposure_id,
            "public_id": public_id,
            "clan_id": 1,
            "feedback": "helpful",
            "outcome_signal": context_key,
        },
    )

    assert first_feedback.status_code == 200
    assert replacement.status_code == 200
    assert replacement.json()["exposure_id"] == exposure_id
    assert replacement.json()["feedback"] == "helpful"
    with engine.begin() as conn:
        assert conn.execute(
            text("SELECT COUNT(*) FROM market_wisdom_exposures")
        ).scalar_one() == 1


def test_feedback_suppression_returns_another_reviewed_entry(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    first = client.get(
        "/market-wisdom/recommendation?context=marketplace&clan_id=1&signals=shop"
    ).json()
    first_public_id = first["recommendation"]["public_id"]
    shown = client.post(
        "/market-wisdom/exposures",
        json={"public_id": first_public_id, "action": "shown", "clan_id": 1},
    )
    feedback = client.post(
        "/market-wisdom/feedback",
        json={
            "exposure_id": shown.json()["exposure_id"],
            "public_id": first_public_id,
            "clan_id": 1,
            "feedback": "not_relevant",
            "outcome_signal": first["mentorship_context"]["feedback"]["context_key"],
        },
    )
    second = client.get(
        "/market-wisdom/recommendation?context=marketplace&clan_id=1&signals=shop"
    )

    assert feedback.status_code == 200
    assert feedback.json()["suppression_scope"] == "entry"
    assert second.status_code == 200
    second_body = second.json()
    assert second_body["recommendation"]["public_id"] != first_public_id
    assert second_body["recommendation"]["market_wisdom_entry"] is True
    assert second_body["mentorship_context"]["public_id"] == second_body["recommendation"]["public_id"]
    assert "reviewed fallback" in second_body["why_selected"]


def test_feedback_rejects_an_unrelated_exposure_id(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    daily = client.get("/public/daily-insight").json()

    response = client.post(
        "/market-wisdom/feedback",
        json={
            "exposure_id": 999999,
            "public_id": daily["public_id"],
            "clan_id": 1,
            "feedback": "helpful",
        },
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Market Wisdom exposure not found."
    with engine.begin() as conn:
        assert conn.execute(
            text("SELECT COUNT(*) FROM market_wisdom_exposures")
        ).scalar_one() == 0


def test_exposure_endpoint_rejects_feedback_without_exact_exposure_binding(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    daily = client.get("/public/daily-insight").json()

    response = client.post(
        "/market-wisdom/exposures",
        json={
            "public_id": daily["public_id"],
            "action": "shown",
            "clan_id": 1,
            "feedback": "helpful",
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Record feedback through /market-wisdom/feedback with an exposure_id."
    )
    with engine.begin() as conn:
        assert conn.execute(
            text("SELECT COUNT(*) FROM market_wisdom_exposures")
        ).scalar_one() == 0


def test_paused_shop_does_not_become_repeated_mentorship_correction(
    client,
    override_current_user_user,
    seed_clan_member_membership,
):
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, is_active, created_at
                )
                VALUES (11, 1, 1, 'Paused Owner Shop', 0, CURRENT_TIMESTAMP)
                """
            )
        )

    response = client.get(
        "/market-wisdom/recommendation?context=dashboard&clan_id=1"
    )

    assert response.status_code == 200
    body = response.json()
    assert body["commerce_signal"]["state"] == "shop_paused"
    context = body["mentorship_context"]
    assert context["observation_basis"] == "reviewed_general"
    assert "paused" not in context["observation"].lower()
    assert context["action"]["label"] == ""
    assert context["action"]["route"] == ""
