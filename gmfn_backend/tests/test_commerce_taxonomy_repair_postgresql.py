from __future__ import annotations

import os
from pathlib import Path
import secrets
import subprocess
import sys

import psycopg
from psycopg import sql
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL, make_url
from sqlalchemy.pool import NullPool

from tools.taxonomy_clone_contract import (
    CloneIdentity,
    hostname_sha256,
)
from tools.taxonomy_clone_verifier import verify_clone


PARENT_REVISION = "20261121_spotlight_slice4a_completion"
REPAIR_REVISION = "20261122_taxonomy_repair"
DISPOSABLE_DATABASE_PREFIX = "gsn_taxonomy_repair_proof_"
TABLES = (
    "commerce_taxonomy_releases",
    "commerce_taxonomy_concepts",
    "commerce_taxonomy_concept_versions",
    "commerce_taxonomy_terms",
    "commerce_taxonomy_redirects",
    "commerce_taxonomy_proposals",
    "marketplace_shop_capabilities",
    "marketplace_shop_capability_availability",
    "marketplace_shop_capability_coverage",
    "marketplace_product_capabilities",
)


def _driver_url(url: URL, *, database: str, username: str, password: str) -> str:
    return url.set(
        drivername="postgresql+psycopg",
        database=database,
        username=username,
        password=password,
    ).render_as_string(hide_password=False)


def _psycopg_dsn(url: URL, *, database: str | None = None) -> str:
    return url.set(
        drivername="postgresql",
        database=database or url.database,
    ).render_as_string(hide_password=False)


def _alembic_config(connection) -> Config:
    backend_root = Path(__file__).resolve().parents[1]
    config = Config(str(backend_root / "alembic.ini"))
    config.set_main_option("script_location", str(backend_root / "alembic"))
    config.attributes["connection"] = connection
    return config


def _upgrade(connection, revision: str) -> None:
    command.upgrade(_alembic_config(connection), revision)


def _engine(url: str):
    return create_engine(url, poolclass=NullPool)


def _create_roles(admin_url: URL, database_name: str) -> dict[str, str]:
    passwords = {
        "gsn_migrator": secrets.token_urlsafe(24),
        "gsn_runtime": secrets.token_urlsafe(24),
        "gsn_taxonomy_authority": secrets.token_urlsafe(24),
    }
    with psycopg.connect(_psycopg_dsn(admin_url), autocommit=True) as connection:
        connection.execute("CREATE ROLE gsn_taxonomy_owner NOLOGIN NOINHERIT")
        for role_name, password in passwords.items():
            connection.execute(
                sql.SQL(
                    "CREATE ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE "
                    "NOREPLICATION NOBYPASSRLS NOINHERIT PASSWORD {}"
                ).format(sql.Identifier(role_name), sql.Literal(password))
            )
        connection.execute("GRANT gsn_taxonomy_owner TO gsn_migrator")
        connection.execute(
            sql.SQL("GRANT CREATE, TEMPORARY ON DATABASE {} TO gsn_migrator").format(
                sql.Identifier(database_name)
            )
        )
        connection.execute(
            sql.SQL("GRANT CREATE ON DATABASE {} TO gsn_taxonomy_owner").format(
                sql.Identifier(database_name)
            )
        )
        connection.execute("ALTER SCHEMA public OWNER TO gsn_migrator")
        connection.execute("GRANT USAGE, CREATE ON SCHEMA public TO gsn_migrator")
        connection.execute(
            "GRANT USAGE ON SCHEMA public TO gsn_runtime, gsn_taxonomy_authority"
        )
    return passwords


def _seed_business_records(migrator_url: str) -> dict[str, tuple]:
    engine = _engine(migrator_url)
    try:
        with engine.begin() as connection:
            connection.execute(
                text(
                    """
                    INSERT INTO users (id, email, hashed_password, role, gmfn_id)
                    VALUES (
                        900001, 'taxonomy-repair@example.invalid', 'synthetic',
                        'admin', 'GMFN-U-TAX-REPAIR'
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO clans (id, name, marketplace_name, invite_code)
                    VALUES (
                        900001, 'Taxonomy Repair Community',
                        'Taxonomy Repair Market', 'TAX-REPAIR'
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO marketplace_shops (
                        id, clan_id, owner_user_id, shop_name, description, is_active
                    ) VALUES (
                        900001, 900001, 900001, 'Preserved Repair Shop',
                        'Existing Shop record', true
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO marketplace_products (
                        id, clan_id, shop_id, seller_user_id, title, description,
                        visibility_mode, is_active
                    ) VALUES (
                        900001, 900001, 900001, 900001, 'Preserved Repair Product',
                        'Existing Product record', 'community_visible', true
                    )
                    """
                )
            )
        return _business_snapshot(migrator_url)
    finally:
        engine.dispose()


def _business_snapshot(database_url: str) -> dict[str, tuple]:
    engine = _engine(database_url)
    try:
        with engine.connect() as connection:
            return {
                "users": tuple(
                    connection.execute(
                        text(
                            "SELECT id, email, role, gmfn_id FROM users "
                            "WHERE id = 900001"
                        )
                    ).one()
                ),
                "clans": tuple(
                    connection.execute(
                        text(
                            "SELECT id, name, marketplace_name, invite_code FROM clans "
                            "WHERE id = 900001"
                        )
                    ).one()
                ),
                "shops": tuple(
                    connection.execute(
                        text(
                            "SELECT id, clan_id, owner_user_id, shop_name, description, is_active "
                            "FROM marketplace_shops WHERE id = 900001"
                        )
                    ).one()
                ),
                "products": tuple(
                    connection.execute(
                        text(
                            "SELECT id, clan_id, shop_id, seller_user_id, title, description, "
                            "visibility_mode, is_active FROM marketplace_products "
                            "WHERE id = 900001"
                        )
                    ).one()
                ),
            }
    finally:
        engine.dispose()


def _remove_taxonomy_installation(admin_url: str) -> None:
    engine = _engine(admin_url)
    try:
        with engine.begin() as connection:
            connection.execute(text("DROP SCHEMA gsn_taxonomy_authority CASCADE"))
            for function_name in (
                "commerce_taxonomy_release_immutable_v1()",
                "commerce_taxonomy_concept_immutable_v1()",
                "commerce_taxonomy_child_immutable_v1()",
            ):
                connection.execute(text(f"DROP FUNCTION public.{function_name} CASCADE"))
            for table_name in reversed(TABLES):
                connection.execute(text(f"DROP TABLE public.{table_name} CASCADE"))
    finally:
        engine.dispose()


def _docker(*arguments: str, timeout: int = 120) -> subprocess.CompletedProcess[str]:
    container_name = os.environ.get("GSN_TAXONOMY_REPAIR_CONTAINER_NAME", "").strip()
    if not container_name:
        raise AssertionError("Disposable repair container name is not configured")
    return subprocess.run(
        ["docker", "exec", container_name, *arguments],
        check=True,
        capture_output=True,
        text=True,
        timeout=timeout,
    )


def _backup_and_restore(source_database: str, restored_database: str) -> None:
    archive_path = f"/tmp/{source_database}.dump"
    _docker(
        "pg_dump",
        "--username=postgres",
        "--format=custom",
        "--file",
        archive_path,
        source_database,
    )
    listing = _docker("pg_restore", "--list", archive_path)
    assert "TABLE DATA public users" in listing.stdout
    assert "TABLE DATA public marketplace_shops" in listing.stdout
    _docker("createdb", "--username=postgres", restored_database)
    _docker(
        "pg_restore",
        "--username=postgres",
        "--exit-on-error",
        "--dbname",
        restored_database,
        archive_path,
        timeout=240,
    )


def _prepare_restored_database(
    admin_url: URL,
    restored_database: str,
) -> None:
    with psycopg.connect(
        _psycopg_dsn(admin_url, database=restored_database),
        autocommit=True,
    ) as connection:
        connection.execute(
            sql.SQL("GRANT CREATE, TEMPORARY ON DATABASE {} TO gsn_migrator").format(
                sql.Identifier(restored_database)
            )
        )
        connection.execute(
            sql.SQL("GRANT CREATE ON DATABASE {} TO gsn_taxonomy_owner").format(
                sql.Identifier(restored_database)
            )
        )
        connection.execute("ALTER SCHEMA public OWNER TO postgres")
        connection.execute("REVOKE ALL ON SCHEMA public FROM gsn_migrator")
        connection.execute("GRANT USAGE, CREATE ON SCHEMA public TO gsn_migrator")
        connection.execute(
            "GRANT USAGE, CREATE ON SCHEMA public TO gsn_taxonomy_owner"
        )
        connection.execute(
            "GRANT USAGE ON SCHEMA public TO gsn_runtime, gsn_taxonomy_authority"
        )
        for table_name in ("users", "marketplace_shops", "marketplace_products"):
            connection.execute(
                sql.SQL("ALTER TABLE public.{} OWNER TO postgres").format(
                    sql.Identifier(table_name)
                )
            )
            connection.execute(
                sql.SQL("GRANT SELECT ON TABLE public.{} TO gsn_migrator").format(
                    sql.Identifier(table_name)
                )
            )
            connection.execute(
                sql.SQL(
                    "REVOKE REFERENCES ON TABLE public.{} FROM gsn_migrator"
                ).format(sql.Identifier(table_name))
            )


def _grant_schema_options(admin_url: str) -> None:
    engine = _engine(admin_url)
    try:
        with engine.begin() as connection:
            connection.execute(
                text(
                    "GRANT USAGE, CREATE ON SCHEMA public "
                    "TO gsn_migrator WITH GRANT OPTION"
                )
            )
    finally:
        engine.dispose()


def _grant_legacy_references(admin_url: str) -> None:
    engine = _engine(admin_url)
    try:
        with engine.begin() as connection:
            connection.execute(
                text(
                    "GRANT REFERENCES ON TABLE users, marketplace_shops, "
                    "marketplace_products TO gsn_migrator"
                )
            )
    finally:
        engine.dispose()


def _verify_failed_preflight(
    migrator_url: str,
    expected_business_records: dict[str, tuple],
    message: str,
) -> None:
    engine = _engine(migrator_url)
    try:
        with pytest.raises(RuntimeError, match=message):
            with engine.begin() as connection:
                _upgrade(connection, "head")
        with engine.connect() as connection:
            assert (
                connection.execute(
                    text("SELECT version_num FROM alembic_version")
                ).scalar_one()
                == PARENT_REVISION
            )
            target_count = connection.execute(
                text(
                    """
                    SELECT COUNT(*)
                    FROM pg_class table_record
                    JOIN pg_namespace schema_record
                      ON schema_record.oid = table_record.relnamespace
                    WHERE schema_record.nspname = 'public'
                      AND table_record.relkind IN ('r', 'p')
                      AND table_record.relname = ANY(:table_names)
                    """
                ),
                {"table_names": list(TABLES)},
            ).scalar_one()
            assert target_count == 0
            assert (
                connection.execute(
                    text("SELECT to_regnamespace('gsn_taxonomy_authority')")
                ).scalar_one()
                is None
            )
    finally:
        engine.dispose()
    assert _business_snapshot(migrator_url) == expected_business_records


def _verify_repaired_schema(migrator_url: str) -> None:
    engine = _engine(migrator_url)
    try:
        with engine.connect() as connection:
            revision = connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
            assert revision == REPAIR_REVISION
            table_count = connection.execute(
                text(
                    """
                    SELECT COUNT(*)
                    FROM pg_class table_record
                    JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
                    WHERE schema_record.nspname = 'public'
                      AND table_record.relkind IN ('r', 'p')
                      AND table_record.relname = ANY(:table_names)
                    """
                ),
                {"table_names": list(TABLES)},
            ).scalar_one()
            assert table_count == 10
            index_count = connection.execute(
                text(
                    """
                    SELECT COUNT(*) FROM pg_indexes
                    WHERE schemaname = 'public' AND tablename = ANY(:table_names)
                    """
                ),
                {"table_names": list(TABLES)},
            ).scalar_one()
            assert index_count == 89
            constraint_count = connection.execute(
                text(
                    """
                    SELECT COUNT(*)
                    FROM pg_constraint constraint_record
                    JOIN pg_class table_record ON table_record.oid = constraint_record.conrelid
                    JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
                    WHERE schema_record.nspname = 'public'
                      AND table_record.relname = ANY(:table_names)
                      AND (constraint_record.conname LIKE 'ck_%' OR constraint_record.conname LIKE 'uq_%')
                    """
                ),
                {"table_names": list(TABLES)},
            ).scalar_one()
            assert constraint_count == 34
            owners = connection.execute(
                text(
                    """
                    SELECT DISTINCT tableowner FROM pg_tables
                    WHERE schemaname = 'public' AND tablename = ANY(:table_names)
                    """
                ),
                {"table_names": list(TABLES)},
            ).scalars().all()
            assert owners == ["gsn_taxonomy_owner"]
            function_count = connection.execute(
                text(
                    """
                    SELECT COUNT(*)
                    FROM pg_proc function_record
                    JOIN pg_namespace schema_record ON schema_record.oid = function_record.pronamespace
                    WHERE schema_record.nspname = 'gsn_taxonomy_authority'
                    """
                )
            ).scalar_one()
            assert function_count == 8
            trigger_count = connection.execute(
                text(
                    """
                    SELECT COUNT(*)
                    FROM pg_trigger trigger_record
                    JOIN pg_class table_record ON table_record.oid = trigger_record.tgrelid
                    JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
                    WHERE schema_record.nspname = 'public'
                      AND NOT trigger_record.tgisinternal
                      AND trigger_record.tgname LIKE 'trg_commerce_taxonomy_%_authority_v1'
                    """
                )
            ).scalar_one()
            assert trigger_count == 5
    finally:
        engine.dispose()


def _verify_application_startup(runtime_url: str) -> None:
    environment = os.environ.copy()
    environment.update(
        {
            "DATABASE_URL": runtime_url,
            "GMFN_AUTO_CREATE_SCHEMA": "0",
            "GMFN_DEV_MODE": "0",
            "GSN_COMMERCE_TAXONOMY_OWNER_API_ENABLED": "false",
            "GSN_COMMERCE_TAXONOMY_ADMIN_API_ENABLED": "false",
            "GSN_COMMERCE_TAXONOMY_PUBLICATION_ENABLED": "false",
            "GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED": "false",
        }
    )
    result = subprocess.run(
        [
            sys.executable,
            "-c",
            "from fastapi.testclient import TestClient; "
            "from app.main import app; "
            "response = TestClient(app).get('/health'); "
            "assert response.status_code == 200, response.text",
        ],
        cwd=Path(__file__).resolve().parents[1],
        env=environment,
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert result.returncode == 0, result.stdout + result.stderr


def test_repair_restored_drift_clone_preserves_records_and_fails_closed() -> None:
    raw_admin_url = os.environ.get("GSN_TAXONOMY_REPAIR_PROOF_ADMIN_URL", "").strip()
    if not raw_admin_url:
        pytest.skip("Disposable PostgreSQL repair proof URL is not configured")
    admin_url = make_url(raw_admin_url)
    source_database = str(admin_url.database or "")
    if admin_url.host not in {"127.0.0.1", "localhost", "::1"}:
        raise AssertionError("Repair proof refuses non-local PostgreSQL hosts")
    if not source_database.startswith(DISPOSABLE_DATABASE_PREFIX):
        raise AssertionError("Repair proof refuses a database without the disposable prefix")

    passwords = _create_roles(admin_url, source_database)
    source_migrator_url = _driver_url(
        admin_url,
        database=source_database,
        username="gsn_migrator",
        password=passwords["gsn_migrator"],
    )
    source_admin_url = _driver_url(
        admin_url,
        database=source_database,
        username=str(admin_url.username),
        password=str(admin_url.password),
    )
    engine = _engine(source_migrator_url)
    try:
        with engine.begin() as connection:
            _upgrade(connection, PARENT_REVISION)
    finally:
        engine.dispose()
    expected_business_records = _seed_business_records(source_migrator_url)
    _remove_taxonomy_installation(source_admin_url)

    restored_database = f"{source_database}_restored"
    _backup_and_restore(source_database, restored_database)
    _prepare_restored_database(admin_url, restored_database)
    restored_migrator_url = _driver_url(
        admin_url,
        database=restored_database,
        username="gsn_migrator",
        password=passwords["gsn_migrator"],
    )
    restored_runtime_url = _driver_url(
        admin_url,
        database=restored_database,
        username="gsn_runtime",
        password=passwords["gsn_runtime"],
    )
    assert _business_snapshot(restored_migrator_url) == expected_business_records

    restored_admin_url = _driver_url(
        admin_url,
        database=restored_database,
        username=str(admin_url.username),
        password=str(admin_url.password),
    )
    clone_identity = CloneIdentity.from_mapping(
        {
            "clone_id": "dpg-localrepair00000000001",
            "environment_id": "evm-localrepair00000000001",
            "internal_hostname": str(admin_url.host),
            "database_name": restored_database,
            "expected_revision": PARENT_REVISION,
            "candidate_sha": "a" * 40,
            "production_hostname_sha256": hostname_sha256("production.invalid"),
        }
    )
    verifier_environment = {
        "GSN_COMMERCE_TAXONOMY_OWNER_API_ENABLED": "false",
        "GSN_COMMERCE_TAXONOMY_ADMIN_API_ENABLED": "false",
        "GSN_COMMERCE_TAXONOMY_PUBLICATION_ENABLED": "false",
        "GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED": "false",
    }
    before_report = verify_clone(
        database_url=restored_admin_url,
        identity=clone_identity,
        phase="before",
        actual_clone_id=clone_identity.clone_id,
        actual_environment_id=clone_identity.environment_id,
        actual_candidate_sha=clone_identity.candidate_sha,
        environment=verifier_environment,
    )
    _verify_failed_preflight(
        restored_migrator_url,
        expected_business_records,
        "missing required grant options on schema public",
    )
    _grant_schema_options(restored_admin_url)
    _verify_failed_preflight(
        restored_migrator_url,
        expected_business_records,
        "missing REFERENCES on required legacy tables",
    )
    _grant_legacy_references(restored_admin_url)

    restored_engine = _engine(restored_migrator_url)
    try:
        with restored_engine.begin() as connection:
            _upgrade(connection, "head")
    finally:
        restored_engine.dispose()
    _verify_repaired_schema(restored_migrator_url)
    assert _business_snapshot(restored_migrator_url) == expected_business_records
    _verify_application_startup(restored_runtime_url)

    repaired_identity = CloneIdentity.from_mapping(
        {**clone_identity.__dict__, "expected_revision": REPAIR_REVISION}
    )
    after_report = verify_clone(
        database_url=restored_admin_url,
        identity=repaired_identity,
        phase="after",
        actual_clone_id=repaired_identity.clone_id,
        actual_environment_id=repaired_identity.environment_id,
        actual_candidate_sha=repaired_identity.candidate_sha,
        baseline_fingerprints=before_report["business_fingerprints"],
        environment=verifier_environment,
    )
    assert after_report["taxonomy_inventory"]["indexes"]["count"] == 89

    admin_engine = _engine(restored_admin_url)
    try:
        with admin_engine.begin() as connection:
            connection.execute(
                text("UPDATE alembic_version SET version_num = :revision"),
                {"revision": PARENT_REVISION},
            )
            connection.execute(text("DROP TABLE marketplace_product_capabilities"))
    finally:
        admin_engine.dispose()

    restored_engine = _engine(restored_migrator_url)
    try:
        with pytest.raises(RuntimeError, match="table state is partial"):
            with restored_engine.begin() as connection:
                _upgrade(connection, "head")
        with restored_engine.connect() as connection:
            assert connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one() == PARENT_REVISION
            assert connection.execute(text("SELECT to_regclass('public.marketplace_product_capabilities')")).scalar_one() is None
    finally:
        restored_engine.dispose()
    assert _business_snapshot(restored_migrator_url) == expected_business_records
