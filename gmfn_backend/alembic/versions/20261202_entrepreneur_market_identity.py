"""add private Entrepreneur Market identity foundation"""

from alembic import op
import sqlalchemy as sa


revision = "20261202_entrepreneur_market_identity"
down_revision = "20261201_trade_demand_response"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "entrepreneur_market_entries",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("entry_type", sa.String(length=24), nullable=False),
        sa.Column("display_name", sa.String(length=160), nullable=False),
        sa.Column("normalized_display_name", sa.String(length=160), nullable=False),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("operating_community_domain_id", sa.Integer(), nullable=True),
        sa.Column("created_by_user_id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=24), server_default="active", nullable=False),
        sa.Column("suspended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("entry_type IN ('venture', 'institution')", name="ck_entrepreneur_market_entry_type_v1"),
        sa.CheckConstraint("status IN ('active', 'suspended', 'archived')", name="ck_entrepreneur_market_entry_status_v1"),
        sa.ForeignKeyConstraint(["operating_community_domain_id"], ["community_domains.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("public_id"),
    )
    for name, columns, unique in (
        ("ix_entrepreneur_market_entries_public_id", ["public_id"], True),
        ("ix_entrepreneur_market_entries_entry_type", ["entry_type"], False),
        ("ix_entrepreneur_market_entries_normalized_display_name", ["normalized_display_name"], False),
        ("ix_entrepreneur_market_entries_operating_community_domain_id", ["operating_community_domain_id"], False),
        ("ix_entrepreneur_market_entries_created_by_user_id", ["created_by_user_id"], False),
        ("ix_entrepreneur_market_entries_status", ["status"], False),
        ("ix_entrepreneur_market_entry_type_status_v1", ["entry_type", "status"], False),
        ("ix_entrepreneur_market_entry_domain_status_v1", ["operating_community_domain_id", "status"], False),
    ):
        op.create_index(name, "entrepreneur_market_entries", columns, unique=unique)

    op.create_table(
        "entrepreneur_market_publications",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("entry_id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=24), server_default="draft", nullable=False),
        sa.Column("category_code", sa.String(length=80), nullable=True),
        sa.Column("public_summary", sa.Text(), nullable=True),
        sa.Column("geography_precision", sa.String(length=24), server_default="none", nullable=False),
        sa.Column("country_code", sa.String(length=2), nullable=True),
        sa.Column("region_name", sa.String(length=120), nullable=True),
        sa.Column("locality_name", sa.String(length=120), nullable=True),
        sa.Column("authority_source_type", sa.String(length=40), nullable=True),
        sa.Column("authority_source_reference", sa.String(length=160), nullable=True),
        sa.Column("authority_source_label", sa.String(length=160), nullable=True),
        sa.Column("source_observed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("state_changed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("created_by_user_id", sa.Integer(), nullable=False),
        sa.Column("updated_by_user_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "status IN ('draft', 'published', 'suspended', 'withdrawn', 'expired')",
            name="ck_entrepreneur_market_publication_status_v1",
        ),
        sa.CheckConstraint(
            "geography_precision IN ('none', 'country', 'region', 'locality')",
            name="ck_entrepreneur_market_publication_geo_v1",
        ),
        sa.CheckConstraint(
            "authority_source_type IS NULL OR authority_source_type IN ("
            "'platform_admin', 'community_domain_operator', 'institution_claim', 'independent_source')",
            name="ck_entrepreneur_market_publication_authority_v1",
        ),
        sa.CheckConstraint(
            "status != 'published' OR (published_at IS NOT NULL AND authority_source_type IS NOT NULL "
            "AND authority_source_reference IS NOT NULL AND authority_source_label IS NOT NULL "
            "AND source_observed_at IS NOT NULL)",
            name="ck_entrepreneur_market_publication_publish_evidence_v1",
        ),
        sa.CheckConstraint(
            "expires_at IS NULL OR published_at IS NULL OR expires_at > published_at",
            name="ck_entrepreneur_market_publication_expiry_v1",
        ),
        sa.ForeignKeyConstraint(["entry_id"], ["entrepreneur_market_entries.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["updated_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("public_id"),
    )
    for name, columns, unique in (
        ("ix_entrepreneur_market_publications_public_id", ["public_id"], True),
        ("ix_entrepreneur_market_publications_entry_id", ["entry_id"], False),
        ("ix_entrepreneur_market_publications_status", ["status"], False),
        ("ix_entrepreneur_market_publications_category_code", ["category_code"], False),
        ("ix_entrepreneur_market_publications_expires_at", ["expires_at"], False),
        ("ix_entrepreneur_market_publications_created_by_user_id", ["created_by_user_id"], False),
        ("ix_entrepreneur_market_publications_updated_by_user_id", ["updated_by_user_id"], False),
        ("ix_entrepreneur_market_publication_state_expiry_v1", ["status", "expires_at"], False),
        ("ix_entrepreneur_market_publication_entry_created_v1", ["entry_id", "created_at"], False),
    ):
        op.create_index(name, "entrepreneur_market_publications", columns, unique=unique)
    op.create_index(
        "uq_entrepreneur_market_one_published_v1",
        "entrepreneur_market_publications",
        ["entry_id"],
        unique=True,
        sqlite_where=sa.text("status = 'published'"),
        postgresql_where=sa.text("status = 'published'"),
    )

    op.create_table(
        "entrepreneur_market_links",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("entry_id", sa.Integer(), nullable=False),
        sa.Column("link_type", sa.String(length=32), nullable=False),
        sa.Column("shop_id", sa.Integer(), nullable=True),
        sa.Column("product_id", sa.Integer(), nullable=True),
        sa.Column("clan_id", sa.Integer(), nullable=True),
        sa.Column("community_domain_id", sa.Integer(), nullable=True),
        sa.Column("public_evidence_reference", sa.String(length=200), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default="1", nullable=False),
        sa.Column("created_by_user_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "link_type IN ('shop', 'product_or_service', 'community', 'community_domain', 'public_evidence')",
            name="ck_entrepreneur_market_link_type_v1",
        ),
        sa.CheckConstraint(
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
        sa.ForeignKeyConstraint(["entry_id"], ["entrepreneur_market_entries.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["shop_id"], ["marketplace_shops.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["product_id"], ["marketplace_products.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["clan_id"], ["clans.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["community_domain_id"], ["community_domains.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("entry_id", "public_evidence_reference", name="uq_entrepreneur_market_link_evidence_v1"),
        sa.UniqueConstraint("public_id"),
    )
    for name, column, unique in (
        ("ix_entrepreneur_market_links_public_id", "public_id", True),
        ("ix_entrepreneur_market_links_entry_id", "entry_id", False),
        ("ix_entrepreneur_market_links_link_type", "link_type", False),
        ("ix_entrepreneur_market_links_shop_id", "shop_id", False),
        ("ix_entrepreneur_market_links_product_id", "product_id", False),
        ("ix_entrepreneur_market_links_clan_id", "clan_id", False),
        ("ix_entrepreneur_market_links_community_domain_id", "community_domain_id", False),
        ("ix_entrepreneur_market_links_is_active", "is_active", False),
        ("ix_entrepreneur_market_links_created_by_user_id", "created_by_user_id", False),
    ):
        op.create_index(name, "entrepreneur_market_links", [column], unique=unique)
    for name, column in (
        ("uq_entrepreneur_market_link_shop_v1", "shop_id"),
        ("uq_entrepreneur_market_link_product_v1", "product_id"),
        ("uq_entrepreneur_market_link_clan_v1", "clan_id"),
        ("uq_entrepreneur_market_link_domain_v1", "community_domain_id"),
    ):
        op.create_index(
            name,
            "entrepreneur_market_links",
            ["entry_id", column],
            unique=True,
            sqlite_where=sa.text(f"{column} IS NOT NULL"),
            postgresql_where=sa.text(f"{column} IS NOT NULL"),
        )

    op.create_table(
        "institution_profiles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("entry_id", sa.Integer(), nullable=False),
        sa.Column("legal_name", sa.String(length=200), nullable=False),
        sa.Column("public_display_name", sa.String(length=160), nullable=False),
        sa.Column("institution_type", sa.String(length=80), nullable=False),
        sa.Column("country_code", sa.String(length=2), nullable=True),
        sa.Column("registration_reference_hash", sa.String(length=64), nullable=True),
        sa.Column("registration_reference_last4", sa.String(length=4), nullable=True),
        sa.Column("status", sa.String(length=24), server_default="draft", nullable=False),
        sa.Column("created_by_user_id", sa.Integer(), nullable=False),
        sa.Column("updated_by_user_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('draft', 'suspended', 'archived')", name="ck_institution_profile_status_v1"),
        sa.ForeignKeyConstraint(["entry_id"], ["entrepreneur_market_entries.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["updated_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("entry_id"),
        sa.UniqueConstraint("public_id"),
    )
    for name, column, unique in (
        ("ix_institution_profiles_public_id", "public_id", True),
        ("ix_institution_profiles_entry_id", "entry_id", True),
        ("ix_institution_profiles_institution_type", "institution_type", False),
        ("ix_institution_profiles_registration_reference_hash", "registration_reference_hash", False),
        ("ix_institution_profiles_status", "status", False),
        ("ix_institution_profiles_created_by_user_id", "created_by_user_id", False),
        ("ix_institution_profiles_updated_by_user_id", "updated_by_user_id", False),
    ):
        op.create_index(name, "institution_profiles", [column], unique=unique)


def downgrade() -> None:
    op.drop_table("institution_profiles")
    op.drop_table("entrepreneur_market_links")
    op.drop_table("entrepreneur_market_publications")
    op.drop_table("entrepreneur_market_entries")
