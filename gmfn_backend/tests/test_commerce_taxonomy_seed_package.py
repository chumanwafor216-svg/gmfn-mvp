from __future__ import annotations

import json
from pathlib import Path

import pytest
from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.db.models import (
    CommerceTaxonomyConcept,
    CommerceTaxonomyConceptVersion,
    CommerceTaxonomyRelease,
    CommerceTaxonomyTerm,
    User,
)
from app.services.commerce_taxonomy_seed_service import (
    CommerceTaxonomySeedError,
    apply_review_required_seed,
    load_seed_package,
    seed_package_counts,
)


PACKAGE = Path(__file__).resolve().parents[2] / "docs" / "taxonomy" / "GSN_COMMERCE_TAXONOMY_SEED_PROPOSAL_V1.json"
RELATIONSHIP_PACKAGE = Path(__file__).resolve().parents[2] / "docs" / "taxonomy" / "GSN_COMMERCE_TRADE_RELATIONSHIP_REVIEW_SET_V1.json"


def _seed_user() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role, gmfn_id)
                VALUES (1, 'taxonomy-seed@example.com', 'hashed', 'admin', 'GSN-U-SEED')
                """
            )
        )


def test_seed_package_is_review_required_and_covers_required_domains():
    package = load_seed_package(PACKAGE)
    assert package["status"] == "review_required"
    assert seed_package_counts(package) == {
        "releases": 1,
        "concepts": 7,
        "concept_versions": 7,
        "terms": 30,
        "redirects": 0,
        "shop_capability_mappings": 0,
        "product_capability_mappings": 0,
    }
    domains = {domain for item in package["concepts"] for domain in item["coverage_domains"]}
    assert {"product", "occupation", "service", "teaching_subject", "business_input"}.issubset(domains)


def test_trade_relationship_review_set_contains_only_explicit_complements():
    package = load_seed_package(RELATIONSHIP_PACKAGE)
    assert package["status"] == "review_required"
    assert seed_package_counts(package)["relationships"] == 4
    assert {item["relationship_kind"] for item in package["relationships"]} == {"complement"}
    assert {
        (item["source_concept_public_id"], item["target_concept_public_id"])
        for item in package["relationships"]
    } == {
        ("GSN-TAX-C-NAILS", "GSN-TAX-C-HAMMER"),
        ("GSN-TAX-C-NAILS", "GSN-TAX-C-PLIERS"),
        ("GSN-TAX-C-EPS-PANELS", "GSN-TAX-C-FRAMING"),
        ("GSN-TAX-C-EPS-PANELS", "GSN-TAX-C-MESH"),
    }


def test_seed_package_is_idempotent_and_remains_a_draft(monkeypatch):
    _seed_user()
    package = load_seed_package(PACKAGE)
    monkeypatch.setenv("GSN_ENV", "test")
    with SessionLocal() as db:
        first = apply_review_required_seed(
            db,
            package,
            actor_user_id=1,
            backup_steward_name="Synthetic Backup Steward",
            safety_reviewer_name="Synthetic Independent Reviewer",
        )
        db.commit()
        second = apply_review_required_seed(
            db,
            package,
            actor_user_id=1,
            backup_steward_name="Synthetic Backup Steward",
            safety_reviewer_name="Synthetic Independent Reviewer",
        )
        db.commit()
        assert first.public_id == second.public_id == "GSN-TAX-R-COMMERCE-V1"
        assert db.query(CommerceTaxonomyRelease).count() == 1
        assert db.query(CommerceTaxonomyConcept).count() == 7
        assert db.query(CommerceTaxonomyConceptVersion).count() == 7
        assert db.query(CommerceTaxonomyTerm).count() == 30
        assert db.query(CommerceTaxonomyRelease).one().status == "draft"
        assert db.query(CommerceTaxonomyTerm).filter(CommerceTaxonomyTerm.review_status == "approved").count() == 0


def test_seed_application_fails_closed_outside_non_production(monkeypatch):
    _seed_user()
    package = load_seed_package(PACKAGE)
    monkeypatch.setenv("GSN_ENV", "production")
    with SessionLocal() as db:
        with pytest.raises(CommerceTaxonomySeedError, match="non-production"):
            apply_review_required_seed(
                db,
                package,
                actor_user_id=1,
                backup_steward_name="Synthetic Backup Steward",
                safety_reviewer_name="Synthetic Independent Reviewer",
            )
