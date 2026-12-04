"""add opt-in WhatsApp notification fallback state"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "20261206_add_whatsapp_notification_fallback"
down_revision = "20261203_public_discovery_guest_enquiries"
branch_labels = None
depends_on = None


def _has_column(table_name: str, column_name: str) -> bool:
    bind = op.get_bind()
    return any(column["name"] == column_name for column in inspect(bind).get_columns(table_name))


def upgrade() -> None:
    for name, column in (
        (
            "whatsapp_alerts_enabled",
            sa.Column("whatsapp_alerts_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        ),
        (
            "whatsapp_alerts_enabled_at",
            sa.Column("whatsapp_alerts_enabled_at", sa.DateTime(timezone=True), nullable=True),
        ),
        (
            "whatsapp_alerts_disabled_at",
            sa.Column("whatsapp_alerts_disabled_at", sa.DateTime(timezone=True), nullable=True),
        ),
    ):
        if not _has_column("user_settings", name):
            op.add_column("user_settings", column)

    inspector = inspect(op.get_bind())
    if "whatsapp_notification_deliveries" not in inspector.get_table_names():
        op.create_table(
            "whatsapp_notification_deliveries",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("notification_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("recipient_phone_e164", sa.String(length=32), nullable=False),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="queued"),
            sa.Column("provider_message_id", sa.String(length=160), nullable=True),
            sa.Column("attempt_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("last_error", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("failed_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(["notification_id"], ["notifications.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.UniqueConstraint("notification_id", "user_id", name="uq_whatsapp_notification_delivery_v1"),
        )
        op.create_index(
            "ix_whatsapp_notification_deliveries_notification_id",
            "whatsapp_notification_deliveries",
            ["notification_id"],
        )
        op.create_index(
            "ix_whatsapp_notification_deliveries_user_id",
            "whatsapp_notification_deliveries",
            ["user_id"],
        )
        op.create_index(
            "ix_whatsapp_notification_deliveries_provider_message_id",
            "whatsapp_notification_deliveries",
            ["provider_message_id"],
        )
        op.create_index(
            "ix_whatsapp_notification_delivery_due_v1",
            "whatsapp_notification_deliveries",
            ["status", "next_attempt_at"],
        )


def downgrade() -> None:
    inspector = inspect(op.get_bind())
    if "whatsapp_notification_deliveries" in inspector.get_table_names():
        for name in (
            "ix_whatsapp_notification_delivery_due_v1",
            "ix_whatsapp_notification_deliveries_provider_message_id",
            "ix_whatsapp_notification_deliveries_user_id",
            "ix_whatsapp_notification_deliveries_notification_id",
        ):
            if any(index["name"] == name for index in inspect(op.get_bind()).get_indexes("whatsapp_notification_deliveries")):
                op.drop_index(name, table_name="whatsapp_notification_deliveries")
        op.drop_table("whatsapp_notification_deliveries")

    for name in (
        "whatsapp_alerts_disabled_at",
        "whatsapp_alerts_enabled_at",
        "whatsapp_alerts_enabled",
    ):
        if _has_column("user_settings", name):
            op.drop_column("user_settings", name)
