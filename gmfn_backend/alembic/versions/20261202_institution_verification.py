"""Add institution certificate verification workflow.

Revision ID: 20261202_institution_verification
Revises: 20261202_institution_authority
Create Date: 2026-12-02
"""

from alembic import op
import sqlalchemy as sa


revision = "20261202_institution_verification"
down_revision = "20261202_institution_authority"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "institution_certificate_claims",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("institution_profile_id", sa.Integer(), nullable=False),
        sa.Column("claimant_user_id", sa.Integer(), nullable=False),
        sa.Column("holder_entered_name", sa.String(length=200), nullable=False),
        sa.Column("certificate_reference_hash", sa.String(length=64), nullable=False),
        sa.Column("certificate_reference_last4", sa.String(length=4), nullable=False),
        sa.Column("award_label", sa.String(length=200), nullable=False),
        sa.Column("program_label", sa.String(length=200), nullable=True),
        sa.Column("issue_date", sa.Date(), nullable=True),
        sa.Column("private_evidence_reference", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=24), server_default="active", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "status IN ('active', 'withdrawn', 'corrected')",
            name="ck_institution_certificate_claim_status_v1",
        ),
        sa.ForeignKeyConstraint(["institution_profile_id"], ["institution_profiles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["claimant_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("public_id"),
    )
    for name, columns, unique in (
        ("ix_institution_certificate_claims_public_id", ["public_id"], True),
        ("ix_institution_certificate_claims_institution_profile_id", ["institution_profile_id"], False),
        ("ix_institution_certificate_claims_claimant_user_id", ["claimant_user_id"], False),
        ("ix_institution_certificate_claims_certificate_reference_hash", ["certificate_reference_hash"], False),
        ("ix_institution_certificate_claims_status", ["status"], False),
        ("ix_institution_certificate_claim_profile_created_v1", ["institution_profile_id", "created_at"], False),
    ):
        op.create_index(name, "institution_certificate_claims", columns, unique=unique)

    op.create_table(
        "institution_verification_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("public_token", sa.String(length=80), nullable=False),
        sa.Column("certificate_claim_id", sa.Integer(), nullable=False),
        sa.Column("requester_user_id", sa.Integer(), nullable=False),
        sa.Column("institution_profile_id", sa.Integer(), nullable=False),
        sa.Column("selected_authority_id", sa.Integer(), nullable=False),
        sa.Column("selected_authority_version", sa.Integer(), nullable=False),
        sa.Column("purpose", sa.String(length=240), nullable=False),
        sa.Column("status", sa.String(length=24), server_default="pending", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "status IN ('pending', 'responded', 'expired', 'under_review')",
            name="ck_institution_verification_request_status_v1",
        ),
        sa.CheckConstraint(
            "selected_authority_version > 0",
            name="ck_institution_verification_authority_version_v1",
        ),
        sa.ForeignKeyConstraint(["certificate_claim_id"], ["institution_certificate_claims.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["requester_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["institution_profile_id"], ["institution_profiles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["selected_authority_id"], ["institution_officer_authorities.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("public_id"),
        sa.UniqueConstraint("public_token"),
    )
    for name, columns, unique in (
        ("ix_institution_verification_requests_public_id", ["public_id"], True),
        ("ix_institution_verification_requests_public_token", ["public_token"], True),
        ("ix_institution_verification_requests_certificate_claim_id", ["certificate_claim_id"], False),
        ("ix_institution_verification_requests_requester_user_id", ["requester_user_id"], False),
        ("ix_institution_verification_requests_institution_profile_id", ["institution_profile_id"], False),
        ("ix_institution_verification_requests_selected_authority_id", ["selected_authority_id"], False),
        ("ix_institution_verification_requests_status", ["status"], False),
        ("ix_institution_verification_requests_expires_at", ["expires_at"], False),
        ("ix_institution_verification_request_task_v1", ["selected_authority_id", "status", "expires_at"], False),
        ("ix_institution_verification_request_requester_v1", ["requester_user_id", "created_at"], False),
    ):
        op.create_index(name, "institution_verification_requests", columns, unique=unique)

    op.create_table(
        "institution_verification_responses",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("officer_user_id", sa.Integer(), nullable=False),
        sa.Column("authority_id", sa.Integer(), nullable=False),
        sa.Column("authority_version", sa.Integer(), nullable=False),
        sa.Column("response_type", sa.String(length=40), nullable=False),
        sa.Column("safe_reason_code", sa.String(length=80), nullable=True),
        sa.Column("private_note", sa.Text(), nullable=True),
        sa.Column("responded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "response_type IN ('confirmed_issued', 'not_confirmed', 'unable_to_verify', 'record_needs_correction')",
            name="ck_institution_verification_response_type_v1",
        ),
        sa.ForeignKeyConstraint(["request_id"], ["institution_verification_requests.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["officer_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["authority_id"], ["institution_officer_authorities.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("public_id"),
        sa.UniqueConstraint("request_id"),
    )
    for name, columns, unique in (
        ("ix_institution_verification_responses_public_id", ["public_id"], True),
        ("ix_institution_verification_responses_request_id", ["request_id"], True),
        ("ix_institution_verification_responses_officer_user_id", ["officer_user_id"], False),
        ("ix_institution_verification_responses_authority_id", ["authority_id"], False),
        ("ix_institution_verification_responses_response_type", ["response_type"], False),
        ("ix_institution_verification_responses_responded_at", ["responded_at"], False),
    ):
        op.create_index(name, "institution_verification_responses", columns, unique=unique)

    op.create_table(
        "institution_verification_outcomes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("visible_status", sa.String(length=40), server_default="pending", nullable=False),
        sa.Column("safe_summary", sa.Text(), nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("recheck_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "visible_status IN ('pending', 'confirmed_issued', 'not_confirmed', 'unable_to_verify', "
            "'record_needs_correction', 'expired', 'under_review', 'withdrawn')",
            name="ck_institution_verification_outcome_status_v1",
        ),
        sa.ForeignKeyConstraint(["request_id"], ["institution_verification_requests.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("request_id"),
    )
    op.create_index("ix_institution_verification_outcomes_request_id", "institution_verification_outcomes", ["request_id"], unique=True)
    op.create_index("ix_institution_verification_outcomes_visible_status", "institution_verification_outcomes", ["visible_status"], unique=False)

    op.create_table(
        "institution_verification_reviews",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("public_id", sa.String(length=64), nullable=False),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("requested_by_user_id", sa.Integer(), nullable=False),
        sa.Column("reviewed_by_user_id", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=24), server_default="requested", nullable=False),
        sa.Column("reason_code", sa.String(length=80), nullable=False),
        sa.Column("private_note", sa.Text(), nullable=True),
        sa.Column("resolution_type", sa.String(length=40), nullable=True),
        sa.Column("resolution_reason_code", sa.String(length=80), nullable=True),
        sa.Column("requested_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('requested', 'resolved')",
            name="ck_institution_verification_review_status_v1",
        ),
        sa.CheckConstraint(
            "resolution_type IS NULL OR resolution_type IN ('confirmed_issued', 'not_confirmed', "
            "'unable_to_verify', 'record_needs_correction', 'withdrawn')",
            name="ck_institution_verification_review_resolution_v1",
        ),
        sa.ForeignKeyConstraint(["request_id"], ["institution_verification_requests.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["requested_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["reviewed_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("public_id"),
    )
    for name, columns, unique in (
        ("ix_institution_verification_reviews_public_id", ["public_id"], True),
        ("ix_institution_verification_reviews_request_id", ["request_id"], False),
        ("ix_institution_verification_reviews_requested_by_user_id", ["requested_by_user_id"], False),
        ("ix_institution_verification_reviews_reviewed_by_user_id", ["reviewed_by_user_id"], False),
        ("ix_institution_verification_reviews_status", ["status"], False),
    ):
        op.create_index(name, "institution_verification_reviews", columns, unique=unique)
    op.create_index(
        "uq_institution_verification_one_open_review_v1",
        "institution_verification_reviews",
        ["request_id"],
        unique=True,
        sqlite_where=sa.text("status = 'requested'"),
        postgresql_where=sa.text("status = 'requested'"),
    )


def downgrade() -> None:
    op.drop_table("institution_verification_reviews")
    op.drop_table("institution_verification_outcomes")
    op.drop_table("institution_verification_responses")
    op.drop_table("institution_verification_requests")
    op.drop_table("institution_certificate_claims")
