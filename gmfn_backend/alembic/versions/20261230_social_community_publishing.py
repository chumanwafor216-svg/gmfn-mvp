"""community-aware social publishing quotes, reservations, and daily settlement"""

from alembic import op
import sqlalchemy as sa

from app.alembic_execution import migration_preflight_enabled
from app.alembic_guest_owner import grant_social_publication_runtime_access


revision = "20261230_social_community_publishing"
down_revision = "20261230_functional_passkeys"
branch_labels = None
depends_on = None


def _add_column_if_missing(bind, table: str, column: sa.Column) -> None:
    inspector = sa.inspect(bind)
    columns = {item["name"] for item in inspector.get_columns(table)}
    if column.name not in columns:
        op.add_column(table, column)


def upgrade() -> None:
    bind = op.get_bind()

    _add_column_if_missing(bind, "social_publications", sa.Column("community_ids_json", sa.Text(), nullable=True))
    _add_column_if_missing(bind, "social_publications", sa.Column("timezone_name", sa.String(length=64), nullable=True))
    _add_column_if_missing(bind, "social_publications", sa.Column("tariff_version", sa.Integer(), nullable=True))
    _add_column_if_missing(bind, "social_publications", sa.Column("tariff_unit_credit_cost", sa.Numeric(18, 2), nullable=True))
    _add_column_if_missing(
        bind,
        "social_publications",
        sa.Column("consent_quote_id", sa.Integer(), nullable=True),
    )
    _add_column_if_missing(bind, "social_publications", sa.Column("consent_snapshot_json", sa.Text(), nullable=True))
    _add_column_if_missing(bind, "social_publications", sa.Column("consented_at", sa.DateTime(timezone=True), nullable=True))

    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("community_ids_json", sa.Text(), nullable=True))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("timezone_name", sa.String(length=64), nullable=True))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("commitment_days", sa.Integer(), nullable=True))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("tariff_version", sa.Integer(), nullable=True))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("tariff_unit_credit_cost", sa.Numeric(18, 2), nullable=True))
    _add_column_if_missing(
        bind,
        "social_publication_schedules",
        sa.Column("consent_quote_id", sa.Integer(), nullable=True),
    )
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("consent_snapshot_json", sa.Text(), nullable=True))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("consented_at", sa.DateTime(timezone=True), nullable=True))
    _add_column_if_missing(bind, "social_publication_schedules", sa.Column("pricing_status", sa.String(length=32), nullable=True))

    op.execute(
        sa.text(
            "UPDATE social_publications "
            "SET community_ids_json = COALESCE(community_ids_json, '[]'), "
            "timezone_name = COALESCE(timezone_name, 'UTC')"
        )
    )
    op.execute(
        sa.text(
            "UPDATE social_publication_schedules "
            "SET community_ids_json = COALESCE(community_ids_json, '[]'), "
            "timezone_name = COALESCE(timezone_name, 'UTC'), "
            "commitment_days = COALESCE(commitment_days, 1), "
            "pricing_status = COALESCE(pricing_status, 'legacy_paused'), "
            "enabled = false"
        )
    )

    if bind.dialect.name != "sqlite":
        inspector = sa.inspect(bind)
        publication_fks = {item["name"] for item in inspector.get_foreign_keys("social_publications")}
        if "fk_social_publications_consent_quote_v1" not in publication_fks:
            op.create_foreign_key(
                "fk_social_publications_consent_quote_v1",
                "social_publications",
                "pipeline_credit_service_quotes",
                ["consent_quote_id"],
                ["id"],
                ondelete="SET NULL",
            )
        schedule_fks = {item["name"] for item in inspector.get_foreign_keys("social_publication_schedules")}
        if "fk_social_publication_schedules_consent_quote_v1" not in schedule_fks:
            op.create_foreign_key(
                "fk_social_publication_schedules_consent_quote_v1",
                "social_publication_schedules",
                "pipeline_credit_service_quotes",
                ["consent_quote_id"],
                ["id"],
                ondelete="SET NULL",
            )

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "social_publication_credit_reservations" not in tables:
        op.create_table(
            "social_publication_credit_reservations",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("publication_id", sa.Integer(), sa.ForeignKey("social_publications.id", ondelete="CASCADE"), nullable=False),
            sa.Column("account_id", sa.Integer(), sa.ForeignKey("pipeline_credit_accounts.id", ondelete="RESTRICT"), nullable=False),
            sa.Column("reserved_amount", sa.Numeric(18, 2), nullable=False),
            sa.Column("settled_amount", sa.Numeric(18, 2), nullable=False, server_default="0"),
            sa.Column("released_amount", sa.Numeric(18, 2), nullable=False, server_default="0"),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="reserved"),
            sa.Column("idempotency_key", sa.String(length=192), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("settled_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("publication_id", name="uq_social_publication_credit_reservation_publication_v1"),
            sa.UniqueConstraint("idempotency_key", name="uq_social_publication_credit_reservation_idem_v1"),
        )
        op.create_index(
            "ix_social_publication_credit_reservations_account_status_v1",
            "social_publication_credit_reservations",
            ["account_id", "status"],
        )
    if "social_publication_community_charges" not in tables:
        op.create_table(
            "social_publication_community_charges",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("reservation_id", sa.Integer(), sa.ForeignKey("social_publication_credit_reservations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("publication_id", sa.Integer(), sa.ForeignKey("social_publications.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("community_domain_id", sa.Integer(), sa.ForeignKey("community_domains.id", ondelete="RESTRICT"), nullable=False),
            sa.Column("charge_day", sa.Date(), nullable=False),
            sa.Column("amount", sa.Numeric(18, 2), nullable=False, server_default="1"),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
            sa.Column("ledger_entry_id", sa.Integer(), sa.ForeignKey("pipeline_credit_ledger_entries.id", ondelete="SET NULL"), nullable=True),
            sa.Column("confirmed_delivery_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint(
                "user_id",
                "community_domain_id",
                "charge_day",
                name="uq_social_publication_community_charge_day_v1",
            ),
        )
        op.create_index(
            "ix_social_publication_community_charges_publication_v1",
            "social_publication_community_charges",
            ["publication_id", "status"],
        )
        op.create_index(
            "ix_social_publication_community_charges_reservation_v1",
            "social_publication_community_charges",
            ["reservation_id", "status"],
        )

    if bind.dialect.name != "sqlite":
        for table, column, default in (
            ("social_publications", "community_ids_json", "[]"),
            ("social_publications", "timezone_name", "UTC"),
            ("social_publication_schedules", "community_ids_json", "[]"),
            ("social_publication_schedules", "timezone_name", "UTC"),
            ("social_publication_schedules", "commitment_days", "1"),
            ("social_publication_schedules", "pricing_status", "legacy_paused"),
        ):
            op.alter_column(table, column, nullable=False, server_default=default)
        grant_social_publication_runtime_access(bind)


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql" and migration_preflight_enabled():
        return
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "social_publication_community_charges" in tables:
        op.drop_table("social_publication_community_charges")
    if "social_publication_credit_reservations" in tables:
        op.drop_table("social_publication_credit_reservations")
    if bind.dialect.name != "sqlite":
        for table, constraint in (
            ("social_publications", "fk_social_publications_consent_quote_v1"),
            ("social_publication_schedules", "fk_social_publication_schedules_consent_quote_v1"),
        ):
            if constraint in {item["name"] for item in inspector.get_foreign_keys(table)}:
                op.drop_constraint(constraint, table, type_="foreignkey")
    for table, column in (
        ("social_publication_schedules", "pricing_status"),
        ("social_publication_schedules", "consented_at"),
        ("social_publication_schedules", "consent_snapshot_json"),
        ("social_publication_schedules", "consent_quote_id"),
        ("social_publication_schedules", "tariff_unit_credit_cost"),
        ("social_publication_schedules", "tariff_version"),
        ("social_publication_schedules", "commitment_days"),
        ("social_publication_schedules", "timezone_name"),
        ("social_publication_schedules", "community_ids_json"),
        ("social_publications", "consented_at"),
        ("social_publications", "consent_snapshot_json"),
        ("social_publications", "consent_quote_id"),
        ("social_publications", "tariff_unit_credit_cost"),
        ("social_publications", "tariff_version"),
        ("social_publications", "timezone_name"),
        ("social_publications", "community_ids_json"),
    ):
        if column in {item["name"] for item in inspector.get_columns(table)}:
            op.drop_column(table, column)
