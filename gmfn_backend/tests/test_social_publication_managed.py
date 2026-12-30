from datetime import datetime, timezone
from decimal import Decimal
import json
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api.routes.social_publication import (
    PublishIn,
    ScheduleUpdateIn,
    _require_active_public_shop,
    publish_public_shop,
    update_publication_schedule,
)
from app.db.database import SessionLocal
from app.db.models import CommunityDomain, User
from app.db.pipeline_credit_models import PipelineCreditAccount, PipelineCreditLedgerEntry
from app.db.social_publication_models import SocialPublication, SocialPublicationAttempt, SocialPublicationCommunityRoute, SocialPublicationConnection, SocialPublicationCreditReservation
from app.services import social_publication_service
from app.services.pipeline_credit_service import ACCOUNT_PURPOSE_CUSTOMER, InsufficientPipelineCreditError, allocate_pipeline_credits, debit_pipeline_credits, pipeline_credit_balance


def _seed_publication(db, *, user_id: int, funded_credits: str, providers: tuple[str, ...]) -> SocialPublication:
    db.add(User(id=user_id, email=f"managed-social-{user_id}@pytest.example", hashed_password="hashed", role="user"))
    db.flush()
    allocate_pipeline_credits(
        db,
        amount=funded_credits,
        idempotency_key=f"managed-social-allocation-{user_id}",
        owner_type="user",
        owner_user_id=user_id,
        account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
        currency="PC",
        workflow_key="test.managed_social.allocation",
        commit=True,
    )
    publication = SocialPublication(
        user_id=user_id,
        idempotency_key=f"managed-social-publication-{user_id}",
        source_type="public_shop",
        source_reference=f"public-shop:TEST-{user_id}",
        canonical_url=f"https://example.test/shop/{user_id}",
        title="Test GSN Shop",
        message="Open this GSN Shop",
        requested_at=datetime.now(timezone.utc),
    )
    db.add(publication)
    db.flush()
    for index, provider in enumerate(providers):
        connection = SocialPublicationConnection(
            user_id=user_id,
            provider=provider,
            destination_kind="test_destination",
            destination_id=f"destination-{user_id}-{index}",
            destination_name=f"Destination {index + 1}",
            access_token_encrypted="unused-in-test",
            status="connected",
            scopes="test",
        )
        db.add(connection)
        db.flush()
        db.add(SocialPublicationAttempt(publication_id=publication.id, connection_id=connection.id))
    db.commit()
    db.refresh(publication)
    return publication


def test_supported_managed_providers_are_exactly_facebook_and_linkedin():
    assert social_publication_service.PROVIDERS == ("facebook", "linkedin")


def test_managed_publish_requires_explicit_cost_confirmation():
    with pytest.raises(HTTPException) as caught:
        publish_public_shop(
            PublishIn(connection_ids=[1], idempotency_key="managed-confirmation-001"),
            request=SimpleNamespace(),
            db=None,
            current_user=SimpleNamespace(id=1, gmfn_id="GSN-U-1"),
        )
    assert caught.value.status_code == 409
    assert "Confirm" in str(caught.value.detail)


def test_managed_publish_debits_facebook_and_linkedin_once_and_retry_is_free(monkeypatch):
    db = SessionLocal()
    try:
        publication = _seed_publication(
            db,
            user_id=91077,
            funded_credits="3.00",
            providers=("facebook", "linkedin"),
        )
        monkeypatch.setattr(social_publication_service, "require_payment_operations_enabled", lambda: None)
        seen_providers = []

        def publish(connection, current_publication):
            seen_providers.append(connection.provider)
            return {
                "provider_post_id": f"post-{connection.id}",
                "provider_permalink": f"https://example.test/post/{connection.id}",
                "provider_request_id": f"request-{connection.id}",
            }

        monkeypatch.setattr(social_publication_service, "_publish_one", publish)
        first = social_publication_service.execute_publication(db, publication)
        assert first.status == "confirmed"
        assert seen_providers == ["facebook", "linkedin"]

        account = db.query(PipelineCreditAccount).filter_by(account_key="customer_service:user:91077").one()
        assert pipeline_credit_balance(db, account_id=account.id) == 1
        assert db.query(PipelineCreditLedgerEntry).filter_by(workflow_key="social_publication.daily").count() == 1

        second = social_publication_service.execute_publication(db, publication)
        assert second.status == "confirmed"
        assert pipeline_credit_balance(db, account_id=account.id) == 1
        assert db.query(PipelineCreditLedgerEntry).filter_by(workflow_key="social_publication.daily").count() == 1
    finally:
        db.close()


def test_failed_delivery_can_retry_without_a_second_debit(monkeypatch):
    db = SessionLocal()
    try:
        publication = _seed_publication(
            db,
            user_id=91078,
            funded_credits="2.00",
            providers=("facebook",),
        )
        monkeypatch.setattr(social_publication_service, "require_payment_operations_enabled", lambda: None)
        calls = {"count": 0}

        def publish(connection, current_publication):
            calls["count"] += 1
            if calls["count"] == 1:
                raise social_publication_service.SocialProviderError("temporary provider failure", retryable=True)
            return {
                "provider_post_id": "post-retry",
                "provider_permalink": "https://example.test/post/retry",
                "provider_request_id": "request-retry",
            }

        monkeypatch.setattr(social_publication_service, "_publish_one", publish)
        failed = social_publication_service.execute_publication(db, publication)
        assert failed.status == "retryable"

        account = db.query(PipelineCreditAccount).filter_by(account_key="customer_service:user:91078").one()
        assert pipeline_credit_balance(db, account_id=account.id) == 1
        assert db.query(PipelineCreditLedgerEntry).filter_by(workflow_key="social_publication.daily").count() == 1

        retried = social_publication_service.execute_publication(db, publication)
        assert retried.status == "confirmed"
        assert pipeline_credit_balance(db, account_id=account.id) == 1
        assert db.query(PipelineCreditLedgerEntry).filter_by(workflow_key="social_publication.daily").count() == 1
    finally:
        db.close()


def test_accepted_post_retry_verifies_without_creating_a_duplicate(monkeypatch):
    db = SessionLocal()
    try:
        publication = _seed_publication(
            db,
            user_id=91079,
            funded_credits="2.00",
            providers=("facebook",),
        )
        monkeypatch.setattr(social_publication_service, "require_payment_operations_enabled", lambda: None)
        publish_calls = {"count": 0}
        verify_calls = []

        def publish(connection, current_publication):
            publish_calls["count"] += 1
            raise social_publication_service.SocialProviderError(
                "confirmation timed out after provider acceptance",
                retryable=True,
                provider_request_id="trace-accepted",
                provider_post_id="accepted-post-1",
            )

        def verify(connection, provider_post_id):
            verify_calls.append(provider_post_id)
            return {
                "provider_post_id": provider_post_id,
                "provider_permalink": "https://example.test/post/accepted-post-1",
                "provider_request_id": None,
            }

        monkeypatch.setattr(social_publication_service, "_publish_one", publish)
        monkeypatch.setattr(social_publication_service, "_verify_one", verify)

        first = social_publication_service.execute_publication(db, publication)
        assert first.status == "retryable"
        retried = social_publication_service.execute_publication(db, publication)

        assert retried.status == "confirmed"
        assert publish_calls["count"] == 1
        assert verify_calls == ["accepted-post-1"]
    finally:
        db.close()


def _seed_community_publication(db, *, user_id: int, community_count: int, tariff: str = "1.00", funded: str = "10.00"):
    user = User(id=user_id, email=f"soc01-community-{user_id}@pytest.example", hashed_password="hashed", role="user")
    db.add(user)
    db.flush()
    communities = [
        CommunityDomain(
            domain_name=f"soc01-route-{user_id}-{index}",
            display_name=f"SOC01 Route {index}",
            owner_user_id=user_id,
            status="active",
            verification_status="verified",
        )
        for index in range(community_count)
    ]
    db.add_all(communities)
    db.flush()
    connection = SocialPublicationConnection(
        user_id=user_id,
        provider="facebook",
        destination_kind="page",
        destination_id=f"route-destination-{user_id}",
        destination_name="Route test destination",
        access_token_encrypted="unused-in-test",
        status="connected",
        scopes="test",
    )
    db.add(connection)
    db.flush()
    allocate_pipeline_credits(
        db,
        amount=funded,
        idempotency_key=f"soc01-route-allocation-{user_id}",
        owner_type="user",
        owner_user_id=user_id,
        account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
        currency="PC",
        pricing_region="uk",
        credit_market="uk",
        workflow_key="test.soc01.route.allocation",
        commit=True,
    )
    snapshot = json.dumps({"community_ids": [row.id for row in communities], "tariff_unit_credit_cost": tariff, "credit_market": "uk"})
    publication = social_publication_service.create_publication(
        db,
        user_id=user_id,
        source_reference=f"public-shop:ROUTE-{user_id}",
        canonical_url=f"https://example.test/route/{user_id}",
        title="Route test shop",
        message="Route test",
        connection_ids=[connection.id],
        idempotency_key=f"soc01-route-publication-{user_id}",
        community_ids=[row.id for row in communities],
        timezone_name="Europe/London",
        tariff_version=2,
        tariff_unit_credit_cost=Decimal(tariff),
        consent_snapshot_json=snapshot,
        consented_at=datetime.now(timezone.utc),
    )
    return publication, connection, communities


def test_soc01_reservation_uses_consented_tariff_region_and_blocks_competing_spend(monkeypatch):
    db = SessionLocal()
    try:
        publication, _, _ = _seed_community_publication(db, user_id=91101, community_count=1, tariff="2.50", funded="5.00")
        monkeypatch.setattr(social_publication_service, "require_payment_operations_enabled", lambda: None)
        reservation = social_publication_service._reserve_community_credits(db, publication)
        db.flush()
        account = db.query(PipelineCreditAccount).filter_by(account_key="customer_service:user:91101").one()
        assert reservation.reserved_amount == Decimal("2.50")
        assert account.reserved_balance == Decimal("2.50")
        with pytest.raises(InsufficientPipelineCreditError):
            debit_pipeline_credits(
                db,
                amount="3.00",
                account_id=account.id,
                account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
                credit_market="uk",
                workflow_key="test.soc01.competing-spend",
                idempotency_key="soc01-competing-spend-blocked",
                commit=False,
            )
        ledger = debit_pipeline_credits(
            db,
            amount="2.50",
            account_id=account.id,
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            credit_market="uk",
            workflow_key="test.soc01.competing-spend",
            idempotency_key="soc01-competing-spend-allowed",
            commit=False,
        )
        assert ledger.credit_market == "uk"
    finally:
        db.close()


def test_soc01_only_explicit_community_evidence_settles_and_survives_reload(monkeypatch):
    db = SessionLocal()
    try:
        publication, connection, communities = _seed_community_publication(db, user_id=91102, community_count=3)
        monkeypatch.setattr(social_publication_service, "require_payment_operations_enabled", lambda: None)

        def publish(current_connection, current_publication):
            return {
                "provider_post_id": "route-post-1",
                "provider_permalink": "https://example.test/route-post-1",
                "provider_request_id": "route-request-1",
                "community_delivery_evidence": [{
                    "community_id": communities[2].id,
                    "connection_id": connection.id,
                    "provider_post_id": "route-post-1",
                    "provider_request_id": "route-request-1",
                    "delivery": "community-confirmed",
                }],
            }

        monkeypatch.setattr(social_publication_service, "_publish_one", publish)
        result = social_publication_service.execute_publication(db, publication)
        assert result.status == "confirmed"
        account = db.query(PipelineCreditAccount).filter_by(account_key="customer_service:user:91102").one()
        assert pipeline_credit_balance(db, account_id=account.id) == Decimal("9.00")
        routes = db.query(SocialPublicationCommunityRoute).filter_by(publication_id=publication.id).all()
        assert {route.route_status for route in routes} == {"community_delivery_confirmed", "provider_post_confirmed"}
        assert db.query(SocialPublicationCreditReservation).filter_by(publication_id=publication.id).one().settled_amount == Decimal("1.00")
        db.expunge_all()
        reloaded = db.query(SocialPublication).filter_by(id=publication.id).one()
        second = social_publication_service.execute_publication(db, reloaded)
        assert second.status == "confirmed"
        assert pipeline_credit_balance(db, account_id=account.id) == Decimal("9.00")
    finally:
        db.close()


def test_soc01_schedule_binds_commitment_end_and_explicit_until_paused():
    db = SessionLocal()
    try:
        _, connection, communities = _seed_community_publication(db, user_id=91103, community_count=1)
        snapshot = json.dumps({"community_ids": [communities[0].id], "connection_ids": [connection.id], "timezone_name": "Europe/London", "commitment_days": 7, "tariff_unit_credit_cost": "1.00", "run_until_paused": False})
        bounded = social_publication_service.create_schedule(
            db,
            user_id=91103,
            frequency_minutes=1440,
            connection_ids=[connection.id],
            next_run_at=datetime(2026, 12, 30, 9, 0, tzinfo=timezone.utc),
            source_reference="public-shop:ROUTE-91103",
            canonical_url="https://example.test/route/91103",
            title="Bounded schedule",
            message="Bounded",
            community_ids=[communities[0].id],
            timezone_name="Europe/London",
            commitment_days=7,
            run_until_paused=False,
            tariff_version=2,
            tariff_unit_credit_cost=Decimal("1.00"),
            consent_snapshot_json=snapshot,
        )
        assert bounded.commitment_end_date.isoformat() == "2027-01-05"
        assert bounded.run_until_paused is False

        open_ended = social_publication_service.create_schedule(
            db,
            user_id=91103,
            frequency_minutes=1440,
            connection_ids=[connection.id],
            next_run_at=datetime(2026, 12, 30, 9, 0, tzinfo=timezone.utc),
            source_reference="public-shop:ROUTE-91103",
            canonical_url="https://example.test/route/91103",
            title="Open schedule",
            message="Open",
            community_ids=[communities[0].id],
            timezone_name="Europe/London",
            commitment_days=1,
            run_until_paused=True,
            tariff_version=2,
            tariff_unit_credit_cost=Decimal("1.00"),
            consent_snapshot_json=json.dumps({"community_ids": [communities[0].id], "connection_ids": [connection.id], "timezone_name": "Europe/London", "commitment_days": 1, "tariff_unit_credit_cost": "1.00", "run_until_paused": True}),
        )
        assert open_ended.commitment_end_date is None
        assert open_ended.run_until_paused is True
    finally:
        db.close()


class _Query:
    def __init__(self, row):
        self.row = row

    def filter(self, *args, **kwargs):
        return self

    def order_by(self, *args, **kwargs):
        return self

    def first(self):
        return self.row


class _ShopDb:
    def __init__(self, shop):
        self.shop = shop

    def query(self, model):
        return _Query(self.shop)


def test_private_or_withdrawn_shop_is_blocked_for_manual_and_scheduled_managed_publishing():
    with pytest.raises(HTTPException) as caught:
        _require_active_public_shop(_ShopDb(None), 91)
    assert caught.value.status_code == 409

    withdrawn_schedule = SimpleNamespace(source_reference="public-shop:GSN-U-91", user_id=91)
    assert social_publication_service._scheduled_source_is_eligible(_ShopDb(None), withdrawn_schedule) is False
    assert social_publication_service._scheduled_source_is_eligible(
        _ShopDb(SimpleNamespace(is_active=True)),
        withdrawn_schedule,
    ) is True


class _ScheduleDb:
    def __init__(self, row):
        self.row = row

    def query(self, model):
        return _Query(self.row)

    def commit(self):
        return None


def test_opt_out_disables_automatic_publishing_without_a_new_charge_confirmation():
    row = SimpleNamespace(
        id=5,
        user_id=91,
        enabled=True,
        updated_at=None,
        next_run_at=datetime.now(timezone.utc),
        connection_ids_json="[1, 2]",
    )
    result = update_publication_schedule(
        5,
        ScheduleUpdateIn(enabled=False),
        db=_ScheduleDb(row),
        current_user=SimpleNamespace(id=91),
    )
    assert row.enabled is False
    assert result["enabled"] is False
    assert result["credit_cost"] == "2.00"
