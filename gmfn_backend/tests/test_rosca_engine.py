import json
from datetime import datetime, timedelta, timezone

from sqlalchemy import text

from app.db.database import Base as BankBase
from app.db.database import SessionLocal, engine
from app.db.bank_models import ExpectedPayment
from app.services.reconciliation_service import create_bank_event, reconcile_batch


def _assert_rejected(client, payload: dict, expected_text: str) -> None:
    response = client.post("/rosca/cycles", json=payload)
    assert response.status_code == 422, response.text
    assert expected_text in response.text


def _seed_rosca_yearly_service(quantity: int = 1) -> None:
    now = datetime.now(timezone.utc)
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM community_pay_in_accounts WHERE clan_id = 1"))
        conn.execute(
            text(
                """
                INSERT INTO community_pay_in_accounts (
                    clan_id,
                    updated_by_user_id,
                    account_name,
                    bank_name,
                    account_number,
                    sort_code,
                    country,
                    currency,
                    status,
                    note
                )
                VALUES (
                    1,
                    1,
                    'GSN ROSCA Test Account',
                    'GSN Test Bank',
                    '12345678',
                    '12-34-56',
                    'GB',
                    'GBP',
                    'verified',
                    'Controlled ROSCA reconciliation fixture'
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO feature_entitlements (
                    owner_user_id,
                    clan_id,
                    shop_id,
                    feature_code,
                    plan_code,
                    quantity_total,
                    quantity_used,
                    status,
                    starts_at,
                    expires_at,
                    payment_reference
                )
                VALUES (
                    1,
                    1,
                    NULL,
                    'rosca_cycle',
                    'rosca_cycle_pack',
                    :quantity,
                    0,
                    'active',
                    :starts_at,
                    :expires_at,
                    'TEST-ROSCA-ENGINE-REF'
                )
                """
            ),
            {
                "quantity": int(quantity),
                "starts_at": now - timedelta(days=1),
                "expires_at": now + timedelta(days=365),
            },
        )


def test_rosca_cycle_creation_uses_yearly_service_without_consuming_entitlement(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()

    res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "June contribution circle",
            "contribution_amount": "25.00",
            "currency": "GBP",
            "interval_days": 14,
        },
    )

    assert res.status_code == 200
    body = res.json()
    cycle = body["cycle"]
    assert body["engine_ready"] is True
    assert cycle["status"] == "collecting"
    assert cycle["total_rounds"] == 2
    assert cycle["total_expected_contributions"] == 4
    assert cycle["total_confirmed_contributions"] == 0
    assert cycle["member_user_ids"] == [1, 2]
    assert cycle["payout_order_user_ids"] == [1, 2]
    assert cycle["rounds"][0]["expected_count"] == 2
    assert cycle["rounds"][0]["payout_user_id"] == 1

    with engine.begin() as conn:
        entitlement = conn.execute(
            text(
                """
                SELECT quantity_used
                FROM feature_entitlements
                WHERE payment_reference = 'TEST-ROSCA-ENGINE-REF'
                """
            )
        ).first()
        usage = conn.execute(
            text(
                """
                SELECT feature_code, units_used, reference_key
                FROM feature_usage_events
                WHERE feature_code = 'rosca_cycle'
                """
            )
        ).first()
        expected_count = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM expected_payments
                WHERE expected_type = 'contribution'
                  AND meta_json LIKE '%"source": "rosca.cycle"%'
                """
            )
        ).scalar_one()
        pool_count = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM pool_events
                WHERE note LIKE 'ROSCA contribution:%'
                """
            )
        ).scalar_one()
        started_event = conn.execute(
            text(
                """
                SELECT event_type
                FROM trust_events
                WHERE event_type = 'rosca.cycle.started'
                """
            )
        ).first()

    assert entitlement is not None
    assert entitlement.quantity_used == 0
    assert usage is None
    assert expected_count == 4
    assert pool_count == 4
    assert started_event is not None

    obligations_res = client.get("/rosca/obligations/me?clan_id=1")
    assert obligations_res.status_code == 200
    obligations = obligations_res.json()["obligations"]
    assert len(obligations) == 2
    assert obligations[0]["source"] == "rosca.cycle"
    assert obligations[0]["writes_commitment_trust_event"] is False


def test_rosca_cycle_creation_respects_disabled_community_domain_rosca_policy(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO community_domains (
                    id,
                    domain_name,
                    display_name,
                    domain_type,
                    template_key,
                    owner_user_id,
                    clan_id,
                    status,
                    verification_status,
                    created_at,
                    updated_at
                )
                VALUES (
                    704,
                    'rosca-policy-test-domain',
                    'ROSCA Policy Test Domain',
                    'ngo_project_network',
                    'ngo_project_network',
                    1,
                    1,
                    'active',
                    'unverified',
                    CURRENT_TIMESTAMP,
                    CURRENT_TIMESTAMP
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO community_domain_policies (
                    id,
                    community_domain_id,
                    policy_key,
                    action_key,
                    scope_type,
                    review_mode,
                    required_role,
                    status,
                    policy_summary,
                    config_json,
                    created_by_user_id,
                    created_at,
                    updated_at
                )
                VALUES (
                    705,
                    704,
                    'domain.feature_policy',
                    'domain.features.configure',
                    'domain',
                    'domain_admin_review',
                    'owner_admin',
                    'active',
                    'ROSCA disabled for Community Domain route test',
                    :config_json,
                    1,
                    CURRENT_TIMESTAMP,
                    CURRENT_TIMESTAMP
                )
                """
            ),
            {
                "config_json": json.dumps(
                    {
                        "features": {
                            "rosca_cycles": "off",
                            "payments_contributions": "admin_only",
                        }
                    }
                )
            },
        )

    res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Blocked domain ROSCA",
            "contribution_amount": "25.00",
            "currency": "GBP",
            "interval_days": 14,
        },
    )

    assert res.status_code == 403, res.text
    detail = res.json()["detail"]
    assert detail["code"] == "community_domain_feature_disabled"
    assert detail["feature_key"] == "rosca_cycles"
    assert "paid ROSCA yearly service" in detail["message"]

    with engine.begin() as conn:
        expected_count = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM expected_payments
                WHERE expected_type = 'contribution'
                  AND meta_json LIKE '%"source": "rosca.cycle"%'
                """
            )
        ).scalar_one()
        started_count = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM trust_events
                WHERE event_type = 'rosca.cycle.started'
                """
            )
        ).scalar_one()

    assert expected_count == 0
    assert started_count == 0


def test_rosca_cycle_creation_rejects_malformed_boundary_controls(
    client,
    override_current_user,
):
    base_payload = {
        "clan_id": 1,
        "title": "Boundary checked circle",
        "contribution_amount": "25.00",
        "currency": "GBP",
        "interval_days": 14,
    }

    for field_name in ("clan_id", "interval_days"):
        payload = dict(base_payload)
        payload[field_name] = False
        _assert_rejected(
            client,
            payload,
            f"{field_name} must be an integer, not a boolean",
        )

        payload[field_name] = 1.5
        _assert_rejected(
            client,
            payload,
            f"{field_name} must be an integer, not a float",
        )

    for field_name in ("member_user_ids", "payout_order_user_ids"):
        payload = dict(base_payload)
        payload[field_name] = [1, False]
        _assert_rejected(
            client,
            payload,
            f"{field_name} must be an integer, not a boolean",
        )

        payload[field_name] = [1, 2.5]
        _assert_rejected(
            client,
            payload,
            f"{field_name} must be an integer, not a float",
        )

    for field_name in ("title", "currency", "note"):
        payload = dict(base_payload)
        payload[field_name] = False
        _assert_rejected(client, payload, f"{field_name} must be text")

        payload[field_name] = 1.5
        _assert_rejected(client, payload, f"{field_name} must be text")

    for bad_value in (True, 25):
        payload = dict(base_payload)
        payload["contribution_amount"] = bad_value
        _assert_rejected(
            client,
            payload,
            "contribution_amount must be a decimal string",
        )

    payload = dict(base_payload)
    payload["start_at"] = 1_783_083_600
    _assert_rejected(
        client,
        payload,
        "start_at must be an ISO datetime string",
    )


def test_rosca_payout_record_rejects_malformed_note_boundary(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()

    create_res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Ready payout circle",
            "contribution_amount": "10.00",
            "currency": "GBP",
        },
    )
    assert create_res.status_code == 200
    cycle_id = create_res.json()["cycle"]["cycle_id"]

    response = client.post(
        f"/rosca/cycles/{cycle_id}/rounds/1/payout?clan_id=1",
        json={"note": False},
    )

    assert response.status_code == 422, response.text
    assert "note must be text" in response.text


def test_rosca_yearly_service_allows_multiple_cycles_without_consuming_entitlement(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()

    for title in ["June contribution circle", "July contribution circle"]:
        res = client.post(
            "/rosca/cycles",
            json={
                "clan_id": 1,
                "title": title,
                "contribution_amount": "25.00",
                "currency": "GBP",
                "interval_days": 14,
            },
        )
        assert res.status_code == 200

    with engine.begin() as conn:
        entitlement = conn.execute(
            text(
                """
                SELECT quantity_used
                FROM feature_entitlements
                WHERE payment_reference = 'TEST-ROSCA-ENGINE-REF'
                """
            )
        ).first()
        cycle_count = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM trust_events
                WHERE event_type = 'rosca.cycle.started'
                """
            )
        ).scalar_one()
        usage_count = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM feature_usage_events
                WHERE feature_code = 'rosca_cycle'
                """
            )
        ).scalar_one()

    assert entitlement is not None
    assert entitlement.quantity_used == 0
    assert cycle_count == 2
    assert usage_count == 0


def test_rosca_cycle_creation_requires_paid_yearly_service(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "contribution_amount": "25.00",
            "currency": "GBP",
        },
    )

    assert res.status_code == 400
    assert "No active ROSCA yearly service" in res.json()["detail"]


def test_rosca_default_payout_order_uses_neutral_membership_order_not_trust_score(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()
    with engine.begin() as conn:
        conn.execute(text("UPDATE users SET trust_score = 40 WHERE id = 1"))
        conn.execute(text("UPDATE users SET trust_score = 92 WHERE id = 2"))

    res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Neutral ordered circle",
            "contribution_amount": "25.00",
            "currency": "GBP",
        },
    )

    assert res.status_code == 200
    cycle = res.json()["cycle"]
    assert cycle["member_user_ids"] == [1, 2]
    assert cycle["payout_order_user_ids"] == [1, 2]
    assert cycle["rounds"][0]["payout_user_id"] == 1

    first_meta = cycle["rounds"][0]["contributions"][0]["meta"]
    assert first_meta["payout_order_policy"]["payout_order_strategy"] == (
        "neutral_clan_membership_order"
    )
    assert first_meta["payout_order_policy"]["trust_scores_by_user_id"] == {}
    assert "General Trust score, Trust band, CCI" in first_meta["payout_order_policy"]["explainable_policy"]


def test_rosca_explicit_payout_order_overrides_neutral_default_order(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()
    with engine.begin() as conn:
        conn.execute(text("UPDATE users SET trust_score = 40 WHERE id = 1"))
        conn.execute(text("UPDATE users SET trust_score = 92 WHERE id = 2"))

    res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Manual order circle",
            "contribution_amount": "25.00",
            "currency": "GBP",
            "payout_order_user_ids": [1, 2],
        },
    )

    assert res.status_code == 200
    cycle = res.json()["cycle"]
    assert cycle["payout_order_user_ids"] == [1, 2]
    assert cycle["rounds"][0]["payout_user_id"] == 1

    first_meta = cycle["rounds"][0]["contributions"][0]["meta"]
    assert first_meta["payout_order_policy"]["payout_order_strategy"] == (
        "explicit_admin_order"
    )


def test_rosca_payout_requires_confirmed_round_then_records_payout(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()

    create_res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Ready payout circle",
            "contribution_amount": "10.00",
            "currency": "GBP",
        },
    )
    assert create_res.status_code == 200
    cycle_id = create_res.json()["cycle"]["cycle_id"]

    blocked = client.post(
        f"/rosca/cycles/{cycle_id}/rounds/1/payout?clan_id=1",
        json={"note": "too early"},
    )
    assert blocked.status_code == 400
    assert "All round contributions" in blocked.json()["detail"]

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                UPDATE expected_payments
                SET status = 'confirmed',
                    paid_amount = amount,
                    remaining_amount = 0,
                    status_reason = 'test_confirmed'
                WHERE reference_display LIKE '%-R1-%'
                """
            )
        )

    payout = client.post(
        f"/rosca/cycles/{cycle_id}/rounds/1/payout?clan_id=1",
        json={"note": "paid outside GSN after bank match"},
    )
    assert payout.status_code == 200
    cycle = payout.json()["cycle"]
    first_round = cycle["rounds"][0]
    assert first_round["ready_for_payout"] is True
    assert first_round["payout_recorded"] is True
    assert first_round["status"] == "payout_recorded"

    with engine.begin() as conn:
        event = conn.execute(
            text(
                """
                SELECT event_type, meta_json
                FROM trust_events
                WHERE event_type = 'rosca.round.payout_recorded'
                """
            )
        ).first()

    assert event is not None
    assert '"external_money_moved_by_gsn": false' in event.meta_json


def test_rosca_notifications_are_created_without_commitment_trust_events(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()

    res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Notification circle",
            "contribution_amount": "15.00",
            "currency": "GBP",
        },
    )
    assert res.status_code == 200

    with engine.begin() as conn:
        cycle_notifications = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM notifications
                WHERE kind = 'rosca.cycle_started'
                """
            )
        ).scalar_one()
        commitment_events = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM trust_events
                WHERE event_type LIKE 'commitment.%'
                """
            )
        ).scalar_one()

    assert cycle_notifications == 2
    assert commitment_events == 0


def test_rosca_reconciliation_creates_contribution_and_round_ready_notifications(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()

    create_res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Bank matched circle",
            "contribution_amount": "10.00",
            "currency": "GBP",
        },
    )
    assert create_res.status_code == 200
    cycle = create_res.json()["cycle"]
    round_one_refs = [
        row["reference_display"]
        for row in cycle["rounds"][0]["contributions"]
    ]

    BankBase.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        for index, reference in enumerate(round_one_refs, start=1):
            expected = (
                db.query(ExpectedPayment)
                .filter(ExpectedPayment.reference_display == reference)
                .one()
            )
            destination = json.loads(expected.meta_json)["settlement_snapshot"]["destination_identity"]
            create_bank_event(
                db,
                clan_id=1,
                source_type="statement_csv",
                source_id=f"rosca-file-{index}",
                direction="credit",
                amount="10.00",
                currency="GBP",
                reference_raw=reference,
                description_raw="rosca contribution",
                bank_txn_id=f"ROSCA-TXN-{index}",
                meta={"destination": destination},
            )

        stats = reconcile_batch(db, clan_id=1, limit=50)
        assert stats["confirmed"] >= 2
    finally:
        db.close()

    with engine.begin() as conn:
        confirmed_notifications = conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM notifications
                WHERE kind = 'rosca.contribution_confirmed'
                """
            )
        ).scalar_one()
        ready_notification = conn.execute(
            text(
                """
                SELECT user_id, action_url
                FROM notifications
                WHERE kind = 'rosca.round_ready'
                """
            )
        ).first()

    assert confirmed_notifications == 2
    assert ready_notification is not None
    assert ready_notification.user_id == 1
    assert "rosca_cycle=" in ready_notification.action_url

    obligations_res = client.get("/rosca/obligations/me?clan_id=1")
    assert obligations_res.status_code == 200
    obligations = obligations_res.json()["obligations"]
    assert len(obligations) == 1
    assert obligations[0]["round_number"] == 2


def test_rosca_default_order_uses_relevant_obligation_evidence_when_available(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO expected_payments (
                    clan_id, user_id, expected_type, amount, currency,
                    paid_amount, remaining_amount, reference_display,
                    reference_normalized, status, meta_json, created_at
                )
                VALUES (
                    1, 2, 'contribution', 25.00, 'GBP',
                    25.00, 0.00, 'OLD-ROSCA-U2', 'old-rosca-u2',
                    'confirmed', '{"source":"rosca.cycle","rosca_cycle_id":"old"}', CURRENT_TIMESTAMP
                )
                """
            )
        )

    res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Evidence ordered circle",
            "contribution_amount": "25.00",
            "currency": "GBP",
        },
    )

    assert res.status_code == 200, res.text
    cycle = res.json()["cycle"]
    assert cycle["member_user_ids"] == [1, 2]
    assert cycle["payout_order_user_ids"] == [2, 1]

    policy = cycle["rounds"][0]["contributions"][0]["meta"]["payout_order_policy"]
    assert policy["payout_order_strategy"] == "purpose_relevant_obligation_evidence_default"
    assert policy["trust_scores_by_user_id"] == {}
    assert policy["cci_scores_by_user_id"] == {}
    assert policy["obligation_evidence_by_user_id"]["2"]["completed_rosca_contributions"] == 1
    assert policy["obligation_evidence_by_user_id"]["1"]["evidence_state"] == "not_enough_relevant_evidence"


def test_rosca_network_breadth_alone_does_not_determine_default_priority(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO trust_events (
                    event_type, clan_id, actor_user_id, subject_user_id, meta_json, dedupe_key
                )
                VALUES
                    ('invited_by', 1, 1, 2, '{"source":"test-network"}', 'test-network-1'),
                    ('co_membership', 1, 1, 2, '{"source":"test-network"}', 'test-network-2'),
                    ('successfully_onboarded', 1, 2, 1, '{"source":"test-network"}', 'test-network-3')
                """
            )
        )

    res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Network neutral circle",
            "contribution_amount": "25.00",
            "currency": "GBP",
        },
    )

    assert res.status_code == 200, res.text
    cycle = res.json()["cycle"]
    assert cycle["payout_order_user_ids"] == [1, 2]
    policy = cycle["rounds"][0]["contributions"][0]["meta"]["payout_order_policy"]
    assert policy["payout_order_strategy"] == "neutral_clan_membership_order"
    assert policy["obligation_evidence_by_user_id"]["2"]["positive_signal_count"] == 0


def test_rosca_ambiguous_adverse_history_is_not_used_as_current_failure(
    client,
    override_current_user,
    seed_user2_member_membership,
):
    _seed_rosca_yearly_service()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO trust_events (
                    event_type, clan_id, actor_user_id, subject_user_id, meta_json, dedupe_key
                )
                VALUES
                    ('loan_defaulted', 1, 1, 2, '{"state":"disputed","reversed_text":"true"}', 'test-adverse-1'),
                    ('repayment_delay', 1, 1, 2, '{"state":"stale"}', 'test-adverse-2')
                """
            )
        )

    res = client.post(
        "/rosca/cycles",
        json={
            "clan_id": 1,
            "title": "Adverse neutral circle",
            "contribution_amount": "25.00",
            "currency": "GBP",
        },
    )

    assert res.status_code == 200, res.text
    cycle = res.json()["cycle"]
    assert cycle["payout_order_user_ids"] == [1, 2]
    policy = cycle["rounds"][0]["contributions"][0]["meta"]["payout_order_policy"]
    assert policy["adverse_evidence_used"] is False
    assert policy["obligation_evidence_by_user_id"]["2"]["adverse_evidence_used"] is False
