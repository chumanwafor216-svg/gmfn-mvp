"""repair skipped commerce taxonomy installation without rewriting history

Revision ID: 20261122_taxonomy_repair
Revises: 20261121_spotlight_slice4a_completion
Create Date: 2026-11-22

This forward-only repair exists for databases that advanced past the commerce
taxonomy revisions before those revisions were inserted into the migration
graph. It reuses the reviewed foundation and authority upgrades verbatim and
refuses partial or conflicting installations.
"""

from __future__ import annotations

import hashlib
import importlib.util
from pathlib import Path
from types import ModuleType

from alembic import op
import sqlalchemy as sa


revision = "20261122_taxonomy_repair"
down_revision = "20261121_spotlight_slice4a_completion"
branch_labels = None
depends_on = None


FOUNDATION_FILENAME = "20261102_commerce_taxonomy_foundation.py"
AUTHORITY_FILENAME = "20261102_commerce_taxonomy_authority.py"
FOUNDATION_REVISION = "20261102_commerce_taxonomy"
AUTHORITY_REVISION = "20261102_taxonomy_authority"
REVIEWED_SHA256 = {
    FOUNDATION_FILENAME: "157437d8caa167efafea4dafa0ab263bd045fd2b541c77a56d28450f791ad388",
    AUTHORITY_FILENAME: "0e17ddf0a7c8ee3b82ad5efbd12ebe744412d580f24175b0e39bc090d908cdf7",
}

PUBLIC_FUNCTIONS = (
    "commerce_taxonomy_child_immutable_v1",
    "commerce_taxonomy_concept_immutable_v1",
    "commerce_taxonomy_release_immutable_v1",
)

AUTHORITY_FUNCTIONS = (
    "canonical_release_document_v1",
    "release_checksum_v1",
    "validate_release_v1",
    "publish_release_v1",
    "withdraw_release_v1",
    "release_child_guard_v1",
    "concept_guard_v1",
    "release_guard_v1",
)

AUTHORITY_TRIGGERS = (
    "trg_commerce_taxonomy_concept_versions_authority_v1",
    "trg_commerce_taxonomy_terms_authority_v1",
    "trg_commerce_taxonomy_redirects_authority_v1",
    "trg_commerce_taxonomy_concepts_authority_v1",
    "trg_commerce_taxonomy_releases_authority_v1",
)

EXPECTED_INDEX_COUNT = 89
EXPECTED_NAMED_CONSTRAINT_COUNT = 34
LEGACY_REFERENCE_TABLES = (
    "users",
    "marketplace_shops",
    "marketplace_products",
)


def _load_reviewed_revision(filename: str, expected_revision: str) -> ModuleType:
    path = Path(__file__).resolve().with_name(filename)
    actual_hash = hashlib.sha256(path.read_bytes()).hexdigest()
    expected_hash = REVIEWED_SHA256[filename]
    if actual_hash != expected_hash:
        raise RuntimeError(
            f"Reviewed migration content mismatch for {filename}: "
            f"expected SHA-256 {expected_hash}, found {actual_hash}"
        )
    spec = importlib.util.spec_from_file_location(
        f"gsn_reviewed_{expected_revision}",
        path,
    )
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load reviewed migration {filename}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    if getattr(module, "revision", None) != expected_revision:
        raise RuntimeError(
            f"Reviewed migration identity mismatch for {filename}: "
            f"expected {expected_revision!r}, found {getattr(module, 'revision', None)!r}"
        )
    return module


def _existing_relations(bind, table_names: tuple[str, ...]) -> set[str]:
    rows = bind.execute(
        sa.text(
            """
            SELECT table_record.relname
            FROM pg_class table_record
            JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
            WHERE schema_record.nspname = 'public'
              AND table_record.relkind IN ('r', 'p')
              AND table_record.relname = ANY(:table_names)
            """
        ),
        {"table_names": list(table_names)},
    )
    return {str(row[0]) for row in rows}


def _conflicting_index_names(bind) -> set[str]:
    rows = bind.execute(
        sa.text(
            """
            SELECT indexname
            FROM pg_indexes
            WHERE schemaname = 'public'
              AND (
                    indexname LIKE 'ix_commerce_taxonomy_%'
                 OR indexname LIKE 'ix_marketplace_shop_capabilit%'
                 OR indexname LIKE 'ix_marketplace_product_capabilit%'
                 OR indexname LIKE 'uq_commerce_taxonomy_%'
                 OR indexname LIKE 'uq_marketplace_shop_capabilit%'
                 OR indexname LIKE 'uq_marketplace_product_capabilit%'
              )
            """
        )
    )
    return {str(row[0]) for row in rows}


def _conflicting_trigger_names(bind) -> set[str]:
    rows = bind.execute(
        sa.text(
            """
            SELECT trigger_record.tgname
            FROM pg_trigger trigger_record
            JOIN pg_class table_record ON table_record.oid = trigger_record.tgrelid
            JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
            WHERE schema_record.nspname = 'public'
              AND NOT trigger_record.tgisinternal
              AND trigger_record.tgname LIKE 'trg_commerce_taxonomy_%'
            """
        )
    )
    return {str(row[0]) for row in rows}


def _existing_public_function_names(bind) -> set[str]:
    rows = bind.execute(
        sa.text(
            """
            SELECT function_record.proname
            FROM pg_proc function_record
            JOIN pg_namespace schema_record ON schema_record.oid = function_record.pronamespace
            WHERE schema_record.nspname = 'public'
              AND function_record.proname = ANY(:function_names)
            """
        ),
        {"function_names": list(PUBLIC_FUNCTIONS)},
    )
    return {str(row[0]) for row in rows}


def _authority_schema_exists(bind) -> bool:
    return bool(
        bind.execute(
            sa.text(
                "SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'gsn_taxonomy_authority')"
            )
        ).scalar_one()
    )


def _require_empty_repair_target(bind, table_names: tuple[str, ...]) -> None:
    conflicts: list[str] = []
    if _authority_schema_exists(bind):
        conflicts.append("schema gsn_taxonomy_authority")
    public_functions = _existing_public_function_names(bind)
    if public_functions:
        conflicts.append("public functions " + ", ".join(sorted(public_functions)))
    indexes = _conflicting_index_names(bind)
    if indexes:
        conflicts.append("indexes " + ", ".join(sorted(indexes)))
    triggers = _conflicting_trigger_names(bind)
    if triggers:
        conflicts.append("triggers " + ", ".join(sorted(triggers)))
    sequences = {
        str(row[0])
        for row in bind.execute(
            sa.text(
                """
                SELECT sequence_name
                FROM information_schema.sequences
                WHERE sequence_schema = 'public'
                  AND sequence_name = ANY(:sequence_names)
                """
            ),
            {"sequence_names": [f"{table_name}_id_seq" for table_name in table_names]},
        )
    }
    if sequences:
        conflicts.append("sequences " + ", ".join(sorted(sequences)))
    if conflicts:
        raise RuntimeError(
            "Commerce taxonomy repair refused because a partial installation exists: "
            + "; ".join(conflicts)
        )


def _schema_privilege_is_grantable(bind, privilege: str) -> bool:
    query = sa.text(
        """
        SELECT pg_get_userbyid(schema_record.nspowner) = current_user
            OR EXISTS (
                SELECT 1
                FROM aclexplode(
                    COALESCE(
                        schema_record.nspacl,
                        acldefault('n', schema_record.nspowner)
                    )
                ) AS access_record
                WHERE access_record.grantee = (
                    SELECT role_record.oid
                    FROM pg_roles role_record
                    WHERE role_record.rolname = current_user
                )
                  AND access_record.privilege_type = :privilege
                  AND access_record.is_grantable
            )
        FROM pg_namespace schema_record
        WHERE schema_record.nspname = 'public'
        """
    )
    return bool(bind.execute(query, {"privilege": privilege}).scalar_one())


def _require_privilege_preflight(bind, authority: ModuleType) -> None:
    current_user = str(bind.execute(sa.text("SELECT current_user")).scalar_one())
    if current_user != authority.MIGRATOR_ROLE:
        raise RuntimeError("Commerce taxonomy repair must run as gsn_migrator")

    missing_database_privileges = [
        privilege
        for privilege in ("CONNECT", "CREATE", "TEMPORARY")
        if not bool(
            bind.execute(
                sa.text(
                    "SELECT has_database_privilege("
                    "current_user, current_database(), :privilege)"
                ),
                {"privilege": privilege},
            ).scalar_one()
        )
    ]
    if missing_database_privileges:
        raise RuntimeError(
            "gsn_migrator is missing required database privileges: "
            + ", ".join(missing_database_privileges)
        )

    missing_schema_privileges = [
        privilege
        for privilege in ("USAGE", "CREATE")
        if not bool(
            bind.execute(
                sa.text(
                    "SELECT has_schema_privilege("
                    "current_user, 'public', :privilege)"
                ),
                {"privilege": privilege},
            ).scalar_one()
        )
    ]
    if missing_schema_privileges:
        raise RuntimeError(
            "gsn_migrator is missing required privileges on schema public: "
            + ", ".join(missing_schema_privileges)
        )

    missing_schema_grant_options = [
        privilege
        for privilege in ("USAGE", "CREATE")
        if not _schema_privilege_is_grantable(bind, privilege)
    ]
    if missing_schema_grant_options:
        raise RuntimeError(
            "gsn_migrator is missing required grant options on schema public: "
            + ", ".join(missing_schema_grant_options)
        )

    missing_role_schema_privileges: list[str] = []
    for role_name, privileges in (
        (authority.OWNER_ROLE, ("USAGE", "CREATE")),
        (authority.RUNTIME_ROLE, ("USAGE",)),
        (authority.AUTHORITY_ROLE, ("USAGE",)),
    ):
        for privilege in privileges:
            has_privilege = bool(
                bind.execute(
                    sa.text(
                        "SELECT has_schema_privilege("
                        ":role_name, 'public', :privilege)"
                    ),
                    {"role_name": role_name, "privilege": privilege},
                ).scalar_one()
            )
            if not has_privilege:
                missing_role_schema_privileges.append(f"{role_name}:{privilege}")
    if missing_role_schema_privileges:
        raise RuntimeError(
            "Commerce taxonomy roles are missing required schema public privileges: "
            + ", ".join(missing_role_schema_privileges)
        )

    missing_reference_tables = [
        table_name
        for table_name in LEGACY_REFERENCE_TABLES
        if not bool(
            bind.execute(
                sa.text("SELECT to_regclass(:relation_name) IS NOT NULL"),
                {"relation_name": f"public.{table_name}"},
            ).scalar_one()
        )
    ]
    if missing_reference_tables:
        raise RuntimeError(
            "Commerce taxonomy repair requires existing referenced tables: "
            + ", ".join(missing_reference_tables)
        )

    missing_reference_privileges = [
        table_name
        for table_name in LEGACY_REFERENCE_TABLES
        if not bool(
            bind.execute(
                sa.text(
                    "SELECT has_table_privilege("
                    "current_user, :relation_name, 'REFERENCES')"
                ),
                {"relation_name": f"public.{table_name}"},
            ).scalar_one()
        )
    ]
    if missing_reference_privileges:
        raise RuntimeError(
            "gsn_migrator is missing REFERENCES on required legacy tables: "
            + ", ".join(missing_reference_privileges)
        )


def _verify_complete_installation(bind, authority: ModuleType) -> None:
    table_names = tuple(authority.TAXONOMY_TABLES)
    existing_tables = _existing_relations(bind, table_names)
    if existing_tables != set(table_names):
        missing = sorted(set(table_names) - existing_tables)
        raise RuntimeError(
            "Commerce taxonomy installation is incomplete; missing tables: "
            + ", ".join(missing)
        )
    authority._require_role_contract(bind)
    if not _authority_schema_exists(bind):
        raise RuntimeError("Commerce taxonomy authority schema is missing")
    schema_owner = str(
        bind.execute(
            sa.text(
                """
                SELECT pg_get_userbyid(nspowner)
                FROM pg_namespace
                WHERE nspname = 'gsn_taxonomy_authority'
                """
            )
        ).scalar_one()
    )
    if schema_owner != authority.OWNER_ROLE:
        raise RuntimeError(
            "Commerce taxonomy authority schema owner mismatch: "
            f"expected {authority.OWNER_ROLE}, found {schema_owner}"
        )
    table_owners = {
        str(row[0]): str(row[1])
        for row in bind.execute(
            sa.text(
                """
                SELECT tablename, tableowner
                FROM pg_tables
                WHERE schemaname = 'public'
                  AND tablename = ANY(:table_names)
                """
            ),
            {"table_names": list(table_names)},
        )
    }
    wrong_owners = {
        table_name: table_owners.get(table_name)
        for table_name in table_names
        if table_owners.get(table_name) != authority.OWNER_ROLE
    }
    if wrong_owners:
        raise RuntimeError(f"Commerce taxonomy table owner mismatch: {wrong_owners}")
    public_functions = _existing_public_function_names(bind)
    if public_functions != set(PUBLIC_FUNCTIONS):
        raise RuntimeError(
            "Commerce taxonomy immutable functions are incomplete: "
            + ", ".join(sorted(set(PUBLIC_FUNCTIONS) - public_functions))
        )
    authority_functions = {
        str(row[0])
        for row in bind.execute(
            sa.text(
                """
                SELECT function_record.proname
                FROM pg_proc function_record
                JOIN pg_namespace schema_record ON schema_record.oid = function_record.pronamespace
                WHERE schema_record.nspname = 'gsn_taxonomy_authority'
                  AND function_record.proname = ANY(:function_names)
                """
            ),
            {"function_names": list(AUTHORITY_FUNCTIONS)},
        )
    }
    if authority_functions != set(AUTHORITY_FUNCTIONS):
        raise RuntimeError(
            "Commerce taxonomy authority functions are incomplete: "
            + ", ".join(sorted(set(AUTHORITY_FUNCTIONS) - authority_functions))
        )
    triggers = {
        str(row[0])
        for row in bind.execute(
            sa.text(
                """
                SELECT trigger_record.tgname
                FROM pg_trigger trigger_record
                JOIN pg_class table_record ON table_record.oid = trigger_record.tgrelid
                JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
                WHERE schema_record.nspname = 'public'
                  AND NOT trigger_record.tgisinternal
                  AND trigger_record.tgname = ANY(:trigger_names)
                """
            ),
            {"trigger_names": list(AUTHORITY_TRIGGERS)},
        )
    }
    if triggers != set(AUTHORITY_TRIGGERS):
        raise RuntimeError(
            "Commerce taxonomy authority triggers are incomplete: "
            + ", ".join(sorted(set(AUTHORITY_TRIGGERS) - triggers))
        )
    index_count = int(
        bind.execute(
            sa.text(
                """
                SELECT COUNT(*)
                FROM pg_indexes
                WHERE schemaname = 'public'
                  AND tablename = ANY(:table_names)
                """
            ),
            {"table_names": list(table_names)},
        ).scalar_one()
    )
    if index_count != EXPECTED_INDEX_COUNT:
        raise RuntimeError(
            "Commerce taxonomy index count mismatch: "
            f"expected {EXPECTED_INDEX_COUNT}, found {index_count}"
        )
    named_constraint_count = int(
        bind.execute(
            sa.text(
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
            {"table_names": list(table_names)},
        ).scalar_one()
    )
    if named_constraint_count != EXPECTED_NAMED_CONSTRAINT_COUNT:
        raise RuntimeError(
            "Commerce taxonomy named constraint count mismatch: "
            f"expected {EXPECTED_NAMED_CONSTRAINT_COUNT}, found {named_constraint_count}"
        )


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    foundation = _load_reviewed_revision(FOUNDATION_FILENAME, FOUNDATION_REVISION)
    authority = _load_reviewed_revision(AUTHORITY_FILENAME, AUTHORITY_REVISION)
    table_names = tuple(authority.TAXONOMY_TABLES)
    existing_tables = _existing_relations(bind, table_names)
    if existing_tables == set(table_names):
        _verify_complete_installation(bind, authority)
        return
    if existing_tables:
        present = ", ".join(sorted(existing_tables))
        missing = ", ".join(sorted(set(table_names) - existing_tables))
        raise RuntimeError(
            "Commerce taxonomy repair refused because table state is partial; "
            f"present: {present}; missing: {missing}"
        )
    _require_empty_repair_target(bind, table_names)
    authority._require_role_contract(bind)
    _require_privilege_preflight(bind, authority)
    foundation.upgrade()
    authority.upgrade()
    _verify_complete_installation(bind, authority)


def downgrade() -> None:
    raise RuntimeError(
        "Commerce taxonomy repair is forward-only. Restore the verified pre-repair backup "
        "or point-in-time recovery database; the historical authority downgrade is not safe."
    )
