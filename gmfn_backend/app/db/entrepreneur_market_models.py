from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


class EntrepreneurMarketEntry(Base):
    """Stable private identity for a venture or institution directory subject."""

    __tablename__ = "entrepreneur_market_entries"
    __table_args__ = (
        CheckConstraint(
            "entry_type IN ('venture', 'institution')",
            name="ck_entrepreneur_market_entry_type_v1",
        ),
        CheckConstraint(
            "status IN ('active', 'suspended', 'archived')",
            name="ck_entrepreneur_market_entry_status_v1",
        ),
        Index(
            "ix_entrepreneur_market_entry_type_status_v1",
            "entry_type",
            "status",
        ),
        Index(
            "ix_entrepreneur_market_entry_domain_status_v1",
            "operating_community_domain_id",
            "status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    entry_type: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    normalized_display_name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    operating_community_domain_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_domains.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="active", server_default="active", index=True
    )
    suspended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    archived_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_now_utc,
        server_default=func.now(),
        onupdate=func.now(),
    )


class EntrepreneurMarketPublication(Base):
    """Versioned publication decision kept separate from the subject identity."""

    __tablename__ = "entrepreneur_market_publications"
    __table_args__ = (
        CheckConstraint(
            "status IN ('draft', 'published', 'suspended', 'withdrawn', 'expired')",
            name="ck_entrepreneur_market_publication_status_v1",
        ),
        CheckConstraint(
            "geography_precision IN ('none', 'country', 'region', 'locality')",
            name="ck_entrepreneur_market_publication_geo_v1",
        ),
        CheckConstraint(
            "authority_source_type IS NULL OR authority_source_type IN ("
            "'platform_admin', 'community_domain_operator', 'institution_claim', 'independent_source')",
            name="ck_entrepreneur_market_publication_authority_v1",
        ),
        CheckConstraint(
            "status != 'published' OR ("
            "published_at IS NOT NULL AND authority_source_type IS NOT NULL AND "
            "authority_source_reference IS NOT NULL AND authority_source_label IS NOT NULL AND "
            "source_observed_at IS NOT NULL)",
            name="ck_entrepreneur_market_publication_publish_evidence_v1",
        ),
        CheckConstraint(
            "expires_at IS NULL OR published_at IS NULL OR expires_at > published_at",
            name="ck_entrepreneur_market_publication_expiry_v1",
        ),
        Index(
            "uq_entrepreneur_market_one_published_v1",
            "entry_id",
            unique=True,
            sqlite_where=text("status = 'published'"),
            postgresql_where=text("status = 'published'"),
        ),
        Index(
            "ix_entrepreneur_market_publication_state_expiry_v1",
            "status",
            "expires_at",
        ),
        Index(
            "ix_entrepreneur_market_publication_entry_created_v1",
            "entry_id",
            "created_at",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    entry_id: Mapped[int] = mapped_column(
        ForeignKey("entrepreneur_market_entries.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="draft", server_default="draft", index=True
    )
    category_code: Mapped[Optional[str]] = mapped_column(String(80), nullable=True, index=True)
    public_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    geography_precision: Mapped[str] = mapped_column(
        String(24), nullable=False, default="none", server_default="none"
    )
    country_code: Mapped[Optional[str]] = mapped_column(String(2), nullable=True)
    region_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    locality_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    authority_source_type: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    authority_source_reference: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    authority_source_label: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    source_observed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    state_changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    updated_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_now_utc,
        server_default=func.now(),
        onupdate=func.now(),
    )


class EntrepreneurMarketLink(Base):
    """Typed references to existing GSN records; commercial data is never copied here."""

    __tablename__ = "entrepreneur_market_links"
    __table_args__ = (
        CheckConstraint(
            "link_type IN ('shop', 'product_or_service', 'community', 'community_domain', 'public_evidence')",
            name="ck_entrepreneur_market_link_type_v1",
        ),
        CheckConstraint(
            "(link_type = 'shop' AND shop_id IS NOT NULL AND product_id IS NULL AND clan_id IS NULL "
            "AND community_domain_id IS NULL AND public_evidence_reference IS NULL) OR "
            "(link_type = 'product_or_service' AND shop_id IS NULL AND product_id IS NOT NULL "
            "AND clan_id IS NULL AND community_domain_id IS NULL AND public_evidence_reference IS NULL) OR "
            "(link_type = 'community' AND shop_id IS NULL AND product_id IS NULL AND clan_id IS NOT NULL "
            "AND community_domain_id IS NULL AND public_evidence_reference IS NULL) OR "
            "(link_type = 'community_domain' AND shop_id IS NULL AND product_id IS NULL AND clan_id IS NULL "
            "AND community_domain_id IS NOT NULL AND public_evidence_reference IS NULL) OR "
            "(link_type = 'public_evidence' AND shop_id IS NULL AND product_id IS NULL AND clan_id IS NULL "
            "AND community_domain_id IS NULL AND public_evidence_reference IS NOT NULL)",
            name="ck_entrepreneur_market_link_target_v1",
        ),
        Index(
            "uq_entrepreneur_market_link_shop_v1",
            "entry_id",
            "shop_id",
            unique=True,
            sqlite_where=text("shop_id IS NOT NULL"),
            postgresql_where=text("shop_id IS NOT NULL"),
        ),
        Index(
            "uq_entrepreneur_market_link_product_v1",
            "entry_id",
            "product_id",
            unique=True,
            sqlite_where=text("product_id IS NOT NULL"),
            postgresql_where=text("product_id IS NOT NULL"),
        ),
        Index(
            "uq_entrepreneur_market_link_clan_v1",
            "entry_id",
            "clan_id",
            unique=True,
            sqlite_where=text("clan_id IS NOT NULL"),
            postgresql_where=text("clan_id IS NOT NULL"),
        ),
        Index(
            "uq_entrepreneur_market_link_domain_v1",
            "entry_id",
            "community_domain_id",
            unique=True,
            sqlite_where=text("community_domain_id IS NOT NULL"),
            postgresql_where=text("community_domain_id IS NOT NULL"),
        ),
        UniqueConstraint(
            "entry_id",
            "public_evidence_reference",
            name="uq_entrepreneur_market_link_evidence_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    entry_id: Mapped[int] = mapped_column(
        ForeignKey("entrepreneur_market_entries.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    link_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    community_domain_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_domains.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    public_evidence_reference: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="1", index=True
    )
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_now_utc,
        server_default=func.now(),
        onupdate=func.now(),
    )


class InstitutionProfile(Base):
    """Institution details without any implied claim, accreditation, or verification."""

    __tablename__ = "institution_profiles"
    __table_args__ = (
        CheckConstraint(
            "status IN ('draft', 'suspended', 'archived')",
            name="ck_institution_profile_status_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    entry_id: Mapped[int] = mapped_column(
        ForeignKey("entrepreneur_market_entries.id", ondelete="RESTRICT"),
        nullable=False,
        unique=True,
        index=True,
    )
    legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    public_display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    institution_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    country_code: Mapped[Optional[str]] = mapped_column(String(2), nullable=True)
    registration_reference_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    registration_reference_last4: Mapped[Optional[str]] = mapped_column(String(4), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="draft", server_default="draft", index=True
    )
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    updated_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now_utc, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_now_utc,
        server_default=func.now(),
        onupdate=func.now(),
    )
