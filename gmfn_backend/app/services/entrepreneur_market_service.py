from __future__ import annotations

import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import uuid4

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.entrepreneur_market_models import (
    EntrepreneurMarketEntry,
    EntrepreneurMarketLink,
    EntrepreneurMarketPublication,
    InstitutionProfile,
)
from app.db.institution_authority_models import InstitutionClaim, InstitutionOfficerAuthority
from app.db.models import Clan, CommunityDomain, MarketplaceProduct, MarketplaceShop
from app.services.entrepreneur_market_commercial_policy import (
    public_directory_commercial_boundary,
)


FOUNDATION_FLAG = "GSN_ENTREPRENEUR_MARKET_FOUNDATION_V1_ENABLED"
PUBLIC_DIRECTORY_FLAG = "GSN_ENTREPRENEUR_MARKET_PUBLIC_DIRECTORY_V1_ENABLED"
INSTITUTION_AUTHORITY_FLAG = "GSN_INSTITUTION_AUTHORITY_V1_ENABLED"
INSTITUTION_VERIFICATION_FLAG = "GSN_INSTITUTION_VERIFICATION_V1_ENABLED"
REFERENCE_PEPPER_FLAG = "GSN_ENTREPRENEUR_MARKET_REFERENCE_PEPPER"
PUBLIC_DIRECTORY_SCAN_LIMIT = 500


class EntrepreneurMarketError(RuntimeError):
    def __init__(self, code: str, message: str, *, status_code: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _truthy(value: str | None) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def foundation_enabled() -> bool:
    return _truthy(os.getenv(FOUNDATION_FLAG))


def public_directory_enabled() -> bool:
    return _truthy(os.getenv(PUBLIC_DIRECTORY_FLAG))


def public_directory_ready() -> bool:
    return foundation_enabled() and public_directory_enabled()


def require_foundation_enabled() -> None:
    if not foundation_enabled():
        raise EntrepreneurMarketError(
            "entrepreneur_market_foundation_disabled",
            "The private Entrepreneur Market identity foundation is not enabled.",
            status_code=503,
        )


def require_public_directory_enabled() -> None:
    if not public_directory_ready():
        raise EntrepreneurMarketError(
            "entrepreneur_market_public_directory_disabled",
            "The public Entrepreneur Market directory is not enabled.",
            status_code=503,
        )


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _public_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex}"


def _clean_text(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = " ".join(str(value).strip().split())
    return cleaned or None


def _required_text(value: str, *, field: str) -> str:
    cleaned = _clean_text(value)
    if not cleaned:
        raise EntrepreneurMarketError("invalid_field", f"{field} is required.")
    return cleaned


def _hash_registration_reference(value: str) -> str:
    secret = (
        os.getenv(REFERENCE_PEPPER_FLAG)
        or os.getenv("GMFN_SECRET_KEY")
        or os.getenv("SECRET_KEY")
        or ""
    ).strip()
    if not secret:
        raise EntrepreneurMarketError(
            "entrepreneur_market_reference_secret_missing",
            "Registration-reference protection is not configured.",
            status_code=503,
        )
    return hmac.new(secret.encode("utf-8"), value.encode("utf-8"), hashlib.sha256).hexdigest()

def _country_code(value: Optional[str]) -> Optional[str]:
    cleaned = _clean_text(value)
    if cleaned is None:
        return None
    normalized = cleaned.upper()
    if len(normalized) != 2 or not normalized.isalpha():
        raise EntrepreneurMarketError("invalid_country_code", "country_code must contain two letters.")
    return normalized


def _iso(value: Optional[datetime]) -> Optional[str]:
    return value.isoformat() if value is not None else None


def _entry_or_404(db: Session, public_id: str) -> EntrepreneurMarketEntry:
    entry = (
        db.query(EntrepreneurMarketEntry)
        .filter(EntrepreneurMarketEntry.public_id == str(public_id))
        .one_or_none()
    )
    if entry is None:
        raise EntrepreneurMarketError("entry_not_found", "Entrepreneur Market entry not found.", status_code=404)
    return entry


def _publication_or_404(db: Session, public_id: str) -> EntrepreneurMarketPublication:
    publication = (
        db.query(EntrepreneurMarketPublication)
        .filter(EntrepreneurMarketPublication.public_id == str(public_id))
        .one_or_none()
    )
    if publication is None:
        raise EntrepreneurMarketError(
            "publication_not_found",
            "Entrepreneur Market publication not found.",
            status_code=404,
        )
    return publication


def _validate_geography(
    *,
    precision: str,
    country_code: Optional[str],
    region_name: Optional[str],
    locality_name: Optional[str],
) -> tuple[Optional[str], Optional[str], Optional[str]]:
    country = _country_code(country_code)
    region = _clean_text(region_name)
    locality = _clean_text(locality_name)
    if precision == "none" and any((country, region, locality)):
        raise EntrepreneurMarketError(
            "invalid_geography",
            "Do not supply geography when geography_precision is none.",
        )
    if precision == "country" and (not country or region or locality):
        raise EntrepreneurMarketError(
            "invalid_geography",
            "Country publication requires only country_code.",
        )
    if precision == "region" and (not country or not region or locality):
        raise EntrepreneurMarketError(
            "invalid_geography",
            "Region publication requires country_code and region_name only.",
        )
    if precision == "locality" and (not country or not region or not locality):
        raise EntrepreneurMarketError(
            "invalid_geography",
            "Locality publication requires country_code, region_name, and locality_name.",
        )
    return country, region, locality


def serialize_entry(entry: EntrepreneurMarketEntry) -> dict[str, Any]:
    return {
        "public_id": entry.public_id,
        "entry_type": entry.entry_type,
        "display_name": entry.display_name,
        "summary": entry.summary,
        "operating_community_domain_id": entry.operating_community_domain_id,
        "status": entry.status,
        "suspended_at": _iso(entry.suspended_at),
        "archived_at": _iso(entry.archived_at),
        "created_at": _iso(entry.created_at),
        "updated_at": _iso(entry.updated_at),
    }


def serialize_publication(publication: EntrepreneurMarketPublication) -> dict[str, Any]:
    return {
        "public_id": publication.public_id,
        "entry_id": publication.entry_id,
        "status": publication.status,
        "category_code": publication.category_code,
        "public_summary": publication.public_summary,
        "geography_precision": publication.geography_precision,
        "country_code": publication.country_code,
        "region_name": publication.region_name,
        "locality_name": publication.locality_name,
        "authority_source_type": publication.authority_source_type,
        "authority_source_reference": publication.authority_source_reference,
        "authority_source_label": publication.authority_source_label,
        "source_observed_at": _iso(publication.source_observed_at),
        "published_at": _iso(publication.published_at),
        "expires_at": _iso(publication.expires_at),
        "state_changed_at": _iso(publication.state_changed_at),
        "created_at": _iso(publication.created_at),
        "updated_at": _iso(publication.updated_at),
    }


def serialize_link(link: EntrepreneurMarketLink) -> dict[str, Any]:
    return {
        "public_id": link.public_id,
        "entry_id": link.entry_id,
        "link_type": link.link_type,
        "shop_id": link.shop_id,
        "product_id": link.product_id,
        "clan_id": link.clan_id,
        "community_domain_id": link.community_domain_id,
        "public_evidence_reference": link.public_evidence_reference,
        "is_active": bool(link.is_active),
        "created_at": _iso(link.created_at),
    }


def serialize_institution_profile(profile: InstitutionProfile) -> dict[str, Any]:
    return {
        "public_id": profile.public_id,
        "entry_id": profile.entry_id,
        "legal_name": profile.legal_name,
        "public_display_name": profile.public_display_name,
        "institution_type": profile.institution_type,
        "country_code": profile.country_code,
        "registration_reference_last4": profile.registration_reference_last4,
        "registration_reference_stored_as_hash": bool(profile.registration_reference_hash),
        "status": profile.status,
        "created_at": _iso(profile.created_at),
        "updated_at": _iso(profile.updated_at),
    }


def create_entry(
    db: Session,
    *,
    actor_user_id: int,
    entry_type: str,
    display_name: str,
    summary: Optional[str],
    operating_community_domain_id: Optional[int],
) -> EntrepreneurMarketEntry:
    require_foundation_enabled()
    name = _required_text(display_name, field="display_name")
    normalized_name = name.casefold()
    duplicate = (
        db.query(EntrepreneurMarketEntry)
        .filter(EntrepreneurMarketEntry.entry_type == entry_type)
        .filter(EntrepreneurMarketEntry.normalized_display_name == normalized_name)
        .filter(EntrepreneurMarketEntry.status != "archived")
        .one_or_none()
    )
    if duplicate is not None:
        raise EntrepreneurMarketError(
            "entry_already_exists",
            "A current entry with this type and display name already exists.",
            status_code=409,
        )
    if operating_community_domain_id is not None:
        domain = db.get(CommunityDomain, int(operating_community_domain_id))
        if domain is None:
            raise EntrepreneurMarketError(
                "community_domain_not_found",
                "The operating Community Domain was not found.",
                status_code=404,
            )
    entry = EntrepreneurMarketEntry(
        public_id=_public_id("eme"),
        entry_type=entry_type,
        display_name=name,
        normalized_display_name=normalized_name,
        summary=_clean_text(summary),
        operating_community_domain_id=operating_community_domain_id,
        created_by_user_id=int(actor_user_id),
        status="active",
    )
    db.add(entry)
    db.flush()
    return entry


def list_entries(db: Session) -> list[EntrepreneurMarketEntry]:
    require_foundation_enabled()
    return db.query(EntrepreneurMarketEntry).order_by(EntrepreneurMarketEntry.created_at.desc()).all()


def get_entry_detail(db: Session, *, public_id: str) -> dict[str, Any]:
    require_foundation_enabled()
    entry = _entry_or_404(db, public_id)
    publications = (
        db.query(EntrepreneurMarketPublication)
        .filter(EntrepreneurMarketPublication.entry_id == entry.id)
        .order_by(EntrepreneurMarketPublication.created_at.desc())
        .all()
    )
    links = (
        db.query(EntrepreneurMarketLink)
        .filter(EntrepreneurMarketLink.entry_id == entry.id)
        .order_by(EntrepreneurMarketLink.created_at.asc())
        .all()
    )
    institution_profile = (
        db.query(InstitutionProfile).filter(InstitutionProfile.entry_id == entry.id).one_or_none()
    )
    return {
        "entry": serialize_entry(entry),
        "publications": [serialize_publication(item) for item in publications],
        "links": [serialize_link(item) for item in links],
        "institution_profile": (
            serialize_institution_profile(institution_profile) if institution_profile is not None else None
        ),
    }


def update_entry_status(
    db: Session,
    *,
    public_id: str,
    status: str,
    actor_user_id: int,
) -> EntrepreneurMarketEntry:
    require_foundation_enabled()
    entry = _entry_or_404(db, public_id)
    if entry.status == "archived" and status != "archived":
        raise EntrepreneurMarketError(
            "archived_entry_is_final",
            "An archived entry cannot be reactivated.",
            status_code=409,
        )
    now = _now_utc()
    entry.status = status
    entry.suspended_at = now if status == "suspended" else None
    entry.archived_at = now if status == "archived" else None
    if status in {"suspended", "archived"}:
        published = (
            db.query(EntrepreneurMarketPublication)
            .filter(EntrepreneurMarketPublication.entry_id == entry.id)
            .filter(EntrepreneurMarketPublication.status == "published")
            .all()
        )
        for publication in published:
            publication.status = "suspended" if status == "suspended" else "withdrawn"
            publication.state_changed_at = now
            publication.updated_by_user_id = int(actor_user_id)
    db.flush()
    return entry


def create_publication_draft(
    db: Session,
    *,
    entry_public_id: str,
    actor_user_id: int,
    category_code: Optional[str],
    public_summary: Optional[str],
    geography_precision: str,
    country_code: Optional[str],
    region_name: Optional[str],
    locality_name: Optional[str],
    expires_at: Optional[datetime],
) -> EntrepreneurMarketPublication:
    require_foundation_enabled()
    entry = _entry_or_404(db, entry_public_id)
    if entry.status == "archived":
        raise EntrepreneurMarketError("entry_archived", "Archived entries cannot be published.", status_code=409)
    country, region, locality = _validate_geography(
        precision=geography_precision,
        country_code=country_code,
        region_name=region_name,
        locality_name=locality_name,
    )
    if expires_at is not None and _as_utc(expires_at) <= _now_utc():
        raise EntrepreneurMarketError("invalid_expiry", "Publication expiry must be in the future.")
    publication = EntrepreneurMarketPublication(
        public_id=_public_id("emp"),
        entry_id=entry.id,
        status="draft",
        category_code=_clean_text(category_code),
        public_summary=_clean_text(public_summary),
        geography_precision=geography_precision,
        country_code=country,
        region_name=region,
        locality_name=locality,
        expires_at=expires_at,
        created_by_user_id=int(actor_user_id),
        updated_by_user_id=int(actor_user_id),
    )
    db.add(publication)
    db.flush()
    return publication


def publish_publication(
    db: Session,
    *,
    publication_public_id: str,
    actor_user_id: int,
    authority_source_type: str,
    authority_source_reference: str,
    authority_source_label: str,
    source_observed_at: datetime,
    expires_at: Optional[datetime],
) -> EntrepreneurMarketPublication:
    require_foundation_enabled()
    publication = _publication_or_404(db, publication_public_id)
    entry = db.get(EntrepreneurMarketEntry, publication.entry_id)
    if entry is None or entry.status != "active":
        raise EntrepreneurMarketError(
            "entry_not_publishable",
            "Only an active entry can be published.",
            status_code=409,
        )
    if publication.status not in {"draft", "suspended"}:
        raise EntrepreneurMarketError(
            "publication_not_publishable",
            "Only a draft or suspended publication can be published.",
            status_code=409,
        )
    if authority_source_type != "platform_admin":
        raise EntrepreneurMarketError(
            "authority_source_not_enabled",
            "Only the temporary platform-admin source is enabled in this foundation slice.",
            status_code=409,
        )
    now = _now_utc()
    if _as_utc(source_observed_at) > now + timedelta(minutes=5):
        raise EntrepreneurMarketError(
            "invalid_source_time",
            "source_observed_at cannot be in the future.",
        )
    effective_expiry = expires_at if expires_at is not None else publication.expires_at
    if effective_expiry is not None and _as_utc(effective_expiry) <= now:
        raise EntrepreneurMarketError("invalid_expiry", "Publication expiry must be in the future.")
    existing = (
        db.query(EntrepreneurMarketPublication)
        .filter(EntrepreneurMarketPublication.entry_id == publication.entry_id)
        .filter(EntrepreneurMarketPublication.status == "published")
        .filter(EntrepreneurMarketPublication.id != publication.id)
        .one_or_none()
    )
    if existing is not None and existing.expires_at is not None and _as_utc(existing.expires_at) <= now:
        existing.status = "expired"
        existing.state_changed_at = now
        existing.updated_by_user_id = int(actor_user_id)
        db.flush()
        existing = None
    if existing is not None:
        raise EntrepreneurMarketError(
            "entry_already_published",
            "Withdraw or suspend the current publication before publishing another.",
            status_code=409,
        )
    publication.status = "published"
    publication.authority_source_type = authority_source_type
    publication.authority_source_reference = _required_text(
        authority_source_reference, field="authority_source_reference"
    )
    publication.authority_source_label = _required_text(
        authority_source_label, field="authority_source_label"
    )
    publication.source_observed_at = source_observed_at
    publication.published_at = now
    publication.expires_at = effective_expiry
    publication.state_changed_at = now
    publication.updated_by_user_id = int(actor_user_id)
    db.flush()
    return publication


def change_publication_status(
    db: Session,
    *,
    publication_public_id: str,
    status: str,
    actor_user_id: int,
) -> EntrepreneurMarketPublication:
    require_foundation_enabled()
    if status not in {"suspended", "withdrawn"}:
        raise EntrepreneurMarketError("invalid_publication_status", "Unsupported publication status.")
    publication = _publication_or_404(db, publication_public_id)
    if publication.status in {"withdrawn", "expired"}:
        raise EntrepreneurMarketError(
            "publication_state_is_final",
            "A withdrawn or expired publication cannot change state.",
            status_code=409,
        )
    publication.status = status
    publication.state_changed_at = _now_utc()
    publication.updated_by_user_id = int(actor_user_id)
    db.flush()
    return publication


def create_link(
    db: Session,
    *,
    entry_public_id: str,
    actor_user_id: int,
    link_type: str,
    shop_id: Optional[int],
    product_id: Optional[int],
    clan_id: Optional[int],
    community_domain_id: Optional[int],
    public_evidence_reference: Optional[str],
) -> EntrepreneurMarketLink:
    require_foundation_enabled()
    entry = _entry_or_404(db, entry_public_id)
    evidence_reference = _clean_text(public_evidence_reference)
    if link_type == "shop" and db.get(MarketplaceShop, int(shop_id or 0)) is None:
        raise EntrepreneurMarketError("shop_not_found", "Linked Shop not found.", status_code=404)
    if link_type == "product_or_service" and db.get(MarketplaceProduct, int(product_id or 0)) is None:
        raise EntrepreneurMarketError("product_not_found", "Linked product or service not found.", status_code=404)
    if link_type == "community" and db.get(Clan, int(clan_id or 0)) is None:
        raise EntrepreneurMarketError("community_not_found", "Linked community not found.", status_code=404)
    if link_type == "community_domain" and db.get(CommunityDomain, int(community_domain_id or 0)) is None:
        raise EntrepreneurMarketError(
            "community_domain_not_found", "Linked Community Domain not found.", status_code=404
        )
    if link_type == "public_evidence":
        if not evidence_reference or not evidence_reference.startswith("/") or evidence_reference.startswith("//"):
            raise EntrepreneurMarketError(
                "invalid_evidence_reference",
                "Public evidence must be an internal GSN path.",
            )
        if "://" in evidence_reference:
            raise EntrepreneurMarketError(
                "invalid_evidence_reference",
                "External evidence URLs are not accepted in this foundation slice.",
            )
    link = EntrepreneurMarketLink(
        public_id=_public_id("eml"),
        entry_id=entry.id,
        link_type=link_type,
        shop_id=shop_id,
        product_id=product_id,
        clan_id=clan_id,
        community_domain_id=community_domain_id,
        public_evidence_reference=evidence_reference,
        created_by_user_id=int(actor_user_id),
    )
    db.add(link)
    db.flush()
    return link


def upsert_institution_profile(
    db: Session,
    *,
    entry_public_id: str,
    actor_user_id: int,
    legal_name: str,
    public_display_name: str,
    institution_type: str,
    country_code: Optional[str],
    registration_reference: Optional[str],
) -> InstitutionProfile:
    require_foundation_enabled()
    entry = _entry_or_404(db, entry_public_id)
    if entry.entry_type != "institution":
        raise EntrepreneurMarketError(
            "institution_entry_required",
            "Only an institution entry can have an Institution Profile.",
            status_code=409,
        )
    profile = db.query(InstitutionProfile).filter(InstitutionProfile.entry_id == entry.id).one_or_none()
    if profile is None:
        profile = InstitutionProfile(
            public_id=_public_id("ins"),
            entry_id=entry.id,
            status="draft",
            created_by_user_id=int(actor_user_id),
            updated_by_user_id=int(actor_user_id),
            legal_name="",
            public_display_name="",
            institution_type="",
        )
        db.add(profile)
    profile.legal_name = _required_text(legal_name, field="legal_name")
    profile.public_display_name = _required_text(public_display_name, field="public_display_name")
    profile.institution_type = _required_text(institution_type, field="institution_type")
    profile.country_code = _country_code(country_code)
    profile.updated_by_user_id = int(actor_user_id)
    reference = _clean_text(registration_reference)
    if reference is not None:
        normalized = reference.upper()
        profile.registration_reference_hash = _hash_registration_reference(normalized)
        profile.registration_reference_last4 = normalized[-4:]
    db.flush()
    return profile


def list_public_projections(db: Session, *, now: Optional[datetime] = None) -> list[dict[str, Any]]:
    """Internal future-directory projection; intentionally has no anonymous route in WP5."""

    require_foundation_enabled()
    effective_now = now or _now_utc()
    rows = (
        db.query(EntrepreneurMarketPublication, EntrepreneurMarketEntry)
        .join(EntrepreneurMarketEntry, EntrepreneurMarketEntry.id == EntrepreneurMarketPublication.entry_id)
        .filter(EntrepreneurMarketPublication.status == "published")
        .filter(EntrepreneurMarketEntry.status == "active")
        .filter(
            or_(
                EntrepreneurMarketPublication.expires_at.is_(None),
                EntrepreneurMarketPublication.expires_at > effective_now,
            )
        )
        .order_by(EntrepreneurMarketPublication.published_at.desc())
        .all()
    )
    return [
        {
            "entry_public_id": entry.public_id,
            "entry_type": entry.entry_type,
            "display_name": entry.display_name,
            "summary": publication.public_summary or entry.summary,
            "category_code": publication.category_code,
            "geography": {
                "precision": publication.geography_precision,
                "country_code": publication.country_code,
                "region_name": publication.region_name,
                "locality_name": publication.locality_name,
            },
            "authority": {
                "source_type": publication.authority_source_type,
                "source_reference": publication.authority_source_reference,
                "source_label": publication.authority_source_label,
                "observed_at": _iso(publication.source_observed_at),
            },
            "published_at": _iso(publication.published_at),
            "expires_at": _iso(publication.expires_at),
        }
        for publication, entry in rows
    ]



def _directory_text(value: Any) -> str:
    return " ".join(str(value or "").strip().lower().split())


def _directory_verification(
    db: Session,
    *,
    entry: EntrepreneurMarketEntry,
) -> dict[str, str]:
    if entry.entry_type != "institution":
        return {
            "status": "not_identity_verified",
            "label": "No GSN identity verification is claimed for this venture.",
            "scope": "Directory publication only; this is not a GSN endorsement.",
        }

    profile = (
        db.query(InstitutionProfile)
        .filter(InstitutionProfile.entry_id == entry.id)
        .one_or_none()
    )
    approved_claim = None
    if profile is not None:
        approved_claim = (
            db.query(InstitutionClaim)
            .filter(InstitutionClaim.institution_profile_id == profile.id)
            .filter(InstitutionClaim.status == "approved")
            .one_or_none()
        )
    if approved_claim is None:
        return {
            "status": "not_connected",
            "label": "No current approved institution representative is connected.",
            "scope": "Directory publication only; this is not accreditation or endorsement.",
        }
    return {
        "status": "authority_claim_approved",
        "label": "A current institution representative claim is approved.",
        "scope": "Representative authority only; this is not accreditation or endorsement.",
    }


def _directory_certificate_verification_capability(
    db: Session,
    *,
    entry: EntrepreneurMarketEntry,
    at: datetime,
) -> Optional[dict[str, Any]]:
    if entry.entry_type != "institution":
        return None

    unavailable = {
        "available": False,
        "institution_profile_public_id": None,
        "request_path": None,
    }
    if not all(
        (
            foundation_enabled(),
            _truthy(os.getenv(INSTITUTION_AUTHORITY_FLAG)),
            _truthy(os.getenv(INSTITUTION_VERIFICATION_FLAG)),
        )
    ):
        return {**unavailable, "status": "not_enabled"}

    profile = (
        db.query(InstitutionProfile)
        .filter(InstitutionProfile.entry_id == entry.id)
        .filter(InstitutionProfile.status == "draft")
        .one_or_none()
    )
    if profile is None:
        return {**unavailable, "status": "not_available"}

    authority = (
        db.query(InstitutionOfficerAuthority)
        .join(
            InstitutionClaim,
            InstitutionClaim.id == InstitutionOfficerAuthority.institution_claim_id,
        )
        .filter(InstitutionOfficerAuthority.institution_profile_id == profile.id)
        .filter(InstitutionOfficerAuthority.scope == "certificate_verification")
        .filter(InstitutionOfficerAuthority.status == "active")
        .filter(InstitutionOfficerAuthority.accepted_at.is_not(None))
        .filter(InstitutionOfficerAuthority.starts_at <= at)
        .filter(
            or_(
                InstitutionOfficerAuthority.ends_at.is_(None),
                InstitutionOfficerAuthority.ends_at > at,
            )
        )
        .filter(InstitutionClaim.status == "approved")
        .order_by(
            InstitutionOfficerAuthority.accepted_at.desc(),
            InstitutionOfficerAuthority.id.desc(),
        )
        .first()
    )
    if authority is None:
        return {**unavailable, "status": "not_available"}

    profile_public_id = str(profile.public_id)
    return {
        "available": True,
        "institution_profile_public_id": profile_public_id,
        "request_path": (
            "/app/institution-certificate-verification"
            f"?institution_profile_id={profile_public_id}"
        ),
        "status": "available",
    }


def _directory_public_evidence_paths(
    db: Session,
    *,
    entry_id: int,
) -> list[str]:
    rows = (
        db.query(EntrepreneurMarketLink)
        .filter(EntrepreneurMarketLink.entry_id == int(entry_id))
        .filter(EntrepreneurMarketLink.link_type == "public_evidence")
        .filter(EntrepreneurMarketLink.is_active.is_(True))
        .order_by(EntrepreneurMarketLink.id.asc())
        .all()
    )
    return [
        str(row.public_evidence_reference)
        for row in rows
        if row.public_evidence_reference
        and str(row.public_evidence_reference).startswith("/")
        and not str(row.public_evidence_reference).startswith("//")
        and "://" not in str(row.public_evidence_reference)
    ]


def search_public_directory(
    db: Session,
    *,
    query: str = "",
    category: str = "",
    area: str = "",
    entry_type: Optional[str] = None,
    cursor: int = 0,
    limit: int = 20,
    now: Optional[datetime] = None,
) -> dict[str, Any]:
    """Anonymous, read-only projection of explicit current directory publications."""

    require_public_directory_enabled()
    effective_now = now or _now_utc()
    scan_query = (
        db.query(EntrepreneurMarketPublication, EntrepreneurMarketEntry)
        .join(
            EntrepreneurMarketEntry,
            EntrepreneurMarketEntry.id == EntrepreneurMarketPublication.entry_id,
        )
        .filter(EntrepreneurMarketPublication.status == "published")
        .filter(EntrepreneurMarketEntry.status == "active")
        .filter(
            or_(
                EntrepreneurMarketPublication.expires_at.is_(None),
                EntrepreneurMarketPublication.expires_at > effective_now,
            )
        )
    )
    if entry_type is not None:
        scan_query = scan_query.filter(EntrepreneurMarketEntry.entry_type == entry_type)
    scanned = (
        scan_query.order_by(
            EntrepreneurMarketPublication.published_at.desc(),
            EntrepreneurMarketPublication.id.desc(),
        )
        .limit(PUBLIC_DIRECTORY_SCAN_LIMIT + 1)
        .all()
    )
    scan_limit_reached = len(scanned) > PUBLIC_DIRECTORY_SCAN_LIMIT
    rows = scanned[:PUBLIC_DIRECTORY_SCAN_LIMIT]
    query_text = _directory_text(query)
    category_text = _directory_text(category)
    area_text = _directory_text(area)
    eligible: list[dict[str, Any]] = []

    for publication, entry in rows:
        summary = publication.public_summary or entry.summary
        geography_values = [
            publication.country_code,
            publication.region_name,
            publication.locality_name,
        ]
        searchable = _directory_text(
            " ".join(
                str(value or "")
                for value in [
                    entry.display_name,
                    summary,
                    publication.category_code,
                    *geography_values,
                ]
            )
        )
        if query_text and query_text not in searchable:
            continue
        if category_text and category_text not in _directory_text(publication.category_code):
            continue
        geography_text = _directory_text(
            " ".join(str(value or "") for value in geography_values)
        )
        if area_text and area_text not in geography_text:
            continue
        eligible.append(
            {
                "result_type": "institution" if entry.entry_type == "institution" else "entrepreneur",
                "entry_public_id": entry.public_id,
                "publication_public_id": publication.public_id,
                "display_name": entry.display_name,
                "summary": summary,
                "category_code": publication.category_code,
                "geography": {
                    "precision": publication.geography_precision,
                    "country_code": publication.country_code,
                    "region_name": publication.region_name,
                    "locality_name": publication.locality_name,
                },
                "verification": _directory_verification(db, entry=entry),
                "certificate_verification": _directory_certificate_verification_capability(
                    db,
                    entry=entry,
                    at=effective_now,
                ),
                "sponsored": False,
                "sponsored_label": None,
                "authority": {
                    "source_type": publication.authority_source_type,
                    "source_label": publication.authority_source_label,
                    "observed_at": _iso(publication.source_observed_at),
                },
                "public_evidence_paths": _directory_public_evidence_paths(
                    db,
                    entry_id=entry.id,
                ),
                "published_at": _iso(publication.published_at),
                "expires_at": _iso(publication.expires_at),
            }
        )

    total = len(eligible)
    page_items = eligible[cursor : cursor + limit]
    next_cursor = cursor + len(page_items)
    if next_cursor >= total:
        next_cursor = None
    return {
        "items": page_items,
        "count": len(page_items),
        "total": total,
        "next_cursor": next_cursor,
        "scan_limit_reached": scan_limit_reached,
        "coverage_complete": not scan_limit_reached,
        "total_is_complete": not scan_limit_reached,
        "scanned_publication_count": len(scanned),
        "evaluated_publication_count": len(rows),
        "scan_limit": PUBLIC_DIRECTORY_SCAN_LIMIT,
        "ranking_notice": (
            "Results are ordered by publication time, not quality. "
            "GSN does not endorse or guarantee a listed venture or institution."
        ),
        "commercial_boundary": public_directory_commercial_boundary(),
    }
