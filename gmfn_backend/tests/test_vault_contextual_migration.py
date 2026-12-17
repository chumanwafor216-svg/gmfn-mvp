from __future__ import annotations

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect


BASE_REVISION = "20261217_vault_welcome_message"
TARGET_REVISION = "20261217_vault_contextual_resources"
DISCUSSION_REVISION = "20261217_vault_discussion_scope"


def _config(connection):
    config = Config("alembic.ini")
    config.set_main_option("script_location", "alembic")
    config.attributes["connection"] = connection
    return config


def test_vault_contextual_resource_migration_is_reversible(tmp_path):
    database_path = tmp_path / "vault-contextual-resources.db"
    engine = create_engine(f"sqlite:///{database_path}")
    try:
        with engine.begin() as connection:
            config = _config(connection)
            command.upgrade(config, BASE_REVISION)
            command.upgrade(config, TARGET_REVISION)

            table_names = inspect(connection).get_table_names()
            assert "vault_educational_resources" in table_names
            columns = {
                column["name"]
                for column in inspect(connection).get_columns("vault_educational_resources")
            }
            assert {
                "block_id",
                "shop_id",
                "owner_user_id",
                "resource_kind",
                "access_mode",
                "storage_ref",
                "allow_download",
            }.issubset(columns)

            command.upgrade(config, DISCUSSION_REVISION)
            discussion_columns = {
                column["name"]
                for column in inspect(connection).get_columns("marketplace_requests")
            }
            assert "vault_block_id" in discussion_columns

            command.downgrade(config, TARGET_REVISION)
            rolled_back_columns = {
                column["name"]
                for column in inspect(connection).get_columns("marketplace_requests")
            }
            assert "vault_block_id" not in rolled_back_columns

            command.downgrade(config, BASE_REVISION)
            assert "vault_educational_resources" not in inspect(connection).get_table_names()
    finally:
        engine.dispose()
