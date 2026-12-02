"""Add institution claim and scoped officer authority.

Revision ID: 20261202_institution_authority
Revises: 20261202_entrepreneur_market_identity
Create Date: 2026-12-02
"""

from alembic import op
import sqlalchemy as sa


revision = "20261202_institution_authority"
down_revision = "20261202_entrepreneur_market_identity"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "institution_claims",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("institution_profile_id", sa.Integer(), nullable=False),
        sa.Column("claimant_user_id", sa.Integer(), nullable=False),
        sa.Column("claimant_title", sa.String(length=120), nullable=False),
        sa.Column("authority_basis", sa.String(length=40), nullable=False),
        sa.Column("evidence_type", sa.String(length=40), nullable=False),
        sa.Column("evidence_summary", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=24), server_default="submitted", nullable=False),
        sa.Column("review_reference", sa.String(length=160), nullable=True),
        sa.Column("decision_reason_code", sa.String(length=80), nullable=True),
        sa.Column("reviewed_by_user_id", sa.Integer(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("state_changed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "authority_basis IN ('owner', 'director', 'registrar', 'authorised_representative', 'other')",
            name="ck_institution_claim_authority_basis_v1",
        ),
        sa.CheckConstraint(
            "evidence_type IN ('employment_letter', 'board_resolution', 'government_registry', 'official_email', 'other')",
            name="ck_institution_claim_evidence_type_v1",
        ),
        sa.CheckConstraint(
            "status IN ('submitted', 'approved', 'rejected', 'withdrawn', 'suspended')",
            name="ck_institution_claim_status_v1",
        ),
        sa.CheckConstraint(
            "status NOT IN ('approved', 'rejected', 'suspended') OR "
            "(reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)",
            name="ck_institution_claim_review_v1",
        ),
        sa.CheckConstraint(
            "status != 'approved' OR review_reference IS NOT NULL",
            name="ck_institution_claim_approval_reference_v1",
        ),
        sa.ForeignKeyConstraint(["institution_profile_id"], ["institution_profiles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["claimant_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["reviewed_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("public_id"),
    )
    for name, columns, unique in (
        ("ix_institution_claims_public_id", ["public_id"], True),
        ("ix_institution_claims_institution_profile_id", ["institution_profile_id"], False),
        ("ix_institution_claims_claimant_user_id", ["claimant_user_id"], False),
        ("ix_institution_claims_authority_basis", ["authority_basis"], False),
        ("ix_institution_claims_evidence_type", ["evidence_type"], False),
        ("ix_institution_claims_status", ["status"], False),
        ("ix_institution_claims_reviewed_by_user_id", ["reviewed_by_user_id"], False),
        ("ix_institution_claim_review_queue_v1", ["status", "submitted_at"], False),
    ):
        op.create_index(name, "institution_claims", columns, unique=unique)
    op.create_index(
        "uq_institution_claim_one_approved_v1",
        "institution_claims",
        ["institution_profile_id"],
        unique=True,
        sqlite_where=sa.text("status = 'approved'"),
        postgresql_where=sa.text("status = 'approved'"),
    )
    op.create_index(
        "uq_institution_claim_one_open_per_claimant_v1",
        "institution_claims",
        ["institution_profile_id", "claimant_user_id"],
        unique=True,
        sqlite_where=sa.text("status IN ('submitted', 'approved')"),
        postgresql_where=sa.text("status IN ('submitted', 'approved')"),
    )

    op.create_table(
        "institution_officer_authorities",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("institution_profile_id", sa.Integer(), nullable=False),
        sa.Column("institution_claim_id", sa.Integer(), nullable=False),
        sa.Column("officer_user_id", sa.Integer(), nullable=False),
        sa.Column("scope", sa.String(length=48), nullable=False),
        sa.Column("status", sa.String(length=24), server_default="invited", nullable=False),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("invited_by_user_id", sa.Integer(), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("state_changed_by_user_id", sa.Integer(), nullable=False),
        sa.Column("state_changed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("reason_code", sa.String(length=80), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("scope IN ('certificate_verification')", name="ck_institution_officer_authority_scope_v1"),
        sa.CheckConstraint(
            "status IN ('invited', 'active', 'declined', 'suspended', 'revoked', 'expired')",
            name="ck_institution_officer_authority_status_v1",
        ),
        sa.CheckConstraint(
            "status != 'active' OR accepted_at IS NOT NULL",
            name="ck_institution_officer_authority_acceptance_v1",
        ),
        sa.CheckConstraint("ends_at IS NULL OR ends_at > starts_at", name="ck_institution_officer_authority_dates_v1"),
        sa.CheckConstraint("version > 0", name="ck_institution_officer_authority_version_v1"),
        sa.ForeignKeyConstraint(["institution_profile_id"], ["institution_profiles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["institution_claim_id"], ["institution_claims.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["officer_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["invited_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["state_changed_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("public_id"),
    )
    for name, columns, unique in (
        ("ix_institution_officer_authorities_public_id", ["public_id"], True),
        ("ix_institution_officer_authorities_institution_profile_id", ["institution_profile_id"], False),
        ("ix_institution_officer_authorities_institution_claim_id", ["institution_claim_id"], False),
        ("ix_institution_officer_authorities_officer_user_id", ["officer_user_id"], False),
        ("ix_institution_officer_authorities_scope", ["scope"], False),
        ("ix_institution_officer_authorities_status", ["status"], False),
        ("ix_institution_officer_authorities_ends_at", ["ends_at"], False),
        ("ix_institution_officer_authorities_invited_by_user_id", ["invited_by_user_id"], False),
        ("ix_institution_officer_authorities_state_changed_by_user_id", ["state_changed_by_user_id"], False),
        (
            "ix_institution_officer_authority_effective_v1",
            ["institution_profile_id", "scope", "status", "starts_at", "ends_at"],
            False,
        ),
    ):
        op.create_index(name, "institution_officer_authorities", columns, unique=unique)
    op.create_index(
        "uq_institution_officer_authority_open_scope_v1",
        "institution_officer_authorities",
        ["institution_profile_id", "officer_user_id", "scope"],
        unique=True,
        sqlite_where=sa.text("status IN ('invited', 'active')"),
        postgresql_where=sa.text("status IN ('invited', 'active')"),
    )

    op.create_table(
        "institution_authority_events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("institution_profile_id", sa.Integer(), nullable=False),
        sa.Column("institution_claim_id", sa.Integer(), nullable=False),
        sa.Column("institution_officer_authority_id", sa.Integer(), nullable=True),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("actor_user_id", sa.Integer(), nullable=False),
        sa.Column("subject_user_id", sa.Integer(), nullable=True),
        sa.Column("authority_version", sa.Integer(), nullable=True),
        sa.Column("reason_code", sa.String(length=80), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "event_type IN ("
            "'claim_submitted', 'claim_approved', 'claim_rejected', 'claim_withdrawn', "
            "'claim_suspended', 'authority_invited', 'authority_accepted', "
            "'authority_declined', 'authority_suspended', 'authority_revoked')",
            name="ck_institution_authority_event_type_v1",
        ),
        sa.ForeignKeyConstraint(["institution_profile_id"], ["institution_profiles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["institution_claim_id"], ["institution_claims.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(
            ["institution_officer_authority_id"], ["institution_officer_authorities.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["subject_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("public_id"),
    )
    for name, columns, unique in (
        ("ix_institution_authority_events_public_id", ["public_id"], True),
        ("ix_institution_authority_events_institution_profile_id", ["institution_profile_id"], False),
        ("ix_institution_authority_events_institution_claim_id", ["institution_claim_id"], False),
        ("ix_institution_authority_events_event_type", ["event_type"], False),
        ("ix_institution_authority_events_actor_user_id", ["actor_user_id"], False),
        ("ix_institution_authority_events_subject_user_id", ["subject_user_id"], False),
        ("ix_institution_authority_event_claim_created_v1", ["institution_claim_id", "created_at"], False),
        (
            "ix_institution_authority_event_authority_created_v1",
            ["institution_officer_authority_id", "created_at"],
            False,
        ),
    ):
        op.create_index(name, "institution_authority_events", columns, unique=unique)


def downgrade() -> None:
    op.drop_table("institution_authority_events")
    op.drop_table("institution_officer_authorities")
    op.drop_table("institution_claims")
