from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

import pytest

from app.db.database import SessionLocal
from app.db.institution_authority_models import InstitutionOfficerAuthority
from app.db.institution_verification_models import (
    InstitutionCertificateClaim,
    InstitutionVerificationResponse,
    InstitutionVerificationReview,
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
    respond_to_invitation,
    review_claim,
    submit_claim,
)
from app.services.institution_verification_service import (
    REFERENCE_PEPPER_FLAG,
    VERIFICATION_FLAG,
    create_verification_request,
    list_open_verification_reviews,
    list_officer_tasks,
    list_requester_verifications,
    public_verification_outcome,
    respond_to_verification_task,
    review_verification_outcome,
)


def _seed_users() -> None:
    with SessionLocal() as db:
        db.add_all(
            [
                User(id=1, email="admin@example.com", hashed_password="hashed", role="admin", display_name="Reviewer"),
                User(id=2, email="requester@example.com", hashed_password="hashed", role="user", display_name="Requester"),
                User(id=3, email="officer@example.com", hashed_password="hashed", role="user", display_name="Certificate Officer"),
                User(id=4, email="other@example.com", hashed_password="hashed", role="user", display_name="Other User"),
            ]
        )
        db.commit()


def _seed_connected_institution() -> tuple[str, str]:
    _seed_users()
    with SessionLocal() as db:
        entry = create_entry(
            db,
            actor_user_id=1,
            entry_type="institution",
            display_name="Hillview College",
            summary="Synthetic certificate-verification fixture.",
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
        db.flush()
        claim = submit_claim(
            db,
            actor_user_id=2,
            institution_profile_public_id=profile.public_id,
            claimant_title="Registrar",
            authority_basis="registrar",
            evidence_type="official_email",
            evidence_summary="Appointment evidence reviewed privately.",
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
        db.flush()
        authority = invite_officer(
            db,
            claim_public_id=claim.public_id,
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
        return profile.public_id, authority.public_id


def _create_request(db, profile_public_id: str):
    return create_verification_request(
        db,
        requester_user_id=2,
        institution_profile_public_id=profile_public_id,
        holder_entered_name="Ada Example",
        certificate_reference="CERT-2024-7788",
        award_label="Diploma in Business Administration",
        program_label="Business Administration",
        issue_date=date(2024, 6, 15),
        private_evidence_reference="private://evidence/certificate-scan",
        purpose="Employment credential check",
        expires_in_days=7,
    )


@pytest.fixture(autouse=True)
def enable_verification(monkeypatch):
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    monkeypatch.setenv(AUTHORITY_FLAG, "true")
    monkeypatch.setenv(VERIFICATION_FLAG, "true")
    monkeypatch.setenv(REFERENCE_PEPPER_FLAG, "test-only-certificate-reference-pepper")


def test_verification_fails_closed_when_wp7_flag_is_disabled(monkeypatch) -> None:
    monkeypatch.delenv(VERIFICATION_FLAG, raising=False)
    with SessionLocal() as db, pytest.raises(EntrepreneurMarketError) as exc_info:
        create_verification_request(
            db,
            requester_user_id=2,
            institution_profile_public_id="missing",
            holder_entered_name="Ada Example",
            certificate_reference="CERT-1",
            award_label="Diploma",
            program_label=None,
            issue_date=None,
            private_evidence_reference=None,
            purpose="Check",
            expires_in_days=7,
        )
    assert exc_info.value.code == "institution_verification_disabled"


def test_unknown_institution_is_not_connected() -> None:
    _seed_users()
    with SessionLocal() as db, pytest.raises(EntrepreneurMarketError) as exc_info:
        _create_request(db, "institution_missing")
    assert exc_info.value.code == "institution_not_connected"


def test_pending_request_reaches_only_selected_officer_and_public_view_is_safe() -> None:
    profile_public_id, _authority_public_id = _seed_connected_institution()
    with SessionLocal() as db:
        request = _create_request(db, profile_public_id)
        db.commit()

        requester_items = list_requester_verifications(db, requester_user_id=2)
        officer_items = list_officer_tasks(db, officer_user_id=3)
        other_items = list_officer_tasks(db, officer_user_id=4)
        public = public_verification_outcome(db, public_token=request.public_token)
        claim = db.query(InstitutionCertificateClaim).one()

        assert len(requester_items) == 1
        assert len(officer_items) == 1
        assert other_items == []
        assert public["status"] == "pending"
        assert public["institution"]["name"] == "Hillview College"
        assert public["certificate_reference_fragment"] == "...7788"
        assert "holder_entered_name" not in public
        assert "award_label" not in public
        assert "private_evidence_reference" not in public
        assert "officer_user_id" not in public
        assert claim.certificate_reference_hash != "CERT-2024-7788"
        assert claim.certificate_reference_last4 == "7788"


@pytest.mark.parametrize(
    "response_type",
    ["confirmed_issued", "not_confirmed", "unable_to_verify", "record_needs_correction"],
)
def test_authority_response_types_publish_safe_outcomes_once(response_type: str) -> None:
    profile_public_id, _authority_public_id = _seed_connected_institution()
    with SessionLocal() as db:
        request = _create_request(db, profile_public_id)
        db.flush()
        respond_to_verification_task(
            db,
            request_public_id=request.public_id,
            officer_user_id=3,
            response_type=response_type,
            safe_reason_code="record_checked",
            private_note="Private registrar note that must never be public.",
        )
        db.commit()

        public = public_verification_outcome(db, public_token=request.public_token)
        assert public["status"] == response_type
        assert public["response_date"] is not None
        assert public["recheck_at"] is not None
        assert "Private registrar note" not in str(public)

        with pytest.raises(EntrepreneurMarketError) as exc_info:
            respond_to_verification_task(
                db,
                request_public_id=request.public_id,
                officer_user_id=3,
                response_type="confirmed_issued",
                safe_reason_code=None,
                private_note=None,
            )
        assert exc_info.value.code == "institution_verification_already_answered"
        assert db.query(InstitutionVerificationResponse).count() == 1


def test_expired_request_stays_expired_and_cannot_be_answered() -> None:
    profile_public_id, _authority_public_id = _seed_connected_institution()
    with SessionLocal() as db:
        request = _create_request(db, profile_public_id)
        db.flush()
        request.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()

        public = public_verification_outcome(db, public_token=request.public_token)
        assert public["status"] == "expired"

        with pytest.raises(EntrepreneurMarketError) as exc_info:
            respond_to_verification_task(
                db,
                request_public_id=request.public_id,
                officer_user_id=3,
                response_type="confirmed_issued",
                safe_reason_code=None,
                private_note=None,
            )
        assert exc_info.value.code == "institution_verification_request_expired"


def test_revoked_authority_cannot_answer_existing_task() -> None:
    profile_public_id, authority_public_id = _seed_connected_institution()
    with SessionLocal() as db:
        request = _create_request(db, profile_public_id)
        db.flush()
        change_authority_state(
            db,
            authority_public_id=authority_public_id,
            actor_user_id=2,
            actor_is_admin=False,
            status="revoked",
            reason_code="appointment_ended",
        )
        db.commit()

        with pytest.raises(EntrepreneurMarketError) as exc_info:
            respond_to_verification_task(
                db,
                request_public_id=request.public_id,
                officer_user_id=3,
                response_type="confirmed_issued",
                safe_reason_code=None,
                private_note=None,
            )
        assert exc_info.value.code == "institution_authority_not_effective"
        assert db.query(InstitutionOfficerAuthority).filter_by(public_id=authority_public_id).one().status == "revoked"


def test_review_updates_public_projection_without_deleting_response_history() -> None:
    profile_public_id, _authority_public_id = _seed_connected_institution()
    with SessionLocal() as db:
        request = _create_request(db, profile_public_id)
        db.flush()
        respond_to_verification_task(
            db,
            request_public_id=request.public_id,
            officer_user_id=3,
            response_type="not_confirmed",
            safe_reason_code="reference_not_found",
            private_note="Original private response note.",
        )
        db.flush()
        review_verification_outcome(
            db,
            request_public_id=request.public_id,
            actor_user_id=2,
            actor_is_admin=False,
            action="request_review",
            reason_code="reference_corrected",
            private_note="Requester supplied a correction privately.",
            resolution_type=None,
        )
        db.flush()
        queue = list_open_verification_reviews(db, actor_is_admin=True)
        assert len(queue) == 1
        assert queue[0]["request_id"] == request.public_id
        assert queue[0]["review"]["reason_code"] == "reference_corrected"
        assert queue[0]["original_response"]["response_type"] == "not_confirmed"
        with pytest.raises(EntrepreneurMarketError) as exc_info:
            list_open_verification_reviews(db, actor_is_admin=False)
        assert exc_info.value.code == "institution_verification_review_forbidden"
        review_verification_outcome(
            db,
            request_public_id=request.public_id,
            actor_user_id=1,
            actor_is_admin=True,
            action="resolve",
            reason_code="institution_rechecked",
            private_note="Administrative review completed.",
            resolution_type="confirmed_issued",
        )
        db.commit()

        public = public_verification_outcome(db, public_token=request.public_token)
        assert public["status"] == "confirmed_issued"
        assert db.query(InstitutionVerificationResponse).count() == 1
        assert db.query(InstitutionVerificationReview).count() == 1
        response = db.query(InstitutionVerificationResponse).one()
        review = db.query(InstitutionVerificationReview).one()
        assert response.response_type == "not_confirmed"
        assert review.status == "resolved"
        assert review.reason_code == "reference_corrected"
        assert review.resolution_reason_code == "institution_rechecked"
        assert review.resolution_type == "confirmed_issued"
        assert list_open_verification_reviews(db, actor_is_admin=True) == []
