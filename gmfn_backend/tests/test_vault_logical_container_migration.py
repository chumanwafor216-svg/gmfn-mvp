from __future__ import annotations

from datetime import datetime, timedelta, timezone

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


def test_vault_logical_container_upgrade_and_rollback_preserve_legacy_rows(tmp_path):
    database_path = tmp_path / "vault-container-migration.db"
    engine = create_engine(f"sqlite:///{database_path}")
    now = datetime.now(timezone.utc)

    try:
        with engine.begin() as connection:
            config = _alembic_config(connection)
            command.upgrade(config, PREVIOUS_REVISION)
            connection.execute(
                text(
                    "INSERT INTO users (id, email, hashed_password, display_name, role, gmfn_id) "
                    "VALUES (1, 'migration-owner@example.com', 'hashed', 'Migration Owner', 'user', 'GSN-U-MIGRATION')"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO clans (id, name, marketplace_name, invite_code) "
                    "VALUES (1, 'Migration Clan', 'Migration Marketplace', 'MIGRATION1')"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO marketplace_shops (id, clan_id, owner_user_id, shop_name, description, is_active) "
                    "VALUES (1, 1, 1, 'Migration Shop', 'Vault migration fixture', 1)"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO marketplace_products "
                    "(id, clan_id, shop_id, seller_user_id, title, visibility_mode, is_active) "
                    "VALUES (1, 1, 1, 1, 'Migration Video', 'vault_private', 1)"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO feature_entitlements "
                    "(id, owner_user_id, clan_id, shop_id, feature_code, plan_code, quantity_total, quantity_used, status, starts_at, expires_at, payment_reference) "
                    "VALUES (1, 1, 1, 1, 'vault_slot', 'PILOT', 1, 1, 'active', :starts_at, :expires_at, 'MIGRATION-ENTITLEMENT')"
                ),
                {"starts_at": now, "expires_at": now + timedelta(days=30)},
            )
            connection.execute(
                text(
                    "INSERT INTO vault_blocks "
                    "(id, shop_id, slot_number, state, product_id, activated_at, expires_at) "
                    "VALUES (1, 1, 1, 'active', 1, :activated_at, :expires_at)"
                ),
                {"activated_at": now, "expires_at": now + timedelta(days=30)},
            )
            for slot_number in range(2, 6):
                connection.execute(
                    text(
                        "INSERT INTO vault_blocks "
                        "(id, shop_id, slot_number, state) "
                        "VALUES (:id, 1, :slot_number, 'inactive')"
                    ),
                    {"id": slot_number, "slot_number": slot_number},
                )
            connection.execute(
                text(
                    "INSERT INTO vault_private_offers "
                    "(id, block_id, shop_id, product_id, media_type, media_url, status) "
                    "VALUES (1, 1, 1, 1, 'video', 'r2://migration/video', 'published')"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO vault_access_links "
                    "(id, shop_id, product_id, block_id, owner_user_id, token, status, expires_at) "
                    "VALUES (1, 1, 1, 1, 1, 'migration-link', 'active', :expires_at)"
                ),
                {"expires_at": now + timedelta(days=30)},
            )

            command.upgrade(config, TARGET_REVISION)
            tables = inspect(connection).get_table_names()
            assert "vault_containers" in tables
            assert "container_id" in {column["name"] for column in inspect(connection).get_columns("vault_blocks")}
            container_id = connection.execute(
                text("SELECT id FROM vault_containers WHERE shop_id = 1")
            ).scalar_one()
            assert connection.execute(
                text("SELECT designed_positions FROM vault_containers WHERE shop_id = 1")
            ).scalar_one() == 6
            assert connection.execute(
                text("SELECT released_pilot_positions FROM vault_containers WHERE shop_id = 1")
            ).scalar_one() == 1
            assert connection.execute(
                text("SELECT container_id FROM vault_blocks WHERE id = 1")
            ).scalar_one() == container_id
            assert connection.execute(
                text("SELECT COUNT(*) FROM vault_blocks WHERE shop_id = 1")
            ).scalar_one() == 6
            legacy_blocks = connection.execute(
                text(
                    "SELECT slot_number, state, product_id "
                    "FROM vault_blocks WHERE shop_id = 1 AND slot_number <= 5 "
                    "ORDER BY slot_number"
                )
            ).all()
            assert [(row.slot_number, row.state, row.product_id) for row in legacy_blocks] == [
                (1, "active", 1),
                (2, "inactive", None),
                (3, "inactive", None),
                (4, "inactive", None),
                (5, "inactive", None),
            ]
            sixth_block = connection.execute(
                text(
                    "SELECT state, product_id, current_order_id, container_id "
                    "FROM vault_blocks WHERE shop_id = 1 AND slot_number = 6"
                )
            ).one()
            assert sixth_block.state == "inactive"
            assert sixth_block.product_id is None
            assert sixth_block.current_order_id is None
            assert sixth_block.container_id == container_id
            assert connection.execute(
                text("SELECT COUNT(*) FROM feature_entitlements WHERE shop_id = 1")
            ).scalar_one() == 1
            assert connection.execute(
                text("SELECT id FROM vault_access_links WHERE id = 1")
            ).scalar_one() == 1

            legacy_ids = {
                "block": connection.execute(text("SELECT id FROM vault_blocks WHERE id = 1")).scalar_one(),
                "offer": connection.execute(text("SELECT id FROM vault_private_offers WHERE id = 1")).scalar_one(),
                "link": connection.execute(text("SELECT id FROM vault_access_links WHERE id = 1")).scalar_one(),
                "entitlement": connection.execute(text("SELECT id FROM feature_entitlements WHERE id = 1")).scalar_one(),
            }

            command.downgrade(config, PREVIOUS_REVISION)
            tables = inspect(connection).get_table_names()
            assert "vault_containers" not in tables
            assert "container_id" not in {column["name"] for column in inspect(connection).get_columns("vault_blocks")}
            assert connection.execute(text("SELECT id FROM vault_blocks WHERE id = 1")).scalar_one() == legacy_ids["block"]
            assert connection.execute(text("SELECT id FROM vault_private_offers WHERE id = 1")).scalar_one() == legacy_ids["offer"]
            assert connection.execute(text("SELECT id FROM vault_access_links WHERE id = 1")).scalar_one() == legacy_ids["link"]
            assert connection.execute(text("SELECT id FROM feature_entitlements WHERE id = 1")).scalar_one() == legacy_ids["entitlement"]
    finally:
        engine.dispose()
