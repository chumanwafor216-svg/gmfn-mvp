"""add member commerce capability and recurring need records"""

from alembic import op
import sqlalchemy as sa

from app.alembic_guest_owner import prepare_member_commerce_parent_references


revision = "20261223_member_commerce_profile"
down_revision = "20261223_unified_private_conversations"
branch_labels = None
depends_on = None


def _has_table(bind, table_name: str) -> bool:
    return table_name in sa.inspect(bind).get_table_names()


def _has_column(bind, table_name: str, column_name: str) -> bool:
    return column_name in {item["name"] for item in sa.inspect(bind).get_columns(table_name)}


def _grant_runtime_access(bind) -> None:
    if bind.dialect.name != "postgresql":
        return
    for table_name in ("marketplace_member_capabilities", "marketplace_member_recurring_needs"):
        op.execute(
            f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.{table_name} TO gsn_runtime"
        )
    for sequence_name in (
        "marketplace_member_capabilities_id_seq",
        "marketplace_member_recurring_needs_id_seq",
    ):
        op.execute(
            f"GRANT USAGE, SELECT ON SEQUENCE public.{sequence_name} TO gsn_runtime"
        )


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        prepare_member_commerce_parent_references(
            bind,
            migration_role=str(
                bind.execute(sa.text("SELECT session_user")).scalar_one()
            ).strip(),
        )
    if not _has_column(bind, "user_settings", "demand_opportunity_alerts_enabled"):
        op.add_column(
            "user_settings",
            sa.Column(
                "demand_opportunity_alerts_enabled",
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
            ),
        )

    if not _has_table(bind, "marketplace_member_capabilities"):
        op.create_table(
            "marketplace_member_capabilities",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("public_id", sa.String(length=64), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("clan_id", sa.Integer(), nullable=False),
            sa.Column("concept_id", sa.Integer(), nullable=True),
            sa.Column("taxonomy_release_id", sa.Integer(), nullable=True),
            sa.Column("owner_description", sa.String(length=240), nullable=False),
            sa.Column("normalized_description", sa.String(length=240), nullable=False),
            sa.Column("role_code", sa.String(length=32), nullable=False),
            sa.Column("mapping_status", sa.String(length=24), nullable=False, server_default="unmapped"),
            sa.Column("claim_basis", sa.String(length=24), nullable=False, server_default="member_declared"),
            sa.Column("lifecycle_status", sa.String(length=20), nullable=False, server_default="active"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("availability_status", sa.String(length=20), nullable=False, server_default="unspecified"),
            sa.Column("available_from", sa.DateTime(timezone=True), nullable=True),
            sa.Column("available_until", sa.DateTime(timezone=True), nullable=True),
            sa.Column("coverage_scope_type", sa.String(length=20), nullable=False, server_default="remote"),
            sa.Column("country_code", sa.String(length=2), nullable=True),
            sa.Column("region_name", sa.String(length=120), nullable=True),
            sa.Column("locality_name", sa.String(length=120), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["clan_id"], ["clans.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["concept_id"], ["commerce_taxonomy_concepts.id"], ondelete="RESTRICT"),
            sa.ForeignKeyConstraint(["taxonomy_release_id"], ["commerce_taxonomy_releases.id"], ondelete="RESTRICT"),
            sa.UniqueConstraint(
                "public_id",
                name="uq_marketplace_member_capability_public_id_v1",
            ),
            sa.UniqueConstraint(
                "user_id",
                "clan_id",
                "role_code",
                "normalized_description",
                name="uq_marketplace_member_capability_identity_v1",
            ),
            sa.CheckConstraint(
                "role_code IN ('manufactures', 'sells', 'repairs', 'installs', 'delivers', 'rents', 'teaches_trains', 'professional_service', 'other')",
                name="ck_marketplace_member_capability_role_v1",
            ),
            sa.CheckConstraint(
                "mapping_status IN ('unmapped', 'owner_selected', 'admin_approved', 'rejected')",
                name="ck_marketplace_member_capability_mapping_v1",
            ),
            sa.CheckConstraint(
                "claim_basis = 'member_declared'",
                name="ck_marketplace_member_capability_claim_basis_v1",
            ),
            sa.CheckConstraint(
                "lifecycle_status IN ('pending', 'active', 'paused')",
                name="ck_marketplace_member_capability_lifecycle_v1",
            ),
            sa.CheckConstraint(
                "availability_status IN ('available', 'on_request', 'unavailable', 'unspecified')",
                name="ck_marketplace_member_capability_availability_v1",
            ),
            sa.CheckConstraint(
                "coverage_scope_type IN ('locality', 'region', 'country', 'remote')",
                name="ck_marketplace_member_capability_coverage_scope_v1",
            ),
            sa.CheckConstraint(
                "available_until IS NULL OR available_from IS NULL OR available_until >= available_from",
                name="ck_marketplace_member_capability_availability_dates_v1",
            ),
        )
        op.create_index(
            "ix_marketplace_member_capability_lookup_v1",
            "marketplace_member_capabilities",
            ["clan_id", "lifecycle_status", "is_active", "role_code"],
        )
        op.create_index(
            "ix_marketplace_member_capability_concept_v1",
            "marketplace_member_capabilities",
            ["concept_id", "is_active"],
        )
        op.create_index(
            "ix_marketplace_member_capability_user_v1",
            "marketplace_member_capabilities",
            ["user_id"],
        )

    if not _has_table(bind, "marketplace_member_recurring_needs"):
        op.create_table(
            "marketplace_member_recurring_needs",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("public_id", sa.String(length=64), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("clan_id", sa.Integer(), nullable=False),
            sa.Column("title", sa.String(length=180), nullable=False),
            sa.Column("normalized_title", sa.String(length=180), nullable=False),
            sa.Column("description", sa.String(length=500), nullable=True),
            sa.Column("category", sa.String(length=80), nullable=True),
            sa.Column("area", sa.String(length=120), nullable=True),
            sa.Column("cadence", sa.String(length=40), nullable=True),
            sa.Column("seeking_suppliers", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="active"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["clan_id"], ["clans.id"], ondelete="CASCADE"),
            sa.UniqueConstraint("public_id", name="uq_marketplace_member_recurring_need_public_id_v1"),
            sa.UniqueConstraint(
                "user_id",
                "clan_id",
                "normalized_title",
                name="uq_marketplace_member_recurring_need_identity_v1",
            ),
            sa.CheckConstraint(
                "status IN ('active', 'paused')",
                name="ck_marketplace_member_recurring_need_status_v1",
            ),
        )
        op.create_index(
            "ix_marketplace_member_recurring_need_lookup_v1",
            "marketplace_member_recurring_needs",
            ["clan_id", "status", "seeking_suppliers"],
        )
        op.create_index(
            "ix_marketplace_member_recurring_need_user_v1",
            "marketplace_member_recurring_needs",
            ["user_id"],
        )

    _grant_runtime_access(bind)


def downgrade() -> None:
    bind = op.get_bind()
    if _has_table(bind, "marketplace_member_recurring_needs"):
        op.drop_index(
            "ix_marketplace_member_recurring_need_user_v1",
            table_name="marketplace_member_recurring_needs",
        )
        op.drop_index(
            "ix_marketplace_member_recurring_need_lookup_v1",
            table_name="marketplace_member_recurring_needs",
        )
        op.drop_table("marketplace_member_recurring_needs")
    if _has_table(bind, "marketplace_member_capabilities"):
        op.drop_index(
            "ix_marketplace_member_capability_user_v1",
            table_name="marketplace_member_capabilities",
        )
        op.drop_index(
            "ix_marketplace_member_capability_concept_v1",
            table_name="marketplace_member_capabilities",
        )
        op.drop_index(
            "ix_marketplace_member_capability_lookup_v1",
            table_name="marketplace_member_capabilities",
        )
        op.drop_table("marketplace_member_capabilities")
    if _has_column(bind, "user_settings", "demand_opportunity_alerts_enabled"):
        op.drop_column("user_settings", "demand_opportunity_alerts_enabled")
