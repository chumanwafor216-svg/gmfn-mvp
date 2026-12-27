from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.services.ai_writing_assistance_service import (
    AIAssistanceError,
    OpenAIResponsesWritingProvider,
    build_writing_assistance_provider,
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
        assert conn.execute(text("SELECT SUM(used_count) FROM ai_assistance_allowances")).scalar_one() == 3


def test_product_description_assistance_is_optional_reviewable_and_idempotent(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    monkeypatch.setenv("GMFN_AI_ASSISTANCE_ENABLED", "1")
    monkeypatch.setenv("GMFN_AI_PRODUCT_DESCRIPTION_ENABLED", "1")
    _seed_shop()
    original = "Nails, NGN 2,000 per box. Confirm size and quantity before collection."

    first = client.post("/ai-assistance/product-description", json=_payload("product-description-001", original))
    duplicate = client.post("/ai-assistance/product-description", json=_payload("product-description-001", original))

    assert first.status_code == 200, first.text
    assert first.json()["status"] == "succeeded"
    assert first.json()["original_text"] == original
    assert first.json()["publishes_automatically"] is False
    assert first.json()["member_charge"] is None
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["duplicate"] is True
    assert duplicate.json()["attempt_id"] == first.json()["attempt_id"]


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
    assert "invented_claim:kills germs" in writing_fidelity_issues(
        "Mama Ada liquid soap. Ask about sizes.",
        "Mama Ada liquid soap kills germs. Ask about sizes.",
    )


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


def _configure_real_provider(monkeypatch) -> None:
    monkeypatch.setenv('GMFN_AI_ASSISTANCE_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_SHOP_UPDATE_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_WRITING_PROVIDER', 'openai_responses')
    monkeypatch.setenv('GMFN_AI_REAL_PROVIDER_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_OPENAI_API_KEY', 'test-key-not-live')
    monkeypatch.setenv('GMFN_AI_OPENAI_MODEL', 'gpt-6.2-sol')
    monkeypatch.setenv('GMFN_AI_MAX_INPUT_TOKENS', '2000')
    monkeypatch.setenv('GMFN_AI_MAX_OUTPUT_TOKENS', '600')
    monkeypatch.setenv('GMFN_AI_PROVIDER_MAX_SUBMISSIONS', '2')
    monkeypatch.setenv('GMFN_AI_MEMBER_DAILY_LIMIT', '3')
    monkeypatch.setenv('GMFN_AI_GLOBAL_DAILY_LIMIT', '100')
    monkeypatch.setenv('GMFN_AI_TOTAL_PILOT_LIMIT', '1000')
    monkeypatch.setenv('GMFN_AI_PILOT_PERIOD_KEY', 'pilot-test')


def _allowance_usage() -> list[tuple[str, int, int]]:
    with engine.begin() as conn:
        return [
            (str(scope_type), int(used_count), int(limit_count))
            for scope_type, used_count, limit_count in conn.execute(
                text(
                    'SELECT scope_type, used_count, limit_count '
                    'FROM ai_assistance_allowances ORDER BY scope_type'
                )
            ).all()
        ]


def test_real_provider_mock_boundary_sends_bounded_request_and_parses_response(monkeypatch):
    _configure_real_provider(monkeypatch)
    _seed_shop()
    observed: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        observed['url'] = str(request.url)
        observed['authorization'] = request.headers.get('Authorization')
        observed['client_request_id'] = request.headers.get('X-Client-Request-Id')
        observed['body'] = __import__('json').loads(request.content.decode('utf-8'))
        return httpx.Response(
            200,
            headers={'x-request-id': 'provider-request-001'},
            json={
                'id': 'response-001',
                'output': [
                    {
                        'content': [
                            {
                                'type': 'output_text',
                                'text': 'Shop update: Bread is GBP 5. Pickup Friday. Delivery costs extra.',
                            }
                        ]
                    }
                ],
            },
        )

    source = 'Bread is GBP 5. Pickup Friday. Delivery costs extra.'
    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAIResponsesWritingProvider(http_client=http_client)
        with SessionLocal() as db:
            result = request_shop_update_assistance(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-success-001',
                original_text=source,
                provider=provider,
            )

    assert result['status'] == 'succeeded'
    assert result['provider'] == 'openai_responses'
    assert result['provider_attempt_count'] == 1
    assert observed['url'] == 'https://api.openai.com/v1/responses'
    assert observed['authorization'] == 'Bearer test-key-not-live'
    assert observed['client_request_id'] == 'real-success-001'
    body = observed['body']
    assert isinstance(body, dict)
    assert body['model'] == 'gpt-6.2-sol'
    assert body['store'] is False
    assert body['max_output_tokens'] == 600
    assert body['input'][1]['content'][0]['text'] == source
    assert _allowance_usage() == [
        ('global', 1, 100),
        ('member', 1, 3),
        ('pilot', 1, 1000),
    ]


def test_real_provider_retries_only_explicit_transient_http_and_counts_each_submission(monkeypatch):
    _configure_real_provider(monkeypatch)
    _seed_shop()
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(503, headers={'x-request-id': 'provider-retry-1'})
        return httpx.Response(
            200,
            headers={'x-request-id': 'provider-retry-2'},
            json={'output_text': 'Shop update: Bread is GBP 5. Pickup Friday.'},
        )

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAIResponsesWritingProvider(http_client=http_client)
        with SessionLocal() as db:
            result = request_shop_update_assistance(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-retry-001',
                original_text='Bread is GBP 5. Pickup Friday.',
                provider=provider,
            )

    assert calls == 2
    assert result['status'] == 'succeeded'
    assert result['provider_attempt_count'] == 2
    assert _allowance_usage() == [
        ('global', 2, 100),
        ('member', 2, 3),
        ('pilot', 2, 1000),
    ]


def test_real_provider_mock_response_still_passes_fidelity_gate(monkeypatch):
    _configure_real_provider(monkeypatch)
    _seed_shop()

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={'output_text': 'Shop update: Shoes are GBP 5. Free delivery.'},
        )

    source = 'Shoes are GBP 5. Delivery costs extra.'
    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAIResponsesWritingProvider(http_client=http_client)
        with SessionLocal() as db:
            result = request_shop_update_assistance(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-fidelity-001',
                original_text=source,
                provider=provider,
            )

    assert result['status'] == 'rejected'
    assert result['rejection_code'] == 'meaning_changed'
    assert result['original_text'] == source
    assert result['suggestion_text'] is None


def test_real_provider_timeout_is_durable_unknown_without_blind_retry(monkeypatch):
    _configure_real_provider(monkeypatch)
    _seed_shop()
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        raise httpx.ReadTimeout('simulated timeout', request=request)

    source = 'Bread is GBP 5. Pickup Friday.'
    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAIResponsesWritingProvider(http_client=http_client)
        with SessionLocal() as db:
            first = request_shop_update_assistance(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-timeout-001',
                original_text=source,
                provider=provider,
            )
        with SessionLocal() as db:
            replay = request_shop_update_assistance(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-timeout-001',
                original_text=source,
                provider=provider,
            )

    assert calls == 1
    assert first['status'] == 'unknown'
    assert first['rejection_code'] == 'provider_outcome_unknown'
    assert replay['duplicate'] is True
    assert replay['provider_attempt_count'] == 1
    assert [used for _, used, _ in _allowance_usage()] == [1, 1, 1]


def test_total_pilot_limit_rolls_back_all_scopes_and_new_attempt(monkeypatch):
    _configure_real_provider(monkeypatch)
    monkeypatch.setenv('GMFN_AI_TOTAL_PILOT_LIMIT', '1')
    _seed_shop()

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={'output_text': 'Shop update: Fresh bread today.'})

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAIResponsesWritingProvider(http_client=http_client)
        with SessionLocal() as db:
            first = request_shop_update_assistance(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='pilot-first-001',
                original_text='Fresh bread today.',
                provider=provider,
            )
        with SessionLocal() as db:
            with pytest.raises(AIAssistanceError) as caught:
                request_shop_update_assistance(
                    db,
                    user_id=1,
                    clan_id=1,
                    shop_id=101,
                    client_request_id='pilot-second-001',
                    original_text='Fresh rolls today.',
                    provider=provider,
                )

    assert first['status'] == 'succeeded'
    assert caught.value.code == 'allowance_exhausted'
    assert [used for _, used, _ in _allowance_usage()] == [1, 1, 1]
    with engine.begin() as conn:
        assert conn.execute(text('SELECT COUNT(*) FROM ai_assistance_attempts')).scalar_one() == 1


def test_real_provider_input_ceiling_fails_before_attempt_or_allowance(monkeypatch):
    _configure_real_provider(monkeypatch)
    monkeypatch.setenv('GMFN_AI_MAX_INPUT_TOKENS', '100')
    _seed_shop()
    with httpx.Client(
        transport=httpx.MockTransport(lambda request: httpx.Response(500))
    ) as http_client:
        provider = OpenAIResponsesWritingProvider(http_client=http_client)
        with SessionLocal() as db:
            with pytest.raises(AIAssistanceError) as caught:
                request_shop_update_assistance(
                    db,
                    user_id=1,
                    clan_id=1,
                    shop_id=101,
                    client_request_id='real-too-long-001',
                    original_text='A' * 500,
                    provider=provider,
                )

    assert caught.value.code == 'provider_input_ceiling_exceeded'
    with engine.begin() as conn:
        assert conn.execute(text('SELECT COUNT(*) FROM ai_assistance_attempts')).scalar_one() == 0
        assert conn.execute(text('SELECT COUNT(*) FROM ai_assistance_allowances')).scalar_one() == 0


def test_total_pilot_limit_blocks_retry_without_second_http_submission(monkeypatch):
    _configure_real_provider(monkeypatch)
    monkeypatch.setenv('GMFN_AI_TOTAL_PILOT_LIMIT', '1')
    _seed_shop()
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(503, headers={'x-request-id': 'provider-retry-blocked'})

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAIResponsesWritingProvider(http_client=http_client)
        with SessionLocal() as db:
            result = request_shop_update_assistance(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='pilot-retry-blocked-001',
                original_text='Fresh bread today.',
                provider=provider,
            )

    assert calls == 1
    assert result['status'] == 'failed'
    assert result['rejection_code'] == 'provider_retry_allowance_exhausted'
    assert result['provider_attempt_count'] == 1
    assert [used for _, used, _ in _allowance_usage()] == [1, 1, 1]


def test_real_provider_configuration_remains_disabled_without_kill_switch(monkeypatch):
    _configure_real_provider(monkeypatch)
    monkeypatch.setenv('GMFN_AI_REAL_PROVIDER_ENABLED', '0')
    _seed_shop()

    with pytest.raises(AIAssistanceError) as caught:
        build_writing_assistance_provider()

    assert caught.value.code == 'real_provider_disabled'
    with engine.begin() as conn:
        assert conn.execute(text('SELECT COUNT(*) FROM ai_assistance_attempts')).scalar_one() == 0
        assert conn.execute(text('SELECT COUNT(*) FROM ai_assistance_allowances')).scalar_one() == 0
