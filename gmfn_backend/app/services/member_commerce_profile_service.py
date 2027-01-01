from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Any, Iterable

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.db.models import (
    ClanMembership,
    CommerceTaxonomyConcept,
    CommerceTaxonomyConceptVersion,
    CommerceTaxonomyRelease,
    MarketplaceMemberCapability,
    MarketplaceMemberRecurringNeed,
    User,
    UserSettings,
)
from app.schemas.member_commerce import (
    MemberCapabilityInput,
    MemberCommerceProfilePatch,
    MemberRecurringNeedInput,
)


_TOKEN_PATTERN = re.compile(r"[^a-z0-9]+")


def normalize_member_text(value: object) -> str:
    return _TOKEN_PATTERN.sub(" ", str(value or "").strip().lower()).strip()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def active_member_clan_ids(db: Session, *, user_id: int) -> list[int]:
    return [
        int(row.clan_id)
        for row in (
            db.query(ClanMembership.clan_id)
            .filter(
                ClanMembership.user_id == int(user_id),
                ClanMembership.left_at.is_(None),
            )
            .distinct()
            .all()
        )
    ]


def resolve_member_clan_id(db: Session, *, user_id: int, requested: int | None) -> int:
    active_ids = active_member_clan_ids(db, user_id=int(user_id))
    if requested is not None:
        if int(requested) not in active_ids:
            raise HTTPException(status_code=403, detail="You are not an active member of this community.")
        return int(requested)
    if len(active_ids) == 1:
        return active_ids[0]
    raise HTTPException(
        status_code=400,
        detail="Choose a community for each activity and recurring need.",
    )


def _settings(db: Session, *, user_id: int) -> UserSettings:
    row = db.query(UserSettings).filter(UserSettings.user_id == int(user_id)).first()
    if row is None:
        row = UserSettings(user_id=int(user_id))
        db.add(row)
        db.flush()
    return row


def _capability_payload(db: Session, row: MarketplaceMemberCapability) -> dict[str, Any]:
    concept = None
    if row.concept_id:
        concept = (
            db.query(CommerceTaxonomyConcept, CommerceTaxonomyConceptVersion)
            .join(
                CommerceTaxonomyConceptVersion,
                (CommerceTaxonomyConceptVersion.concept_id == CommerceTaxonomyConcept.id)
                & (CommerceTaxonomyConceptVersion.release_id == int(row.taxonomy_release_id or 0)),
            )
            .filter(CommerceTaxonomyConcept.id == int(row.concept_id))
            .first()
        )
    return {
        "id": int(row.id),
        "public_id": row.public_id,
        "user_id": int(row.user_id),
        "clan_id": int(row.clan_id),
        "description": row.owner_description,
        "role_code": row.role_code,
        "concept_id": row.concept_id,
        "concept_public_id": concept[0].public_id if concept else None,
        "category_label": concept[1].canonical_label if concept else None,
        "taxonomy_release_id": row.taxonomy_release_id,
        "mapping_status": row.mapping_status,
        "availability_status": row.availability_status,
        "available_from": row.available_from.isoformat() if row.available_from else None,
        "available_until": row.available_until.isoformat() if row.available_until else None,
        "coverage_scope_type": row.coverage_scope_type,
        "country_code": row.country_code,
        "region_name": row.region_name,
        "locality_name": row.locality_name,
        "lifecycle_status": row.lifecycle_status,
        "is_active": bool(row.is_active),
    }


def _need_payload(row: MarketplaceMemberRecurringNeed) -> dict[str, Any]:
    return {
        "id": int(row.id),
        "public_id": row.public_id,
        "user_id": int(row.user_id),
        "clan_id": int(row.clan_id),
        "title": row.title,
        "description": row.description,
        "category": row.category,
        "area": row.area,
        "cadence": row.cadence,
        "seeking_suppliers": bool(row.seeking_suppliers),
        "status": row.status,
    }


def _validate_dates(item: MemberCapabilityInput) -> None:
    if item.available_from and item.available_until and item.available_until < item.available_from:
        raise HTTPException(status_code=422, detail="available_until must not precede available_from")


def replace_member_commerce_profile(
    db: Session,
    *,
    user: User,
    payload: MemberCommerceProfilePatch,
    lifecycle_status: str = "active",
    recurring_status: str = "active",
    pending_clan_id: int | None = None,
) -> dict[str, Any]:
    if lifecycle_status not in {"pending", "active", "paused"}:
        raise ValueError("Unsupported member capability lifecycle")
    if recurring_status not in {"active", "paused"}:
        raise ValueError("Unsupported recurring need status")

    capabilities_by_clan: dict[int, list[MemberCapabilityInput]] = {}
    needs_by_clan: dict[int, list[MemberRecurringNeedInput]] = {}
    for item in payload.capabilities:
        _validate_dates(item)
        concept_id = item.concept_id
        taxonomy_release_id = item.taxonomy_release_id
        mapping_status = "unmapped"
        if item.concept_public_id:
            published_release = (
                db.query(CommerceTaxonomyRelease)
                .filter(CommerceTaxonomyRelease.status == "published")
                .order_by(CommerceTaxonomyRelease.version_number.desc())
                .first()
            )
            if published_release is None:
                raise HTTPException(status_code=409, detail="No published commerce taxonomy is available.")
            concept = (
                db.query(CommerceTaxonomyConcept, CommerceTaxonomyConceptVersion)
                .join(
                    CommerceTaxonomyConceptVersion,
                    (CommerceTaxonomyConceptVersion.concept_id == CommerceTaxonomyConcept.id)
                    & (CommerceTaxonomyConceptVersion.release_id == int(published_release.id)),
                )
                .filter(CommerceTaxonomyConcept.public_id == str(item.concept_public_id).strip())
                .filter(CommerceTaxonomyConceptVersion.lifecycle_status == "active")
                .one_or_none()
            )
            if concept is None:
                raise HTTPException(status_code=422, detail="Selected category is not published.")
            concept_id = int(concept[0].id)
            taxonomy_release_id = int(published_release.id)
            mapping_status = "owner_selected"
        clan_id = (
            int(pending_clan_id)
            if lifecycle_status == "pending" and item.clan_id is None and pending_clan_id is not None
            else resolve_member_clan_id(db, user_id=int(user.id), requested=item.clan_id)
        )
        capabilities_by_clan.setdefault(clan_id, []).append(
            item.model_copy(
                update={
                    "concept_id": concept_id,
                    "taxonomy_release_id": taxonomy_release_id,
                }
            )
        )
    for item in payload.recurring_needs:
        clan_id = (
            int(pending_clan_id)
            if lifecycle_status == "pending" and item.clan_id is None and pending_clan_id is not None
            else resolve_member_clan_id(db, user_id=int(user.id), requested=item.clan_id)
        )
        needs_by_clan.setdefault(clan_id, []).append(item)

    target_clans = set(capabilities_by_clan) | set(needs_by_clan)
    if not target_clans:
        target_clans.update(active_member_clan_ids(db, user_id=int(user.id)))

    if target_clans:
        db.query(MarketplaceMemberCapability).filter(
            MarketplaceMemberCapability.user_id == int(user.id),
            MarketplaceMemberCapability.clan_id.in_(target_clans),
        ).delete(synchronize_session=False)
        db.query(MarketplaceMemberRecurringNeed).filter(
            MarketplaceMemberRecurringNeed.user_id == int(user.id),
            MarketplaceMemberRecurringNeed.clan_id.in_(target_clans),
        ).delete(synchronize_session=False)

    seen_capabilities: set[tuple[int, str, str]] = set()
    for clan_id, items in capabilities_by_clan.items():
        for item in items:
            normalized = normalize_member_text(item.description)
            key = (int(clan_id), item.role_code, normalized)
            if key in seen_capabilities:
                continue
            seen_capabilities.add(key)
            db.add(
                MarketplaceMemberCapability(
                    public_id=f"MMCAP-{uuid.uuid4().hex[:24].upper()}",
                    user_id=int(user.id),
                    clan_id=int(clan_id),
                    concept_id=item.concept_id,
                    taxonomy_release_id=item.taxonomy_release_id,
                    owner_description=item.description,
                    normalized_description=normalized,
                    role_code=item.role_code,
                    mapping_status=("owner_selected" if item.concept_public_id else "unmapped"),
                    lifecycle_status=lifecycle_status,
                    is_active=True,
                    availability_status=item.availability_status,
                    available_from=item.available_from,
                    available_until=item.available_until,
                    coverage_scope_type=item.coverage_scope_type,
                    country_code=item.country_code,
                    region_name=item.region_name,
                    locality_name=item.locality_name,
                )
            )

    seen_needs: set[tuple[int, str]] = set()
    for clan_id, items in needs_by_clan.items():
        for item in items:
            normalized = normalize_member_text(item.title)
            key = (int(clan_id), normalized)
            if key in seen_needs:
                continue
            seen_needs.add(key)
            db.add(
                MarketplaceMemberRecurringNeed(
                    public_id=f"MMNEED-{uuid.uuid4().hex[:24].upper()}",
                    user_id=int(user.id),
                    clan_id=int(clan_id),
                    title=item.title,
                    normalized_title=normalized,
                    description=item.description,
                    category=item.category,
                    area=item.area,
                    cadence=item.cadence,
                    seeking_suppliers=bool(item.seeking_suppliers),
                    status=recurring_status,
                )
            )

    if payload.demand_opportunity_alerts_enabled is not None:
        settings = _settings(db, user_id=int(user.id))
        settings.demand_opportunity_alerts_enabled = bool(payload.demand_opportunity_alerts_enabled)

    db.flush()
    capability_rows = (
        db.query(MarketplaceMemberCapability)
        .filter(MarketplaceMemberCapability.user_id == int(user.id))
        .order_by(MarketplaceMemberCapability.clan_id, MarketplaceMemberCapability.id)
        .all()
    )
    need_rows = (
        db.query(MarketplaceMemberRecurringNeed)
        .filter(MarketplaceMemberRecurringNeed.user_id == int(user.id))
        .order_by(MarketplaceMemberRecurringNeed.clan_id, MarketplaceMemberRecurringNeed.id)
        .all()
    )
    return {
        "capabilities": [_capability_payload(db, row) for row in capability_rows],
        "recurring_needs": [_need_payload(row) for row in need_rows],
        "demand_opportunity_alerts_enabled": bool(
            getattr(_settings(db, user_id=int(user.id)), "demand_opportunity_alerts_enabled", False)
        ),
    }


def activate_pending_member_commerce_profile(db: Session, *, user_id: int, clan_id: int) -> None:
    db.query(MarketplaceMemberCapability).filter(
        MarketplaceMemberCapability.user_id == int(user_id),
        MarketplaceMemberCapability.clan_id == int(clan_id),
        MarketplaceMemberCapability.lifecycle_status == "pending",
    ).update({"lifecycle_status": "active"}, synchronize_session=False)
    db.query(MarketplaceMemberRecurringNeed).filter(
        MarketplaceMemberRecurringNeed.user_id == int(user_id),
        MarketplaceMemberRecurringNeed.clan_id == int(clan_id),
        MarketplaceMemberRecurringNeed.status == "paused",
    ).update({"status": "active"}, synchronize_session=False)


def get_member_commerce_profile(db: Session, *, user_id: int) -> dict[str, Any]:
    settings = _settings(db, user_id=int(user_id))
    capability_rows = (
        db.query(MarketplaceMemberCapability)
        .filter(MarketplaceMemberCapability.user_id == int(user_id))
        .order_by(MarketplaceMemberCapability.clan_id, MarketplaceMemberCapability.id)
        .all()
    )
    need_rows = (
        db.query(MarketplaceMemberRecurringNeed)
        .filter(MarketplaceMemberRecurringNeed.user_id == int(user_id))
        .order_by(MarketplaceMemberRecurringNeed.clan_id, MarketplaceMemberRecurringNeed.id)
        .all()
    )
    return {
        "capabilities": [_capability_payload(db, row) for row in capability_rows],
        "recurring_needs": [_need_payload(row) for row in need_rows],
        "demand_opportunity_alerts_enabled": bool(
            getattr(settings, "demand_opportunity_alerts_enabled", False)
        ),
    }
