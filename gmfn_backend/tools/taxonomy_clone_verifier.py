from __future__ import annotations

import argparse
from contextlib import contextmanager
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import sys
from typing import Any, Iterator, Mapping

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Connection
from sqlalchemy.pool import NullPool

from tools.taxonomy_clone_schema_contract import verify_repaired_schema_contract

from tools.taxonomy_clone_contract import (
    CloneIdentity,
    CloneSafetyError,
    PARENT_REVISION,
    REPAIR_REVISION,
    require_taxonomy_features_disabled,
    safe_json,
    validate_clone_target,
)


BACKEND_ROOT = Path(__file__).resolve().parents[1]
MIGRATION_PATH = BACKEND_ROOT / "alembic" / "versions" / "20261122_repair_commerce_taxonomy_installation.py"
TAXONOMY_TABLES = (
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
OWNER_ROLE = "gsn_taxonomy_owner"
MIGRATOR_ROLE = "gsn_migrator"
RUNTIME_ROLE = "gsn_runtime"
AUTHORITY_ROLE = "gsn_taxonomy_authority"
EXPECTED_ROLES = (OWNER_ROLE, MIGRATOR_ROLE, RUNTIME_ROLE, AUTHORITY_ROLE)


class CloneVerificationError(CloneSafetyError):
    pass


def _load_repair_module():
    spec = importlib.util.spec_from_file_location("gsn_taxonomy_clone_verifier_repair", MIGRATION_PATH)
    if spec is None or spec.loader is None:
        raise CloneVerificationError("Unable to load the reviewed taxonomy repair migration")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@contextmanager
def read_only_connection(database_url: str) -> Iterator[Connection]:
    engine = create_engine(
        database_url,
        poolclass=NullPool,
        connect_args={"options": "-c default_transaction_read_only=on -c statement_timeout=120000"},
    )
    try:
        with engine.connect() as connection:
            transaction = connection.begin()
            try:
                connection.execute(text("SET TRANSACTION READ ONLY"))
                read_only = str(connection.execute(text("SHOW transaction_read_only")).scalar_one()).lower()
                if read_only != "on":
                    raise CloneVerificationError("Verifier database transaction is not read-only")
                yield connection
            finally:
                transaction.rollback()
    finally:
        engine.dispose()


def _revision(connection: Connection) -> str:
    return str(connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one())


def _database_name(connection: Connection) -> str:
    return str(connection.execute(text("SELECT current_database()")).scalar_one())


def _target_tables(connection: Connection) -> set[str]:
    rows = connection.execute(
        text(
            """
            SELECT table_record.relname
            FROM pg_class table_record
            JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
            WHERE schema_record.nspname = 'public'
              AND table_record.relkind IN ('r', 'p')
              AND table_record.relname = ANY(:table_names)
            """
        ),
        {"table_names": list(TAXONOMY_TABLES)},
    )
    return {str(row[0]) for row in rows}


def _ordinary_tables(connection: Connection) -> list[str]:
    rows = connection.execute(
        text(
            """
            SELECT table_record.relname
            FROM pg_class table_record
            JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
            WHERE schema_record.nspname = 'public'
              AND table_record.relkind IN ('r', 'p')
              AND table_record.relname <> 'alembic_version'
              AND NOT (table_record.relname = ANY(:excluded_tables))
            ORDER BY table_record.relname
            """
        ),
        {"excluded_tables": list(TAXONOMY_TABLES)},
    )
    return [str(row[0]) for row in rows]


def _primary_key_columns(connection: Connection, table_name: str) -> list[str]:
    rows = connection.execute(
        text(
            """
            SELECT attribute_record.attname
            FROM pg_index index_record
            JOIN pg_class table_record ON table_record.oid = index_record.indrelid
            JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
            JOIN unnest(index_record.indkey) WITH ORDINALITY AS key_record(attnum, ordinal)
              ON true
            JOIN pg_attribute attribute_record
              ON attribute_record.attrelid = table_record.oid
             AND attribute_record.attnum = key_record.attnum
            WHERE schema_record.nspname = 'public'
              AND table_record.relname = :table_name
              AND index_record.indisprimary
            ORDER BY key_record.ordinal
            """
        ),
        {"table_name": table_name},
    )
    return [str(row[0]) for row in rows]


def business_fingerprints(connection: Connection) -> dict[str, dict[str, Any]]:
    preparer = connection.dialect.identifier_preparer
    fingerprints: dict[str, dict[str, Any]] = {}
    for table_name in _ordinary_tables(connection):
        quoted_table = preparer.quote(table_name)
        primary_keys = _primary_key_columns(connection, table_name)
        if primary_keys:
            ordering = ", ".join(f"source_row.{preparer.quote(column)}" for column in primary_keys)
        else:
            ordering = "row_to_json(source_row)::text"
        statement = text(
            f"SELECT row_to_json(source_row)::text FROM public.{quoted_table} AS source_row "
            f"ORDER BY {ordering}"
        )
        digest = hashlib.sha256()
        count = 0
        for row in connection.execution_options(stream_results=True).execute(statement):
            digest.update(str(row[0]).encode("utf-8"))
            digest.update(b"\n")
            count += 1
        fingerprints[table_name] = {
            "rows": count,
            "sha256": digest.hexdigest(),
            "primary_key": primary_keys,
        }
    return fingerprints


def _inventory_digest(rows: list[Mapping[str, Any]]) -> str:
    encoded = json.dumps(rows, sort_keys=True, separators=(",", ":"), default=str).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _post_repair_inventory(connection: Connection) -> dict[str, Any]:
    index_rows = [
        dict(row)
        for row in connection.execute(
            text(
                """
                SELECT tablename, indexname, indexdef
                FROM pg_indexes
                WHERE schemaname = 'public' AND tablename = ANY(:table_names)
                ORDER BY tablename, indexname
                """
            ),
            {"table_names": list(TAXONOMY_TABLES)},
        ).mappings()
    ]
    constraint_rows = [
        dict(row)
        for row in connection.execute(
            text(
                """
                SELECT table_record.relname AS table_name,
                       constraint_record.conname AS constraint_name,
                       constraint_record.contype AS constraint_type,
                       pg_get_constraintdef(constraint_record.oid, true) AS definition
                FROM pg_constraint constraint_record
                JOIN pg_class table_record ON table_record.oid = constraint_record.conrelid
                JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
                WHERE schema_record.nspname = 'public'
                  AND table_record.relname = ANY(:table_names)
                ORDER BY table_record.relname, constraint_record.conname
                """
            ),
            {"table_names": list(TAXONOMY_TABLES)},
        ).mappings()
    ]
    function_rows = [
        dict(row)
        for row in connection.execute(
            text(
                """
                SELECT schema_record.nspname AS schema_name,
                       function_record.proname AS function_name,
                       pg_get_function_identity_arguments(function_record.oid) AS arguments,
                       pg_get_userbyid(function_record.proowner) AS owner,
                       function_record.prosecdef AS security_definer
                FROM pg_proc function_record
                JOIN pg_namespace schema_record ON schema_record.oid = function_record.pronamespace
                WHERE schema_record.nspname IN ('public', 'gsn_taxonomy_authority')
                  AND (
                    function_record.proname LIKE 'commerce_taxonomy_%_immutable_v1'
                    OR function_record.proname = ANY(:authority_functions)
                  )
                ORDER BY schema_record.nspname, function_record.proname,
                         pg_get_function_identity_arguments(function_record.oid)
                """
            ),
            {
                "authority_functions": [
                    "canonical_release_document_v1",
                    "release_checksum_v1",
                    "validate_release_v1",
                    "publish_release_v1",
                    "withdraw_release_v1",
                    "release_child_guard_v1",
                    "concept_guard_v1",
                    "release_guard_v1",
                ]
            },
        ).mappings()
    ]
    trigger_rows = [
        dict(row)
        for row in connection.execute(
            text(
                """
                SELECT table_record.relname AS table_name,
                       trigger_record.tgname AS trigger_name,
                       pg_get_triggerdef(trigger_record.oid, true) AS definition
                FROM pg_trigger trigger_record
                JOIN pg_class table_record ON table_record.oid = trigger_record.tgrelid
                JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
                WHERE schema_record.nspname = 'public'
                  AND table_record.relname = ANY(:table_names)
                  AND NOT trigger_record.tgisinternal
                ORDER BY table_record.relname, trigger_record.tgname
                """
            ),
            {"table_names": list(TAXONOMY_TABLES)},
        ).mappings()
    ]
    return {
        "indexes": {"count": len(index_rows), "sha256": _inventory_digest(index_rows)},
        "constraints": {"count": len(constraint_rows), "sha256": _inventory_digest(constraint_rows)},
        "functions": {"count": len(function_rows), "sha256": _inventory_digest(function_rows)},
        "triggers": {"count": len(trigger_rows), "sha256": _inventory_digest(trigger_rows)},
    }


def _verify_runtime_grants(connection: Connection) -> None:
    missing_select = [
        table_name
        for table_name in TAXONOMY_TABLES
        if not bool(
            connection.execute(
                text("SELECT has_table_privilege(:role, :relation, 'SELECT')"),
                {"role": RUNTIME_ROLE, "relation": f"public.{table_name}"},
            ).scalar_one()
        )
    ]
    if missing_select:
        raise CloneVerificationError("gsn_runtime is missing taxonomy SELECT grants: " + ", ".join(missing_select))
    public_table_privileges = int(
        connection.execute(
            text(
                """
                SELECT COUNT(*)
                FROM information_schema.role_table_grants
                WHERE grantee = 'PUBLIC'
                  AND table_schema = 'public'
                  AND table_name = ANY(:table_names)
                """
            ),
            {"table_names": list(TAXONOMY_TABLES)},
        ).scalar_one()
    )
    if public_table_privileges:
        raise CloneVerificationError("PUBLIC retains taxonomy table privileges")
    if bool(connection.execute(text("SELECT has_schema_privilege('gsn_runtime', 'gsn_taxonomy_authority', 'USAGE')")).scalar_one()):
        raise CloneVerificationError("gsn_runtime must not have authority-schema usage")


def verify_clone(
    *,
    database_url: str,
    identity: CloneIdentity,
    phase: str,
    actual_clone_id: str,
    actual_environment_id: str,
    actual_candidate_sha: str,
    baseline_fingerprints: Mapping[str, Any] | None = None,
    environment: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    if phase not in {"before", "after"}:
        raise CloneVerificationError("Verifier phase must be 'before' or 'after'")
    hostname = validate_clone_target(
        database_url=database_url,
        identity=identity,
        actual_clone_id=actual_clone_id,
        actual_environment_id=actual_environment_id,
        actual_candidate_sha=actual_candidate_sha,
    )
    feature_state = require_taxonomy_features_disabled(environment)
    expected_revision = PARENT_REVISION if phase == "before" else REPAIR_REVISION
    if identity.expected_revision != expected_revision:
        raise CloneVerificationError("Clone identity manifest revision does not match verifier phase")

    repair = _load_repair_module()
    with read_only_connection(database_url) as connection:
        database_name = _database_name(connection)
        if database_name != identity.database_name:
            raise CloneVerificationError("Connected database name does not match the approved clone")
        revision = _revision(connection)
        if revision != expected_revision:
            raise CloneVerificationError(
                f"Unexpected Alembic revision: expected {expected_revision}, found {revision}"
            )
        tables = _target_tables(connection)
        inventory: dict[str, Any] | None = None
        if phase == "before":
            if tables:
                raise CloneVerificationError(
                    "Taxonomy repair target is not empty: " + ", ".join(sorted(tables))
                )
            repair._require_empty_repair_target(connection, tuple(TAXONOMY_TABLES))
        else:
            if tables != set(TAXONOMY_TABLES):
                missing = sorted(set(TAXONOMY_TABLES) - tables)
                raise CloneVerificationError("Taxonomy installation is partial: " + ", ".join(missing))
            verify_repaired_schema_contract(connection, repair)
            _verify_runtime_grants(connection)
            inventory = _post_repair_inventory(connection)

        fingerprints = business_fingerprints(connection)
        if baseline_fingerprints is not None and dict(baseline_fingerprints) != fingerprints:
            changed = sorted(
                set(baseline_fingerprints) | set(fingerprints)
            )
            changed = [name for name in changed if baseline_fingerprints.get(name) != fingerprints.get(name)]
            raise CloneVerificationError(
                "Existing business-record fingerprints changed: " + ", ".join(changed)
            )

    return {
        "status": "passed",
        "phase": phase,
        "clone_id": identity.clone_id,
        "environment_id": identity.environment_id,
        "database_name": identity.database_name,
        "internal_hostname_sha256": hashlib.sha256(hostname.encode("utf-8")).hexdigest(),
        "candidate_sha": identity.candidate_sha,
        "alembic_revision": expected_revision,
        "taxonomy_features_enabled": feature_state,
        "business_fingerprints": fingerprints,
        "taxonomy_inventory": inventory,
    }


def _load_baseline(path: str | None) -> Mapping[str, Any] | None:
    if not path:
        return None
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or not isinstance(payload.get("business_fingerprints"), dict):
        raise CloneVerificationError("Baseline report does not contain business fingerprints")
    return payload["business_fingerprints"]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Read-only verifier for a protected taxonomy repair clone")
    parser.add_argument("--phase", choices=("before", "after"), required=True)
    parser.add_argument("--identity", required=True)
    parser.add_argument("--database-url-env", default="REHEARSAL_DATABASE_URL")
    parser.add_argument("--baseline")
    parser.add_argument("--output", required=True)
    arguments = parser.parse_args(argv)
    try:
        identity = CloneIdentity.from_file(arguments.identity)
        database_url = str(os.environ.get(arguments.database_url_env, "") or "").strip()
        report = verify_clone(
            database_url=database_url,
            identity=identity,
            phase=arguments.phase,
            actual_clone_id=str(os.environ.get("REHEARSAL_CLONE_ID", "") or "").strip(),
            actual_environment_id=str(os.environ.get("REHEARSAL_ENVIRONMENT_ID", "") or "").strip(),
            actual_candidate_sha=str(os.environ.get("REHEARSAL_CANDIDATE_SHA", "") or "").strip(),
            baseline_fingerprints=_load_baseline(arguments.baseline),
        )
        Path(arguments.output).write_text(json.dumps(report, indent=2, sort_keys=True), encoding="utf-8")
        print(safe_json({key: value for key, value in report.items() if key != "business_fingerprints"}))
        return 0
    except Exception as exc:
        print(safe_json({"status": "failed", "error": str(exc)}), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
