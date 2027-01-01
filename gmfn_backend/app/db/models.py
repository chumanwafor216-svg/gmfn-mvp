from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
import json
from typing import Any, Dict, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    event,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship, synonym
from sqlalchemy.sql import func

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String, unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String)
    display_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    profile_image_url: Mapped[Optional[str]] = mapped_column(
        String(512),
        nullable=True,
    )
    professional_headline: Mapped[Optional[str]] = mapped_column(
        String(120),
        nullable=True,
    )
    professional_summary: Mapped[Optional[str]] = mapped_column(
        String(500),
        nullable=True,
    )
    public_professional_profile_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )

    role: Mapped[str] = mapped_column(
        String(20),
        default="user",
        server_default="user",
    )

    gmfn_id: Mapped[Optional[str]] = mapped_column(
        String(32),
        unique=True,
        index=True,
        nullable=True,
    )

    phone_e164: Mapped[Optional[str]] = mapped_column(
        String(32),
        unique=True,
        index=True,
        nullable=True,
    )
    phone_verified_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    merchant_visibility_level: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="standard",
        server_default="standard",
    )

    personal_pool_balance: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )

    trust_score: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=50,
        server_default="50",
    )
    trust_band: Mapped[Optional[str]] = mapped_column(String(2), nullable=True)
    trust_breakdown_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    trust_score_updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class Clan(Base):
    __tablename__ = "clans"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(80), unique=True, nullable=False, index=True)
    description = Column(Text, nullable=True)

    marketplace_name = Column(String(120), nullable=True)
    marketplace_description = Column(Text, nullable=True)

    # Persistent system identity for community / marketplace lineage
    community_code = Column(String(32), unique=True, nullable=True, index=True)

    # Who created this community originally
    created_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)

    # Lifecycle state
    # active = running normally
    # dormant = inactive but recoverable
    # closed = intentionally closed; preserved for history/lineage
    status = Column(String(20), nullable=False, default="active", index=True)

    closed_at = Column(DateTime(timezone=True), nullable=True)
    closed_reason = Column(Text, nullable=True)

    invite_code = Column(String(255), nullable=True, index=True)
    invite_created_at = Column(DateTime(timezone=True), nullable=True)
    invite_expires_at = Column(DateTime(timezone=True), nullable=True)
    invite_max_uses = Column(Integer, nullable=True)
    invite_uses = Column(Integer, nullable=False, default=0)
    notice_posting_policy = Column(
        String(20),
        nullable=False,
        default="members",
        server_default="members",
    )
    # Membership admission is a community policy, not an identity or trust claim.
    # NULL is reserved for legacy communities and resolves to the historical
    # community-vote behaviour so old links never become instant-entry links.
    admission_mode = Column(String(32), nullable=True, index=True)
    voting_admin_override = Column(Boolean, nullable=False, default=False, server_default="0")
    search_join_enabled = Column(Boolean, nullable=False, default=True, server_default="1")
    search_join_admission_mode = Column(
        String(32),
        nullable=False,
        default="community_vote",
        server_default="community_vote",
    )
    search_join_admin_override = Column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    creation_request_key = Column(String(64), nullable=True, unique=True, index=True)

    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    creator = relationship("User", foreign_keys=[created_by_user_id])


class ClanMembership(Base):
    __tablename__ = "clan_memberships"

    __table_args__ = (
        UniqueConstraint("clan_id", "user_id", name="uq_clan_membership"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    role: Mapped[str] = mapped_column(
        String(20),
        default="user",
        server_default="user",
    )

    personal_pool_balance: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    invited_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    invite_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clan_invites.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    left_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class NetworkGrowthAttribution(Base):
    """Consent-bound introduction evidence with no financial entitlement."""

    __tablename__ = "network_growth_attributions"
    __table_args__ = (
        CheckConstraint(
            "source_kind IN ('community_invite', 'community_qr', "
            "'social_campaign', 'direct_referral', 'community_event', 'other')",
            name="ck_network_growth_attributions_source_kind",
        ),
        CheckConstraint(
            "participant_kind IN ('member', 'seller', 'advertiser', "
            "'community_founder', 'other')",
            name="ck_network_growth_attributions_participant_kind",
        ),
        CheckConstraint(
            "status IN ('pending', 'accepted', 'challenged', 'superseded')",
            name="ck_network_growth_attributions_status",
        ),
        CheckConstraint(
            "source_evidence_status IN ('claimant_statement', 'verified_invite_record')",
            name="ck_network_growth_attributions_evidence_status",
        ),
        CheckConstraint(
            "participant_user_id <> claimant_user_id",
            name="ck_network_growth_attributions_distinct_people",
        ),
        UniqueConstraint(
            "claim_fingerprint",
            name="uq_network_growth_attributions_fingerprint",
        ),
        Index(
            "uq_network_growth_attributions_one_accepted_participant",
            "participant_user_id",
            unique=True,
            sqlite_where=text("status = 'accepted'"),
            postgresql_where=text("status = 'accepted'"),
        ),
        Index(
            "ix_network_growth_attributions_participant_status",
            "participant_user_id",
            "status",
        ),
        Index(
            "ix_network_growth_attributions_claimant_status",
            "claimant_user_id",
            "status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    claim_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    participant_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    claimant_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), nullable=False
    )
    source_kind: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    participant_kind: Mapped[str] = mapped_column(
        String(32), nullable=False, default="member", server_default="member"
    )
    source_reference: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    evidence_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source_evidence_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="claimant_statement",
        server_default="claimant_statement"
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"), nullable=True
    )
    invite_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clan_invites.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending", server_default="pending"
    )
    challenge_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    accepted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    challenged_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow,
        server_default=func.now(), onupdate=utcnow
    )

class CommunityFollower(Base):
    __tablename__ = "community_followers"

    __table_args__ = (
        UniqueConstraint(
            "clan_id",
            "follower_user_id",
            name="uq_community_followers_clan_user",
        ),
        Index("ix_community_followers_clan_user", "clan_id", "follower_user_id"),
        Index("ix_community_followers_user_created", "follower_user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    follower_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )


class CommunityDomainAffiliation(Base):
    __tablename__ = "community_domain_affiliations"

    __table_args__ = (
        UniqueConstraint(
            "parent_clan_id",
            "affiliate_clan_id",
            name="uq_community_domain_affiliation_parent_affiliate",
        ),
        Index("ix_community_domain_affiliations_parent_status", "parent_clan_id", "status"),
        Index("ix_community_domain_affiliations_affiliate_status", "affiliate_clan_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    parent_clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    affiliate_clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    requested_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    decided_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        default="pending",
        server_default="pending",
        nullable=False,
        index=True,
    )
    request_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    decision_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
    decided_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    parent = relationship("Clan", foreign_keys=[parent_clan_id])
    affiliate = relationship("Clan", foreign_keys=[affiliate_clan_id])
    requester = relationship("User", foreign_keys=[requested_by_user_id])
    decider = relationship("User", foreign_keys=[decided_by_user_id])


class CommunityDomain(Base):
    __tablename__ = "community_domains"

    __table_args__ = (
        UniqueConstraint("domain_name", name="uq_community_domains_domain_name"),
        Index("ix_community_domains_owner_status", "owner_user_id", "status"),
        Index("ix_community_domains_type_status", "domain_type", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    domain_name: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    domain_type: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="generic_association",
        server_default="generic_association",
        index=True,
    )
    template_key: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="generic_association",
        server_default="generic_association",
    )
    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="draft",
        server_default="draft",
        index=True,
    )
    verification_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="unverified",
        server_default="unverified",
        index=True,
    )
    country: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    state: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    public_profile: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )

    owner = relationship("User", foreign_keys=[owner_user_id])
    clan = relationship("Clan", foreign_keys=[clan_id])
    nodes = relationship(
        "CommunityNode",
        back_populates="community_domain",
        cascade="all, delete-orphan",
    )


class CommunityNode(Base):
    __tablename__ = "community_nodes"

    __table_args__ = (
        UniqueConstraint(
            "community_domain_id",
            "parent_node_id",
            "name",
            name="uq_comm_nodes_domain_parent_name",
        ),
        Index("ix_comm_nodes_domain_parent", "community_domain_id", "parent_node_id"),
        Index("ix_comm_nodes_domain_kind", "community_domain_id", "node_kind"),
        Index("ix_comm_nodes_domain_path", "community_domain_id", "path"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    parent_node_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_nodes.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    node_type: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="root",
        server_default="root",
    )
    node_kind: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="administrative",
        server_default="administrative",
        index=True,
    )
    path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    depth: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    sort_order: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    visibility_policy: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="members",
        server_default="members",
    )
    inherits_parent_policy: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default=text("true"),
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )

    community_domain = relationship("CommunityDomain", back_populates="nodes")
    parent = relationship("CommunityNode", remote_side=[id])


class CommunityDomainMembership(Base):
    __tablename__ = "community_domain_memberships"

    __table_args__ = (
        UniqueConstraint(
            "community_domain_id",
            "user_id",
            name="uq_comm_domain_members_domain_user",
        ),
        Index("ix_comm_domain_members_domain_status", "community_domain_id", "status"),
        Index("ix_comm_domain_members_user_status", "user_id", "status"),
        Index("ix_comm_domain_members_domain_role", "community_domain_id", "role"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="member",
        server_default="member",
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )
    title: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )

    community_domain = relationship("CommunityDomain", foreign_keys=[community_domain_id])
    user = relationship("User", foreign_keys=[user_id])


class CommunityNodeMembership(Base):
    __tablename__ = "community_node_memberships"

    __table_args__ = (
        UniqueConstraint(
            "community_node_id",
            "user_id",
            name="uq_comm_node_members_node_user",
        ),
        Index("ix_comm_node_members_domain_status", "community_domain_id", "status"),
        Index("ix_comm_node_members_node_status", "community_node_id", "status"),
        Index("ix_comm_node_members_user_status", "user_id", "status"),
        Index("ix_comm_node_members_node_role", "community_node_id", "role"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_node_id: Mapped[int] = mapped_column(
        ForeignKey("community_nodes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="member",
        server_default="member",
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )
    title: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )

    community_domain = relationship("CommunityDomain", foreign_keys=[community_domain_id])
    community_node = relationship("CommunityNode", foreign_keys=[community_node_id])
    user = relationship("User", foreign_keys=[user_id])


class CommunityDomainPolicy(Base):
    __tablename__ = "community_domain_policies"

    __table_args__ = (
        UniqueConstraint(
            "community_domain_id",
            "policy_key",
            name="uq_comm_domain_policies_domain_key",
        ),
        Index("ix_comm_domain_policies_domain_status", "community_domain_id", "status"),
        Index("ix_comm_domain_policies_action", "community_domain_id", "action_key"),
        Index("ix_comm_domain_policies_node", "community_node_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_node_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_nodes.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    policy_key: Mapped[str] = mapped_column(String(96), nullable=False)
    action_key: Mapped[str] = mapped_column(String(96), nullable=False, index=True)
    scope_type: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="domain",
        server_default="domain",
        index=True,
    )
    review_mode: Mapped[str] = mapped_column(
        String(48),
        nullable=False,
        default="domain_admin_review",
        server_default="domain_admin_review",
        index=True,
    )
    required_role: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )
    policy_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    config_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    updated_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )

    community_domain = relationship("CommunityDomain", foreign_keys=[community_domain_id])
    community_node = relationship("CommunityNode", foreign_keys=[community_node_id])
    creator = relationship("User", foreign_keys=[created_by_user_id])
    updater = relationship("User", foreign_keys=[updated_by_user_id])


class CommunityDomainGovernancePackage(Base):
    __tablename__ = "community_domain_governance_packages"

    __table_args__ = (
        UniqueConstraint(
            "community_domain_id",
            "package_key",
            "version",
            name="uq_comm_domain_gov_pkg_domain_key_version",
        ),
        Index("ix_comm_domain_gov_pkg_domain_key", "community_domain_id", "package_key"),
        Index("ix_comm_domain_gov_pkg_domain_status", "community_domain_id", "status"),
        Index("ix_comm_domain_gov_pkg_hash", "package_hash"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    package_key: Mapped[str] = mapped_column(
        String(96),
        nullable=False,
        default="domain.governance_package",
        server_default="domain.governance_package",
        index=True,
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="locked",
        server_default="locked",
        index=True,
    )
    source_policy_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_domain_policies.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    action_review_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_domain_action_reviews.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    previous_package_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_domain_governance_packages.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    package_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    package_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    package_json: Mapped[str] = mapped_column(Text, nullable=False)
    locked_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    locked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

    community_domain = relationship("CommunityDomain", foreign_keys=[community_domain_id])
    source_policy = relationship("CommunityDomainPolicy", foreign_keys=[source_policy_id])
    action_review = relationship("CommunityDomainActionReview", foreign_keys=[action_review_id])
    previous_package = relationship(
        "CommunityDomainGovernancePackage",
        remote_side=[id],
        foreign_keys=[previous_package_id],
    )
    locker = relationship("User", foreign_keys=[locked_by_user_id])

class CommunityDomainActionReview(Base):
    __tablename__ = "community_domain_action_reviews"

    __table_args__ = (
        Index("ix_comm_action_reviews_domain_status", "community_domain_id", "status"),
        Index("ix_comm_action_reviews_node_status", "community_node_id", "status"),
        Index("ix_comm_action_reviews_policy_status", "policy_id", "status"),
        Index("ix_comm_action_reviews_requester", "requested_by_user_id", "created_at"),
        Index("ix_comm_action_reviews_action", "community_domain_id", "action_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_node_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_nodes.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    policy_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_domain_policies.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    parent_review_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_domain_action_reviews.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    action_key: Mapped[str] = mapped_column(String(96), nullable=False, index=True)
    requested_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    subject_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    decided_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    applied_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    target_type: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    target_id: Mapped[Optional[str]] = mapped_column(String(96), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="pending",
        server_default="pending",
        index=True,
    )
    decision: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)
    request_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    decision_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    payload_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )
    decided_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    applied_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    community_domain = relationship("CommunityDomain", foreign_keys=[community_domain_id])
    community_node = relationship("CommunityNode", foreign_keys=[community_node_id])
    policy = relationship("CommunityDomainPolicy", foreign_keys=[policy_id])
    parent_review = relationship(
        "CommunityDomainActionReview",
        remote_side=[id],
        foreign_keys=[parent_review_id],
    )
    requester = relationship("User", foreign_keys=[requested_by_user_id])
    subject = relationship("User", foreign_keys=[subject_user_id])
    decider = relationship("User", foreign_keys=[decided_by_user_id])
    applier = relationship("User", foreign_keys=[applied_by_user_id])
    decisions = relationship(
        "CommunityDomainActionReviewDecision",
        back_populates="action_review",
        cascade="all, delete-orphan",
    )
    comments = relationship(
        "CommunityDomainActionReviewComment",
        back_populates="action_review",
        cascade="all, delete-orphan",
    )
    evidence_items = relationship(
        "CommunityDomainActionReviewEvidence",
        back_populates="action_review",
        cascade="all, delete-orphan",
    )


class CommunityDomainActionReviewDecision(Base):
    __tablename__ = "community_domain_action_review_decisions"

    __table_args__ = (
        UniqueConstraint(
            "action_review_id",
            "decided_by_user_id",
            name="uq_comm_review_decisions_review_user",
        ),
        Index("ix_comm_review_decisions_review", "action_review_id"),
        Index("ix_comm_review_decisions_domain", "community_domain_id"),
        Index("ix_comm_review_decisions_node", "community_node_id"),
        Index("ix_comm_review_decisions_decider", "decided_by_user_id"),
        Index("ix_comm_review_decisions_decision", "decision"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    action_review_id: Mapped[int] = mapped_column(
        ForeignKey("community_domain_action_reviews.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_node_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_nodes.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    decided_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    decision: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    decision_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )

    action_review = relationship(
        "CommunityDomainActionReview",
        foreign_keys=[action_review_id],
        back_populates="decisions",
    )
    community_domain = relationship("CommunityDomain", foreign_keys=[community_domain_id])
    community_node = relationship("CommunityNode", foreign_keys=[community_node_id])
    decider = relationship("User", foreign_keys=[decided_by_user_id])


class CommunityDomainActionReviewComment(Base):
    __tablename__ = "community_domain_action_review_comments"

    __table_args__ = (
        Index("ix_comm_review_comments_review", "action_review_id"),
        Index("ix_comm_review_comments_domain", "community_domain_id"),
        Index("ix_comm_review_comments_node", "community_node_id"),
        Index("ix_comm_review_comments_author", "author_user_id"),
        Index("ix_comm_review_comments_created", "action_review_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    action_review_id: Mapped[int] = mapped_column(
        ForeignKey("community_domain_action_reviews.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_node_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_nodes.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    author_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )

    action_review = relationship(
        "CommunityDomainActionReview",
        foreign_keys=[action_review_id],
        back_populates="comments",
    )
    community_domain = relationship("CommunityDomain", foreign_keys=[community_domain_id])
    community_node = relationship("CommunityNode", foreign_keys=[community_node_id])
    author = relationship("User", foreign_keys=[author_user_id])


class CommunityDomainActionReviewEvidence(Base):
    __tablename__ = "community_domain_action_review_evidence"

    __table_args__ = (
        Index("ix_comm_review_evidence_review", "action_review_id"),
        Index("ix_comm_review_evidence_domain", "community_domain_id"),
        Index("ix_comm_review_evidence_node", "community_node_id"),
        Index("ix_comm_review_evidence_submitter", "submitted_by_user_id"),
        Index("ix_comm_review_evidence_type", "evidence_type"),
        Index("ix_comm_review_evidence_created", "action_review_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    action_review_id: Mapped[int] = mapped_column(
        ForeignKey("community_domain_action_reviews.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_domain_id: Mapped[int] = mapped_column(
        ForeignKey("community_domains.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_node_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_nodes.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    submitted_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    evidence_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    file_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    content_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    storage_key: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    external_reference: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    checksum: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )

    action_review = relationship(
        "CommunityDomainActionReview",
        foreign_keys=[action_review_id],
        back_populates="evidence_items",
    )
    community_domain = relationship("CommunityDomain", foreign_keys=[community_domain_id])
    community_node = relationship("CommunityNode", foreign_keys=[community_node_id])
    submitter = relationship("User", foreign_keys=[submitted_by_user_id])



class SupportCase(Base):
    __tablename__ = "support_cases"

    __table_args__ = (
        UniqueConstraint(
            "requester_user_id",
            "idempotency_key",
            name="uq_support_cases_requester_idempotency_key",
        ),
        Index("ix_support_cases_requester_status", "requester_user_id", "status"),
        Index("ix_support_cases_status_updated", "status", "updated_at"),
        Index("ix_support_cases_clan_status", "clan_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    requester_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    assigned_admin_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    issue_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    subject: Mapped[str] = mapped_column(String(160), nullable=False)
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="waiting_admin",
        server_default="waiting_admin",
        index=True,
    )
    priority: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="normal",
        server_default="normal",
    )
    source_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    context_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    idempotency_key: Mapped[Optional[str]] = mapped_column(
        String(160), nullable=True, index=True
    )
    last_message_preview: Mapped[Optional[str]] = mapped_column(String(220), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )
    last_activity_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    requester = relationship("User", foreign_keys=[requester_user_id])
    clan = relationship("Clan", foreign_keys=[clan_id])
    assigned_admin = relationship("User", foreign_keys=[assigned_admin_user_id])
    messages = relationship(
        "SupportCaseMessage",
        back_populates="support_case",
        cascade="all, delete-orphan",
        order_by="SupportCaseMessage.created_at",
    )
    attachments = relationship(
        "SupportCaseAttachment",
        back_populates="support_case",
        cascade="all, delete-orphan",
    )


class SupportCaseMessage(Base):
    __tablename__ = "support_case_messages"

    __table_args__ = (
        Index("ix_support_case_messages_case_created", "support_case_id", "created_at"),
        Index("ix_support_case_messages_author", "author_user_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    support_case_id: Mapped[int] = mapped_column(
        ForeignKey("support_cases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_role: Mapped[str] = mapped_column(String(16), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

    support_case = relationship("SupportCase", foreign_keys=[support_case_id], back_populates="messages")
    author = relationship("User", foreign_keys=[author_user_id])
    attachments = relationship(
        "SupportCaseAttachment",
        back_populates="message",
        cascade="all, delete-orphan",
    )


class SupportCaseAttachment(Base):
    __tablename__ = "support_case_attachments"

    __table_args__ = (
        Index("ix_support_case_attachments_case", "support_case_id"),
        Index("ix_support_case_attachments_message", "message_id"),
        Index("ix_support_case_attachments_uploader", "uploaded_by_user_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    support_case_id: Mapped[int] = mapped_column(
        ForeignKey("support_cases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    message_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("support_case_messages.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    uploaded_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(120), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(512), nullable=False)
    url: Mapped[str] = mapped_column(String(512), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

    support_case = relationship("SupportCase", foreign_keys=[support_case_id], back_populates="attachments")
    message = relationship("SupportCaseMessage", foreign_keys=[message_id], back_populates="attachments")
    uploader = relationship("User", foreign_keys=[uploaded_by_user_id])

class CommunityMemberVerification(Base):
    __tablename__ = "community_member_verifications"

    __table_args__ = (
        UniqueConstraint(
            "clan_id",
            "subject_user_id",
            "verifier_user_id",
            name="uq_community_member_verification_once",
        ),
        Index(
            "ix_community_member_verifications_subject_status",
            "clan_id",
            "subject_user_id",
            "status",
        ),
        Index(
            "ix_community_member_verifications_verifier_year",
            "clan_id",
            "verifier_user_id",
            "verification_year",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    subject_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    verifier_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )
    verification_year: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    verification_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    claim_label: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    source: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="member_witness",
        server_default="member_witness",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    valid_until: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    withdrawn_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    withdrawal_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    clan = relationship("Clan", foreign_keys=[clan_id])
    subject = relationship("User", foreign_keys=[subject_user_id])
    verifier = relationship("User", foreign_keys=[verifier_user_id])


class CommunityMemberVerificationRequest(Base):
    __tablename__ = "community_member_verification_requests"

    __table_args__ = (
        UniqueConstraint(
            "public_token",
            name="uq_community_member_verification_request_token",
        ),
        Index(
            "ix_cmv_requests_subject_status",
            "clan_id",
            "subject_user_id",
            "status",
        ),
        Index(
            "uq_cmv_requests_pending_pair",
            "clan_id",
            "subject_user_id",
            "verifier_user_id",
            unique=True,
            sqlite_where=text("status = 'pending'"),
            postgresql_where=text("status = 'pending'"),
        ),
        Index(
            "ix_cmv_requests_verifier_status",
            "clan_id",
            "verifier_user_id",
            "status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    subject_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    verifier_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    requested_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    resulting_verification_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_member_verifications.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    public_token: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    one_time_code: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="pending",
        server_default="pending",
        index=True,
    )
    claim_label: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    request_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    response_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )
    decided_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    clan = relationship("Clan", foreign_keys=[clan_id])
    subject = relationship("User", foreign_keys=[subject_user_id])
    verifier = relationship("User", foreign_keys=[verifier_user_id])
    requester = relationship("User", foreign_keys=[requested_by_user_id])
    resulting_verification = relationship(
        "CommunityMemberVerification",
        foreign_keys=[resulting_verification_id],
    )


class Loan(Base):
    __tablename__ = "loans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    borrower_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(
        String(8),
        default="NGN",
        server_default="NGN",
    )
    personal_pool_at_request: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )
    pool_used: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )
    guarantee_gap: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )
    guarantors_required: Mapped[int] = mapped_column(
        Integer,
        default=0,
        server_default="0",
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(32),
        default="pending",
        server_default="pending",
        nullable=False,
    )

    decision_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    decision_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    service_fee: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )
    net_disbursed_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )
    guarantor_pool: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )
    platform_revenue: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )

    paid_total: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )
    remaining_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )
    repaid_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    due_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class ClanInvite(Base):
    __tablename__ = "clan_invites"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    code: Mapped[str] = mapped_column(
        String(64),
        unique=True,
        index=True,
        nullable=False,
    )

    qr_policy_key: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)

    # Snapshot the community admission decision when the link is created. This
    # prevents a later settings change from silently changing an already-shared
    # invitation. NULL means legacy reviewed/community-vote behaviour.
    admission_mode: Mapped[Optional[str]] = mapped_column(String(32), nullable=True, index=True)
    voting_admin_override: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="0",
        nullable=False,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="0",
        nullable=False,
    )

    max_uses: Mapped[int] = mapped_column(
        Integer,
        default=1,
        server_default="1",
        nullable=False,
    )
    uses: Mapped[int] = mapped_column(
        Integer,
        default=0,
        server_default="0",
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    revoked_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class ClanQrPreApproval(Base):
    __tablename__ = "clan_qr_preapprovals"

    __table_args__ = (
        UniqueConstraint(
            "clan_id",
            "match_type",
            "match_value",
            name="uq_clan_qr_preapproval_match",
        ),
        Index("ix_clan_qr_preapprovals_clan_status", "clan_id", "status"),
        Index("ix_clan_qr_preapprovals_match", "match_type", "match_value"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    added_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    match_type: Mapped[str] = mapped_column(String(16), nullable=False)
    match_value: Mapped[str] = mapped_column(String(160), nullable=False)
    display_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    phone_e164: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    gmfn_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    approval_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )
    matched_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    matched_join_request_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clan_join_requests.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    matched_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class ClanJoinRequest(Base):
    __tablename__ = "clan_join_requests"

    __table_args__ = (
        Index(
            "uq_clan_join_requests_pending_user_clan",
            "clan_id",
            "applicant_user_id",
            unique=True,
            sqlite_where=text("status = 'pending'"),
            postgresql_where=text("status = 'pending'"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    applicant_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    invite_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clan_invites.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    invited_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    request_source: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="invite",
        server_default="invite",
        index=True,
    )
    admission_mode_snapshot: Mapped[Optional[str]] = mapped_column(
        String(32),
        nullable=True,
    )
    admin_override_snapshot: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    decided_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    activation_link: Mapped[Optional[str]] = mapped_column(
        Text,
        nullable=True,
    )
    activation_message: Mapped[Optional[str]] = mapped_column(
        Text,
        nullable=True,
    )
    activation_generated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    activation_delivery_status: Mapped[Optional[str]] = mapped_column(
        String(20),
        nullable=True,
        index=True,
    )
    activation_delivered_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class AccountActivationGrant(Base):
    __tablename__ = "account_activation_grants"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    join_request_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clan_join_requests.id", ondelete="CASCADE"),
        nullable=True,
        unique=True,
    )
    source_type: Mapped[str] = mapped_column(String(32), nullable=False)
    status_token_digest: Mapped[Optional[str]] = mapped_column(
        String(64), nullable=True, unique=True
    )
    activation_token_digest: Mapped[str] = mapped_column(
        String(64), nullable=False, unique=True
    )
    status_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    activation_authorized_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    activation_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    consumed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    revoked_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class AccountActivationAssistanceChallenge(Base):
    __tablename__ = "account_activation_assistance_challenges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    activation_grant_id: Mapped[int] = mapped_column(
        ForeignKey("account_activation_grants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    join_request_id: Mapped[int] = mapped_column(
        ForeignKey("clan_join_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"), nullable=False, index=True
    )
    applicant_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    issued_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), nullable=False, index=True
    )
    code_digest: Mapped[str] = mapped_column(String(128), nullable=False)
    verification_note: Mapped[str] = mapped_column(String(240), nullable=False)
    check_attempts: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    consumed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    revoked_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )

class ClanJoinVote(Base):
    __tablename__ = "clan_join_votes"

    __table_args__ = (
        UniqueConstraint("join_request_id", "voter_user_id", name="uq_join_vote_once"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    join_request_id: Mapped[int] = mapped_column(
        ForeignKey("clan_join_requests.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    voter_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    vote: Mapped[str] = mapped_column(String(10), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class CommunityConfirmationContact(Base):
    __tablename__ = "community_confirmation_contacts"

    __table_args__ = (
        UniqueConstraint(
            "community_id",
            "user_id",
            name="uq_community_confirmation_contact",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    community_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role_type: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="member",
        server_default="member",
    )
    active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    can_receive_relay_requests: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    can_receive_instant_pulse: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    priority_order: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=10,
        server_default="10",
    )
    standing_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="active",
        server_default="active",
    )
    last_active_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    opted_in_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    opted_out_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class CommunityConfirmationPolicy(Base):
    __tablename__ = "community_confirmation_policies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    community_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    relay_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    instant_pulse_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    minimum_positive_responses: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=2,
        server_default="2",
    )
    maximum_relay_contacts: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=8,
        server_default="8",
    )
    response_window_seconds: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=259200,
        server_default="259200",
    )
    review_attention_after_hours: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=24,
        server_default="24",
    )
    review_overdue_after_hours: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=72,
        server_default="72",
    )
    allow_admin_contacts: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    allow_sponsor_contacts: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    allow_voting_member_contacts: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    allow_subject_nominated_contacts: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    public_confirmation_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class CommunityConfirmationRequest(Base):
    __tablename__ = "community_confirmation_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_token: Mapped[str] = mapped_column(
        String(80),
        unique=True,
        nullable=False,
        index=True,
    )
    requester_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    requester_external_label: Mapped[Optional[str]] = mapped_column(
        String(120),
        nullable=True,
    )
    subject_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    trust_slip_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("trust_slips.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    reason_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    risk_level: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="low",
        server_default="low",
    )
    mode: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="relay",
        server_default="relay",
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="pending",
        server_default="pending",
        index=True,
    )
    visible_outcome: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)
    outcome_summary_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    abuse_flag: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )

    def _get_outcome_summary(self) -> Optional[Dict[str, Any]]:
        if not self.outcome_summary_json:
            return None
        try:
            raw = json.loads(self.outcome_summary_json)
            return raw if isinstance(raw, dict) else None
        except Exception:
            return None

    def _set_outcome_summary(self, value: Optional[Dict[str, Any]]) -> None:
        self.outcome_summary_json = json.dumps(value) if value is not None else None

    outcome_summary = synonym(
        "outcome_summary_json",
        descriptor=property(_get_outcome_summary, _set_outcome_summary),
    )


class CommunityConfirmationResponse(Base):
    __tablename__ = "community_confirmation_responses"

    __table_args__ = (
        UniqueConstraint(
            "request_id",
            "responder_user_id",
            name="uq_community_confirmation_response_once",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    request_id: Mapped[int] = mapped_column(
        ForeignKey("community_confirmation_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    responder_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    response_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    response_reason: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    response_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    counted_in_outcome: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    responded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )


class CommunityConfirmationOutcome(Base):
    __tablename__ = "community_confirmation_outcomes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    request_id: Mapped[int] = mapped_column(
        ForeignKey("community_confirmation_requests.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    positive_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    caution_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    objection_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    no_response_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    eligible_contact_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    confidence_level: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="limited",
        server_default="limited",
        index=True,
    )
    visible_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    closed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class CommunityConfirmationDecision(Base):
    __tablename__ = "community_confirmation_decisions"

    __table_args__ = (
        UniqueConstraint(
            "request_id",
            "actor_user_id",
            name="uq_community_confirmation_decision_actor_once",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    request_id: Mapped[int] = mapped_column(
        ForeignKey("community_confirmation_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    subject_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    decision: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    amount_band: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    issue_reported: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    settled: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="recorded",
        server_default="recorded",
        index=True,
    )
    decision_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    confidence_snapshot_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    def _get_confidence_snapshot(self) -> Optional[Dict[str, Any]]:
        if not self.confidence_snapshot_json:
            return None
        try:
            raw = json.loads(self.confidence_snapshot_json)
            return raw if isinstance(raw, dict) else None
        except Exception:
            return None

    def _set_confidence_snapshot(self, value: Optional[Dict[str, Any]]) -> None:
        self.confidence_snapshot_json = json.dumps(value) if value is not None else None

    confidence_snapshot = synonym(
        "confidence_snapshot_json",
        descriptor=property(_get_confidence_snapshot, _set_confidence_snapshot),
    )


class CommunityConfirmationReviewCase(Base):
    __tablename__ = "community_confirmation_review_cases"

    __table_args__ = (
        UniqueConstraint(
            "request_id",
            name="uq_community_confirmation_review_case_request",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    request_id: Mapped[int] = mapped_column(
        ForeignKey("community_confirmation_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    decision_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("community_confirmation_decisions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    community_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    subject_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    opened_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    assigned_to_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="open",
        server_default="open",
        index=True,
    )
    review_reason: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    reviewer_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    resolution: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    resolution_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    trust_impact: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="none",
        server_default="none",
    )
    evidence_summary_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    def _get_evidence_summary(self) -> Optional[Dict[str, Any]]:
        if not self.evidence_summary_json:
            return None
        try:
            raw = json.loads(self.evidence_summary_json)
            return raw if isinstance(raw, dict) else None
        except Exception:
            return None

    def _set_evidence_summary(self, value: Optional[Dict[str, Any]]) -> None:
        self.evidence_summary_json = json.dumps(value) if value is not None else None

    evidence_summary = synonym(
        "evidence_summary_json",
        descriptor=property(_get_evidence_summary, _set_evidence_summary),
    )


class CommunityConfirmationReviewEvidence(Base):
    __tablename__ = "community_confirmation_review_evidence"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    review_case_id: Mapped[int] = mapped_column(
        ForeignKey("community_confirmation_review_cases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    request_id: Mapped[int] = mapped_column(
        ForeignKey("community_confirmation_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    community_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    subject_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    added_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    evidence_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    body: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    external_ref: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    visibility: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="internal",
        server_default="internal",
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )


class EntryPhoneVerification(Base):
    __tablename__ = "entry_phone_verifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone_e164: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    code: Mapped[Optional[str]] = mapped_column(String(12), nullable=True)
    code_digest: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    provider_key: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    provider_verification_id: Mapped[Optional[str]] = mapped_column(
        String(128), nullable=True, index=True
    )
    provider_status: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    provider_response_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    provider_error_code: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    owner_user_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    identity_request_key: Mapped[Optional[str]] = mapped_column(
        String(64),
        nullable=True,
        unique=True,
        index=True,
    )
    activation_join_request_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clan_join_requests.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    provider_send_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    provider_check_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pipeline_credit_ledger_entry_id: Mapped[Optional[int]] = mapped_column(
        Integer, nullable=True, index=True
    )
    last_provider_send_attempt_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_provider_check_attempt_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    bank_account_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    bank_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    bank_account_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    bank_country: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    bank_currency: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)
    bank_phone_number: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    bank_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    browser_locale: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    browser_timezone: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    phone_country_hint: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    locale_country_hint: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    region_consistency_status: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    region_consistency_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    driver_licence_number: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    driver_licence_country: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    driver_licence_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    verified_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    bank_details_recorded_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    driver_licence_recorded_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    consumed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class UserPayoutDestination(Base):
    __tablename__ = "user_payout_destinations"

    __table_args__ = (
        UniqueConstraint("user_id", name="uq_user_payout_destination_user_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    destination_name: Mapped[str] = mapped_column(String(160), nullable=False)
    bank_name: Mapped[str] = mapped_column(String(120), nullable=False)
    account_number: Mapped[str] = mapped_column(String(64), nullable=False)
    phone_number: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    country: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    currency: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="recorded",
        server_default="recorded",
    )
    verification_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    phone_country_hint: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    locale_country_hint: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    region_consistency_status: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    region_consistency_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    verified_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class CommunityPayInAccount(Base):
    __tablename__ = "community_pay_in_accounts"

    __table_args__ = (
        UniqueConstraint("clan_id", name="uq_community_pay_in_accounts_clan_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    updated_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    account_name: Mapped[str] = mapped_column(String(160), nullable=False)
    bank_name: Mapped[str] = mapped_column(String(120), nullable=False)
    account_number: Mapped[str] = mapped_column(String(64), nullable=False)
    sort_code: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    routing_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    iban: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    swift_bic: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    country: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    currency: Mapped[str] = mapped_column(
        String(8),
        nullable=False,
        default="NGN",
        server_default="NGN",
    )
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="recorded",
        server_default="recorded",
    )
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class LoanGuarantor(Base):
    __tablename__ = "loan_guarantors"

    __table_args__ = (
        UniqueConstraint("loan_id", "guarantor_user_id", name="uq_loan_guarantor"),
        ForeignKeyConstraint(
            ["clan_id", "guarantor_user_id"],
            ["clan_memberships.clan_id", "clan_memberships.user_id"],
            name="fk_guarantor_must_be_clan_member",
            ondelete="RESTRICT",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    loan_id: Mapped[int] = mapped_column(
        ForeignKey("loans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    guarantor_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    pledge_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
    )

    is_locked: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="0",
        nullable=False,
    )
    locked_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )
    released_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=0,
        server_default="0",
        nullable=False,
    )

    responded_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class Repayment(Base):
    __tablename__ = "repayments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    loan_id: Mapped[int] = mapped_column(
        ForeignKey("loans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    payer_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    loan = relationship("Loan")
    payer = relationship("User")


class PoolEvent(Base):
    __tablename__ = "pool_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    event_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)

    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        server_default="NGN",
    )

    reference: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    note: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    confirmed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    confirmed_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    payout_destination_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    payout_destination_snapshot_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    approved_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    disbursement_transaction_id: Mapped[Optional[str]] = mapped_column(
        String(128), nullable=True, index=True
    )
    disbursement_bank_event_id: Mapped[Optional[int]] = mapped_column(
        Integer, nullable=True, unique=True, index=True
    )
    disbursement_evidence_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class TrustEvent(Base):
    __tablename__ = "trust_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    event_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)

    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    loan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("loans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    guarantor_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("loan_guarantors.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    actor_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    subject_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    dedupe_key: Mapped[Optional[str]] = mapped_column(
        String(64),
        nullable=True,
        unique=True,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )

    def _get_meta(self) -> Optional[Dict[str, Any]]:
        if not self.meta_json:
            return None
        try:
            raw = json.loads(self.meta_json)
            return raw if isinstance(raw, dict) else None
        except Exception:
            return None

    def _set_meta(self, value: Optional[Dict[str, Any]]) -> None:
        self.meta_json = json.dumps(value) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))


@event.listens_for(TrustEvent, "before_insert")
@event.listens_for(TrustEvent, "before_update")
def _annotate_trust_event_evidence_family(_mapper: Any, _connection: Any, target: TrustEvent) -> None:
    from app.core.trust_evidence_families import annotate_trust_event_meta_with_evidence_family

    meta = target._get_meta() or {}
    annotated = annotate_trust_event_meta_with_evidence_family(
        event_type=getattr(target, "event_type", None),
        meta=meta,
    )
    if annotated is not None and annotated != meta:
        target._set_meta(annotated)


class CommunityNoticePublicPollResponse(Base):
    """Aggregate-only response from a non-member using a public notice link."""

    __tablename__ = "community_notice_public_poll_responses"

    __table_args__ = (
        UniqueConstraint(
            "notice_event_id",
            "responder_key_hash",
            name="uq_notice_public_poll_notice_responder_v1",
        ),
        Index(
            "ix_notice_public_poll_notice_created_v1",
            "notice_event_id",
            "created_at",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    notice_event_id: Mapped[int] = mapped_column(
        ForeignKey("trust_events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    responder_key_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    options_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class EvidenceLifecycleMarker(Base):
    __tablename__ = "evidence_lifecycle_markers"

    __table_args__ = (
        Index("ix_evidence_lifecycle_source", "source_type", "source_id"),
        Index("ix_evidence_lifecycle_related_source", "related_source_type", "related_source_id"),
        Index("ix_evidence_lifecycle_trust_event", "trust_event_id"),
        Index("ix_evidence_lifecycle_related_trust_event", "related_trust_event_id"),
        Index("ix_evidence_lifecycle_state", "state"),
        Index("ix_evidence_lifecycle_marker_type", "marker_type"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source_type: Mapped[str] = mapped_column(String(64), nullable=False)
    source_id: Mapped[str] = mapped_column(String(120), nullable=False)
    trust_event_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("trust_events.id", ondelete="SET NULL"),
        nullable=True,
    )
    marker_type: Mapped[str] = mapped_column(String(32), nullable=False)
    state: Mapped[str] = mapped_column(String(32), nullable=False)
    resolution: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    actor_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    authority_type: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    reason: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    related_source_type: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    related_source_id: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    related_trust_event_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("trust_events.id", ondelete="SET NULL"),
        nullable=True,
    )
    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

    def _get_meta(self) -> Optional[Dict[str, Any]]:
        if not self.meta_json:
            return None
        try:
            raw = json.loads(self.meta_json)
            return raw if isinstance(raw, dict) else None
        except Exception:
            return None

    def _set_meta(self, value: Optional[Dict[str, Any]]) -> None:
        self.meta_json = json.dumps(value) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))


class ProtectedTradeRecord(Base):
    __tablename__ = "protected_trade_records"

    __table_args__ = (
        Index("ix_protected_trade_records_seller_status", "seller_user_id", "status"),
        Index("ix_protected_trade_records_buyer_status", "buyer_user_id", "status"),
        Index("ix_protected_trade_records_clan_status", "clan_id", "status"),
        UniqueConstraint(
            "source_demand_response_id",
            name="uq_protected_trade_records_source_demand_response_id",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    trade_code: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        unique=True,
        index=True,
    )

    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    creator_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    seller_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    buyer_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    source_demand_response_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_request_responses.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    vault_access_link_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("vault_access_links.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    trust_slip_code: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    expected_payment_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    shipment_pack_id: Mapped[Optional[str]] = mapped_column(String(96), nullable=True, index=True)
    evidence_pack_id: Mapped[Optional[str]] = mapped_column(String(96), nullable=True, index=True)

    item_title: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    terms_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    currency: Mapped[str] = mapped_column(
        String(8),
        nullable=False,
        default="NGN",
        server_default="NGN",
    )

    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="draft",
        server_default="draft",
        index=True,
    )
    payment_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="not_started",
        server_default="not_started",
        index=True,
    )
    release_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="not_requested",
        server_default="not_requested",
        index=True,
    )
    receipt_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="not_confirmed",
        server_default="not_confirmed",
        index=True,
    )
    dispute_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="none",
        server_default="none",
        index=True,
    )

    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )
    closed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)

    def _get_meta(self) -> Optional[Dict[str, Any]]:
        if not self.meta_json:
            return None
        try:
            raw = json.loads(self.meta_json)
            return raw if isinstance(raw, dict) else None
        except Exception:
            return None

    def _set_meta(self, value: Optional[Dict[str, Any]]) -> None:
        self.meta_json = json.dumps(value) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))


class ProtectedTradeEvent(Base):
    __tablename__ = "protected_trade_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    trade_id: Mapped[int] = mapped_column(
        ForeignKey("protected_trade_records.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    status_from: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    status_to: Mapped[Optional[str]] = mapped_column(String(32), nullable=True, index=True)
    trust_event_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("trust_events.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )

    def _get_meta(self) -> Optional[Dict[str, Any]]:
        if not self.meta_json:
            return None
        try:
            raw = json.loads(self.meta_json)
            return raw if isinstance(raw, dict) else None
        except Exception:
            return None

    def _set_meta(self, value: Optional[Dict[str, Any]]) -> None:
        self.meta_json = json.dumps(value) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))


class VaultVideoEntitlement(Base):
    __tablename__ = "vault_video_entitlements"

    __table_args__ = (
        UniqueConstraint(
            "protected_trade_id",
            name="uq_vault_video_entitlements_trade_v1",
        ),
        UniqueConstraint(
            "pipeline_credit_ledger_entry_id",
            name="uq_vault_video_entitlements_ledger_v1",
        ),
        UniqueConstraint(
            "refund_ledger_entry_id",
            name="uq_vault_video_entitlements_refund_ledger_v1",
        ),
        UniqueConstraint(
            "purchase_idempotency_key",
            name="uq_vault_video_entitlements_purchase_idem_v1",
        ),
        CheckConstraint(
            "status <> 'active' OR protected_trade_id IS NOT NULL OR pipeline_credit_ledger_entry_id IS NOT NULL",
            name="ck_vault_video_entitlements_purchase_source_v1",
        ),
        Index(
            "ix_vault_video_entitlements_buyer_status_v1",
            "buyer_user_id",
            "status",
        ),
        Index(
            "ix_vault_video_entitlements_product_status_v1",
            "product_id",
            "status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    protected_trade_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("protected_trade_records.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    pipeline_credit_ledger_entry_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("pipeline_credit_ledger_entries.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    refund_ledger_entry_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("pipeline_credit_ledger_entries.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    purchase_idempotency_key: Mapped[Optional[str]] = mapped_column(
        String(160),
        nullable=True,
        index=True,
    )
    purchase_amount: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(18, 2),
        nullable=True,
    )
    purchase_currency: Mapped[str] = mapped_column(
        String(8),
        nullable=False,
        default="PC",
        server_default="PC",
    )
    delivery_started_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    refunded_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    refund_reason: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    seller_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    buyer_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    storage_ref: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    content_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    byte_size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="awaiting_media",
        server_default="awaiting_media",
        index=True,
    )
    granted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    download_count: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    last_downloaded_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )


class TrustSlip(Base):
    __tablename__ = "trust_slips"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    code: Mapped[str] = mapped_column(
        String(64),
        unique=True,
        index=True,
        nullable=False,
    )

    clan_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    holder_user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    trust_limit: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=0,
        server_default="0",
    )
    currency: Mapped[str] = mapped_column(
        String(8),
        nullable=False,
        default="NGN",
        server_default="NGN",
    )
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="active",
        server_default="active",
    )

    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    last_verified_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    last_release_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    snapshot_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    snapshot_visibility_level: Mapped[Optional[str]] = mapped_column(
        String(20),
        nullable=True,
    )
    snapshot_version: Mapped[Optional[str]] = mapped_column(
        String(32),
        nullable=True,
    )
    snapshot_checksum: Mapped[Optional[str]] = mapped_column(
        String(128),
        nullable=True,
    )

    is_current: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
        index=True,
    )
    issued_reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    supersedes_trust_slip_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        nullable=True,
    )
    superseded_by_trust_slip_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        nullable=True,
    )


class TrustSlipDecisionPackAccess(Base):
    __tablename__ = "trust_slip_decision_pack_access"

    __table_args__ = (
        Index("ix_trust_slip_decision_pack_access_slip_created", "trust_slip_id", "created_at"),
        Index("ix_trust_slip_decision_pack_access_holder_created", "holder_user_id", "created_at"),
        Index("ix_trust_slip_decision_pack_access_pack_created", "decision_pack_key", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    trust_slip_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("trust_slips.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    holder_user_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    decision_pack_key: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    access_purpose: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    recipient_question: Mapped[Optional[str]] = mapped_column(String(280), nullable=True)
    decision_focus: Mapped[Optional[str]] = mapped_column(String(360), nullable=True)
    access_scope: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="public_decision_pack",
        server_default="public_decision_pack",
    )
    source: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="public_verify",
        server_default="public_verify",
    )
    visibility_level: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    status: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class TrustSlipDecisionPackConsentShare(Base):
    __tablename__ = "trust_slip_decision_pack_consent_share"

    __table_args__ = (
        Index("ix_trust_slip_decision_pack_consent_share_slip_created", "trust_slip_id", "created_at"),
        Index("ix_trust_slip_decision_pack_consent_share_holder_created", "holder_user_id", "created_at"),
        Index("ix_trust_slip_decision_pack_consent_share_pack_created", "decision_pack_key", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    trust_slip_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("trust_slips.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    holder_user_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    decision_pack_key: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    access_purpose: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    recipient_question: Mapped[Optional[str]] = mapped_column(String(280), nullable=True)
    decision_focus: Mapped[Optional[str]] = mapped_column(String(360), nullable=True)
    consent_scope: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="holder_private_decision_pack",
        server_default="holder_private_decision_pack",
    )
    source: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="holder_private_preview",
        server_default="holder_private_preview",
    )
    export_format: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="summary",
        server_default="summary",
    )
    category_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    event_ref_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="recorded",
        server_default="recorded",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class TrustSlipShareInvitation(Base):
    __tablename__ = "trust_slip_share_invitations"

    __table_args__ = (
        UniqueConstraint("share_token_hash", name="uq_trust_slip_share_invitations_token_hash"),
        Index("ix_trust_slip_share_invitations_slip_created", "trust_slip_id", "created_at"),
        Index("ix_trust_slip_share_invitations_holder_created", "holder_user_id", "created_at"),
        Index("ix_trust_slip_share_invitations_pack_created", "decision_pack_key", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    share_token_hash: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    share_token_prefix: Mapped[Optional[str]] = mapped_column(String(16), nullable=True, index=True)

    trust_slip_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("trust_slips.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    holder_user_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    verification_community_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    code_at_issue: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    decision_pack_key: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    access_purpose: Mapped[str] = mapped_column(String(160), nullable=False)
    recipient_question: Mapped[str] = mapped_column(String(280), nullable=False)
    decision_focus: Mapped[str] = mapped_column(String(360), nullable=False)
    access_scope: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="public_decision_pack",
        server_default="public_decision_pack",
    )
    verification_scope: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="public_decision_pack",
        server_default="public_decision_pack",
    )
    verification_scope_label: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    verification_scope_boundary: Mapped[Optional[str]] = mapped_column(String(520), nullable=True)
    verification_community_label: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    verification_community_ref: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    superseded_by_share_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class MarketplaceShop(Base):
    __tablename__ = "marketplace_shops"

    __table_args__ = (
        UniqueConstraint(
            "owner_user_id",
            name="uq_marketplace_shop_owner_global",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column("shop_name", String(120), nullable=False, index=True)
    business_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    vault_welcome_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    whatsapp_number: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    telegram_handle: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class ShopFollower(Base):
    __tablename__ = "shop_followers"

    __table_args__ = (
        UniqueConstraint(
            "shop_id",
            "follower_user_id",
            name="uq_shop_followers_shop_user",
        ),
        Index("ix_shop_followers_shop_user", "shop_id", "follower_user_id"),
        Index("ix_shop_followers_user_created", "follower_user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    follower_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )


class MarketplaceProduct(Base):
    __tablename__ = "marketplace_products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    seller_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column("title", String(160), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    price: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    currency: Mapped[Optional[str]] = mapped_column(
        String(8),
        nullable=True,
        default="NGN",
        server_default="NGN",
    )
    pipeline_credit_price: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)

    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    image_urls_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    video_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    full_video_storage_ref: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    original_video_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    compatible_original_video_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    enhanced_video_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    video_enhancement_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="not_requested",
        server_default="not_requested",
    )
    video_enhancement_approved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    video_enhancement_reverted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    original_image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    enhanced_image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    media_enhancement_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="not_requested",
        server_default="not_requested",
    )
    media_enhancement_approved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    media_enhancement_reverted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    visibility_mode: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="community_visible",
        server_default="community_visible",
        index=True,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class MarketplacePublicDiscoveryPublication(Base):
    __tablename__ = "marketplace_public_discovery_publications"

    __table_args__ = (
        UniqueConstraint("product_id", name="uq_marketplace_public_discovery_product_v1"),
        CheckConstraint(
            "state IN ('published', 'hidden', 'paused', 'withdrawn')",
            name="ck_marketplace_public_discovery_state_v1",
        ),
        CheckConstraint(
            "authority_source = 'owner_confirmed'",
            name="ck_marketplace_public_discovery_authority_v1",
        ),
        Index("ix_marketplace_public_discovery_state_expiry_v1", "state", "expires_at"),
        Index("ix_marketplace_public_discovery_shop_state_v1", "shop_id", "state"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    state: Mapped[str] = mapped_column(
        String(20), nullable=False, default="hidden", server_default="hidden", index=True
    )
    authority_version: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="public-discovery-v1",
        server_default="public-discovery-v1",
    )
    authority_source: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="owner_confirmed",
        server_default="owner_confirmed",
    )
    notice_version: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="legacy-confirmation-v1",
        server_default="legacy-confirmation-v1",
    )
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    state_changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class MarketplacePublicDiscoverySearchEvent(Base):
    __tablename__ = "marketplace_public_discovery_search_events"

    __table_args__ = (
        Index("ix_marketplace_public_discovery_search_created_v1", "created_at"),
        Index("ix_marketplace_public_discovery_search_zero_v1", "zero_result", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    query_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    result_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    excluded_unavailable_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    zero_result: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    has_category_filter: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    has_area_filter: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    coverage_complete: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="1"
    )
    coverage_known: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="1"
    )
    scan_limit_reached: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    scanned_publication_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    evaluated_publication_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )


class MarketplacePublicDiscoveryEnquiry(Base):
    __tablename__ = "marketplace_public_discovery_enquiries"

    __table_args__ = (
        CheckConstraint(
            "status IN ('new', 'opened', 'replied', 'closed')",
            name="ck_marketplace_public_discovery_enquiry_status_v1",
        ),
        Index(
            "ix_marketplace_public_discovery_enquiry_seller_status_v1",
            "seller_user_id",
            "status",
            "created_at",
        ),
        Index(
            "ix_marketplace_public_discovery_enquiry_publication_created_v1",
            "publication_public_id",
            "created_at",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    idempotency_key: Mapped[Optional[str]] = mapped_column(
        String(160), nullable=True, unique=True, index=True
    )
    publication_public_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    seller_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    shop_name_snapshot: Mapped[str] = mapped_column(String(180), nullable=False)
    offer_name_snapshot: Mapped[str] = mapped_column(String(180), nullable=False)
    buyer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    buyer_contact: Mapped[str] = mapped_column(String(120), nullable=False)
    quantity: Mapped[str] = mapped_column(String(80), nullable=False)
    buyer_area: Mapped[str] = mapped_column(String(120), nullable=False)
    message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="new", server_default="new", index=True
    )
    guest_token_digest: Mapped[Optional[str]] = mapped_column(
        String(64), nullable=True, unique=True, index=True
    )
    guest_token_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    guest_token_revoked_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    claimed_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    claimed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    conversation_request_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_requests.id", ondelete="SET NULL"), nullable=True, unique=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
    )


class MarketplacePublicDiscoveryGuestMessage(Base):
    """Short-lived text bridge used before a buyer claims an enquiry."""

    __tablename__ = "marketplace_public_discovery_guest_messages"

    __table_args__ = (
        UniqueConstraint(
            "enquiry_id",
            "client_message_id",
            name="uq_marketplace_public_guest_message_client_v1",
        ),
        Index(
            "ix_marketplace_public_guest_message_enquiry_created_v1",
            "enquiry_id",
            "created_at",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    enquiry_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_public_discovery_enquiries.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    direction: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    client_message_id: Mapped[str] = mapped_column(String(80), nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now(), index=True
    )


class ShopDiaryEntry(Base):
    __tablename__ = "shop_diary_entries"

    __table_args__ = (
        Index("ix_shop_diary_entries_shop_occurred", "shop_id", "occurred_at"),
        Index("ix_shop_diary_entries_owner_occurred", "owner_user_id", "occurred_at"),
        Index("ix_shop_diary_entries_shop_public", "shop_id", "is_public", "is_active"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    protected_trade_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("protected_trade_records.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    activity_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    evidence_class: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="owner_update",
        server_default="owner_update",
        index=True,
    )
    note: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    video_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    is_public: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
        index=True,
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=utcnow,
        index=True,
    )


class AIAssistanceAttempt(Base):
    __tablename__ = "ai_assistance_attempts"

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "feature_key",
            "client_request_id",
            name="uq_ai_assistance_attempt_identity",
        ),
        Index("ix_ai_assistance_attempt_owner_created", "user_id", "created_at"),
        Index("ix_ai_assistance_attempt_status_expiry", "status", "result_expires_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"), nullable=True, index=True
    )
    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"), nullable=True, index=True
    )
    feature_key: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    client_request_id: Mapped[str] = mapped_column(String(96), nullable=False)
    source_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    original_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    suggestion_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    provider_key: Mapped[str] = mapped_column(String(40), nullable=False)
    provider_request_id: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    provider_attempt_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    rejection_code: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    result_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    content_purge_after: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now(), onupdate=utcnow
    )


class AIAssistanceAllowance(Base):
    __tablename__ = "ai_assistance_allowances"

    __table_args__ = (
        UniqueConstraint(
            "feature_key",
            "scope_type",
            "scope_id",
            "period_key",
            name="uq_ai_assistance_allowance_scope_period",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    feature_key: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    scope_type: Mapped[str] = mapped_column(String(24), nullable=False)
    scope_id: Mapped[int] = mapped_column(Integer, nullable=False)
    period_key: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    used_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    limit_count: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now(), onupdate=utcnow
    )


class ShopVoiceAttachment(Base):
    __tablename__ = "shop_voice_attachments"

    __table_args__ = (
        CheckConstraint(
            "parent_kind IN ('shop_welcome', 'vault_welcome', 'shop_update', 'product')",
            name="ck_shop_voice_parent_kind_v1",
        ),
        UniqueConstraint("parent_kind", "parent_id", name="uq_shop_voice_parent_v1"),
        UniqueConstraint("storage_key", name="uq_shop_voice_storage_key_v1"),
        Index("ix_shop_voice_shop_kind", "shop_id", "parent_kind"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    parent_kind: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    parent_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("marketplace_shops.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    storage_key: Mapped[str] = mapped_column(String(160), nullable=False)
    original_filename: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    mime_type: Mapped[str] = mapped_column(String(80), nullable=False)
    byte_size: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_seconds: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    deleted_by_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now(), index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now(), onupdate=utcnow, index=True)


class CommunityNoticeVoiceAttachment(Base):
    __tablename__ = "community_notice_voice_attachments"

    __table_args__ = (
        CheckConstraint(
            "event_kind IN ('notice', 'submission')",
            name="ck_community_notice_voice_event_kind_v1",
        ),
        UniqueConstraint("event_id", name="uq_community_notice_voice_event_v1"),
        UniqueConstraint("storage_key", name="uq_community_notice_voice_storage_key_v1"),
        Index("ix_community_notice_voice_clan_kind", "clan_id", "event_kind"),
        Index("ix_notice_voice_source_submission", "source_submission_event_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    event_kind: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("trust_events.id", ondelete="CASCADE"), nullable=False, index=True)
    source_submission_event_id: Mapped[Optional[int]] = mapped_column(ForeignKey("trust_events.id", ondelete="SET NULL"), nullable=True)
    clan_id: Mapped[int] = mapped_column(ForeignKey("clans.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    storage_key: Mapped[str] = mapped_column(String(160), nullable=False)
    original_filename: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    mime_type: Mapped[str] = mapped_column(String(80), nullable=False)
    byte_size: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_seconds: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    deleted_by_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now(), index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now(), onupdate=utcnow, index=True)

class SpotlightCampaign(Base):
    __tablename__ = "spotlight_campaigns"

    __table_args__ = (
        CheckConstraint(
            "opportunity_intent IN ('offer', 'need', 'unspecified')",
            name="ck_spotlight_campaigns_opportunity_intent",
        ),
        CheckConstraint(
            "opportunity_category IN ("
            "'employment', 'business_service', 'product', 'property', "
            "'education_training', 'professional_service', 'community_support', "
            "'event', 'volunteering', 'buy_sell', 'other', 'unspecified'"
            ")",
            name="ck_spotlight_campaigns_opportunity_category",
        ),
        CheckConstraint(
            "opportunity_geo_scope IN ("
            "'community', 'local', 'regional', 'national', 'remote', 'global', "
            "'unspecified'"
            ")",
            name="ck_spotlight_campaigns_opportunity_geo_scope",
        ),
        CheckConstraint(
            "opportunity_availability IN ('available', 'unavailable', 'unspecified')",
            name="ck_spotlight_campaigns_opportunity_availability",
        ),
        Index(
            "uq_spotlight_campaigns_one_active_owner",
            "owner_user_id",
            unique=True,
            sqlite_where=text("status = 'active' AND source_kind != 'gsn_house'"),
            postgresql_where=text("status = 'active' AND source_kind != 'gsn_house'"),
        ),
        Index("ix_spotlight_campaigns_owner_status", "owner_user_id", "status"),
        Index("ix_spotlight_campaigns_shop_status", "shop_id", "status"),
        Index("ix_spotlight_campaigns_origin_status", "origin_clan_id", "status"),
        Index("ix_spotlight_campaigns_content", "content_kind", "content_fingerprint"),
        Index("ix_spotlight_campaigns_source_product", "source_product_id"),
        Index("ix_spotlight_campaigns_opportunity_intent", "opportunity_intent"),
        Index("ix_spotlight_campaigns_opportunity_category", "opportunity_category"),
        Index("ix_spotlight_campaigns_opportunity_geo_scope", "opportunity_geo_scope"),
        Index("ix_spotlight_campaigns_opportunity_availability", "opportunity_availability"),
        Index("ix_spotlight_campaigns_expiry", "expires_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    serving_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default='serving', server_default='serving', index=True
    )
    content_version: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default='1'
    )
    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    origin_clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    source_product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
    )
    content_kind: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="broadcast_snapshot",
        server_default="broadcast_snapshot",
        index=True,
    )
    content_fingerprint: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="",
        server_default="",
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )
    source_kind: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="direct_broadcast",
        server_default="direct_broadcast",
        index=True,
    )
    commercial_mode: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="free",
        server_default="free",
        index=True,
    )
    distribution_scope: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="direct_communities",
        server_default="direct_communities",
        index=True,
    )
    opportunity_intent: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="unspecified",
        server_default="unspecified",
    )
    opportunity_category: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="unspecified",
        server_default="unspecified",
    )
    opportunity_subcategory: Mapped[Optional[str]] = mapped_column(
        String(80),
        nullable=True,
    )
    opportunity_keywords_json: Mapped[Optional[str]] = mapped_column(
        Text,
        nullable=True,
    )
    opportunity_geo_scope: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="unspecified",
        server_default="unspecified",
    )
    opportunity_country: Mapped[Optional[str]] = mapped_column(
        String(80),
        nullable=True,
    )
    opportunity_region: Mapped[Optional[str]] = mapped_column(
        String(120),
        nullable=True,
    )
    opportunity_locality: Mapped[Optional[str]] = mapped_column(
        String(120),
        nullable=True,
    )
    opportunity_remote_available: Mapped[Optional[bool]] = mapped_column(
        Boolean,
        nullable=True,
    )
    opportunity_availability: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="unspecified",
        server_default="unspecified",
    )
    opportunity_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    activated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    authorized_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    ended_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    serving_status_changed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    payload_compacted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )


class SpotlightCampaignPreference(Base):
    __tablename__ = "spotlight_campaign_preferences"

    __table_args__ = (
        UniqueConstraint(
            "campaign_id",
            "user_id",
            name="uq_spotlight_campaign_preferences_campaign_user",
        ),
        Index(
            "ix_spotlight_campaign_preferences_user_saved",
            "user_id",
            "saved",
            "updated_at",
        ),
        Index(
            "ix_spotlight_campaign_preferences_user_liked",
            "user_id",
            "liked",
            "updated_at",
        ),
        Index(
            "ix_spotlight_campaign_preferences_user_hidden",
            "user_id",
            "hidden",
            "updated_at",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("spotlight_campaigns.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    saved: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    liked: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    hidden: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=utcnow,
    )


class SpotlightContentVersion(Base):
    __tablename__ = 'spotlight_content_versions'

    __table_args__ = (
        UniqueConstraint('campaign_id', 'version', name='uq_spotlight_content_version_campaign_v1'),
        Index('ix_spotlight_content_versions_campaign_active', 'campaign_id', 'replaced_at'),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey('spotlight_campaigns.id', ondelete='CASCADE'), nullable=False, index=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    content_kind: Mapped[str] = mapped_column(String(40), nullable=False)
    content_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    source_product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey('marketplace_products.id', ondelete='SET NULL'), nullable=True
    )
    message: Mapped[str] = mapped_column(Text, nullable=False, default='', server_default='')
    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    video_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    change_kind: Mapped[str] = mapped_column(
        String(32), nullable=False, default='activation', server_default='activation'
    )
    activated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    replaced_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class SpotlightCampaignPacingState(Base):
    __tablename__ = "spotlight_campaign_pacing_states"

    __table_args__ = (
        CheckConstraint("max_delivery_rounds >= 0", name="ck_spotlight_pacing_max_rounds_nonnegative"),
        CheckConstraint("consumed_delivery_rounds >= 0", name="ck_spotlight_pacing_consumed_rounds_nonnegative"),
        CheckConstraint("consumed_delivery_rounds <= max_delivery_rounds", name="ck_spotlight_pacing_consumed_lte_max"),
        CheckConstraint("version >= 0", name="ck_spotlight_pacing_version_nonnegative"),
        CheckConstraint(
            "pacing_profile IN ('neutral', 'peak', 'balanced', 'off_peak')",
            name="ck_spotlight_pacing_profile",
        ),
        Index("ix_spotlight_pacing_next_eligible", "next_eligible_delivery_at"),
        Index("ix_spotlight_pacing_exhausted", "exhausted"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("spotlight_campaigns.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    max_delivery_rounds: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=10,
        server_default="10",
    )
    consumed_delivery_rounds: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    last_delivery_opportunity_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    next_eligible_delivery_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    pacing_profile: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="neutral",
        server_default="neutral",
        index=True,
    )
    delivery_window_policy_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    exhausted: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
        index=True,
    )
    version: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=utcnow,
    )

class MarketplaceBroadcast(Base):
    __tablename__ = "marketplace_broadcasts"
    __table_args__ = (
        UniqueConstraint(
            "author_user_id",
            "publication_key",
            "clan_id",
            name="uq_marketplace_broadcast_publication_key_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    publication_key: Mapped[Optional[str]] = mapped_column(
        String(96), nullable=True, index=True
    )
    serving_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default='serving', server_default='serving', index=True
    )
    content_version: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default='1'
    )
    spotlight_campaign_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("spotlight_campaigns.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    message: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    video_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    advertiser_contact_phone: Mapped[Optional[str]] = mapped_column(
        String(32), nullable=True
    )

    priority_mode: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="free",
        server_default="free",
        index=True,
    )

    visibility_scope: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="direct_communities",
        server_default="direct_communities",
        index=True,
    )

    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    authorized_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    serving_status_changed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class MarketplaceReview(Base):
    __tablename__ = "marketplace_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    reviewer_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    merchant_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    rating: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    review_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class MarketplaceProductRepost(Base):
    __tablename__ = "marketplace_product_reposts"
    __table_args__ = (
        UniqueConstraint(
            "reposted_by_user_id",
            "publication_key",
            name="uq_marketplace_repost_publication_key_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    publication_key: Mapped[Optional[str]] = mapped_column(
        String(96), nullable=True, index=True
    )

    original_product_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reposted_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class MarketplaceAttentionEvent(Base):
    __tablename__ = "marketplace_attention_events"

    __table_args__ = (
        Index("ix_marketplace_attention_shop_type_created", "shop_id", "event_type", "created_at"),
        Index("ix_marketplace_attention_product_type_created", "product_id", "event_type", "created_at"),
        Index("ix_marketplace_attention_broadcast_type_created", "broadcast_id", "event_type", "created_at"),
        Index("ix_marketplace_attention_owner_created", "shop_owner_user_id", "created_at"),
        Index("ix_marketplace_attention_unique_viewer", "event_type", "viewer_user_id", "anonymous_key_hash"),
        UniqueConstraint("dedupe_key", name="uq_marketplace_attention_dedupe_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    event_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)

    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    broadcast_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_broadcasts.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    shop_owner_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    viewer_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    anonymous_key_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    user_agent_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    source: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="public_shop",
        server_default="public_shop",
        index=True,
    )
    source_path: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    dedupe_key: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )


class MarketplaceProductSave(Base):
    __tablename__ = "marketplace_product_saves"

    __table_args__ = (
        UniqueConstraint(
            "product_id",
            "user_id",
            name="uq_marketplace_product_saves_product_user",
        ),
        Index("ix_marketplace_product_saves_user", "user_id", "created_at"),
        Index("ix_marketplace_product_saves_product", "product_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )


class MarketplaceProductLike(Base):
    __tablename__ = "marketplace_product_likes"

    __table_args__ = (
        UniqueConstraint(
            "product_id",
            "user_id",
            name="uq_marketplace_product_likes_product_user",
        ),
        Index("ix_marketplace_product_likes_user", "user_id", "created_at"),
        Index("ix_marketplace_product_likes_product", "product_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )

class MarketplaceMediaDeletionTask(Base):
    """Durable retry record for managed media whose owning payload was deleted."""

    __tablename__ = "marketplace_media_deletion_tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    canonical_key: Mapped[str] = mapped_column(String(760), nullable=False, unique=True)
    media_url: Mapped[str] = mapped_column(Text, nullable=False)
    source: Mapped[str] = mapped_column(
        String(80),
        nullable=False,
        default="marketplace",
        server_default="marketplace",
        index=True,
    )
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=func.now(),
        index=True,
    )


class SpotlightExposureEvent(Base):
    __tablename__ = "spotlight_exposure_events"

    __table_args__ = (
        CheckConstraint(
            "event_type IN ('served', 'qualifying_impression', 'opened_interaction')",
            name="ck_spotlight_exposure_events_event_type",
        ),
        Index("ix_spotlight_exposures_viewer_event_at", "viewer_user_id", "event_at"),
        Index("ix_spotlight_exposures_viewer_campaign", "viewer_user_id", "campaign_id", "event_at"),
        Index("ix_spotlight_exposures_viewer_route_source", "viewer_user_id", "allocation_route_type", "allocation_source_id", "event_at"),
        Index("ix_spotlight_exposures_campaign_event_at", "campaign_id", "event_at"),
        UniqueConstraint("viewer_user_id", "idempotency_key", name="uq_spotlight_exposures_viewer_idempotency"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    content_version: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default='1'
    )
    presentation_id: Mapped[Optional[str]] = mapped_column(String(80), nullable=True, index=True)
    event_type: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="qualifying_impression",
        server_default="qualifying_impression",
    )
    viewer_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey("spotlight_campaigns.id", ondelete="CASCADE"),
        nullable=False,
    )
    event_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    allocation_route_type: Mapped[str] = mapped_column(String(40), nullable=False)
    allocation_source_kind: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    allocation_source_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    allocation_route_clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
    )
    placement_broadcast_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_broadcasts.id", ondelete="SET NULL"),
        nullable=True,
    )
    marketplace_attention_event_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_attention_events.id", ondelete="SET NULL"),
        nullable=True,
    )
    idempotency_key: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    presentation_surface: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    demandbox_relevant: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    explicit_interest_relevant: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    supporting_routes_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    relevance_signals_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    presentation_context_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

class SpotlightPresentationLease(Base):
    __tablename__ = 'spotlight_presentation_leases'

    __table_args__ = (
        UniqueConstraint('presentation_id', name='uq_spotlight_presentation_id_v1'),
        Index('uq_spotlight_presentation_issuance_key_v2', 'issuance_key', unique=True),
        UniqueConstraint(
            'viewer_user_id', 'surface', 'issuance_key', name='uq_spotlight_presentation_issuance_v1'
        ),
        Index('ix_spotlight_presentation_lease_expiry', 'lease_expires_at'),
        Index('ix_spotlight_presentation_campaign_status', 'campaign_id', 'status'),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    presentation_id: Mapped[str] = mapped_column(String(80), nullable=False)
    issuance_key: Mapped[str] = mapped_column(String(96), nullable=False)
    issuance_fingerprint: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    viewer_user_id: Mapped[int] = mapped_column(
        ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True
    )
    campaign_id: Mapped[int] = mapped_column(
        ForeignKey('spotlight_campaigns.id', ondelete='CASCADE'), nullable=False, index=True
    )
    placement_broadcast_id: Mapped[int] = mapped_column(
        ForeignKey('marketplace_broadcasts.id', ondelete='CASCADE'), nullable=False, index=True
    )
    content_version: Mapped[int] = mapped_column(Integer, nullable=False)
    surface: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default='issued', server_default='issued', index=True
    )
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    lease_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    qualified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    invalidated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    invalidation_reason: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)


class MarketWisdomSource(Base):
    __tablename__ = "market_wisdom_sources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    source_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    source_title: Mapped[Optional[str]] = mapped_column(String(240), nullable=True, index=True)
    source_author: Mapped[Optional[str]] = mapped_column(String(160), nullable=True, index=True)
    source_year: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    source_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )


class MarketWisdomEntry(Base):
    __tablename__ = "market_wisdom_entries"

    __table_args__ = (
        UniqueConstraint("public_id", name="uq_market_wisdom_entries_public_id"),
        UniqueConstraint("originality_hash", name="uq_market_wisdom_entries_originality_hash"),
        Index("ix_market_wisdom_status_category", "status", "category"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)

    title: Mapped[str] = mapped_column(String(180), nullable=False)
    principle: Mapped[str] = mapped_column(Text, nullable=False)
    short_message: Mapped[str] = mapped_column(String(280), nullable=False)
    explanation: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    story: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    business_application: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    community_application: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    leadership_application: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    action_prompt: Mapped[Optional[str]] = mapped_column(String(280), nullable=True)
    warning: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    when_to_apply: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    when_not_to_apply: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    case_status: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    decision_prompt: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    decision_choices_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    outcome: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    mechanism: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    proof_next_week: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    completion_boundary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    subcategory: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    behaviour_tags_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    context_tags_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    audience_tags_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    related_gsn_modules_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    source_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("market_wisdom_sources.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    source_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    source_title: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    source_author: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    source_year: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    source_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    evidence_level: Mapped[str] = mapped_column(String(40), nullable=False, default="practical", server_default="practical")
    confidence_level: Mapped[str] = mapped_column(String(40), nullable=False, default="medium", server_default="medium")
    ethical_risk_level: Mapped[str] = mapped_column(String(40), nullable=False, default="low", server_default="low")
    sensitivity_level: Mapped[str] = mapped_column(String(40), nullable=False, default="low", server_default="low")

    originality_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    semantic_fingerprint: Mapped[str] = mapped_column(Text, nullable=False)
    generation_method: Mapped[str] = mapped_column(String(80), nullable=False, default="seeded", server_default="seeded")
    generation_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    validation_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    generated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="draft", server_default="draft", index=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="en", server_default="en", index=True)
    created_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )


class MarketWisdomExposure(Base):
    __tablename__ = "market_wisdom_exposures"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    wisdom_entry_id: Mapped[int] = mapped_column(
        ForeignKey("market_wisdom_entries.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    clan_id: Mapped[Optional[int]] = mapped_column(ForeignKey("clans.id", ondelete="SET NULL"), nullable=True, index=True)
    shown_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    opened_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    dismissed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    acted_on_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    feedback: Mapped[Optional[str]] = mapped_column(String(40), nullable=True, index=True)
    outcome_signal: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )


class MarketWisdomGenerationRun(Base):
    __tablename__ = "market_wisdom_generation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    run_type: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    category: Mapped[Optional[str]] = mapped_column(String(80), nullable=True, index=True)
    requested_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    generated_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    approved_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    review_required_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    rejected_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    stop_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    validation_summary_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )


class FeaturePlan(Base):
    __tablename__ = "feature_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    feature_code: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        index=True,
    )
    plan_code: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        unique=True,
        index=True,
    )

    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    billing_cycle: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="annual",
        server_default="annual",
    )
    currency: Mapped[str] = mapped_column(
        String(8),
        nullable=False,
        default="GBP",
        server_default="GBP",
    )
    price_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        nullable=False,
        default=0,
        server_default="0",
    )

    quantity_total: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=1,
        server_default="1",
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class FeatureEntitlement(Base):
    __tablename__ = "feature_entitlements"

    __table_args__ = (
        UniqueConstraint(
            "feature_code",
            "payment_reference",
            name="uq_feature_entitlements_feature_payment_ref_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    feature_code: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        index=True,
    )
    plan_code: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        index=True,
    )

    quantity_total: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=1,
        server_default="1",
    )
    quantity_used: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )

    starts_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
    )
    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    revoked_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )

    payment_reference: Mapped[Optional[str]] = mapped_column(
        String(128),
        nullable=True,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class VaultOrder(Base):
    __tablename__ = "vault_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    slot_count: Mapped[int] = mapped_column(Integer, nullable=False)
    amount_due: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="GBP", server_default="GBP")
    pricing_rule: Mapped[str] = mapped_column(String(32), nullable=False, default="unit", server_default="unit")
    payment_method: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="bank_transfer",
        server_default="bank_transfer",
    )
    payment_reference: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    # expected_payments lives in the bank metadata in tests, so keep this as an
    # indexed id in the ORM model instead of a cross-metadata ForeignKey.
    expected_payment_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    bank_event_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)

    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="instruction_generated",
        server_default="instruction_generated",
        index=True,
    )
    instruction_expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    paid_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    activated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class VaultContainer(Base):
    __tablename__ = "vault_containers"

    __table_args__ = (
        UniqueConstraint("shop_id", name="uq_vault_containers_shop_v1"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    designed_positions: Mapped[int] = mapped_column(
        Integer, nullable=False, default=6, server_default="6"
    )
    released_pilot_positions: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default="1"
    )
    state: Mapped[str] = mapped_column(
        String(20), nullable=False, default="active", server_default="active", index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class VaultBlock(Base):
    __tablename__ = "vault_blocks"

    __table_args__ = (
        UniqueConstraint("shop_id", "slot_number", name="uq_vault_blocks_shop_slot_v1"),
        Index("ix_vault_blocks_shop_state_v1", "shop_id", "state"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    container_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("vault_containers.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    slot_number: Mapped[int] = mapped_column(Integer, nullable=False)
    state: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="inactive",
        server_default="inactive",
        index=True,
    )
    current_order_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("vault_orders.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    activated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class VaultEducationalResource(Base):
    __tablename__ = "vault_educational_resources"

    __table_args__ = (
        Index("ix_vault_resources_block_status", "block_id", "status"),
        Index("ix_vault_resources_shop_status", "shop_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    block_id: Mapped[int] = mapped_column(
        ForeignKey("vault_blocks.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    resource_kind: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    access_mode: Mapped[str] = mapped_column(
        String(24), nullable=False, default="protected", server_default="protected"
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="published", server_default="published", index=True
    )
    external_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    storage_ref: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    original_filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    mime_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    byte_size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    allow_download: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class VaultPrivateOffer(Base):
    __tablename__ = "vault_private_offers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    block_id: Mapped[int] = mapped_column(
        ForeignKey("vault_blocks.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    media_type: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    media_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    thumbnail_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    caption: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    owner_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="draft",
        server_default="draft",
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class VaultAccessLink(Base):
    __tablename__ = "vault_access_links"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    block_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("vault_blocks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    token: Mapped[str] = mapped_column(
        String(128),
        nullable=False,
        unique=True,
        index=True,
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="active",
        server_default="active",
        index=True,
    )

    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )

    max_views: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    views_used: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )

    allow_download: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    allow_print: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    allow_reshare: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    watermark_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )

    revoked_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    last_opened_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class VaultAccessLog(Base):
    __tablename__ = "vault_access_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    link_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("vault_access_links.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    token_hash: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    viewed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        index=True,
    )
    user_agent: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    result: Mapped[str] = mapped_column(String(32), nullable=False, index=True)


class FeatureUsageEvent(Base):
    __tablename__ = "feature_usage_events"
    __table_args__ = (
        UniqueConstraint(
            "owner_user_id",
            "feature_code",
            "reference_key",
            "entitlement_id",
            name="uq_feature_usage_reference_entitlement_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    entitlement_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("feature_entitlements.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    shop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    feature_code: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        index=True,
    )

    units_used: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=1,
        server_default="1",
    )

    reference_key: Mapped[Optional[str]] = mapped_column(
        String(128),
        nullable=True,
        index=True,
    )

    request_fingerprint: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class MarketplacePrivateConversation(Base):
    __tablename__ = "marketplace_private_conversations"
    __table_args__ = (
        UniqueConstraint(
            "participant_low_user_id",
            "participant_high_user_id",
            "scope_key",
            name="uq_marketplace_private_conversation_pair_scope_v1",
        ),
        Index(
            "ix_marketplace_private_conversation_low_high_v1",
            "participant_low_user_id",
            "participant_high_user_id",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    participant_low_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    participant_high_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"), nullable=True, index=True
    )
    scope_key: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="active", server_default="active", index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class MarketplaceRequest(Base):
    __tablename__ = "marketplace_requests"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "client_request_id",
            name="uq_marketplace_request_user_client_id_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reposted_from_request_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_requests.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    client_request_id: Mapped[Optional[str]] = mapped_column(
        String(80),
        nullable=True,
    )
    conversation_kind: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="demand",
        server_default="demand",
        index=True,
    )
    direct_recipient_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    private_conversation_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_private_conversations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    vault_block_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("vault_blocks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    direct_blocked_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    direct_status: Mapped[Optional[str]] = mapped_column(
        String(20),
        nullable=True,
        index=True,
    )
    show_sender_photo: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )

    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    visibility_scope: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="community_visible",
        server_default="community_visible",
        index=True,
    )

    category: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    urgency: Mapped[Optional[str]] = mapped_column(
        String(20),
        nullable=True,
        default="medium",
        server_default="medium",
    )
    area: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)

    whatsapp_number: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    payment_mode: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)

    allow_trust_credit: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    external_publication_authorized: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="open",
        server_default="open",
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )

    clan = relationship("Clan")
    user = relationship("User", foreign_keys=[user_id])


class MarketplaceRequestResponse(Base):
    __tablename__ = "marketplace_request_responses"
    __table_args__ = (
        UniqueConstraint(
            "author_user_id",
            "client_response_id",
            name="uq_marketplace_response_author_client_id_v1",
        ),
        Index(
            "ix_marketplace_response_request_pair_v1",
            "marketplace_request_id",
            "author_user_id",
            "recipient_user_id",
        ),
        Index(
            "ix_marketplace_response_recipient_unread_v1",
            "recipient_user_id",
            "read_at",
            "marketplace_request_id",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    marketplace_request_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    private_conversation_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_private_conversations.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    author_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    recipient_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    client_response_id: Mapped[str] = mapped_column(String(80), nullable=False)
    text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    show_sender_photo: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    read_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    delivered_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    voice_played_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )


class MarketplaceRequestResponseReaction(Base):
    __tablename__ = "marketplace_request_response_reactions"
    __table_args__ = (
        UniqueConstraint(
            "response_id",
            "user_id",
            name="uq_marketplace_response_reaction_member_v1",
        ),
        Index(
            "ix_marketplace_response_reaction_response_v1",
            "response_id",
            "emoji",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    response_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_request_responses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    emoji: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=utcnow,
    )


class RecordedProductInspection(Base):
    """Immutable commercial inspection attempts tied to an existing conversation."""

    __tablename__ = "recorded_product_inspections"
    __table_args__ = (
        UniqueConstraint(
            "requesting_user_id",
            "client_request_id",
            name="uq_recorded_inspection_requester_client_id_v1",
        ),
        Index(
            "ix_recorded_inspection_conversation_status_v1",
            "marketplace_request_id",
            "status",
        ),
        Index(
            "ix_recorded_inspection_seller_status_v1",
            "seller_user_id",
            "status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    marketplace_request_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    source_response_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_request_responses.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    protected_trade_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("protected_trade_records.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    requesting_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    seller_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    client_request_id: Mapped[str] = mapped_column(String(80), nullable=False)
    instruction: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="requested",
        server_default="requested",
        index=True,
    )
    media_status: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="unavailable",
        server_default="unavailable",
        index=True,
    )
    storage_key: Mapped[Optional[str]] = mapped_column(
        String(220),
        nullable=True,
        unique=True,
    )
    original_filename: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    mime_type: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    byte_size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    duration_seconds: Mapped[Optional[Decimal]] = mapped_column(Numeric(6, 2), nullable=True)
    sha256: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    submitted_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    accepted_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    rejection_reason: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        onupdate=utcnow,
    )


class RecordedProductInspectionEvent(Base):
    __tablename__ = "recorded_product_inspection_events"
    __table_args__ = (
        Index(
            "ix_recorded_inspection_event_inspection_created_v1",
            "inspection_id",
            "created_at",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    inspection_id: Mapped[int] = mapped_column(
        ForeignKey("recorded_product_inspections.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    detail: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )


class MarketplaceConversationActivity(Base):
    __tablename__ = "marketplace_conversation_activity"
    __table_args__ = (
        UniqueConstraint(
            "marketplace_request_id",
            "user_id",
            name="uq_marketplace_conversation_activity_request_user_v1",
        ),
        Index(
            "ix_marketplace_conversation_activity_expiry_v1",
            "marketplace_request_id",
            "expires_at",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    marketplace_request_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    state: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="offline",
        server_default="offline",
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )


class MarketplaceRequestActivity(Base):
    __tablename__ = "marketplace_request_activities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    marketplace_request_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_requests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    detail: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )


class DemandAudioAttachment(Base):
    __tablename__ = "demand_audio_attachments"
    __table_args__ = (
        CheckConstraint(
            "(marketplace_request_id IS NOT NULL AND response_id IS NULL) OR "
            "(marketplace_request_id IS NULL AND response_id IS NOT NULL)",
            name="ck_demand_audio_exactly_one_parent_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    marketplace_request_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_requests.id", ondelete="CASCADE"),
        nullable=True,
        unique=True,
        index=True,
    )
    response_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_request_responses.id", ondelete="CASCADE"),
        nullable=True,
        unique=True,
        index=True,
    )
    storage_key: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    original_filename: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    mime_type: Mapped[str] = mapped_column(String(80), nullable=False)
    byte_size: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_seconds: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    deleted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    deleted_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )


class DemandMediaAttachment(Base):
    __tablename__ = "demand_media_attachments"
    __table_args__ = (
        CheckConstraint(
            "(marketplace_request_id IS NOT NULL AND response_id IS NULL) OR "
            "(marketplace_request_id IS NULL AND response_id IS NOT NULL)",
            name="ck_demand_media_exactly_one_parent_v1",
        ),
        CheckConstraint(
            "(storage_key IS NOT NULL AND external_url IS NULL) OR "
            "(storage_key IS NULL AND external_url IS NOT NULL)",
            name="ck_demand_media_one_source_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    marketplace_request_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_requests.id", ondelete="CASCADE"), nullable=True, index=True
    )
    response_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("marketplace_request_responses.id", ondelete="CASCADE"), nullable=True, index=True
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    storage_key: Mapped[Optional[str]] = mapped_column(String(180), nullable=True, unique=True)
    external_url: Mapped[Optional[str]] = mapped_column(String(2000), nullable=True)
    original_filename: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    mime_type: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    byte_size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    duration_seconds: Mapped[Optional[Decimal]] = mapped_column(Numeric(6, 2), nullable=True)
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    deleted_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class MarketplaceRelayPolicy(Base):
    __tablename__ = "marketplace_relay_policies"

    __table_args__ = (
        UniqueConstraint("clan_id", "version", name="uq_marketplace_relay_policy_clan_version_v1"),
        Index("ix_marketplace_relay_policy_clan_version_v1", "clan_id", "version"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    clan_id: Mapped[int] = mapped_column(ForeignKey("clans.id", ondelete="CASCADE"), nullable=False, index=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    outbound_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False)
    inbound_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False)
    issued_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())


class MarketplaceRelayConsentEvent(Base):
    __tablename__ = "marketplace_relay_consent_events"

    __table_args__ = (
        UniqueConstraint("marketplace_request_id", "version", name="uq_marketplace_relay_consent_request_version_v1"),
        Index("ix_marketplace_relay_consent_request_version_v1", "marketplace_request_id", "version"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    marketplace_request_id: Mapped[int] = mapped_column(ForeignKey("marketplace_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    requester_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    granted: Mapped[bool] = mapped_column(Boolean, nullable=False)
    scope: Mapped[str] = mapped_column(String(32), nullable=False, default="one_hop", server_default="one_hop")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now())


class OpportunityRelayRun(Base):
    __tablename__ = "opportunity_relay_runs"

    __table_args__ = (
        Index("ix_opportunity_relay_runs_source_v1", "source_type", "source_id"),
        Index(
            "ix_opportunity_relay_runs_origin_target_status_v1",
            "origin_clan_id",
            "target_clan_id",
            "status",
        ),
        Index("ix_opportunity_relay_runs_target_status_v1", "target_clan_id", "status"),
        Index("ix_opportunity_relay_runs_creator_status_v1", "created_by_user_id", "status"),
        Index("ix_opportunity_relay_runs_expires_status_v1", "expires_at", "status"),
        Index(
            "uq_opportunity_relay_run_active_scope_v1",
            "source_type",
            "source_id",
            "origin_clan_id",
            "target_clan_id",
            unique=True,
            sqlite_where=text("status IN ('open', 'boundary_crossed')"),
            postgresql_where=text("status IN ('open', 'boundary_crossed')"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    source_type: Mapped[str] = mapped_column(String(40), nullable=False)
    source_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    origin_clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="open",
        server_default="open",
        index=True,
    )
    privacy_mode: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="bridge_minimum",
        server_default="bridge_minimum",
    )
    response_window_seconds: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=259200,
        server_default="259200",
    )
    max_active_offers: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=3,
        server_default="3",
    )
    offered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    boundary_crossed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )
    boundary_crossed_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

    def _get_meta(self) -> Dict[str, Any]:
        if not self.meta_json:
            return {}
        try:
            raw = json.loads(self.meta_json)
        except Exception:
            return {}
        return raw if isinstance(raw, dict) else {}

    def _set_meta(self, value: Optional[Dict[str, Any]]) -> None:
        self.meta_json = json.dumps(value) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))


class OpportunityRelayOffer(Base):
    __tablename__ = "opportunity_relay_offers"

    __table_args__ = (
        UniqueConstraint(
            "relay_run_id",
            "bridge_user_id",
            name="uq_opportunity_relay_offer_run_bridge_v1",
        ),
        UniqueConstraint(
            "relay_run_id",
            "bridge_user_id",
            "idempotency_key",
            name="uq_opportunity_relay_offer_idempotency_v1",
        ),
        Index("ix_opportunity_relay_offers_run_status_v1", "relay_run_id", "status"),
        Index("ix_opportunity_relay_offers_bridge_status_v1", "bridge_user_id", "status"),
        Index("ix_opportunity_relay_offers_expires_status_v1", "expires_at", "status"),
        Index(
            "uq_opportunity_relay_offer_one_accepted_v1",
            "relay_run_id",
            unique=True,
            sqlite_where=text("status = 'accepted'"),
            postgresql_where=text("status = 'accepted'"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    relay_run_id: Mapped[int] = mapped_column(
        ForeignKey("opportunity_relay_runs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    bridge_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="offered",
        server_default="offered",
        index=True,
    )
    offered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    responded_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
    )
    decline_reason: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    notification_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("notifications.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    idempotency_key: Mapped[Optional[str]] = mapped_column(String(96), nullable=True)
    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

    relay_run = relationship("OpportunityRelayRun")

    def _get_meta(self) -> Dict[str, Any]:
        if not self.meta_json:
            return {}
        try:
            raw = json.loads(self.meta_json)
        except Exception:
            return {}
        return raw if isinstance(raw, dict) else {}

    def _set_meta(self, value: Optional[Dict[str, Any]]) -> None:
        self.meta_json = json.dumps(value) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))


class RoscaRun(Base):
    __tablename__ = "rosca_runs"

    __table_args__ = (
        UniqueConstraint("public_id", name="uq_rosca_runs_public_id_v1"),
        CheckConstraint(
            "status IN ('draft', 'inviting', 'ready_to_activate', 'active', 'completed', 'cancelled')",
            name="ck_rosca_runs_status_v1",
        ),
        CheckConstraint(
            "start_rule IN ('on_all_acceptance', 'on_date_after_all_acceptance', 'manual_activate_after_all_acceptance')",
            name="ck_rosca_runs_start_rule_v1",
        ),
        CheckConstraint("amount > 0", name="ck_rosca_runs_amount_positive_v1"),
        CheckConstraint("round_count >= 2", name="ck_rosca_runs_round_count_v1"),
        CheckConstraint("participant_count_required >= 2", name="ck_rosca_runs_participant_count_v1"),
        CheckConstraint("frequency_interval >= 1", name="ck_rosca_runs_frequency_interval_v1"),
        Index("ix_rosca_runs_coordinator_status_v1", "coordinator_user_id", "status"),
        Index("ix_rosca_runs_creator_status_v1", "created_by_user_id", "status"),
        Index("ix_rosca_runs_origin_status_v1", "origin_clan_id", "status"),
        Index("ix_rosca_runs_terms_hash_v1", "terms_hash"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    coordinator_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    origin_clan_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="NGN", server_default="NGN")
    frequency_unit: Mapped[str] = mapped_column(String(24), nullable=False, default="monthly", server_default="monthly")
    frequency_interval: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    round_count: Mapped[int] = mapped_column(Integer, nullable=False)
    participant_count_required: Mapped[int] = mapped_column(Integer, nullable=False)
    start_rule: Mapped[str] = mapped_column(
        String(48),
        nullable=False,
        default="on_all_acceptance",
        server_default="on_all_acceptance",
    )
    start_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    rotation_method: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="explicit_order",
        server_default="explicit_order",
    )
    terms_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    terms_snapshot_json: Mapped[str] = mapped_column(Text, nullable=False)
    terms_hash: Mapped[str] = mapped_column(String(96), nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="draft",
        server_default="draft",
        index=True,
    )
    external_money_moved_by_gsn: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    activated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

    created_by = relationship("User", foreign_keys=[created_by_user_id])
    coordinator = relationship("User", foreign_keys=[coordinator_user_id])
    origin_clan = relationship("Clan")

    def _get_terms_snapshot(self) -> Dict[str, Any]:
        try:
            raw = json.loads(self.terms_snapshot_json or "{}")
        except Exception:
            return {}
        return raw if isinstance(raw, dict) else {}

    def _set_terms_snapshot(self, value: Optional[Dict[str, Any]]) -> None:
        self.terms_snapshot_json = json.dumps(value or {}, sort_keys=True, separators=(",", ":"))

    terms_snapshot = synonym("terms_snapshot_json", descriptor=property(_get_terms_snapshot, _set_terms_snapshot))

    def _get_meta(self) -> Dict[str, Any]:
        if not self.meta_json:
            return {}
        try:
            raw = json.loads(self.meta_json)
        except Exception:
            return {}
        return raw if isinstance(raw, dict) else {}

    def _set_meta(self, value: Optional[Dict[str, Any]]) -> None:
        self.meta_json = json.dumps(value, sort_keys=True) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))


class RoscaParticipant(Base):
    __tablename__ = "rosca_participants"

    __table_args__ = (
        UniqueConstraint("rosca_run_id", "user_id", name="uq_rosca_participants_run_user_v1"),
        UniqueConstraint("invitation_token_hash", name="uq_rosca_participants_invitation_token_v1"),
        CheckConstraint(
            "role IN ('coordinator', 'participant')",
            name="ck_rosca_participants_role_v1",
        ),
        CheckConstraint(
            "status IN ('invited', 'accepted', 'declined', 'revoked', 'removed', 'withdraw_requested', 'withdrawn')",
            name="ck_rosca_participants_status_v1",
        ),
        Index("ix_rosca_participants_user_status_v1", "user_id", "status"),
        Index("ix_rosca_participants_run_status_v1", "rosca_run_id", "status"),
        Index(
            "uq_rosca_participants_run_rotation_active_v1",
            "rosca_run_id",
            "rotation_position",
            unique=True,
            sqlite_where=text("rotation_position IS NOT NULL AND status IN ('invited', 'accepted')"),
            postgresql_where=text("rotation_position IS NOT NULL AND status IN ('invited', 'accepted')"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    rosca_run_id: Mapped[int] = mapped_column(
        ForeignKey("rosca_runs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(String(24), nullable=False, default="participant", server_default="participant")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="invited", server_default="invited", index=True)
    rotation_position: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    invited_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    invited_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )
    responded_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    removed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    accepted_terms_version: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    accepted_terms_hash: Mapped[Optional[str]] = mapped_column(String(96), nullable=True)
    accepted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    acceptance_source: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    idempotency_key: Mapped[Optional[str]] = mapped_column(String(96), nullable=True)
    invitation_token_hash: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    invitee_identifier_hash: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

    rosca_run = relationship("RoscaRun")
    user = relationship("User", foreign_keys=[user_id])
    invited_by = relationship("User", foreign_keys=[invited_by_user_id])

    def _get_meta(self) -> Dict[str, Any]:
        if not self.meta_json:
            return {}
        try:
            raw = json.loads(self.meta_json)
        except Exception:
            return {}
        return raw if isinstance(raw, dict) else {}

    def _set_meta(self, value: Optional[Dict[str, Any]]) -> None:
        self.meta_json = json.dumps(value, sort_keys=True) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))


class RoscaObligation(Base):
    __tablename__ = "rosca_obligations"

    __table_args__ = (
        UniqueConstraint(
            "rosca_run_id",
            "participant_id",
            "round_number",
            "obligation_type",
            name="uq_rosca_obligations_run_participant_round_type_v1",
        ),
        CheckConstraint("round_number >= 1", name="ck_rosca_obligations_round_v1"),
        CheckConstraint("amount >= 0", name="ck_rosca_obligations_amount_v1"),
        CheckConstraint("amount_recorded >= 0", name="ck_rosca_obligations_amount_recorded_v1"),
        CheckConstraint("amount_outstanding >= 0", name="ck_rosca_obligations_amount_outstanding_v1"),
        CheckConstraint(
            "obligation_type IN ('contribution', 'payout')",
            name="ck_rosca_obligations_type_v1",
        ),
        CheckConstraint(
            "state IN ('scheduled', 'reported', 'confirmed')",
            name="ck_rosca_obligations_state_v1",
        ),
        Index("ix_rosca_obligations_user_state_v1", "user_id", "state"),
        Index("ix_rosca_obligations_run_round_v1", "rosca_run_id", "round_number"),
        Index("ix_rosca_obligations_due_state_v1", "due_at", "state"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    rosca_run_id: Mapped[int] = mapped_column(
        ForeignKey("rosca_runs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    participant_id: Mapped[int] = mapped_column(
        ForeignKey("rosca_participants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    round_number: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    obligation_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="NGN", server_default="NGN")
    amount_recorded: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0, server_default="0")
    amount_outstanding: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0, server_default="0")
    due_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    state: Mapped[str] = mapped_column(String(32), nullable=False, default="scheduled", server_default="scheduled", index=True)
    external_reference: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    reported_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    reported_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    confirmed_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    correction_of_obligation_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("rosca_obligations.id", ondelete="SET NULL"),
        nullable=True,
    )
    evidence_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    meta_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=func.now(),
    )

    rosca_run = relationship("RoscaRun")
    participant = relationship("RoscaParticipant")
    user = relationship("User", foreign_keys=[user_id])
    reported_by = relationship("User", foreign_keys=[reported_by_user_id])
    confirmed_by = relationship("User", foreign_keys=[confirmed_by_user_id])

    def _get_evidence(self) -> Dict[str, Any]:
        if not self.evidence_json:
            return {}
        try:
            raw = json.loads(self.evidence_json)
        except Exception:
            return {}
        return raw if isinstance(raw, dict) else {}

    def _set_evidence(self, value: Optional[Dict[str, Any]]) -> None:
        self.evidence_json = json.dumps(value, sort_keys=True) if value is not None else None

    evidence = synonym("evidence_json", descriptor=property(_get_evidence, _set_evidence))

    def _get_meta(self) -> Dict[str, Any]:
        if not self.meta_json:
            return {}
        try:
            raw = json.loads(self.meta_json)
        except Exception:
            return {}
        return raw if isinstance(raw, dict) else {}

    def _set_meta(self, value: Optional[Dict[str, Any]]) -> None:
        self.meta_json = json.dumps(value, sort_keys=True) if value is not None else None

    meta = synonym("meta_json", descriptor=property(_get_meta, _set_meta))


class UserSettings(Base):
    __tablename__ = "user_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )

    tone_preset: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="professional-blue",
        server_default="professional-blue",
    )
    text_size: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="standard",
        server_default="standard",
    )
    contrast: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="standard",
        server_default="standard",
    )
    motion: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="normal",
        server_default="normal",
    )
    density: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="comfortable",
        server_default="comfortable",
    )

    preferred_language: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="English",
        server_default="English",
    )
    preferred_currency: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        default="NGN",
        server_default="NGN",
    )

    trust_share_level: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="standard",
        server_default="standard",
    )

    show_phone_public: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    show_whatsapp_public: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    show_telegram_public: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    show_shop_public: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )

    preferred_community_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("clans.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    preferred_landing_tab: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="guide",
        server_default="guide",
    )

    notifications_mode: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="summary",
        server_default="summary",
    )
    quiet_notifications: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    demand_opportunity_alerts_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    whatsapp_alerts_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    whatsapp_alerts_enabled_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    whatsapp_alerts_disabled_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    sound_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0",
    )
    unread_first: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    open_actions_directly: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
    )
    spotlight_interests_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    member_credit_service_permissions_json: Mapped[Optional[str]] = mapped_column(
        Text,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class CommerceTaxonomyRelease(Base):
    __tablename__ = "commerce_taxonomy_releases"

    __table_args__ = (
        CheckConstraint(
            "status IN ('draft', 'published', 'withdrawn')",
            name="ck_commerce_taxonomy_release_status_v1",
        ),
        CheckConstraint("version_number > 0", name="ck_commerce_taxonomy_release_version_v1"),
        Index("ix_commerce_taxonomy_release_status_v1", "status", "version_number"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False, unique=True, index=True)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="draft",
        server_default="draft",
        index=True,
    )
    languages_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]", server_default="[]")
    checksum: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    steward_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    backup_steward_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    safety_reviewer_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    published_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    withdrawn_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    withdrawn_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    withdrawal_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class CommerceTaxonomyConcept(Base):
    __tablename__ = "commerce_taxonomy_concepts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class CommerceTaxonomyConceptVersion(Base):
    __tablename__ = "commerce_taxonomy_concept_versions"

    __table_args__ = (
        UniqueConstraint(
            "release_id",
            "concept_id",
            name="uq_commerce_taxonomy_concept_release_v1",
        ),
        CheckConstraint(
            "concept_kind IN ('product', 'service', 'hybrid')",
            name="ck_commerce_taxonomy_concept_kind_v1",
        ),
        CheckConstraint(
            "sensitivity IN ('standard', 'regulated', 'safety_critical')",
            name="ck_commerce_taxonomy_sensitivity_v1",
        ),
        CheckConstraint(
            "lifecycle_status IN ('active', 'retired')",
            name="ck_commerce_taxonomy_concept_lifecycle_v1",
        ),
        CheckConstraint(
            "parent_concept_id IS NULL OR parent_concept_id <> concept_id",
            name="ck_commerce_taxonomy_parent_self_v1",
        ),
        Index("ix_commerce_taxonomy_concept_release_parent_v1", "release_id", "parent_concept_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    release_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_releases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    concept_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    parent_concept_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    canonical_label: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    concept_kind: Mapped[str] = mapped_column(String(20), nullable=False)
    sensitivity: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="standard",
        server_default="standard",
    )
    credential_notice: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    lifecycle_status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="active",
        server_default="active",
    )
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class CommerceTaxonomyTerm(Base):
    __tablename__ = "commerce_taxonomy_terms"

    __table_args__ = (
        UniqueConstraint(
            "release_id",
            "locale",
            "normalized_term",
            name="uq_commerce_taxonomy_term_resolution_v1",
        ),
        CheckConstraint(
            "term_kind IN ('canonical', 'alias')",
            name="ck_commerce_taxonomy_term_kind_v1",
        ),
        CheckConstraint(
            "review_status IN ('draft', 'approved', 'rejected')",
            name="ck_commerce_taxonomy_term_review_v1",
        ),
        Index("ix_commerce_taxonomy_term_lookup_v1", "release_id", "locale", "normalized_term"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    release_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_releases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    concept_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    locale: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    term: Mapped[str] = mapped_column(String(200), nullable=False)
    normalized_term: Mapped[str] = mapped_column(String(200), nullable=False)
    term_kind: Mapped[str] = mapped_column(String(20), nullable=False)
    review_status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="draft",
        server_default="draft",
    )
    reviewed_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class CommerceTaxonomyRelationship(Base):
    __tablename__ = "commerce_taxonomy_relationships"

    __table_args__ = (
        UniqueConstraint(
            "release_id",
            "source_concept_id",
            "target_concept_id",
            "relationship_kind",
            name="uq_commerce_taxonomy_relationship_v1",
        ),
        CheckConstraint(
            "relationship_kind IN ('substitute', 'complement')",
            name="ck_commerce_taxonomy_relationship_kind_v1",
        ),
        CheckConstraint(
            "source_concept_id <> target_concept_id",
            name="ck_commerce_taxonomy_relationship_self_v1",
        ),
        Index(
            "ix_commerce_taxonomy_relationship_source_kind_v1",
            "release_id",
            "source_concept_id",
            "relationship_kind",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    release_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_releases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    source_concept_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    target_concept_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    relationship_kind: Mapped[str] = mapped_column(String(20), nullable=False)
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class CommerceTaxonomyRedirect(Base):
    __tablename__ = "commerce_taxonomy_redirects"

    __table_args__ = (
        UniqueConstraint(
            "release_id",
            "source_concept_id",
            name="uq_commerce_taxonomy_redirect_source_v1",
        ),
        CheckConstraint(
            "redirect_kind IN ('renamed', 'merged', 'retired', 'reparented')",
            name="ck_commerce_taxonomy_redirect_kind_v1",
        ),
        CheckConstraint(
            "source_concept_id <> target_concept_id",
            name="ck_commerce_taxonomy_redirect_self_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    release_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_releases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    source_concept_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    target_concept_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    redirect_kind: Mapped[str] = mapped_column(String(20), nullable=False)
    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class CommerceTaxonomyProposal(Base):
    __tablename__ = "commerce_taxonomy_proposals"

    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected', 'duplicate', 'withdrawn')",
            name="ck_commerce_taxonomy_proposal_status_v1",
        ),
        Index(
            "ix_commerce_taxonomy_proposal_duplicate_v1",
            "proposer_user_id",
            "locale",
            "normalized_term",
            "status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    proposer_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    proposed_concept_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    locale: Mapped[str] = mapped_column(String(16), nullable=False)
    term: Mapped[str] = mapped_column(String(200), nullable=False)
    normalized_term: Mapped[str] = mapped_column(String(200), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="pending",
        server_default="pending",
        index=True,
    )
    moderation_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    duplicate_of_proposal_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("commerce_taxonomy_proposals.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewed_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    retention_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )


class MarketplaceShopCapability(Base):
    __tablename__ = "marketplace_shop_capabilities"

    __table_args__ = (
        UniqueConstraint(
            "shop_id",
            "role_code",
            "normalized_description",
            name="uq_marketplace_shop_capability_description_v1",
        ),
        UniqueConstraint(
            "shop_id",
            "role_code",
            "concept_id",
            name="uq_marketplace_shop_capability_concept_v1",
        ),
        CheckConstraint(
            "role_code IN ('manufactures', 'sells', 'repairs', 'installs', 'delivers', 'rents', 'teaches_trains', 'professional_service', 'other')",
            name="ck_marketplace_shop_capability_role_v1",
        ),
        CheckConstraint(
            "mapping_status IN ('unmapped', 'owner_selected', 'admin_approved', 'rejected')",
            name="ck_marketplace_shop_capability_mapping_v1",
        ),
        CheckConstraint(
            "claim_basis = 'owner_declared'",
            name="ck_marketplace_shop_capability_claim_basis_v1",
        ),
        CheckConstraint(
            "((mapping_status = 'unmapped' AND concept_id IS NULL AND taxonomy_release_id IS NULL) OR "
            "(mapping_status <> 'unmapped' AND concept_id IS NOT NULL AND taxonomy_release_id IS NOT NULL))",
            name="ck_marketplace_shop_capability_mapping_refs_v1",
        ),
        CheckConstraint(
            "length(trim(owner_description)) > 0",
            name="ck_marketplace_shop_capability_description_v1",
        ),
        Index("ix_marketplace_shop_capability_active_v1", "shop_id", "is_active", "role_code"),
        Index("ix_marketplace_shop_capability_concept_active_v1", "concept_id", "is_active"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shops.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    concept_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    taxonomy_release_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("commerce_taxonomy_releases.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    owner_description: Mapped[str] = mapped_column(String(240), nullable=False)
    normalized_description: Mapped[str] = mapped_column(String(240), nullable=False, index=True)
    role_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    mapping_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="unmapped",
        server_default="unmapped",
        index=True,
    )
    claim_basis: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="owner_declared",
        server_default="owner_declared",
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        server_default="1",
        index=True,
    )
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class MarketplaceShopCapabilityAvailability(Base):
    __tablename__ = "marketplace_shop_capability_availability"

    __table_args__ = (
        CheckConstraint(
            "availability_status IN ('available', 'on_request', 'unavailable', 'unspecified')",
            name="ck_marketplace_shop_capability_availability_v1",
        ),
        CheckConstraint(
            "available_until IS NULL OR available_from IS NULL OR available_until >= available_from",
            name="ck_marketplace_shop_capability_availability_dates_v1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    capability_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shop_capabilities.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    availability_status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="unspecified",
        server_default="unspecified",
        index=True,
    )
    available_from: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    available_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    note: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class MarketplaceShopCapabilityCoverage(Base):
    __tablename__ = "marketplace_shop_capability_coverage"

    __table_args__ = (
        UniqueConstraint(
            "capability_id",
            "scope_type",
            "country_code",
            "region_name",
            "locality_name",
            name="uq_marketplace_shop_capability_coverage_v1",
        ),
        CheckConstraint(
            "scope_type IN ('locality', 'region', 'country', 'remote')",
            name="ck_marketplace_shop_capability_coverage_scope_v1",
        ),
        CheckConstraint(
            "((scope_type = 'remote' AND country_code IS NULL AND region_name IS NULL AND locality_name IS NULL) OR "
            "(scope_type = 'country' AND country_code IS NOT NULL AND region_name IS NULL AND locality_name IS NULL) OR "
            "(scope_type = 'region' AND country_code IS NOT NULL AND region_name IS NOT NULL AND locality_name IS NULL) OR "
            "(scope_type = 'locality' AND country_code IS NOT NULL AND region_name IS NOT NULL AND locality_name IS NOT NULL))",
            name="ck_marketplace_shop_capability_coverage_fields_v1",
        ),
        Index("ix_marketplace_shop_capability_coverage_lookup_v1", "scope_type", "country_code", "region_name", "locality_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    capability_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_shop_capabilities.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    scope_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    country_code: Mapped[Optional[str]] = mapped_column(String(2), nullable=True, index=True)
    region_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    locality_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class MarketplaceMemberCapability(Base):
    __tablename__ = "marketplace_member_capabilities"

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "clan_id",
            "role_code",
            "normalized_description",
            name="uq_marketplace_member_capability_identity_v1",
        ),
        CheckConstraint(
            "role_code IN ('manufactures', 'sells', 'repairs', 'installs', 'delivers', 'rents', 'teaches_trains', 'professional_service', 'other')",
            name="ck_marketplace_member_capability_role_v1",
        ),
        CheckConstraint(
            "mapping_status IN ('unmapped', 'owner_selected', 'admin_approved', 'rejected')",
            name="ck_marketplace_member_capability_mapping_v1",
        ),
        CheckConstraint(
            "claim_basis = 'member_declared'",
            name="ck_marketplace_member_capability_claim_basis_v1",
        ),
        CheckConstraint(
            "lifecycle_status IN ('pending', 'active', 'paused')",
            name="ck_marketplace_member_capability_lifecycle_v1",
        ),
        CheckConstraint(
            "availability_status IN ('available', 'on_request', 'unavailable', 'unspecified')",
            name="ck_marketplace_member_capability_availability_v1",
        ),
        CheckConstraint(
            "coverage_scope_type IN ('locality', 'region', 'country', 'remote')",
            name="ck_marketplace_member_capability_coverage_scope_v1",
        ),
        CheckConstraint(
            "((coverage_scope_type = 'remote' AND country_code IS NULL AND region_name IS NULL AND locality_name IS NULL) OR "
            "(coverage_scope_type = 'country' AND country_code IS NOT NULL AND region_name IS NULL AND locality_name IS NULL) OR "
            "(coverage_scope_type = 'region' AND country_code IS NOT NULL AND region_name IS NOT NULL AND locality_name IS NULL) OR "
            "(coverage_scope_type = 'locality' AND country_code IS NOT NULL AND region_name IS NOT NULL AND locality_name IS NOT NULL))",
            name="ck_marketplace_member_capability_coverage_fields_v1",
        ),
        CheckConstraint(
            "available_until IS NULL OR available_from IS NULL OR available_until >= available_from",
            name="ck_marketplace_member_capability_availability_dates_v1",
        ),
        Index(
            "ix_marketplace_member_capability_lookup_v1",
            "clan_id",
            "lifecycle_status",
            "is_active",
            "role_code",
        ),
        Index(
            "ix_marketplace_member_capability_concept_v1",
            "concept_id",
            "is_active",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    concept_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    taxonomy_release_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("commerce_taxonomy_releases.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    owner_description: Mapped[str] = mapped_column(String(240), nullable=False)
    normalized_description: Mapped[str] = mapped_column(String(240), nullable=False, index=True)
    role_code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    mapping_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="unmapped", server_default="unmapped", index=True
    )
    claim_basis: Mapped[str] = mapped_column(
        String(24), nullable=False, default="member_declared", server_default="member_declared"
    )
    lifecycle_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="active", server_default="active", index=True
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="1", index=True
    )
    availability_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="unspecified", server_default="unspecified", index=True
    )
    available_from: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    available_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    coverage_scope_type: Mapped[str] = mapped_column(
        String(20), nullable=False, default="remote", server_default="remote", index=True
    )
    country_code: Mapped[Optional[str]] = mapped_column(String(2), nullable=True, index=True)
    region_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    locality_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class MarketplaceMemberRecurringNeed(Base):
    __tablename__ = "marketplace_member_recurring_needs"

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "clan_id",
            "normalized_title",
            name="uq_marketplace_member_recurring_need_identity_v1",
        ),
        CheckConstraint(
            "status IN ('active', 'paused')",
            name="ck_marketplace_member_recurring_need_status_v1",
        ),
        Index(
            "ix_marketplace_member_recurring_need_lookup_v1",
            "clan_id",
            "status",
            "seeking_suppliers",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    clan_id: Mapped[int] = mapped_column(
        ForeignKey("clans.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    normalized_title: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(80), nullable=True, index=True)
    area: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    cadence: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    seeking_suppliers: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0", index=True
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="active", server_default="active", index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class MarketplaceProductCapability(Base):
    __tablename__ = "marketplace_product_capabilities"

    __table_args__ = (
        UniqueConstraint(
            "product_id",
            "concept_id",
            name="uq_marketplace_product_capability_concept_v1",
        ),
        CheckConstraint(
            "mapping_status IN ('owner_selected', 'admin_approved', 'rejected')",
            name="ck_marketplace_product_capability_mapping_v1",
        ),
        Index("ix_marketplace_product_capability_concept_v1", "concept_id", "mapping_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("marketplace_products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    concept_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    taxonomy_release_id: Mapped[int] = mapped_column(
        ForeignKey("commerce_taxonomy_releases.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    mapping_status: Mapped[str] = mapped_column(String(24), nullable=False)
    mapped_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
