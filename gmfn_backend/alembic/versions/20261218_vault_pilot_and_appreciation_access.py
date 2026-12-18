"""configure the scoped Vault pilot and runtime appreciation access

Revision ID: 20261218_vault_pilot_and_appreciation_access
Revises: 20261217_vault_discussion_scope
"""

from __future__ import annotations

import json
import os
import re

from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine import make_url

revision = "20261218_vault_pilot_and_appreciation_access"
down_revision = "20261217_vault_discussion_scope"
branch_labels = None
depends_on = None

APPLICATION_ROLE_ENV = "GSN_APPLICATION_DATABASE_ROLE"
PILOT_OWNER_ID = 13
PILOT_SHOP_ID = 4
PILOT_SERVICE_CODE = "vault.slot"


def _application_role() -> str:
    configured_role = str(os.getenv(APPLICATION_ROLE_ENV, "") or "").strip()
    if not configured_role:
        configured_role = str(
            make_url(str(os.getenv("DATABASE_URL", "") or "")).username or ""
        ).strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", configured_role):
        raise RuntimeError("Vault runtime application role is invalid")
    return configured_role


def _grant_appreciation_access(bind) -> None:
    if bind.dialect.name != "postgresql":
        return

    role = '"' + _application_role().replace('"', '""') + '"'
    table_privileges = {
        "digital_appreciation_emblems": "SELECT, INSERT, UPDATE",
        "creator_gift_accounts": "SELECT, INSERT",
        "digital_practice_credit_accounts": "SELECT, INSERT, UPDATE",
        "digital_practice_credit_ledger_entries": "SELECT, INSERT",
        "digital_gift_transactions": "SELECT, INSERT, UPDATE",
        "creator_gift_ledger_entries": "SELECT, INSERT, UPDATE",
        "digital_free_reactions": "SELECT, INSERT",
    }
    for table_name, privileges in table_privileges.items():
        op.execute(
            f"GRANT {privileges} ON TABLE public.{table_name} TO {role}"
        )
        op.execute(
            f"GRANT USAGE, SELECT ON SEQUENCE "
            f"public.{table_name}_id_seq TO {role}"
        )


def _configure_scoped_pilot(bind) -> None:
    if bind.dialect.name != "postgresql":
        return

    pilot_enabled = str(os.getenv("GSN_VAULT_PILOT_ENABLED", "0") or "0").strip().lower()
    if pilot_enabled not in {"1", "true", "yes", "on"}:
        return

    bind.execute(
        sa.text(
            """
            INSERT INTO pipeline_credit_service_versions (
                service_code,
                service_label,
                region_code,
                version,
                pricing_mode,
                credit_cost,
                cash_reference_amount,
                cash_reference_currency,
                duration_days,
                unit_label,
                status,
                terms_json,
                created_by_user_id,
                created_at
            )
            SELECT
                CAST(:service_code AS VARCHAR(96)),
                'Vault video position',
                'global',
                1,
                'fixed_credits',
                20.00,
                NULL,
                NULL,
                30,
                'video position',
                'active',
                :terms_json,
                :created_by_user_id,
                now()
            WHERE NOT EXISTS (
                SELECT 1
                FROM pipeline_credit_service_versions
                WHERE service_code = CAST(:service_code AS VARCHAR(96))
                  AND region_code = 'global'
                  AND status = 'active'
            )
            """
        ),
        {
            "service_code": PILOT_SERVICE_CODE,
            "terms_json": json.dumps(
                {
                    "operator_configured": True,
                    "scope": "vault_pilot",
                    "pilot_shop_id": PILOT_SHOP_ID,
                    "pilot_owner_id": PILOT_OWNER_ID,
                    "pilot_duration_days": 30,
                    "pilot_credit_deduction": "0.00",
                    "designed_positions": 5,
                    "released_positions": 1,
                },
                sort_keys=True,
                separators=(",", ":"),
            ),
            "created_by_user_id": PILOT_OWNER_ID,
        },
    )


def upgrade() -> None:
    bind = op.get_bind()
    _grant_appreciation_access(bind)
    _configure_scoped_pilot(bind)


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    role = '"' + _application_role().replace('"', '""') + '"'
    table_privileges = {
        "digital_appreciation_emblems": "SELECT, INSERT, UPDATE",
        "creator_gift_accounts": "SELECT, INSERT",
        "digital_practice_credit_accounts": "SELECT, INSERT, UPDATE",
        "digital_practice_credit_ledger_entries": "SELECT, INSERT",
        "digital_gift_transactions": "SELECT, INSERT, UPDATE",
        "creator_gift_ledger_entries": "SELECT, INSERT, UPDATE",
        "digital_free_reactions": "SELECT, INSERT",
    }
    for table_name, privileges in table_privileges.items():
        op.execute(
            f"REVOKE {privileges} ON TABLE public.{table_name} FROM {role}"
        )
        op.execute(
            f"REVOKE USAGE, SELECT ON SEQUENCE public.{table_name}_id_seq FROM {role}"
        )
