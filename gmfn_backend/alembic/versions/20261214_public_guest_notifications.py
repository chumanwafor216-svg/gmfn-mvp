"""add scoped guest web push subscriptions"""

from contextlib import nullcontext
import os
import re

from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine import make_url

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import prepare_guest_notifications


revision = "20261214_public_guest_notifications"
down_revision = "20261214_public_guest_continuity"
branch_labels = None
depends_on = None


def _application_role() -> str:
    configured_role = str(os.getenv("GSN_APPLICATION_DATABASE_ROLE", "") or "").strip()
    if not configured_role:
        configured_role = str(
            make_url(str(os.getenv("DATABASE_URL", "") or "")).username or ""
        ).strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", configured_role):
        raise RuntimeError("Public guest notification application role is invalid")
    return configured_role


def _grant_application_access() -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    role = '"' + _application_role().replace('"', '""') + '"'
    op.execute(
        f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "
        f"public.public_guest_web_push_subscriptions TO {role}"
    )
    op.execute(
        f"GRANT USAGE, SELECT ON SEQUENCE "
        f"public.public_guest_web_push_subscriptions_id_seq TO {role}"
    )


def upgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        if not migration_preflight_enabled():
            prepare_guest_notifications()
        return

    with nullcontext():
        op.create_table(
            "public_guest_web_push_subscriptions",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "enquiry_id",
                sa.Integer(),
                sa.ForeignKey(
                    "marketplace_public_discovery_enquiries.id", ondelete="CASCADE"
                ),
                nullable=False,
            ),
            sa.Column("guest_token_digest", sa.String(length=64), nullable=False),
            sa.Column("endpoint_hash", sa.String(length=64), nullable=False, unique=True),
            sa.Column("endpoint", sa.Text(), nullable=False),
            sa.Column("p256dh", sa.Text(), nullable=False),
            sa.Column("auth", sa.Text(), nullable=False),
            sa.Column("user_agent", sa.String(length=255), nullable=True),
            sa.Column("permission_state", sa.String(length=24), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("failure_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("last_success_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_failure_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index(
            "ix_public_guest_web_push_enquiry_active_v1",
            "public_guest_web_push_subscriptions",
            ["enquiry_id", "is_active"],
            unique=False,
        )
        op.create_index(
            "ix_public_guest_web_push_token_v1",
            "public_guest_web_push_subscriptions",
            ["guest_token_digest", "is_active"],
            unique=False,
        )
        _grant_application_access()


def downgrade() -> None:
    op.drop_index(
        "ix_public_guest_web_push_token_v1",
        table_name="public_guest_web_push_subscriptions",
    )
    op.drop_index(
        "ix_public_guest_web_push_enquiry_active_v1",
        table_name="public_guest_web_push_subscriptions",
    )
    op.drop_table("public_guest_web_push_subscriptions")

