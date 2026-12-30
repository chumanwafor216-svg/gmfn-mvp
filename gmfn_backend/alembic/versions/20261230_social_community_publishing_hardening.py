"""durable social community routes, reservations and bounded schedules"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import grant_social_publication_runtime_access


revision = "20261230_social_community_publishing_hardening"
down_revision = "20261230_social_community_publishing"
branch_labels = None
depends_on = None


def _add_column_if_missing(bind, table: str, column: sa.Column) -> None:
    columns = {item["name"] for item in sa.inspect(bind).get_columns(table)}
    if column.name not in columns:
        op.add_column(table, column)


def upgrade() -> None:
    bind = op.get_bind()
    if not (bind.dialect.name == "postgresql" and migration_preflight_enabled()):
        _add_column_if_missing(bind, "pipeline_credit_accounts", sa.Column("reserved_balance", sa.Numeric(18, 2), nullable=True, server_default="0"))
    elif "reserved_balance" not in {
        item["name"] for item in sa.inspect(bind).get_columns("pipeline_credit_accounts")
    }:
        raise RuntimeError(
            "owner-mediated social publication preparation did not create reserved_balance"
        )
    _add_column_if_missing(bind, "social_publication_attempts", sa.Column("provider_evidence_json", sa.Text(), nullable=True))
    _add_column_if_missing(bind, "social_publication_attempts", sa.Column("community_delivery_confirmed_ids_json", sa.Text(), nullable=True))
    _add_column_if_missing(bind, "social_publication_attempts", sa.Column("delivery_status", sa.String(length=40), nullable=True, server_default="not_confirmed"))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("commitment_start_date", sa.Date(), nullable=True))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("commitment_end_date", sa.Date(), nullable=True))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("run_until_paused", sa.Boolean(), nullable=True, server_default="false"))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("daily_credit_limit", sa.Numeric(18, 2), nullable=True))
    _add_column_if_missing(bind, "social_publication_credit_reservations", sa.Column("credit_market", sa.String(length=32), nullable=True, server_default="global"))
    _add_column_if_missing(bind, "social_publication_community_charges", sa.Column("credit_market", sa.String(length=32), nullable=True, server_default="global"))

    if not (bind.dialect.name == "postgresql" and migration_preflight_enabled()):
        op.execute(sa.text("UPDATE pipeline_credit_accounts SET reserved_balance = COALESCE(reserved_balance, 0)"))
    op.execute(sa.text("UPDATE social_publication_attempts SET community_delivery_confirmed_ids_json = COALESCE(community_delivery_confirmed_ids_json, '[]'), delivery_status = COALESCE(delivery_status, 'not_confirmed')"))
    op.execute(sa.text("UPDATE social_publication_schedules SET run_until_paused = COALESCE(run_until_paused, false)"))
    op.execute(sa.text("UPDATE social_publication_credit_reservations SET credit_market = COALESCE(credit_market, 'global')"))
    op.execute(sa.text("UPDATE social_publication_community_charges SET credit_market = COALESCE(credit_market, 'global')"))
    if not (bind.dialect.name == "postgresql" and migration_preflight_enabled()):
        op.execute(sa.text("UPDATE pipeline_credit_accounts SET reserved_balance = COALESCE((SELECT SUM(r.reserved_amount - r.settled_amount - r.released_amount) FROM social_publication_credit_reservations r WHERE r.account_id = pipeline_credit_accounts.id AND r.status = 'reserved'), 0)"))

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "social_publication_community_routes" not in tables:
        op.create_table(
            "social_publication_community_routes",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("publication_id", sa.Integer(), sa.ForeignKey("social_publications.id", ondelete="CASCADE"), nullable=False),
            sa.Column("attempt_id", sa.Integer(), sa.ForeignKey("social_publication_attempts.id", ondelete="CASCADE"), nullable=False),
            sa.Column("connection_id", sa.Integer(), sa.ForeignKey("social_publication_connections.id", ondelete="RESTRICT"), nullable=False),
            sa.Column("community_domain_id", sa.Integer(), sa.ForeignKey("community_domains.id", ondelete="RESTRICT"), nullable=False),
            sa.Column("route_status", sa.String(length=40), nullable=False, server_default="authorised"),
            sa.Column("provider_post_id", sa.String(length=255), nullable=True),
            sa.Column("provider_request_id", sa.String(length=255), nullable=True),
            sa.Column("provider_evidence_json", sa.Text(), nullable=True),
            sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("publication_id", "attempt_id", "community_domain_id", name="uq_social_publication_community_route_v1"),
        )
        op.create_index("ix_social_publication_community_routes_status_v1", "social_publication_community_routes", ["publication_id", "route_status"])

    if bind.dialect.name != "sqlite":
        hardening_columns = (
            ("social_publication_attempts", "community_delivery_confirmed_ids_json", "[]"),
            ("social_publication_attempts", "delivery_status", "not_confirmed"),
            ("social_publication_schedules", "run_until_paused", "false"),
            ("social_publication_credit_reservations", "credit_market", "global"),
            ("social_publication_community_charges", "credit_market", "global"),
        )
        if not (bind.dialect.name == "postgresql" and migration_preflight_enabled()):
            hardening_columns = (
                ("pipeline_credit_accounts", "reserved_balance", "0"),
                *hardening_columns,
            )
        for table, column, default in hardening_columns:
            op.alter_column(table, column, nullable=False, server_default=default)
        grant_social_publication_runtime_access(bind)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "social_publication_community_routes" in set(inspector.get_table_names()):
        op.drop_table("social_publication_community_routes")
    for table, column in (
        ("social_publication_community_charges", "credit_market"),
        ("social_publication_credit_reservations", "credit_market"),
        ("social_publication_schedules", "daily_credit_limit"),
        ("social_publication_schedules", "run_until_paused"),
        ("social_publication_schedules", "commitment_end_date"),
        ("social_publication_schedules", "commitment_start_date"),
        ("social_publication_attempts", "delivery_status"),
        ("social_publication_attempts", "community_delivery_confirmed_ids_json"),
        ("social_publication_attempts", "provider_evidence_json"),
        ("pipeline_credit_accounts", "reserved_balance"),
    ):
        if column in {item["name"] for item in sa.inspect(bind).get_columns(table)}:
            op.drop_column(table, column)
