from __future__ import annotations

import os

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text


BASE_REVISION = "20261217_vault_discussion_scope"
TARGET_REVISION = "20261218_vault_pilot_and_appreciation_access"
APPLICATION_ROLE = "gsn_runtime"
GRANTED_TABLES = {
    "digital_appreciation_emblems": "SELECT, INSERT, UPDATE",
    "creator_gift_accounts": "SELECT, INSERT",
    "digital_practice_credit_accounts": "SELECT, INSERT, UPDATE",
    "digital_practice_credit_ledger_entries": "SELECT, INSERT",
    "digital_gift_transactions": "SELECT, INSERT, UPDATE",
    "creator_gift_ledger_entries": "SELECT, INSERT, UPDATE",
    "digital_free_reactions": "SELECT, INSERT",
}


def _alembic_config(connection):
    config = Config("alembic.ini")
    config.set_main_option("script_location", "alembic")
    config.attributes["connection"] = connection
    return config


def _has_table_privilege(connection, table_name: str, privilege: str) -> bool:
    return bool(connection.execute(
        text("SELECT has_table_privilege(:role, :table_name, :privilege)"),
        {
            "role": APPLICATION_ROLE,
            "table_name": f"public.{table_name}",
            "privilege": privilege,
        },
    ).scalar_one())


def _has_sequence_usage(connection, table_name: str) -> bool:
    return bool(connection.execute(
        text("SELECT has_sequence_privilege(:role, :sequence_name, 'USAGE')"),
        {
            "role": APPLICATION_ROLE,
            "sequence_name": f"public.{table_name}_id_seq",
        },
    ).scalar_one())


@pytest.mark.postgres
def test_vault_pilot_current_head_grants_and_downgrade():
    database_url = os.getenv("VAULT_POSTGRES_TEST_DATABASE_URL")
    admin_database_url = os.getenv("POSTGRES_ADMIN_TEST_DATABASE_URL")
    if not database_url or not admin_database_url:
        pytest.skip("Vault PostgreSQL test URLs are not configured")

    admin_engine = create_engine(admin_database_url)
    try:
        with admin_engine.begin() as connection:
            connection.execute(text("DROP SCHEMA IF EXISTS gsn_taxonomy_authority CASCADE"))
            connection.execute(text("DROP SCHEMA public CASCADE"))
            connection.execute(text("CREATE SCHEMA public AUTHORIZATION gsn_migrator"))
            connection.execute(text("GRANT USAGE, CREATE ON SCHEMA public TO gsn_migrator"))
    finally:
        admin_engine.dispose()

    engine = create_engine(database_url)
    try:
        with engine.begin() as connection:
            config = _alembic_config(connection)
            os.environ["GSN_APPLICATION_DATABASE_ROLE"] = "gsn_migrator"
            command.upgrade(config, BASE_REVISION)

            os.environ["GSN_APPLICATION_DATABASE_ROLE"] = APPLICATION_ROLE
            command.upgrade(config, TARGET_REVISION)

            for table_name, privileges in GRANTED_TABLES.items():
                for privilege in privileges.split(", "):
                    assert _has_table_privilege(connection, table_name, privilege)
                assert _has_sequence_usage(connection, table_name)

            command.downgrade(config, BASE_REVISION)

            for table_name, privileges in GRANTED_TABLES.items():
                for privilege in privileges.split(", "):
                    assert not _has_table_privilege(connection, table_name, privilege)
                assert not _has_sequence_usage(connection, table_name)
    finally:
        engine.dispose()
