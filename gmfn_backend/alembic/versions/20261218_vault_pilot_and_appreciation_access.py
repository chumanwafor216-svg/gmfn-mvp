"""configure the scoped Vault pilot and runtime appreciation access

Revision ID: 20261218_vault_pilot_and_appreciation_access
Revises: 20261217_vault_discussion_scope
"""

from __future__ import annotations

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


def upgrade() -> None:
    bind = op.get_bind()
    _grant_appreciation_access(bind)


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
