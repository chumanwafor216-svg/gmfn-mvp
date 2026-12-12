"""reconcile the deployed taxonomy schema without replaying applied revisions

Revision ID: 20261212_taxonomy_reconciliation
Revises: 20261211_message_receipts
Create Date: 2026-12-12
"""

from __future__ import annotations

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

from alembic import op
import sqlalchemy as sa


revision = "20261212_taxonomy_reconciliation"
down_revision = "20261211_message_receipts"
branch_labels = None
depends_on = None


FOUNDATION_TABLES = (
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

FOUNDATION_FUNCTIONS = (
    "public.commerce_taxonomy_child_immutable_v1()",
    "public.commerce_taxonomy_concept_immutable_v1()",
    "public.commerce_taxonomy_release_immutable_v1()",
)

AUTHORITY_FUNCTIONS = (
    "gsn_taxonomy_authority.release_child_guard_v1()",
    "gsn_taxonomy_authority.concept_guard_v1()",
    "gsn_taxonomy_authority.release_guard_v1()",
    "gsn_taxonomy_authority.canonical_release_document_v1(integer)",
    "gsn_taxonomy_authority.release_checksum_v1(integer)",
    "gsn_taxonomy_authority.validate_release_v1(integer)",
    "gsn_taxonomy_authority.publish_release_v1(text,integer)",
    "gsn_taxonomy_authority.withdraw_release_v1(text,integer,text)",
)

AUTHORITY_TRIGGERS = (
    "trg_commerce_taxonomy_concept_versions_authority_v1",
    "trg_commerce_taxonomy_terms_authority_v1",
    "trg_commerce_taxonomy_redirects_authority_v1",
    "trg_commerce_taxonomy_concepts_authority_v1",
    "trg_commerce_taxonomy_releases_authority_v1",
)


def _load_migration(filename: str):
    path = Path(__file__).with_name(filename)
    spec = spec_from_file_location(f"_gsn_{filename[:-3]}", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load existing migration {filename}")
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _has_schema(bind, schema_name: str) -> bool:
    return bool(
        bind.execute(
            sa.text(
                "SELECT EXISTS ("
                "SELECT 1 FROM pg_namespace WHERE nspname = :schema_name"
                ")"
            ),
            {"schema_name": schema_name},
        ).scalar_one()
    )


def _has_table(bind, table_name: str) -> bool:
    return bool(
        bind.execute(
            sa.text("SELECT to_regclass(:qualified_name) IS NOT NULL"),
            {"qualified_name": f"public.{table_name}"},
        ).scalar_one()
    )


def _has_function(bind, signature: str) -> bool:
    return bool(
        bind.execute(
            sa.text("SELECT to_regprocedure(:signature) IS NOT NULL"),
            {"signature": signature},
        ).scalar_one()
    )


def _has_trigger(bind, trigger_name: str) -> bool:
    return bool(
        bind.execute(
            sa.text(
                "SELECT EXISTS ("
                "SELECT 1 FROM pg_trigger trigger_row "
                "JOIN pg_class table_row ON table_row.oid = trigger_row.tgrelid "
                "WHERE trigger_row.tgname = :trigger_name "
                "AND NOT trigger_row.tgisinternal"
                ")"
            ),
            {"trigger_name": trigger_name},
        ).scalar_one()
    )


def _foundation_state(bind) -> str:
    table_presence = [_has_table(bind, name) for name in FOUNDATION_TABLES]
    function_presence = [_has_function(bind, signature) for signature in FOUNDATION_FUNCTIONS]
    present = all(table_presence) and all(function_presence)
    absent = not any(table_presence) and not any(function_presence)
    if present:
        return "complete"
    if absent:
        return "absent"
    return "partial"


def _authority_state(bind) -> str:
    schema_present = _has_schema(bind, "gsn_taxonomy_authority")
    function_presence = [_has_function(bind, signature) for signature in AUTHORITY_FUNCTIONS]
    trigger_presence = [_has_trigger(bind, name) for name in AUTHORITY_TRIGGERS]
    present = schema_present and all(function_presence) and all(trigger_presence)
    absent = not schema_present and not any(function_presence) and not any(trigger_presence)
    if present:
        return "complete"
    if absent:
        return "absent"
    return "partial"


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    foundation_state = _foundation_state(bind)
    if foundation_state == "partial":
        raise RuntimeError(
            "Refusing taxonomy reconciliation because the commerce taxonomy foundation is partial"
        )
    if foundation_state == "absent":
        _load_migration("20261102_commerce_taxonomy_foundation.py").upgrade()

    authority_state = _authority_state(bind)
    if authority_state == "partial":
        raise RuntimeError(
            "Refusing taxonomy reconciliation because the taxonomy authority layer is partial"
        )
    if authority_state == "absent":
        _load_migration("20261102_commerce_taxonomy_authority.py").upgrade()


def downgrade() -> None:
    raise RuntimeError(
        "Taxonomy reconciliation is repair-only; downgrade is intentionally prohibited"
    )
