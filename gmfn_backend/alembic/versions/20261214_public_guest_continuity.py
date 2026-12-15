"""add bounded public buyer continuity bridge"""

from contextlib import nullcontext
import os
import re

from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine import make_url

from app.alembic_guest_owner import (
    prepare_existing_enquiry,
    temporary_enquiry_references,
)


revision = "20261214_public_guest_continuity"
down_revision = "20261214_asp01_sources"
branch_labels = None
depends_on = None


def _application_role() -> str:
    configured_role = str(os.getenv("GSN_APPLICATION_DATABASE_ROLE", "") or "").strip()
    if not configured_role:
        configured_role = str(
            make_url(str(os.getenv("DATABASE_URL", "") or "")).username or ""
        ).strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", configured_role):
        raise RuntimeError("Public guest continuity application role is invalid")
    return configured_role


def _grant_application_access() -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    role = '"' + _application_role().replace('"', '""') + '"'
    for table_name in (
        "marketplace_public_discovery_guest_messages",
    ):
        op.execute(
            f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.{table_name} TO {role}"
        )
    op.execute(
        f"GRANT USAGE, SELECT ON SEQUENCE "
        f"public.marketplace_public_discovery_guest_messages_id_seq TO {role}"
    )


def upgrade() -> None:
    is_postgresql = op.get_bind().dialect.name == "postgresql"
    is_sqlite = not is_postgresql
    if is_postgresql:
        prepare_existing_enquiry()
    else:
        op.add_column(
            "marketplace_public_discovery_enquiries",
            sa.Column("guest_token_digest", sa.String(length=64), nullable=True),
        )
        op.add_column(
            "marketplace_public_discovery_enquiries",
            sa.Column("guest_token_expires_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.add_column(
            "marketplace_public_discovery_enquiries",
            sa.Column("guest_token_revoked_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.add_column(
            "marketplace_public_discovery_enquiries",
            sa.Column("claimed_user_id", sa.Integer(), nullable=True),
        )
        op.add_column(
            "marketplace_public_discovery_enquiries",
            sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.add_column(
            "marketplace_public_discovery_enquiries",
            sa.Column("conversation_request_id", sa.Integer(), nullable=True),
        )
        op.create_index(
            "ix_marketplace_public_discovery_enquiry_guest_token_v1",
            "marketplace_public_discovery_enquiries",
            ["guest_token_digest"],
            unique=True,
        )
        op.create_index(
            "ix_marketplace_public_discovery_enquiry_guest_expiry_v1",
            "marketplace_public_discovery_enquiries",
            ["guest_token_expires_at", "guest_token_revoked_at"],
            unique=False,
        )
        op.create_index(
            "ix_marketplace_public_discovery_enquiry_claimed_user_v1",
            "marketplace_public_discovery_enquiries",
            ["claimed_user_id"],
            unique=False,
        )
        op.create_index(
            "ix_marketplace_public_discovery_enquiry_conversation_v1",
            "marketplace_public_discovery_enquiries",
            ["conversation_request_id"],
            unique=True,
        )

    reference_context = (
        temporary_enquiry_references() if is_postgresql else nullcontext()
    )
    with reference_context:
        op.create_table(
            "marketplace_public_discovery_guest_messages",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "enquiry_id",
                sa.Integer(),
                sa.ForeignKey("marketplace_public_discovery_enquiries.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "author_user_id",
                sa.Integer(),
                sa.ForeignKey("users.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("direction", sa.String(length=16), nullable=False),
            sa.Column("client_message_id", sa.String(length=80), nullable=False),
            sa.Column("text", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint(
                "enquiry_id",
                "client_message_id",
                name="uq_marketplace_public_guest_message_client_v1",
            ),
        )
        op.create_index(
            "ix_marketplace_public_guest_message_enquiry_v1",
            "marketplace_public_discovery_guest_messages",
            ["enquiry_id", "created_at"],
            unique=False,
        )
        op.create_index(
            "ix_marketplace_public_guest_message_author_v1",
            "marketplace_public_discovery_guest_messages",
            ["author_user_id"],
            unique=False,
        )
        _grant_application_access()


def downgrade() -> None:
    op.drop_index(
        "ix_marketplace_public_guest_message_author_v1",
        table_name="marketplace_public_discovery_guest_messages",
    )
    op.drop_index(
        "ix_marketplace_public_guest_message_enquiry_v1",
        table_name="marketplace_public_discovery_guest_messages",
    )
    op.drop_table("marketplace_public_discovery_guest_messages")
    op.drop_index(
        "ix_marketplace_public_discovery_enquiry_conversation_v1",
        table_name="marketplace_public_discovery_enquiries",
    )
    op.drop_index(
        "ix_marketplace_public_discovery_enquiry_claimed_user_v1",
        table_name="marketplace_public_discovery_enquiries",
    )
    op.drop_index(
        "ix_marketplace_public_discovery_enquiry_guest_expiry_v1",
        table_name="marketplace_public_discovery_enquiries",
    )
    op.drop_index(
        "ix_marketplace_public_discovery_enquiry_guest_token_v1",
        table_name="marketplace_public_discovery_enquiries",
    )
    for column in (
        "conversation_request_id",
        "claimed_at",
        "claimed_user_id",
        "guest_token_revoked_at",
        "guest_token_expires_at",
        "guest_token_digest",
    ):
        op.drop_column("marketplace_public_discovery_enquiries", column)