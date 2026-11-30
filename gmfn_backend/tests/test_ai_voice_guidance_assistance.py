from __future__ import annotations

import httpx
import pytest
from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.services.ai_writing_assistance_service import (
    AIAssistanceError,
    OpenAITranscriptionAssistanceProvider,
    WritingProviderOutcome,
    build_spotlight_value_coaching_provider,
    build_transcription_assistance_provider,
    request_personal_assistant_transcription,
    request_shop_analytics_guidance,
    request_shop_update_assistance,
    request_spotlight_value_coaching,
    request_spotlight_transcription,
)


def _seed_shop() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT OR IGNORE INTO users (id, email, hashed_password, role, gmfn_id)
                VALUES (1, 'ai-owner@example.test', 'hashed', 'user', 'GSN-U-AI-OWNER')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, description, is_active, created_at
                ) VALUES (
                    101, 1, 1, 'AI Test Shop', 'Isolated assistant test', 1, CURRENT_TIMESTAMP
                )
                """
            )
        )


def _enable_fake_pilot(monkeypatch) -> None:
    monkeypatch.setenv('GMFN_AI_ASSISTANCE_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_SHOP_UPDATE_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_GUIDANCE_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_SPOTLIGHT_COACHING_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_TRANSCRIPTION_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_WRITING_PROVIDER', 'fake')
    monkeypatch.setenv('GMFN_AI_GUIDANCE_PROVIDER', 'fake')
    monkeypatch.setenv('GMFN_AI_SPOTLIGHT_COACHING_PROVIDER', 'fake')
    monkeypatch.setenv('GMFN_AI_TRANSCRIPTION_PROVIDER', 'fake')
    monkeypatch.setenv('GMFN_AI_FAKE_TRANSCRIPT', 'Set up Spotlight for Acceptance leather shoes.')
    monkeypatch.setenv('GMFN_AI_MEMBER_DAILY_LIMIT', '3')
    monkeypatch.setenv('GMFN_AI_GLOBAL_DAILY_LIMIT', '100')
    monkeypatch.setenv('GMFN_AI_TOTAL_PILOT_LIMIT', '1000')
    monkeypatch.setenv('GMFN_AI_PILOT_PERIOD_KEY', 'voice-guidance-test')


def _guidance_context() -> str:
    return (
        'Authorised observation: 5 people opened this product. '
        'Possible explanations, not proven causes: the picture may be unclear. '
        'Achievable next action: replace one picture. Review after 24 hours.'
    )


def _spotlight_coaching_context() -> str:
    return (
        'Product: Mama Ada liquid soap\n'
        'Saved product detail: For household cleaning\n'
        'Current seller message: Message me to ask about sizes.\n'
        'Selected media type: video\n'
        'Reviewed short wording: Mama Ada liquid soap: see it used on a real '
        'everyday cleaning task. Message me to ask about sizes.\n'
        'The selected media has not been inspected or verified by AI.'
    )


def test_spotlight_transcription_route_is_explicitly_simulated_and_idempotent(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    _enable_fake_pilot(monkeypatch)
    _seed_shop()
    files = {'audio': ('answer.webm', b'isolated-audio', 'audio/webm')}
    data = {
        'shop_id': '101',
        'client_request_id': 'voice-logical-001',
        'duration_seconds': '2.5',
    }

    first = client.post('/ai-assistance/spotlight-transcriptions', data=data, files=files)
    replay = client.post('/ai-assistance/spotlight-transcriptions', data=data, files=files)

    assert first.status_code == 200, first.text
    assert first.json()['status'] == 'succeeded'
    assert first.json()['simulated'] is True
    assert first.json()['suggestion_text'] == 'Set up Spotlight for Acceptance leather shoes.'
    assert first.json()['logical_attempt_count'] == 1
    assert first.json()['provider_submissions'] == 1
    assert replay.status_code == 200, replay.text
    assert replay.json()['duplicate'] is True
    assert replay.json()['attempt_id'] == first.json()['attempt_id']
    assert replay.json()['provider_submissions'] == 1


def test_personal_assistant_transcription_route_reuses_voice_engine_without_shop(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    _enable_fake_pilot(monkeypatch)
    files = {'audio': ('request.webm', b'global-assistant-audio', 'audio/webm')}
    data = {
        'clan_id': '1',
        'client_request_id': 'personal-assistant-voice-001',
        'duration_seconds': '2.5',
    }

    first = client.post(
        '/ai-assistance/personal-assistant-transcriptions',
        data=data,
        files=files,
    )
    replay = client.post(
        '/ai-assistance/personal-assistant-transcriptions',
        data=data,
        files=files,
    )

    assert first.status_code == 200, first.text
    assert first.json()['status'] == 'succeeded'
    assert first.json()['simulated'] is True
    assert first.json()['logical_attempt_count'] == 1
    assert first.json()['provider_submissions'] == 1
    assert replay.status_code == 200, replay.text
    assert replay.json()['duplicate'] is True
    assert replay.json()['attempt_id'] == first.json()['attempt_id']
    assert replay.json()['provider_submissions'] == 1
    with engine.connect() as conn:
        row = conn.execute(
            text(
                "SELECT shop_id, clan_id, feature_key "
                "FROM ai_assistance_attempts WHERE id = :attempt_id"
            ),
            {'attempt_id': first.json()['attempt_id']},
        ).one()
    assert row.shop_id is None
    assert row.clan_id == 1
    assert row.feature_key == 'personal_assistant_voice_transcription'


def test_personal_assistant_transcription_revalidates_supplied_community(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    _enable_fake_pilot(monkeypatch)
    response = client.post(
        '/ai-assistance/personal-assistant-transcriptions',
        data={
            'clan_id': '999',
            'client_request_id': 'personal-assistant-wrong-community-001',
            'duration_seconds': '2.5',
        },
        files={'audio': ('request.webm', b'global-assistant-audio', 'audio/webm')},
    )

    assert response.status_code == 403
    assert response.json()['detail'] == 'Use a community where you are an active member'


def test_personal_assistant_request_identity_cannot_cross_community(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    _enable_fake_pilot(monkeypatch)
    with engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO clans (id, name, invite_code, status, created_at) "
                "VALUES (2, 'Second Test Clan', 'second-test-clan', 'active', CURRENT_TIMESTAMP)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO clan_memberships "
                "(id, clan_id, user_id, role, personal_pool_balance) "
                "VALUES (2, 2, 1, 'user', 0)"
            )
        )
    files = {'audio': ('request.webm', b'community-bound-audio', 'audio/webm')}
    request_data = {
        'client_request_id': 'personal-assistant-community-bound-001',
        'duration_seconds': '2.5',
    }

    first = client.post(
        '/ai-assistance/personal-assistant-transcriptions',
        data={**request_data, 'clan_id': '1'},
        files=files,
    )
    crossed = client.post(
        '/ai-assistance/personal-assistant-transcriptions',
        data={**request_data, 'clan_id': '2'},
        files=files,
    )

    assert first.status_code == 200, first.text
    assert crossed.status_code == 409, crossed.text
    assert crossed.json()['detail']['code'] == 'request_identity_conflict'


def test_personal_assistant_transcription_service_does_not_require_shop(
    seed_clan_member_membership,
    monkeypatch,
):
    _enable_fake_pilot(monkeypatch)
    with SessionLocal() as db:
        result = request_personal_assistant_transcription(
            db,
            user_id=1,
            clan_id=None,
            client_request_id='personal-assistant-service-001',
            audio_bytes=b'global-assistant-service-audio',
            filename='request.webm',
            mime_type='audio/webm',
            duration_seconds=2.5,
        )

    assert result['status'] == 'succeeded'
    assert result['simulated'] is True
    with engine.connect() as conn:
        shop_id = conn.execute(
            text(
                "SELECT shop_id FROM ai_assistance_attempts "
                "WHERE id = :attempt_id"
            ),
            {'attempt_id': result['attempt_id']},
        ).scalar_one()
    assert shop_id is None


def test_guidance_route_preserves_authorised_facts_and_labels_fake_provider(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    _enable_fake_pilot(monkeypatch)
    _seed_shop()
    context = _guidance_context()

    response = client.post(
        '/ai-assistance/shop-analytics-guidance',
        json={
            'shop_id': 101,
            'client_request_id': 'guidance-logical-001',
            'context_text': context,
        },
    )

    assert response.status_code == 200, response.text
    assert response.json()['status'] == 'succeeded'
    assert response.json()['simulated'] is True
    assert '5 people' in response.json()['suggestion_text']
    assert 'not proven causes' in response.json()['suggestion_text']
    assert 'replace one picture' in response.json()['suggestion_text']


def test_spotlight_value_coaching_reuses_shared_attempt_path_and_is_idempotent(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    _enable_fake_pilot(monkeypatch)
    _seed_shop()
    payload = {
        'shop_id': 101,
        'client_request_id': 'spotlight-coaching-logical-001',
        'context_text': _spotlight_coaching_context(),
    }

    first = client.post('/ai-assistance/spotlight-value-coaching', json=payload)
    replay = client.post('/ai-assistance/spotlight-value-coaching', json=payload)

    assert first.status_code == 200, first.text
    assert first.json()['status'] == 'succeeded'
    assert first.json()['simulated'] is True
    assert first.json()['publishes_automatically'] is False
    assert first.json()['member_charge'] is None
    assert first.json()['suggestion_text'].startswith('Mama Ada liquid soap:')
    assert replay.status_code == 200, replay.text
    assert replay.json()['duplicate'] is True
    assert replay.json()['attempt_id'] == first.json()['attempt_id']
    assert replay.json()['provider_submissions'] == 1


class _InventingCoachingProvider:
    key = 'fake'

    def generate(self, original: str, *, request_id: str) -> WritingProviderOutcome:
        return WritingProviderOutcome(
            status='succeeded',
            suggestion='Guaranteed germ-killing soap. Always available with free delivery.',
            provider_request_id=f'inventing-{request_id}',
        )


def test_spotlight_value_coaching_rejects_invented_claims(monkeypatch):
    _enable_fake_pilot(monkeypatch)
    _seed_shop()

    with SessionLocal() as db:
        result = request_spotlight_value_coaching(
            db,
            user_id=1,
            clan_id=1,
            shop_id=101,
            client_request_id='spotlight-coaching-invention-001',
            context_text=_spotlight_coaching_context(),
            provider=_InventingCoachingProvider(),
        )

    assert result['status'] == 'rejected'
    assert result['rejection_code'] == 'meaning_changed'
    assert result['suggestion_text'] is None


def test_voice_and_guidance_routes_reject_a_non_owner(
    client,
    override_current_user_user,
    seed_clan_member_membership,
    monkeypatch,
):
    _enable_fake_pilot(monkeypatch)
    _seed_shop()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT OR IGNORE INTO users (id, email, hashed_password, role, gmfn_id)
                VALUES (2, 'different-owner@example.test', 'hashed', 'user', 'GSN-U-DIFFERENT')
                """
            )
        )
        conn.execute(
            text('UPDATE marketplace_shops SET owner_user_id = 2 WHERE id = 101')
        )

    guidance = client.post(
        '/ai-assistance/shop-analytics-guidance',
        json={
            'shop_id': 101,
            'client_request_id': 'guidance-non-owner-001',
            'context_text': _guidance_context(),
        },
    )
    voice = client.post(
        '/ai-assistance/spotlight-transcriptions',
        data={
            'shop_id': '101',
            'client_request_id': 'voice-non-owner-001',
            'duration_seconds': '2.5',
        },
        files={'audio': ('answer.webm', b'isolated-audio', 'audio/webm')},
    )
    coaching = client.post(
        '/ai-assistance/spotlight-value-coaching',
        json={
            'shop_id': 101,
            'client_request_id': 'spotlight-coaching-non-owner-001',
            'context_text': _spotlight_coaching_context(),
        },
    )

    assert guidance.status_code == 403
    assert voice.status_code == 403
    assert coaching.status_code == 403


def test_writing_voice_and_guidance_share_one_cumulative_allowance(monkeypatch):
    _enable_fake_pilot(monkeypatch)
    monkeypatch.setenv('GMFN_AI_MEMBER_DAILY_LIMIT', '2')
    _seed_shop()

    with SessionLocal() as db:
        writing = request_shop_update_assistance(
            db,
            user_id=1,
            clan_id=1,
            shop_id=101,
            client_request_id='shared-writing-001',
            original_text='Shoes are GBP 15. Ask about sizes first.',
        )
    with SessionLocal() as db:
        voice = request_spotlight_transcription(
            db,
            user_id=1,
            clan_id=1,
            shop_id=101,
            client_request_id='shared-voice-001',
            audio_bytes=b'voice-bytes',
            filename='voice.webm',
            mime_type='audio/webm',
            duration_seconds=2,
        )
    with SessionLocal() as db:
        with pytest.raises(AIAssistanceError) as raised:
            request_shop_analytics_guidance(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='shared-guidance-001',
                context_text=_guidance_context(),
            )
        db.rollback()

    assert writing['provider_submissions'] == 1
    assert voice['provider_submissions'] == 1
    assert raised.value.code == 'allowance_exhausted'
    with engine.begin() as conn:
        rows = conn.execute(
            text(
                "SELECT scope_type, used_count, limit_count "
                "FROM ai_assistance_allowances "
                "WHERE feature_key = 'shop_update_writing' ORDER BY scope_type"
            )
        ).all()
    assert [(row[0], row[1], row[2]) for row in rows] == [
        ('global', 2, 100),
        ('member', 2, 2),
        ('pilot', 2, 1000),
    ]


def _configure_real_transcription(monkeypatch) -> None:
    monkeypatch.setenv('GMFN_AI_ASSISTANCE_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_TRANSCRIPTION_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_TRANSCRIPTION_PROVIDER', 'openai_transcriptions')
    monkeypatch.setenv('GMFN_AI_REAL_PROVIDER_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_OPENAI_API_KEY', 'test-key-not-live')
    monkeypatch.setenv('GMFN_AI_OPENAI_TRANSCRIPTION_MODEL', 'gpt-transcribe')
    monkeypatch.setenv('GMFN_AI_TRANSCRIPTION_MAX_SUBMISSIONS', '1')
    monkeypatch.setenv('GMFN_AI_MEMBER_DAILY_LIMIT', '3')
    monkeypatch.setenv('GMFN_AI_GLOBAL_DAILY_LIMIT', '100')
    monkeypatch.setenv('GMFN_AI_TOTAL_PILOT_LIMIT', '1000')
    monkeypatch.setenv('GMFN_AI_PILOT_PERIOD_KEY', 'voice-boundary-test')


def test_real_transcription_mock_boundary_sends_multipart_and_parses_text(monkeypatch):
    _configure_real_transcription(monkeypatch)
    _seed_shop()
    observed: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        observed['url'] = str(request.url)
        observed['authorization'] = request.headers.get('Authorization')
        observed['content_type'] = request.headers.get('Content-Type')
        observed['body'] = request.content
        return httpx.Response(
            200,
            headers={'x-request-id': 'transcription-provider-001'},
            json={'text': 'I wan show customers how my liquid soap dey clean greasy pot.'},
        )

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAITranscriptionAssistanceProvider(http_client=http_client)
        with SessionLocal() as db:
            result = request_spotlight_transcription(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-voice-001',
                audio_bytes=b'bounded-audio-body',
                filename='answer.webm',
                mime_type='audio/webm',
                duration_seconds=3,
                provider=provider,
            )

    assert result['status'] == 'succeeded'
    assert result['simulated'] is False
    assert result['suggestion_text'] == (
        'I wan show customers how my liquid soap dey clean greasy pot.'
    )
    assert observed['url'] == 'https://api.openai.com/v1/audio/transcriptions'
    assert observed['authorization'] == 'Bearer test-key-not-live'
    assert str(observed['content_type']).startswith('multipart/form-data; boundary=')
    assert b'gpt-transcribe' in observed['body']
    assert b'bounded-audio-body' in observed['body']


def test_real_transcription_preserves_retryable_provider_reason(monkeypatch):
    _configure_real_transcription(monkeypatch)
    _seed_shop()

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            503,
            headers={'x-request-id': 'transcription-provider-busy-001'},
            json={'error': {'message': 'temporarily unavailable'}},
        )

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAITranscriptionAssistanceProvider(http_client=http_client)
        with SessionLocal() as db:
            result = request_spotlight_transcription(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-voice-provider-busy-001',
                audio_bytes=b'bounded-audio-body',
                filename='answer.webm',
                mime_type='audio/webm',
                duration_seconds=3,
                provider=provider,
            )

    assert result['status'] == 'failed'
    assert result['rejection_code'] == 'provider_http_503_retry_exhausted'
    assert result['provider_submissions'] == 1


def test_real_transcription_identifies_provider_quota_without_false_retry(monkeypatch):
    _configure_real_transcription(monkeypatch)
    _seed_shop()

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            429,
            headers={'x-request-id': 'transcription-provider-quota-001'},
            json={
                'error': {
                    'message': 'quota exhausted',
                    'type': 'insufficient_quota',
                    'code': 'insufficient_quota',
                }
            },
        )

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAITranscriptionAssistanceProvider(http_client=http_client)
        with SessionLocal() as db:
            result = request_spotlight_transcription(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-voice-provider-quota-001',
                audio_bytes=b'bounded-audio-body',
                filename='answer.webm',
                mime_type='audio/webm',
                duration_seconds=3,
                provider=provider,
            )

    assert result['status'] == 'failed'
    assert result['rejection_code'] == 'provider_insufficient_quota'
    assert result['provider_submissions'] == 1


def test_real_transcription_relabels_verified_ogg_opus_without_changing_audio(monkeypatch):
    _configure_real_transcription(monkeypatch)
    _seed_shop()
    observed: dict[str, object] = {}
    audio = b'OggSbounded-whatsapp-opus-body'

    def handler(request: httpx.Request) -> httpx.Response:
        observed['body'] = request.content
        return httpx.Response(
            200,
            headers={'x-request-id': 'transcription-provider-opus-001'},
            json={'text': 'The price is fifteen pounds.'},
        )

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAITranscriptionAssistanceProvider(http_client=http_client)
        with SessionLocal() as db:
            result = request_spotlight_transcription(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-voice-opus-001',
                audio_bytes=audio,
                filename='whatsapp-answer.opus',
                mime_type='audio/opus',
                duration_seconds=3,
                provider=provider,
            )

    body = bytes(observed['body'])
    assert result['status'] == 'succeeded'
    assert b'filename="whatsapp-answer.ogg"' in body
    assert b'Content-Type: audio/ogg' in body
    assert audio in body


def test_real_spotlight_coaching_mock_boundary_accepts_truthful_wording(monkeypatch):
    _enable_fake_pilot(monkeypatch)
    monkeypatch.setenv('GMFN_AI_SPOTLIGHT_COACHING_PROVIDER', 'openai_responses')
    monkeypatch.setenv('GMFN_AI_REAL_PROVIDER_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_OPENAI_API_KEY', 'test-key-not-live')
    _seed_shop()

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            headers={'x-request-id': 'spotlight-coaching-provider-001'},
            json={
                'output_text': (
                    'Mama Ada liquid soap: see it used on a real everyday cleaning task. '
                    'Message me to ask about sizes.'
                )
            },
        )

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = build_spotlight_value_coaching_provider(http_client=http_client)
        with SessionLocal() as db:
            result = request_spotlight_value_coaching(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-spotlight-truthful-001',
                context_text=_spotlight_coaching_context(),
                provider=provider,
            )

    assert result['status'] == 'succeeded'
    assert result['simulated'] is False
    assert result['suggestion_text'] == (
        'Mama Ada liquid soap: see it used on a real everyday cleaning task. '
        'Message me to ask about sizes.'
    )


def test_real_spotlight_coaching_mock_boundary_rejects_invented_performance(monkeypatch):
    _enable_fake_pilot(monkeypatch)
    monkeypatch.setenv('GMFN_AI_SPOTLIGHT_COACHING_PROVIDER', 'openai_responses')
    monkeypatch.setenv('GMFN_AI_REAL_PROVIDER_ENABLED', '1')
    monkeypatch.setenv('GMFN_AI_OPENAI_API_KEY', 'test-key-not-live')
    _seed_shop()

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            headers={'x-request-id': 'spotlight-coaching-provider-002'},
            json={
                'output_text': (
                    'Mama Ada liquid soap kills germs on every greasy pot. '
                    'Message me to ask about sizes.'
                )
            },
        )

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = build_spotlight_value_coaching_provider(http_client=http_client)
        with SessionLocal() as db:
            result = request_spotlight_value_coaching(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-spotlight-invention-001',
                context_text=_spotlight_coaching_context(),
                provider=provider,
            )

    assert result['status'] == 'rejected'
    assert result['rejection_code'] == 'meaning_changed'
    assert result['suggestion_text'] is None


def test_real_transcription_timeout_is_unknown_and_not_blindly_retried(monkeypatch):
    _configure_real_transcription(monkeypatch)
    _seed_shop()
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        raise httpx.ReadTimeout('simulated timeout', request=request)

    with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
        provider = OpenAITranscriptionAssistanceProvider(http_client=http_client)
        with SessionLocal() as db:
            first = request_spotlight_transcription(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-voice-timeout-001',
                audio_bytes=b'bounded-audio-body',
                filename='answer.webm',
                mime_type='audio/webm',
                duration_seconds=3,
                provider=provider,
            )
        with SessionLocal() as db:
            replay = request_spotlight_transcription(
                db,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='real-voice-timeout-001',
                audio_bytes=b'bounded-audio-body',
                filename='answer.webm',
                mime_type='audio/webm',
                duration_seconds=3,
                provider=provider,
            )

    assert calls == 1
    assert first['status'] == 'unknown'
    assert first['provider_submissions'] == 1
    assert replay['duplicate'] is True
    assert replay['provider_submissions'] == 1


def test_real_transcription_cannot_activate_with_kill_switch_off(monkeypatch):
    _configure_real_transcription(monkeypatch)
    monkeypatch.setenv('GMFN_AI_REAL_PROVIDER_ENABLED', '0')

    with pytest.raises(AIAssistanceError) as raised:
        build_transcription_assistance_provider()

    assert raised.value.code == 'real_provider_disabled'
