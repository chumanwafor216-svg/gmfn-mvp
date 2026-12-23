from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text


PREVIOUS_REVISION = "20261215_product_media_gallery"
TARGET_REVISION = "20261217_vault_logical_container"


def _alembic_config(connection):
    config = Config("alembic.ini")
    config.set_main_option("script_location", "alembic")
    config.attributes["connection"] = connection
    return config


@pytest.mark.postgres
def test_vault_logical_container_postgres_upgrade_backfill_and_rollback():
    database_url = os.getenv("VAULT_POSTGRES_TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("VAULT_POSTGRES_TEST_DATABASE_URL is not configured")

    engine = create_engine(database_url)
    now = datetime.now(timezone.utc)
    try:
        with engine.begin() as connection:
            connection.execute(text("DROP SCHEMA public CASCADE"))
            connection.execute(text("CREATE SCHEMA public"))
            config = _alembic_config(connection)
            command.upgrade(config, PREVIOUS_REVISION)
            connection.execute(text(
                "INSERT INTO users (id, email, hashed_password, display_name, role, gmfn_id) "
                "VALUES (1, 'vault-pg-owner@example.com', 'hashed', 'Vault PG Owner', 'user', 'GSN-U-PG')"
            ))
            connection.execute(text(
                "INSERT INTO clans (id, name, marketplace_name, invite_code) "
                "VALUES (1, 'Vault PG Clan', 'Vault PG Marketplace', 'VAULTPG1')"
            ))
            connection.execute(text(
                "INSERT INTO marketplace_shops (id, clan_id, owner_user_id, shop_name, description, is_active) "
                "VALUES (1, 1, 1, 'Vault PG Shop', 'Migration fixture', true)"
            ))
            connection.execute(text(
                "INSERT INTO marketplace_products "
                "(id, clan_id, shop_id, seller_user_id, title, visibility_mode, is_active) "
                "VALUES (1, 1, 1, 1, 'Vault PG Video', 'vault_private', true)"
            ))
            connection.execute(text(
                "INSERT INTO vault_blocks "
                "(id, shop_id, slot_number, state, product_id, activated_at, expires_at) "
                "VALUES (1, 1, 1, 'active', 1, :activated_at, :expires_at)"
            ), {"activated_at": now, "expires_at": now + timedelta(days=30)})
            connection.execute(text(
                "INSERT INTO vault_private_offers "
                "(id, block_id, shop_id, product_id, media_type, media_url, status) "
                "VALUES (1, 1, 1, 1, 'video', 'r2://vault-pg/video', 'published')"
            ))

            command.upgrade(config, TARGET_REVISION)
            assert "vault_containers" in inspect(connection).get_table_names()
            container_id = connection.execute(text(
                "SELECT id FROM vault_containers WHERE shop_id = 1"
            )).scalar_one()
            assert connection.execute(text(
                "SELECT container_id FROM vault_blocks WHERE id = 1"
            )).scalar_one() == container_id
            sixth_slot_id = connection.execute(text(
                "SELECT id FROM vault_blocks WHERE shop_id = 1 AND slot_number = 6"
            )).scalar_one()
            assert sixth_slot_id != 1
            assert connection.execute(text(
                "SELECT COUNT(*) FROM vault_blocks WHERE shop_id = 1"
            )).scalar_one() == 6

            command.downgrade(config, PREVIOUS_REVISION)
            assert "vault_containers" not in inspect(connection).get_table_names()
            assert "container_id" not in {
                column["name"] for column in inspect(connection).get_columns("vault_blocks")
            }
            assert connection.execute(text("SELECT id FROM vault_blocks WHERE id = 1")).scalar_one() == 1
            assert connection.execute(text("SELECT id FROM vault_private_offers WHERE id = 1")).scalar_one() == 1

            connection.execute(text(
                "DELETE FROM vault_blocks WHERE shop_id = 1 AND slot_number = 6"
            ))
            command.upgrade(config, TARGET_REVISION)
            assert connection.execute(text(
                "SELECT id FROM vault_blocks WHERE shop_id = 1 AND slot_number = 6"
            )).scalar_one() != 1
            assert connection.execute(text("SELECT id FROM vault_blocks WHERE id = 1")).scalar_one() == 1
            assert connection.execute(text("SELECT id FROM vault_private_offers WHERE id = 1")).scalar_one() == 1
            assert connection.execute(text(
                "SELECT COUNT(*) FROM vault_blocks WHERE shop_id = 1"
            )).scalar_one() == 6
    finally:
        engine.dispose()
