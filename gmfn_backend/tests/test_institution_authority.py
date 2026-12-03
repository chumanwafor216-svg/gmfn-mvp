from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from app.db.database import SessionLocal
from app.db.institution_authority_models import (
    InstitutionAuthorityEvent,
    InstitutionClaim,
    InstitutionOfficerAuthority,
)
from app.db.models import User
from app.services.entrepreneur_market_service import (
    EntrepreneurMarketError,
    FOUNDATION_FLAG,
    create_entry,
    upsert_institution_profile,
)
from app.services.institution_authority_service import (
    AUTHORITY_FLAG,
    CERTIFICATE_VERIFICATION_SCOPE,
    change_authority_state,
    invite_officer,
    require_effective_authority,
    respond_to_invitation,
    review_claim,
    search_claimable_institutions,
    submit_claim,
    suspend_claim,
)


def _seed_users() -> None:
    with SessionLocal() as db:
        db.add_all(
            [
                User(id=1, email="admin@example.com", hashed_password="hashed", role="admin", display_name="Reviewer"),
                User(id=2, email="claimant@example.com", hashed_password="hashed", role="user", display_name="Registrar"),
                User(id=3, email="officer@example.com", hashed_password="hashed", role="user", display_name="Certificate Officer"),
                User(id=4, email="replacement@example.com", hashed_password="hashed", role="user", display_name="Replacement Registrar"),
            ]
        )
        db.commit()


def _seed_profile() -> str:
    with SessionLocal() as db:
        entry = create_entry(
            db,
            actor_user_id=1,
            entry_type="institution",
            display_name="Hillview College",
            summary="Synthetic authority fixture.",
            operating_community_domain_id=None,
        )
        db.flush()
        profile = upsert_institution_profile(
            db,
            entry_public_id=entry.public_id,
            actor_user_id=1,
            legal_name="Hillview College Limited",
            public_display_name="Hillview College",
            institution_type="college",
            country_code="NG",
            registration_reference=None,
        )
        db.commit()
        return profile.public_id


def _approve_claim(profile_public_id: str, *, claimant_user_id: int = 2) -> tuple[str, int]:
    with SessionLocal() as db:
        claim = submit_claim(
            db,
            actor_user_id=claimant_user_id,
            institution_profile_public_id=profile_public_id,
            claimant_title="Registrar",
            authority_basis="registrar",
            evidence_type="official_email",
            evidence_summary="Institution email and appointment evidence reviewed privately.",
        )
        db.flush()
        review_claim(
            db,
            claim_public_id=claim.public_id,
            reviewer_user_id=1,
            decision="approved",
            review_reference="SYNTHETIC-REVIEW-001",
            reason_code=None,
        )
        db.commit()
        return claim.public_id, claim.institution_profile_id


@pytest.fixture(autouse=True)
def enable_authority(monkeypatch):
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    monkeypatch.setenv(AUTHORITY_FLAG, "true")


def test_authority_fails_closed_when_wp6_flag_is_disabled(
    client,
    override_current_user_user,
    monkeypatch,
) -> None:
    monkeypatch.delenv(AUTHORITY_FLAG, raising=False)

    response = client.get("/institution-authority/claims/me")

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "institution_authority_disabled"


def test_claimable_institution_search_returns_only_minimum_active_profile_identity() -> None:
    _seed_users()
    profile_public_id = _seed_profile()
    with SessionLocal() as db:
        items = search_claimable_institutions(db, query="hillview", limit=8)

    assert items == [
        {
            "institution_profile_public_id": profile_public_id,
            "institution_display_name": "Hillview College",
            "institution_type": "college",
            "country_code": "NG",
        }
    ]


def test_invited_officer_cannot_act_until_accepting() -> None:
    _seed_users()
    profile_public_id = _seed_profile()
    claim_public_id, profile_id = _approve_claim(profile_public_id)
    with SessionLocal() as db:
        authority = invite_officer(
            db,
            claim_public_id=claim_public_id,
            actor_user_id=2,
            officer_email="officer@example.com",
            scope=CERTIFICATE_VERIFICATION_SCOPE,
            starts_at=None,
            ends_at=None,
        )
        db.commit()

        with pytest.raises(EntrepreneurMarketError) as exc_info:
            require_effective_authority(
                db,
                officer_user_id=3,
                institution_profile_id=profile_id,
                scope=CERTIFICATE_VERIFICATION_SCOPE,
            )

        assert exc_info.value.code == "institution_authority_not_effective"
        assert authority.status == "invited"


def test_accepted_officer_has_only_the_explicit_scope() -> None:
    _seed_users()
    profile_public_id = _seed_profile()
    claim_public_id, profile_id = _approve_claim(profile_public_id)
    with SessionLocal() as db:
        authority = invite_officer(
            db,
            claim_public_id=claim_public_id,
            actor_user_id=2,
            officer_email="officer@example.com",
            scope=CERTIFICATE_VERIFICATION_SCOPE,
            starts_at=None,
            ends_at=None,
        )
        db.flush()
        respond_to_invitation(
            db,
            authority_public_id=authority.public_id,
            officer_user_id=3,
            response="accepted",
        )
        db.commit()

        effective = require_effective_authority(
            db,
            officer_user_id=3,
            institution_profile_id=profile_id,
            scope=CERTIFICATE_VERIFICATION_SCOPE,
        )
        assert effective.public_id == authority.public_id

        with pytest.raises(EntrepreneurMarketError) as exc_info:
            require_effective_authority(
                db,
                officer_user_id=3,
                institution_profile_id=profile_id,
                scope="institution_directory_edit",
            )
        assert exc_info.value.code == "institution_authority_not_effective"


def test_expired_suspended_and_revoked_authorities_fail_closed() -> None:
    _seed_users()
    profile_public_id = _seed_profile()
    claim_public_id, profile_id = _approve_claim(profile_public_id)
    with SessionLocal() as db:
        authority = invite_officer(
            db,
            claim_public_id=claim_public_id,
            actor_user_id=2,
            officer_email="officer@example.com",
            scope=CERTIFICATE_VERIFICATION_SCOPE,
            starts_at=None,
            ends_at=datetime.now(timezone.utc) + timedelta(days=2),
        )
        db.flush()
        respond_to_invitation(
            db,
            authority_public_id=authority.public_id,
            officer_user_id=3,
            response="accepted",
        )
        db.flush()
        authority.starts_at = datetime.now(timezone.utc) - timedelta(days=2)
        authority.ends_at = datetime.now(timezone.utc) - timedelta(days=1)
        db.commit()

        with pytest.raises(EntrepreneurMarketError):
            require_effective_authority(
                db,
                officer_user_id=3,
                institution_profile_id=profile_id,
                scope=CERTIFICATE_VERIFICATION_SCOPE,
            )

        authority.ends_at = datetime.now(timezone.utc) + timedelta(days=1)
        db.flush()
        change_authority_state(
            db,
            authority_public_id=authority.public_id,
            actor_user_id=2,
            actor_is_admin=False,
            status="suspended",
            reason_code="temporary_review",
        )
        db.commit()
        with pytest.raises(EntrepreneurMarketError):
            require_effective_authority(
                db,
                officer_user_id=3,
                institution_profile_id=profile_id,
                scope=CERTIFICATE_VERIFICATION_SCOPE,
            )

        change_authority_state(
            db,
            authority_public_id=authority.public_id,
            actor_user_id=2,
            actor_is_admin=False,
            status="revoked",
            reason_code="appointment_ended",
        )
        db.commit()
        with pytest.raises(EntrepreneurMarketError):
            require_effective_authority(
                db,
                officer_user_id=3,
                institution_profile_id=profile_id,
                scope=CERTIFICATE_VERIFICATION_SCOPE,
            )


def test_suspended_claim_invalidates_authority_without_rewriting_history() -> None:
    _seed_users()
    profile_public_id = _seed_profile()
    claim_public_id, profile_id = _approve_claim(profile_public_id)
    with SessionLocal() as db:
        authority = invite_officer(
            db,
            claim_public_id=claim_public_id,
            actor_user_id=2,
            officer_email="officer@example.com",
            scope=CERTIFICATE_VERIFICATION_SCOPE,
            starts_at=None,
            ends_at=None,
        )
        db.flush()
        respond_to_invitation(
            db,
            authority_public_id=authority.public_id,
            officer_user_id=3,
            response="accepted",
        )
        db.flush()
        before_events = db.query(InstitutionAuthorityEvent).count()
        suspend_claim(
            db,
            claim_public_id=claim_public_id,
            reviewer_user_id=1,
            reason_code="authority_under_review",
        )
        db.commit()

        with pytest.raises(EntrepreneurMarketError):
            require_effective_authority(
                db,
                officer_user_id=3,
                institution_profile_id=profile_id,
                scope=CERTIFICATE_VERIFICATION_SCOPE,
            )
        assert db.query(InstitutionOfficerAuthority).filter_by(public_id=authority.public_id).one().status == "active"
        assert db.query(InstitutionAuthorityEvent).count() == before_events + 1


def test_replacement_authority_increments_version_and_preserves_events() -> None:
    _seed_users()
    profile_public_id = _seed_profile()
    claim_public_id, _profile_id = _approve_claim(profile_public_id)
    with SessionLocal() as db:
        first = invite_officer(
            db,
            claim_public_id=claim_public_id,
            actor_user_id=2,
            officer_email="officer@example.com",
            scope=CERTIFICATE_VERIFICATION_SCOPE,
            starts_at=None,
            ends_at=None,
        )
        db.flush()
        change_authority_state(
            db,
            authority_public_id=first.public_id,
            actor_user_id=2,
            actor_is_admin=False,
            status="revoked",
            reason_code="replacement",
        )
        db.flush()
        first_event_count = db.query(InstitutionAuthorityEvent).count()
        replacement = invite_officer(
            db,
            claim_public_id=claim_public_id,
            actor_user_id=2,
            officer_email="officer@example.com",
            scope=CERTIFICATE_VERIFICATION_SCOPE,
            starts_at=None,
            ends_at=None,
        )
        db.commit()

        assert first.version == 1
        assert replacement.version == 2
        assert db.query(InstitutionOfficerAuthority).count() == 2
        assert db.query(InstitutionAuthorityEvent).count() == first_event_count + 1
        assert db.query(InstitutionClaim).filter_by(public_id=claim_public_id).one().status == "approved"
