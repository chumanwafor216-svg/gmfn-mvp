from __future__ import annotations

from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Connection


def verify_repaired_schema_contract(connection: Connection, repair: Any) -> None:
    tables = (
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
    owners = {
        str(row[0])
        for row in connection.execute(
            text(
                """
                SELECT DISTINCT tableowner
                FROM pg_tables
                WHERE schemaname = 'public' AND tablename = ANY(:table_names)
                """
            ),
            {"table_names": list(tables)},
        )
    }
    if owners != {"gsn_taxonomy_owner"}:
        raise RuntimeError("Commerce taxonomy table ownership mismatch")

    index_count = int(
        connection.execute(
            text(
                "SELECT COUNT(*) FROM pg_indexes "
                "WHERE schemaname = 'public' AND tablename = ANY(:table_names)"
            ),
            {"table_names": list(tables)},
        ).scalar_one()
    )
    if index_count != int(repair.EXPECTED_INDEX_COUNT):
        raise RuntimeError(
            f"Commerce taxonomy index inventory mismatch: expected {repair.EXPECTED_INDEX_COUNT}, found {index_count}"
        )

    named_constraint_count = int(
        connection.execute(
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
            {"table_names": list(tables)},
        ).scalar_one()
    )
    if named_constraint_count != int(repair.EXPECTED_NAMED_CONSTRAINT_COUNT):
        raise RuntimeError(
            "Commerce taxonomy named-constraint inventory mismatch: "
            f"expected {repair.EXPECTED_NAMED_CONSTRAINT_COUNT}, found {named_constraint_count}"
        )

    role_rows = connection.execute(
        text(
            """
            SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole,
                   rolreplication, rolbypassrls
            FROM pg_roles
            WHERE rolname = ANY(:role_names)
            """
        ),
        {
            "role_names": [
                "gsn_taxonomy_owner",
                "gsn_migrator",
                "gsn_runtime",
                "gsn_taxonomy_authority",
            ]
        },
    ).mappings()
    roles = {str(row["rolname"]): row for row in role_rows}
    if set(roles) != {
        "gsn_taxonomy_owner",
        "gsn_migrator",
        "gsn_runtime",
        "gsn_taxonomy_authority",
    }:
        raise RuntimeError("Commerce taxonomy authority role inventory mismatch")
    if bool(roles["gsn_taxonomy_owner"]["rolcanlogin"]):
        raise RuntimeError("gsn_taxonomy_owner must remain NOLOGIN")
    for role_name in ("gsn_migrator", "gsn_runtime", "gsn_taxonomy_authority"):
        role = roles[role_name]
        if not bool(role["rolcanlogin"]):
            raise RuntimeError(f"{role_name} must remain LOGIN")
        if any(bool(role[key]) for key in ("rolsuper", "rolcreatedb", "rolcreaterole", "rolreplication", "rolbypassrls")):
            raise RuntimeError(f"{role_name} has prohibited database-wide privileges")

    function_rows = connection.execute(
        text(
            """
            SELECT schema_record.nspname AS schema_name,
                   function_record.proname AS function_name,
                   pg_get_userbyid(function_record.proowner) AS owner,
                   function_record.prosecdef AS security_definer
            FROM pg_proc function_record
            JOIN pg_namespace schema_record ON schema_record.oid = function_record.pronamespace
            WHERE (schema_record.nspname = 'public' AND function_record.proname = ANY(:public_functions))
               OR (schema_record.nspname = 'gsn_taxonomy_authority' AND function_record.proname = ANY(:authority_functions))
            """
        ),
        {
            "public_functions": list(repair.PUBLIC_FUNCTIONS),
            "authority_functions": list(repair.AUTHORITY_FUNCTIONS),
        },
    ).mappings()
    functions = {(str(row["schema_name"]), str(row["function_name"])): row for row in function_rows}
    expected_functions = {
        *(("public", name) for name in repair.PUBLIC_FUNCTIONS),
        *(("gsn_taxonomy_authority", name) for name in repair.AUTHORITY_FUNCTIONS),
    }
    if set(functions) != expected_functions:
        raise RuntimeError("Commerce taxonomy function inventory mismatch")
    for (schema_name, _), row in functions.items():
        expected_owner = "gsn_taxonomy_owner"
        if str(row["owner"]) != expected_owner:
            raise RuntimeError("Commerce taxonomy function ownership mismatch")
        if schema_name == "gsn_taxonomy_authority" and not bool(row["security_definer"]):
            raise RuntimeError("Commerce taxonomy authority function lost SECURITY DEFINER")

    trigger_names = {
        str(row[0])
        for row in connection.execute(
            text(
                """
                SELECT trigger_record.tgname
                FROM pg_trigger trigger_record
                JOIN pg_class table_record ON table_record.oid = trigger_record.tgrelid
                JOIN pg_namespace schema_record ON schema_record.oid = table_record.relnamespace
                WHERE schema_record.nspname = 'public'
                  AND table_record.relname = ANY(:table_names)
                  AND NOT trigger_record.tgisinternal
                """
            ),
            {"table_names": list(tables)},
        )
    }
    expected_triggers = set(repair.AUTHORITY_TRIGGERS)
    if trigger_names != expected_triggers:
        raise RuntimeError("Commerce taxonomy trigger inventory mismatch")
