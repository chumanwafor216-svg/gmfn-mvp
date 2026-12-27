from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.db.models import (
    CommerceTaxonomyConcept,
    CommerceTaxonomyConceptVersion,
    CommerceTaxonomyRelease,
    CommerceTaxonomyTerm,
    CommerceTaxonomyRelationship,
)
from app.services.commerce_taxonomy_service import (
    add_concept_version,
    add_relationship,
    add_term,
    normalize_term,
)


SUPPORTED_DOMAINS = frozenset({"product", "occupation", "service", "teaching_subject", "business_input"})
SUPPORTED_KINDS = frozenset({"product", "service", "hybrid"})
NON_PRODUCTION_ENVIRONMENTS = frozenset({"local", "development", "dev", "test", "testing", "staging", "stage"})


class CommerceTaxonomySeedError(ValueError):
    pass


def load_seed_package(path: str | Path) -> dict[str, Any]:
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    return _validate_seed_package(payload)


def _validate_seed_package(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict) or int(payload.get("package_version") or 0) != 1:
        raise CommerceTaxonomySeedError("Unsupported taxonomy seed package version.")
    if str(payload.get("status") or "") != "review_required":
        raise CommerceTaxonomySeedError("Only review-required seed packages may be loaded by this utility.")
    release = payload.get("release")
    concepts = payload.get("concepts")
    terms = payload.get("terms")
    relationships = payload.get("relationships", [])
    if (
        not isinstance(release, dict)
        or not isinstance(concepts, list)
        or not isinstance(terms, list)
        or not isinstance(relationships, list)
    ):
        raise CommerceTaxonomySeedError(
            "The package must contain release, concepts, terms and optional relationships arrays."
        )
    languages = release.get("languages")
    if (
        not release.get("public_id")
        or int(release.get("version_number") or 0) <= 0
        or not isinstance(languages, list)
        or not {"en", "en-NG"}.issubset({str(item) for item in languages})
    ):
        raise CommerceTaxonomySeedError("The release needs a stable public id and positive version.")
    concept_ids: set[str] = set()
    for concept in concepts:
        if not isinstance(concept, dict):
            raise CommerceTaxonomySeedError("Every concept must be an object.")
        public_id = str(concept.get("public_id") or "").strip()
        if not public_id or public_id in concept_ids:
            raise CommerceTaxonomySeedError(f"Concept public id is missing or duplicated: {public_id!r}.")
        concept_ids.add(public_id)
        if str(concept.get("concept_kind") or "").strip().lower() not in SUPPORTED_KINDS:
            raise CommerceTaxonomySeedError(f"Unsupported concept kind for {public_id}.")
        domains = concept.get("coverage_domains")
        if not isinstance(domains, list) or not domains or any(str(item) not in SUPPORTED_DOMAINS for item in domains):
            raise CommerceTaxonomySeedError(f"Unsupported coverage domain for {public_id}.")
    term_keys: set[tuple[str, str, str]] = set()
    for term in terms:
        if not isinstance(term, dict):
            raise CommerceTaxonomySeedError("Every term must be an object.")
        concept_id = str(term.get("concept_public_id") or "").strip()
        locale = str(term.get("locale") or "").strip()
        value = str(term.get("term") or "").strip()
        term_kind = str(term.get("term_kind") or "").strip().lower()
        key = (concept_id, locale, normalize_term(value))
        if concept_id not in concept_ids or locale not in {"en", "en-NG"} or not value or term_kind not in {"canonical", "alias"}:
            raise CommerceTaxonomySeedError(f"Invalid term record: {term!r}.")
        if key in term_keys:
            raise CommerceTaxonomySeedError(f"Duplicate term record: {key!r}.")
        term_keys.add(key)
    for relationship in relationships:
        if not isinstance(relationship, dict):
            raise CommerceTaxonomySeedError("Every relationship must be an object.")
        source = str(relationship.get("source_concept_public_id") or "").strip()
        target = str(relationship.get("target_concept_public_id") or "").strip()
        kind = str(relationship.get("relationship_kind") or "").strip().lower()
        if (
            source not in concept_ids
            or target not in concept_ids
            or source == target
            or kind not in {"substitute", "complement"}
        ):
            raise CommerceTaxonomySeedError(f"Invalid relationship record: {relationship!r}.")
    return payload


def seed_package_counts(package: dict[str, Any]) -> dict[str, int]:
    counts = {
        "releases": 1,
        "concepts": len(package["concepts"]),
        "concept_versions": len(package["concepts"]),
        "terms": len(package["terms"]),
        "redirects": 0,
        "shop_capability_mappings": 0,
        "product_capability_mappings": 0,
    }
    if package.get("relationships"):
        counts["relationships"] = len(package["relationships"])
    return counts


def apply_review_required_seed(
    db: Session,
    package: dict[str, Any],
    *,
    actor_user_id: int,
    backup_steward_name: str,
    safety_reviewer_name: str,
) -> CommerceTaxonomyRelease:
    environment = str(os.getenv("GSN_ENV") or os.getenv("APP_ENV") or os.getenv("ENVIRONMENT") or "").strip().lower()
    if environment not in NON_PRODUCTION_ENVIRONMENTS:
        raise CommerceTaxonomySeedError("Taxonomy seed application requires an explicit non-production environment.")
    package = load_seed_package_from_mapping(package)
    release_data = package["release"]
    release = (
        db.query(CommerceTaxonomyRelease)
        .filter(CommerceTaxonomyRelease.public_id == str(release_data["public_id"]))
        .one_or_none()
    )
    if release is None:
        release = CommerceTaxonomyRelease(
            public_id=str(release_data["public_id"]),
            version_number=int(release_data["version_number"]),
            status="draft",
            languages_json=json.dumps(sorted(set(release_data["languages"])), separators=(",", ":")),
            steward_user_id=int(actor_user_id),
            backup_steward_name=backup_steward_name,
            safety_reviewer_name=safety_reviewer_name,
        )
        db.add(release)
        db.flush()
    elif int(release.version_number) != int(release_data["version_number"]):
        raise CommerceTaxonomySeedError("Existing release id has a different version.")
    elif set(json.loads(release.languages_json or "[]")) != set(release_data["languages"]):
        raise CommerceTaxonomySeedError("Existing release id has different languages.")
    if str(release.status) != "draft":
        raise CommerceTaxonomySeedError("A published or withdrawn release cannot be changed by the seed package.")

    for concept_data in package["concepts"]:
        concept_id = str(concept_data["public_id"])
        concept = db.query(CommerceTaxonomyConcept).filter(CommerceTaxonomyConcept.public_id == concept_id).one_or_none()
        if concept is None:
            concept = CommerceTaxonomyConcept(public_id=concept_id, created_by_user_id=int(actor_user_id))
            db.add(concept)
            db.flush()
        version = (
            db.query(CommerceTaxonomyConceptVersion)
            .filter(
                CommerceTaxonomyConceptVersion.release_id == int(release.id),
                CommerceTaxonomyConceptVersion.concept_id == int(concept.id),
            )
            .one_or_none()
        )
        if version is None:
            add_concept_version(
                db,
                release=release,
                actor_user_id=actor_user_id,
                canonical_label=str(concept_data["canonical_label"]),
                description=concept_data.get("description"),
                concept_kind=str(concept_data["concept_kind"]),
                sensitivity=str(concept_data.get("sensitivity") or "standard"),
                concept_public_id=concept_id,
            )
        elif (
            str(version.canonical_label) != str(concept_data["canonical_label"])
            or str(version.concept_kind) != str(concept_data["concept_kind"])
        ):
            raise CommerceTaxonomySeedError(f"Existing concept version differs for {concept_id}.")

    for term_data in package["terms"]:
        normalized = normalize_term(str(term_data["term"]))
        existing = (
            db.query(CommerceTaxonomyTerm)
            .filter(
                CommerceTaxonomyTerm.release_id == int(release.id),
                CommerceTaxonomyTerm.locale == str(term_data["locale"]),
                CommerceTaxonomyTerm.normalized_term == normalized,
            )
            .one_or_none()
        )
        if existing is None:
            add_term(
                db,
                release=release,
                concept_public_id=str(term_data["concept_public_id"]),
                locale=str(term_data["locale"]),
                term=str(term_data["term"]),
                term_kind=str(term_data["term_kind"]),
                actor_user_id=actor_user_id,
                approved=False,
            )
        else:
            concept = (
                db.query(CommerceTaxonomyConcept)
                .filter(CommerceTaxonomyConcept.public_id == str(term_data["concept_public_id"]))
                .one_or_none()
            )
            if concept is None or int(existing.concept_id) != int(concept.id):
                raise CommerceTaxonomySeedError(
                    f"Existing term resolves to a different concept: {term_data['term']!r}."
                )
    for relationship_data in package.get("relationships", []):
        source = db.query(CommerceTaxonomyConcept).filter(
            CommerceTaxonomyConcept.public_id == str(relationship_data["source_concept_public_id"])
        ).one()
        target = db.query(CommerceTaxonomyConcept).filter(
            CommerceTaxonomyConcept.public_id == str(relationship_data["target_concept_public_id"])
        ).one()
        existing = (
            db.query(CommerceTaxonomyRelationship)
            .filter(CommerceTaxonomyRelationship.release_id == int(release.id))
            .filter(CommerceTaxonomyRelationship.source_concept_id == int(source.id))
            .filter(CommerceTaxonomyRelationship.target_concept_id == int(target.id))
            .filter(
                CommerceTaxonomyRelationship.relationship_kind
                == str(relationship_data["relationship_kind"]).strip().lower()
            )
            .one_or_none()
        )
        if existing is None:
            add_relationship(
                db,
                release=release,
                source_public_id=str(relationship_data["source_concept_public_id"]),
                target_public_id=str(relationship_data["target_concept_public_id"]),
                relationship_kind=str(relationship_data["relationship_kind"]),
                actor_user_id=actor_user_id,
            )
    return release


def load_seed_package_from_mapping(payload: dict[str, Any]) -> dict[str, Any]:
    return _validate_seed_package(payload)


def load_seed_package_payload(payload: dict[str, Any]) -> dict[str, Any]:
    return _validate_seed_package(json.loads(json.dumps(payload)))
