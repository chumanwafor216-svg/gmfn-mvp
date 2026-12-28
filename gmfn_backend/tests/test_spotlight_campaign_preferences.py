from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import threading
from types import SimpleNamespace

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.api.routes import marketplace
from app.core.security import create_access_token
from app.db.database import engine


def _seed_commercial_spotlight() -> None:
    with engine.begin() as conn:
        conn.execute(text("""
            INSERT INTO users (id, email, hashed_password, display_name, role, gmfn_id)
            VALUES
                (1, 'advert-owner@example.com', 'hashed', 'Advert Owner', 'user', 'GMFN-U-ADOWNER'),
                (2, 'advert-viewer@example.com', 'hashed', 'Advert Viewer', 'user', 'GMFN-U-ADVIEWER'),
                (3, 'advert-other@example.com', 'hashed', 'Other Viewer', 'user', 'GMFN-U-ADOTHER'),
                (4, 'advert-admin@example.com', 'hashed', 'Advert Admin', 'admin', 'GMFN-U-ADMIN')
        """))
        conn.execute(text("""
            INSERT INTO clans (id, name, marketplace_name, invite_code, community_code)
            VALUES (1, 'Advert Community', 'Advert Business Area', 'ADVERT1', 'GMFN-C-ADVERT1')
        """))
        conn.execute(text("""
            INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
            VALUES
                (1, 1, 1, 'member', 0),
                (2, 1, 2, 'member', 0),
                (3, 1, 3, 'member', 0)
        """))
        conn.execute(text("""
            INSERT INTO spotlight_campaigns (
                id, owner_user_id, origin_clan_id, content_kind,
                content_fingerprint, status, serving_status, source_kind,
                commercial_mode, distribution_scope, activated_at
            ) VALUES (
                1, 1, 1, 'broadcast_snapshot', 'advert-preference-test',
                'active', 'serving', 'gsn_house', 'paid',
                'direct_communities', CURRENT_TIMESTAMP
            )
        """))
        conn.execute(text("""
            INSERT INTO marketplace_broadcasts (
                id, spotlight_campaign_id, clan_id, author_user_id,
                message, advertiser_contact_phone, priority_mode,
                visibility_scope, serving_status
            ) VALUES (
                1, 1, 1, 1,
                'Premium commercial advert | Private engagement test',
                '+441234567890', 'paid', 'direct_communities', 'serving'
            )
        """))
        conn.execute(text("""
            INSERT INTO spotlight_content_versions (
                campaign_id, version, content_kind, content_fingerprint,
                message, change_kind, activated_at
            ) VALUES (
                1, 1, 'broadcast_snapshot', 'advert-preference-test-v1',
                'Premium commercial advert | Private engagement test',
                'activation', CURRENT_TIMESTAMP
            )
        """))


def _headers(email: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token({'sub': email})}"}


def test_private_advert_save_like_are_idempotent_retrievable_and_removable(client):
    _seed_commercial_spotlight()
    viewer_headers = _headers('advert-viewer@example.com')

    first_save = client.post('/marketplace/spotlight-adverts/1/save', headers=viewer_headers)
    assert first_save.status_code == 200, first_save.text
    assert first_save.json()['saved'] is True

    second_save = client.post('/marketplace/spotlight-adverts/1/save', headers=viewer_headers)
    assert second_save.status_code == 200, second_save.text
    assert second_save.json()['already_saved'] is True

    first_like = client.put('/marketplace/spotlight-adverts/1/like', headers=viewer_headers)
    assert first_like.status_code == 200, first_like.text
    assert first_like.json()['liked'] is True

    preferences = client.get(
        '/marketplace/spotlight-adverts/preferences',
        headers=viewer_headers,
    )
    assert preferences.status_code == 200, preferences.text
    payload = preferences.json()
    assert payload['saved_campaign_ids'] == [1]
    assert payload['liked_campaign_ids'] == [1]
    assert payload['saved_adverts'][0]['spotlight_campaign_id'] == 1
    assert 'like_count' not in payload['saved_adverts'][0]
    assert 'save_count' not in payload['saved_adverts'][0]

    unlike = client.delete('/marketplace/spotlight-adverts/1/like', headers=viewer_headers)
    assert unlike.status_code == 200, unlike.text
    assert unlike.json()['liked'] is False
    after_unlike = client.get(
        '/marketplace/spotlight-adverts/preferences',
        headers=viewer_headers,
    ).json()
    assert after_unlike['saved_campaign_ids'] == [1]
    assert after_unlike['liked_campaign_ids'] == []

    unsave = client.delete('/marketplace/spotlight-adverts/1/save', headers=viewer_headers)
    assert unsave.status_code == 200, unsave.text
    assert unsave.json()['saved'] is False
    after_unsave = client.get(
        '/marketplace/spotlight-adverts/preferences',
        headers=viewer_headers,
    ).json()
    assert after_unsave['saved_campaign_ids'] == []
    assert after_unsave['liked_campaign_ids'] == []


def test_advert_preferences_are_private_and_owner_actions_are_blocked(client):
    _seed_commercial_spotlight()
    viewer_headers = _headers('advert-viewer@example.com')
    other_headers = _headers('advert-other@example.com')
    owner_headers = _headers('advert-owner@example.com')

    assert client.post(
        '/marketplace/spotlight-adverts/1/save',
        headers=viewer_headers,
    ).status_code == 200
    assert client.put(
        '/marketplace/spotlight-adverts/1/like',
        headers=viewer_headers,
    ).status_code == 200

    other_preferences = client.get(
        '/marketplace/spotlight-adverts/preferences',
        headers=other_headers,
    )
    assert other_preferences.status_code == 200, other_preferences.text
    assert other_preferences.json()['saved_campaign_ids'] == []
    assert other_preferences.json()['liked_campaign_ids'] == []

    owner_save = client.post('/marketplace/spotlight-adverts/1/save', headers=owner_headers)
    owner_like = client.put('/marketplace/spotlight-adverts/1/like', headers=owner_headers)
    assert owner_save.status_code == 403, owner_save.text
    assert owner_like.status_code == 403, owner_like.text


def test_preference_write_retries_once_after_a_concurrent_insert(monkeypatch):
    writes: list[dict[str, object]] = []

    def record_write(_db, **kwargs):
        writes.append(kwargs)

    class ConcurrentInsertSession:
        def __init__(self):
            self.commit_count = 0
            self.rollback_count = 0

        def commit(self):
            self.commit_count += 1
            if self.commit_count == 1:
                raise IntegrityError('insert', {}, Exception('unique collision'))

        def rollback(self):
            self.rollback_count += 1

    monkeypatch.setattr(
        marketplace,
        '_write_spotlight_campaign_preference',
        record_write,
    )
    session = ConcurrentInsertSession()

    marketplace._commit_spotlight_campaign_preference(
        session,
        campaign_id=9,
        user_id=4,
        field='liked',
        enabled=True,
    )

    assert session.commit_count == 2
    assert session.rollback_count == 1
    assert len(writes) == 2
    assert writes[0] == writes[1]


def test_paid_spotlight_hide_is_viewer_only_and_persistent(client):
    _seed_commercial_spotlight()
    with engine.begin() as conn:
        conn.execute(text("""
            INSERT INTO marketplace_broadcasts (
                id, spotlight_campaign_id, clan_id, author_user_id,
                message, advertiser_contact_phone, priority_mode,
                visibility_scope, serving_status
            ) VALUES (
                2, 1, 1, 1,
                'Premium commercial advert | Second active placement',
                '+441234567890', 'paid', 'direct_communities', 'serving'
            )
        """))
    viewer_headers = _headers('advert-viewer@example.com')
    other_headers = _headers('advert-other@example.com')

    hidden = client.post(
        '/marketplace/spotlight-adverts/1/hide',
        headers=viewer_headers,
    )
    assert hidden.status_code == 200, hidden.text
    assert hidden.json()['hidden'] is True

    preferences = client.get(
        '/marketplace/spotlight-adverts/preferences',
        headers=viewer_headers,
    )
    assert preferences.status_code == 200, preferences.text
    assert preferences.json()['hidden_campaign_ids'] == [1]

    viewer_rows = client.get('/marketplace/broadcasts', headers=viewer_headers)
    other_rows = client.get('/marketplace/broadcasts', headers=other_headers)
    assert viewer_rows.status_code == 200, viewer_rows.text
    assert other_rows.status_code == 200, other_rows.text
    assert viewer_rows.json()['items'] == []
    assert [item['spotlight_campaign_id'] for item in other_rows.json()['items']] == [1, 1]

    restored = client.delete(
        '/marketplace/spotlight-adverts/1/hide',
        headers=viewer_headers,
    )
    assert restored.status_code == 200, restored.text
    assert restored.json()['hidden'] is False


def test_paid_spotlight_report_reuses_support_queue_idempotently(client):
    _seed_commercial_spotlight()
    viewer_headers = _headers('advert-viewer@example.com')
    admin_headers = _headers('advert-admin@example.com')
    payload = {
        'reason': 'misleading',
        'details': 'The advert does not match the visible product.',
        'idempotency_key': 'spotlight-report-test-1',
        'broadcast_id': 1,
        'content_version': 1,
    }

    first = client.post(
        '/marketplace/spotlight-adverts/1/report',
        headers=viewer_headers,
        json=payload,
    )
    second = client.post(
        '/marketplace/spotlight-adverts/1/report',
        headers=viewer_headers,
        json=payload,
    )
    assert first.status_code == 201, first.text
    assert second.status_code == 201, second.text
    assert first.json()['idempotent_replay'] is False
    assert second.json()['idempotent_replay'] is True
    assert first.json()['support_case']['context']['kind'] == 'spotlight_advert_report'
    assert first.json()['support_case']['context']['campaign_id'] == 1

    queue = client.get('/support-cases/admin/queue', headers=admin_headers)
    assert queue.status_code == 200, queue.text
    assert queue.json()['total'] == 1
    assert queue.json()['items'][0]['context']['broadcast_id'] == 1


def test_paid_spotlight_report_scopes_same_key_and_preserves_viewed_version(client):
    _seed_commercial_spotlight()
    viewer_headers = _headers('advert-viewer@example.com')
    other_headers = _headers('advert-other@example.com')
    same_key = 'spotlight-report-shared-key'

    first = client.post(
        '/marketplace/spotlight-adverts/1/report',
        headers=viewer_headers,
        json={
            'reason': 'spam',
            'idempotency_key': same_key,
            'broadcast_id': 1,
            'content_version': 1,
        },
    )
    assert first.status_code == 201, first.text
    first_case_id = first.json()['support_case']['id']

    with engine.begin() as conn:
        conn.execute(text("""
            INSERT INTO spotlight_content_versions (
                campaign_id, version, content_kind, content_fingerprint,
                message, change_kind, activated_at
            ) VALUES (
                1, 2, 'broadcast_snapshot', 'advert-preference-test-v2',
                'Improved commercial advert', 'correction', CURRENT_TIMESTAMP
            )
        """))
        conn.execute(text("""
            UPDATE spotlight_campaigns
            SET content_version = 2
            WHERE id = 1
        """))
        conn.execute(text("""
            UPDATE marketplace_broadcasts
            SET content_version = 2, message = 'Improved commercial advert'
            WHERE spotlight_campaign_id = 1
        """))

    after_replacement = client.post(
        '/marketplace/spotlight-adverts/1/report',
        headers=viewer_headers,
        json={
            'reason': 'unsafe',
            'idempotency_key': 'spotlight-report-after-replacement',
            'broadcast_id': 1,
            'content_version': 1,
        },
    )
    assert after_replacement.status_code == 201, after_replacement.text
    assert after_replacement.json()['support_case']['context']['campaign_id'] == 1
    assert after_replacement.json()['support_case']['context']['broadcast_id'] == 1
    assert after_replacement.json()['support_case']['context']['content_version'] == 1

    other = client.post(
        '/marketplace/spotlight-adverts/1/report',
        headers=other_headers,
        json={
            'reason': 'spam',
            'idempotency_key': same_key,
            'broadcast_id': 1,
            'content_version': 2,
        },
    )
    assert other.status_code == 201, other.text
    assert other.json()['support_case']['id'] != first_case_id
    assert other.json()['support_case']['requester_user_id'] == 3

    mismatched_retry = client.post(
        '/marketplace/spotlight-adverts/1/report',
        headers=viewer_headers,
        json={
            'reason': 'spam',
            'idempotency_key': same_key,
            'broadcast_id': 1,
            'content_version': 2,
        },
    )
    assert mismatched_retry.status_code == 409, mismatched_retry.text


def test_paid_spotlight_report_concurrent_same_key_rejects_binding_mismatch(
    client,
    monkeypatch,
):
    _seed_commercial_spotlight()
    with engine.begin() as conn:
        conn.execute(text("""
            INSERT INTO marketplace_broadcasts (
                id, spotlight_campaign_id, clan_id, author_user_id,
                message, advertiser_contact_phone, priority_mode,
                visibility_scope, serving_status
            ) VALUES (
                2, 1, 1, 1,
                'Premium commercial advert | Concurrent second placement',
                '+441234567890', 'paid', 'direct_communities', 'serving'
            )
        """))

    barrier = threading.Barrier(2)
    original_creator = marketplace.create_support_case_record

    def concurrent_creator(*args, **kwargs):
        barrier.wait(timeout=5)
        return original_creator(*args, **kwargs)

    monkeypatch.setattr(marketplace, 'create_support_case_record', concurrent_creator)
    headers = _headers('advert-viewer@example.com')
    same_key = 'spotlight-report-concurrent-key'

    def submit(broadcast_id: int):
        return client.post(
            '/marketplace/spotlight-adverts/1/report',
            headers=headers,
            json={
                'reason': 'spam',
                'idempotency_key': same_key,
                'broadcast_id': broadcast_id,
                'content_version': 1,
            },
        )

    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(submit, broadcast_id) for broadcast_id in (1, 2)]
        responses = [future.result(timeout=10) for future in futures]

    assert sorted(response.status_code for response in responses) == [201, 409]
    failed = next(response for response in responses if response.status_code == 409)
    assert failed.json()['detail'] == (
        'This idempotency key is already bound to a different viewed advert'
    )

    with engine.connect() as conn:
        case_count = conn.execute(text("""
            SELECT COUNT(*)
            FROM support_cases
            WHERE requester_user_id = 2
              AND idempotency_key = 'spotlight-report-concurrent-key'
        """)).scalar_one()
    assert case_count == 1


def test_paid_spotlight_report_rejects_creator_returned_mismatched_case(
    client,
    monkeypatch,
):
    _seed_commercial_spotlight()

    def return_existing_case(*args, **kwargs):
        return SimpleNamespace(
            context_json=(
                '{"campaign_id": 1, "broadcast_id": 2, "content_version": 1}'
            )
        ), True, 0

    monkeypatch.setattr(
        marketplace,
        'create_support_case_record',
        return_existing_case,
    )
    response = client.post(
        '/marketplace/spotlight-adverts/1/report',
        headers=_headers('advert-viewer@example.com'),
        json={
            'reason': 'spam',
            'idempotency_key': 'spotlight-report-creator-replay',
            'broadcast_id': 1,
            'content_version': 1,
        },
    )

    assert response.status_code == 409, response.text
    assert response.json()['detail'] == (
        'This idempotency key is already bound to a different viewed advert'
    )
