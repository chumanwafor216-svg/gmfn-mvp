from __future__ import annotations

from importlib import import_module
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import time

import pytest
from alembic import command
from sqlalchemy import text


authority = import_module("test_commerce_taxonomy_postgresql_authority")
proof_database = authority.proof_database
ProofDatabase = authority.ProofDatabase
_engine = authority._engine
_insert_valid_draft = authority._insert_valid_draft
_assert_role = authority._assert_role

OLD_HEAD = "20261211_message_receipts"
RECONCILIATION_REVISION = "20261212_taxonomy_reconciliation"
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


def _load_reconciliation():
    path = (
        Path(__file__).resolve().parents[1]
        / "alembic"
        / "versions"
        / "20261212_taxonomy_reconciliation.py"
    )
    spec = spec_from_file_location("_gsn_taxonomy_reconciliation_test", path)
    if spec is None or spec.loader is None:
        raise RuntimeError("Unable to load reconciliation migration")
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _alembic_config(connection):
    from alembic.config import Config

    backend_root = Path(__file__).resolve().parents[1]
    config = Config(str(backend_root / "alembic.ini"))
    config.set_main_option("script_location", str(backend_root / "alembic"))
    config.attributes["connection"] = connection
    return config


def _set_revision(proof: ProofDatabase, revision: str) -> None:
    engine = _engine(proof.admin_url)
    try:
        with engine.begin() as connection:
            connection.execute(
                text("UPDATE alembic_version SET version_num = :revision"),
                {"revision": revision},
            )
    finally:
        engine.dispose()


def _drop_reconciled_layer(proof: ProofDatabase) -> None:
    engine = _engine(proof.admin_url)
    try:
        with engine.begin() as connection:
            connection.execute(text("DROP SCHEMA IF EXISTS gsn_taxonomy_authority CASCADE"))
            for function_name in (
                "commerce_taxonomy_child_immutable_v1",
                "commerce_taxonomy_concept_immutable_v1",
                "commerce_taxonomy_release_immutable_v1",
            ):
                connection.execute(
                    text(f"DROP FUNCTION IF EXISTS public.{function_name}() CASCADE")
                )
            for table_name in TABLES:
                connection.execute(text(f"DROP TABLE IF EXISTS public.{table_name} CASCADE"))
    finally:
        engine.dispose()


def _record_counts(proof: ProofDatabase) -> dict[str, int]:
    engine = _engine(proof.admin_url)
    try:
        with engine.connect() as connection:
            return {
                table_name: int(
                    connection.execute(text(f"SELECT COUNT(*) FROM public.{table_name}"))
                    .scalar_one()
                )
                for table_name in ("users", "clans", "marketplace_shops", "marketplace_products")
            }
    finally:
        engine.dispose()


def _assert_reconciled(proof: ProofDatabase) -> None:
    engine = _engine(proof.admin_url)
    try:
        with engine.connect() as connection:
            assert all(
                connection.execute(
                    text("SELECT to_regclass(:name) IS NOT NULL"),
                    {"name": f"public.{table_name}"},
                ).scalar_one()
                for table_name in TABLES
            )
            assert connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one() == RECONCILIATION_REVISION
            assert connection.execute(
                text(
                    "SELECT COUNT(*) FROM pg_class table_row "
                    "JOIN pg_namespace namespace_row ON namespace_row.oid = table_row.relnamespace "
                    "WHERE namespace_row.nspname = 'public' "
                    "AND table_row.relname LIKE 'commerce_taxonomy_%' "
                    "AND table_row.relkind = 'S'"
                )
            ).scalar_one() >= 6
            assert connection.execute(
                text(
                    "SELECT COUNT(*) FROM pg_proc function_row "
                    "JOIN pg_namespace namespace_row ON namespace_row.oid = function_row.pronamespace "
                    "WHERE namespace_row.nspname = 'gsn_taxonomy_authority'"
                )
            ).scalar_one() >= 8
            assert connection.execute(
                text(
                    "SELECT COUNT(*) FROM pg_trigger trigger_row "
                    "WHERE trigger_row.tgname LIKE '%_authority_v1' "
                    "AND NOT trigger_row.tgisinternal"
                )
            ).scalar_one() == 5
    finally:
        engine.dispose()


def _run_upgrade(proof: ProofDatabase) -> None:
    engine = _engine(proof.migrator_url)
    try:
        with engine.begin() as connection:
            command.upgrade(_alembic_config(connection), RECONCILIATION_REVISION)
    finally:
        engine.dispose()


def test_reconciliation_repairs_schema_preserves_records_and_repeats_safely(
    proof_database: ProofDatabase,
) -> None:
    before = _record_counts(proof_database)
    _drop_reconciled_layer(proof_database)
    _set_revision(proof_database, OLD_HEAD)

    started = time.perf_counter()
    _run_upgrade(proof_database)
    duration = time.perf_counter() - started
    print(f"REPAIR_DURATION_SECONDS {duration:.3f}")

    _assert_reconciled(proof_database)
    assert _record_counts(proof_database) == before

    _insert_valid_draft(proof_database, suffix="RECONCILIATION", version_number=201)
    authority_engine = _engine(proof_database.authority_url)
    try:
        with authority_engine.begin() as connection:
            _assert_role(connection, "gsn_taxonomy_authority")
            status = connection.execute(
                text(
                    "SELECT release_status FROM gsn_taxonomy_authority.publish_release_v1("
                    ":public_id, 1)"
                ),
                {"public_id": "GSN-TAX-R-RECONCILIATION"},
            ).scalar_one()
            assert status == "published"
    finally:
        authority_engine.dispose()

    _set_revision(proof_database, OLD_HEAD)
    _run_upgrade(proof_database)
    _assert_reconciled(proof_database)


def test_reconciliation_failure_rolls_back_and_repair_recovers(
    proof_database: ProofDatabase,
) -> None:
    before = _record_counts(proof_database)
    _drop_reconciled_layer(proof_database)
    _set_revision(proof_database, OLD_HEAD)

    admin_engine = _engine(proof_database.admin_url)
    try:
        with admin_engine.begin() as connection:
            connection.execute(text("REVOKE gsn_taxonomy_owner FROM gsn_migrator"))
    finally:
        admin_engine.dispose()

    with pytest.raises(Exception, match="SET ROLE|role contract|permission"):
        _run_upgrade(proof_database)
    assert _record_counts(proof_database) == before

    admin_engine = _engine(proof_database.admin_url)
    try:
        with admin_engine.begin() as connection:
            connection.execute(text("GRANT gsn_taxonomy_owner TO gsn_migrator"))
    finally:
        admin_engine.dispose()

    _run_upgrade(proof_database)
    _assert_reconciled(proof_database)
    assert _record_counts(proof_database) == before

    admin_engine = _engine(proof_database.admin_url)
    try:
        with admin_engine.begin() as connection:
            connection.execute(text("DROP TABLE public.commerce_taxonomy_terms CASCADE"))
    finally:
        admin_engine.dispose()
    _set_revision(proof_database, OLD_HEAD)
    with pytest.raises(RuntimeError, match="foundation is partial"):
        _run_upgrade(proof_database)
    assert _record_counts(proof_database) == before
