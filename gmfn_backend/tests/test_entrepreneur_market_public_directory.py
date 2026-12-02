from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.db.advertising_revenue_models import AdvertisingCampaignSettlement
from app.db.database import SessionLocal
from app.db.entrepreneur_market_models import (
    EntrepreneurMarketEntry,
    EntrepreneurMarketLink,
    EntrepreneurMarketPublication,
    InstitutionProfile,
)
from app.db.institution_authority_models import InstitutionClaim, InstitutionOfficerAuthority
from app.db.models import User
from app.db.pipeline_credit_models import (
    PipelineCreditLedgerEntry,
    PipelineCreditServiceQuote,
    PipelineCreditServiceSpendOrder,
)
from app.services.entrepreneur_market_service import (
    FOUNDATION_FLAG,
    INSTITUTION_AUTHORITY_FLAG,
    INSTITUTION_VERIFICATION_FLAG,
    PUBLIC_DIRECTORY_FLAG,
)


def _seed_directory() -> None:
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        admin = User(
            id=1,
            email="directory-admin@example.com",
            hashed_password="hashed",
            role="admin",
            display_name="Directory Steward",
        )
        representative = User(
            id=2,
            email="institution-representative@example.com",
            hashed_password="hashed",
            role="user",
            display_name="Institution Representative",
        )
        officer = User(
            id=3,
            email="institution-officer@example.com",
            hashed_password="hashed",
            role="user",
            display_name="Institution Verification Officer",
        )
        db.add_all([admin, representative, officer])
        db.flush()

        venture = EntrepreneurMarketEntry(
            id=1,
            public_id="eme_venture",
            entry_type="venture",
            display_name="Bright Repairs",
            normalized_display_name="bright repairs",
            summary="Phone repair and device care",
            created_by_user_id=1,
            status="active",
        )
        institution = EntrepreneurMarketEntry(
            id=2,
            public_id="eme_institution",
            entry_type="institution",
            display_name="Enugu Skills Institute",
            normalized_display_name="enugu skills institute",
            summary="Practical vocational training",
            created_by_user_id=1,
            status="active",
        )
        suspended = EntrepreneurMarketEntry(
            id=3,
            public_id="eme_suspended",
            entry_type="venture",
            display_name="Suspended Venture",
            normalized_display_name="suspended venture",
            created_by_user_id=1,
            status="suspended",
        )
        expired = EntrepreneurMarketEntry(
            id=4,
            public_id="eme_expired",
            entry_type="institution",
            display_name="Expired Institute",
            normalized_display_name="expired institute",
            created_by_user_id=1,
            status="active",
        )
        db.add_all([venture, institution, suspended, expired])
        db.flush()

        publications = [
            EntrepreneurMarketPublication(
                id=1,
                public_id="emp_venture",
                entry_id=1,
                status="published",
                category_code="repairs",
                public_summary="Repairs phones and tablets",
                geography_precision="region",
                country_code="NG",
                region_name="Enugu",
                authority_source_type="platform_admin",
                authority_source_reference="private-review-venture",
                authority_source_label="GSN publication review",
                source_observed_at=now - timedelta(days=1),
                published_at=now - timedelta(hours=2),
                expires_at=now + timedelta(days=30),
                created_by_user_id=1,
                updated_by_user_id=1,
            ),
            EntrepreneurMarketPublication(
                id=2,
                public_id="emp_institution",
                entry_id=2,
                status="published",
                category_code="education",
                geography_precision="locality",
                country_code="NG",
                region_name="Enugu",
                locality_name="Nsukka",
                authority_source_type="platform_admin",
                authority_source_reference="private-review-institution",
                authority_source_label="GSN publication review",
                source_observed_at=now - timedelta(days=2),
                published_at=now - timedelta(hours=1),
                expires_at=now + timedelta(days=30),
                created_by_user_id=1,
                updated_by_user_id=1,
            ),
            EntrepreneurMarketPublication(
                id=3,
                public_id="emp_suspended_entry",
                entry_id=3,
                status="published",
                geography_precision="none",
                authority_source_type="platform_admin",
                authority_source_reference="private-review-suspended",
                authority_source_label="GSN publication review",
                source_observed_at=now,
                published_at=now,
                created_by_user_id=1,
                updated_by_user_id=1,
            ),
            EntrepreneurMarketPublication(
                id=4,
                public_id="emp_expired",
                entry_id=4,
                status="published",
                geography_precision="none",
                authority_source_type="platform_admin",
                authority_source_reference="private-review-expired",
                authority_source_label="GSN publication review",
                source_observed_at=now - timedelta(days=4),
                published_at=now - timedelta(days=3),
                expires_at=now - timedelta(days=1),
                created_by_user_id=1,
                updated_by_user_id=1,
            ),
        ]
        db.add_all(publications)
        db.flush()

        profile = InstitutionProfile(
            id=1,
            public_id="ins_enugu",
            entry_id=2,
            legal_name="Enugu Skills Institute Limited",
            public_display_name="Enugu Skills Institute",
            institution_type="training_provider",
            country_code="NG",
            status="draft",
            created_by_user_id=1,
            updated_by_user_id=1,
        )
        db.add(profile)
        db.flush()
        claim = InstitutionClaim(
            id=1,
            public_id="icl_enugu",
            institution_profile_id=1,
            claimant_user_id=2,
            claimant_title="Registrar",
            authority_basis="registrar",
            evidence_type="official_email",
            evidence_summary="Reviewed official institution email.",
            status="approved",
            review_reference="review-enugu-001",
            reviewed_by_user_id=1,
            submitted_at=now - timedelta(days=3),
            reviewed_at=now - timedelta(days=2),
        )
        db.add(claim)
        db.flush()
        db.add(
            InstitutionOfficerAuthority(
                public_id="ioa_enugu",
                institution_profile_id=1,
                institution_claim_id=claim.id,
                officer_user_id=3,
                scope="certificate_verification",
                status="active",
                version=1,
                starts_at=now - timedelta(days=1),
                invited_by_user_id=2,
                accepted_at=now - timedelta(hours=12),
                state_changed_by_user_id=3,
                state_changed_at=now - timedelta(hours=12),
            )
        )
        db.add(
            EntrepreneurMarketLink(
                public_id="eml_venture_evidence",
                entry_id=1,
                link_type="public_evidence",
                public_evidence_reference="/id/GSN-U-BRIGHT",
                is_active=True,
                created_by_user_id=1,
            )
        )
        db.commit()


def test_public_directory_fails_closed_without_both_flags(client, monkeypatch) -> None:
    monkeypatch.delenv(FOUNDATION_FLAG, raising=False)
    monkeypatch.delenv(PUBLIC_DIRECTORY_FLAG, raising=False)

    response = client.get("/marketplace/public-discovery/directory")

    assert response.status_code == 503
    assert response.json()["code"] == "entrepreneur_market_public_directory_disabled"


def test_public_directory_projects_only_current_explicit_publications(client, monkeypatch) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    monkeypatch.setenv(PUBLIC_DIRECTORY_FLAG, "true")
    _seed_directory()

    response = client.get("/marketplace/public-discovery/directory")

    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["total"] == 2
    assert payload["coverage_complete"] is True
    assert "not quality" in payload["ranking_notice"]
    boundary = payload["commercial_boundary"]
    assert boundary["approval_gate"] == "G6"
    assert boundary["approval_status"] == "not_approved"
    assert boundary["free_actions"] == [
        "directory_search",
        "directory_result_read",
        "public_evidence_path_read",
    ]
    assert boundary["purchasable_service"] is None
    assert boundary["pipeline_credit_service_code"] is None
    assert boundary["service_order"] is None
    assert boundary["settlement_authority"] is None
    assert boundary["refund_reversal_dispute_policy"] is None
    assert boundary["operator_community_beneficiary_allocation"] is None
    assert boundary["sponsored_placement"] == "unavailable"
    assert boundary["commission"] is None
    assert boundary["advertising_revenue_scope"] == "governed_gsn_house_campaigns_only"
    assert boundary["financial_effect"] == "none"
    by_id = {item["entry_public_id"]: item for item in payload["items"]}
    assert set(by_id) == {"eme_venture", "eme_institution"}
    assert by_id["eme_venture"]["result_type"] == "entrepreneur"
    assert by_id["eme_venture"]["verification"]["status"] == "not_identity_verified"
    assert by_id["eme_venture"]["certificate_verification"] is None
    assert by_id["eme_venture"]["public_evidence_paths"] == ["/id/GSN-U-BRIGHT"]
    assert by_id["eme_institution"]["result_type"] == "institution"
    assert by_id["eme_institution"]["verification"]["status"] == "authority_claim_approved"
    assert by_id["eme_institution"]["certificate_verification"] == {
        "available": False,
        "institution_profile_public_id": None,
        "request_path": None,
        "status": "not_enabled",
    }
    for item in payload["items"]:
        assert item["sponsored"] is False
        assert item["sponsored_label"] is None
        assert "source_reference" not in item["authority"]
        assert "demand_box" not in item
        assert "handoff" not in item


def test_public_directory_exposes_bounded_certificate_request_path_only_when_ready(
    client,
    monkeypatch,
) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    monkeypatch.setenv(PUBLIC_DIRECTORY_FLAG, "true")
    monkeypatch.setenv(INSTITUTION_AUTHORITY_FLAG, "true")
    monkeypatch.setenv(INSTITUTION_VERIFICATION_FLAG, "true")
    _seed_directory()

    response = client.get(
        "/marketplace/public-discovery/directory",
        params={"entry_type": "institution", "q": "Enugu Skills"},
    )

    assert response.status_code == 200, response.text
    item = response.json()["items"][0]
    assert item["certificate_verification"] == {
        "available": True,
        "institution_profile_public_id": "ins_enugu",
        "request_path": (
            "/app/institution-certificate-verification"
            "?institution_profile_id=ins_enugu"
        ),
        "status": "available",
    }
    assert "officer" not in item["certificate_verification"]


def test_public_directory_read_has_no_commercial_side_effect(client, monkeypatch) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    monkeypatch.setenv(PUBLIC_DIRECTORY_FLAG, "true")
    _seed_directory()

    with SessionLocal() as db:
        before = {
            "quotes": db.query(PipelineCreditServiceQuote).count(),
            "orders": db.query(PipelineCreditServiceSpendOrder).count(),
            "ledger": db.query(PipelineCreditLedgerEntry).count(),
            "settlements": db.query(AdvertisingCampaignSettlement).count(),
        }

    response = client.get("/marketplace/public-discovery/directory")

    assert response.status_code == 200, response.text
    assert response.json()["commercial_boundary"]["financial_effect"] == "none"
    with SessionLocal() as db:
        after = {
            "quotes": db.query(PipelineCreditServiceQuote).count(),
            "orders": db.query(PipelineCreditServiceSpendOrder).count(),
            "ledger": db.query(PipelineCreditLedgerEntry).count(),
            "settlements": db.query(AdvertisingCampaignSettlement).count(),
        }
    assert after == before


def test_public_directory_filters_and_paginates_without_quality_ranking(client, monkeypatch) -> None:
    monkeypatch.setenv(FOUNDATION_FLAG, "true")
    monkeypatch.setenv(PUBLIC_DIRECTORY_FLAG, "true")
    _seed_directory()

    institution = client.get(
        "/marketplace/public-discovery/directory",
        params={
            "q": "vocational",
            "category": "education",
            "area": "Nsukka",
            "entry_type": "institution",
        },
    )
    assert institution.status_code == 200, institution.text
    assert institution.json()["total"] == 1
    assert institution.json()["items"][0]["entry_public_id"] == "eme_institution"

    page_one = client.get(
        "/marketplace/public-discovery/directory",
        params={"limit": 1},
    )
    assert page_one.status_code == 200, page_one.text
    assert page_one.json()["items"][0]["entry_public_id"] == "eme_institution"
    assert page_one.json()["next_cursor"] == 1
    page_two = client.get(
        "/marketplace/public-discovery/directory",
        params={"limit": 1, "cursor": page_one.json()["next_cursor"]},
    )
    assert page_two.status_code == 200, page_two.text
    assert page_two.json()["items"][0]["entry_public_id"] == "eme_venture"
    assert page_two.json()["next_cursor"] is None
