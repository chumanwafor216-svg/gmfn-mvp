"""restore application access to protected commerce taxonomy tables"""

import re

from alembic import op
import sqlalchemy as sa

from app.alembic_guest_owner import application_role, _quoted_role


revision = "20261215_repair_commerce_taxonomy_runtime_access"
down_revision = "20261215_repair_commerce_taxonomy_schema"
branch_labels = None
depends_on = None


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


def _validate_application_role(role: str) -> str:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", role):
        raise RuntimeError("Taxonomy application role is invalid")
    if role == "gsn_taxonomy_owner":
        raise RuntimeError("Taxonomy application role cannot be a migration owner role")
    return _quoted_role(role)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    configured_role = application_role()
    if configured_role == "gsn_migrator":
        return
    role = _validate_application_role(configured_role)
    bind.execute(sa.text("SET LOCAL ROLE gsn_taxonomy_owner"))
    for table_name in TAXONOMY_TABLES:
        bind.execute(
            sa.text(
                f"GRANT SELECT ON TABLE public.{table_name} TO {role}"
            )
        )
    bind.execute(
        sa.text(
            "GRANT INSERT ON TABLE public.commerce_taxonomy_releases "
            f"TO {role}"
        )
    )
    bind.execute(
        sa.text(
            "GRANT UPDATE (languages_json, backup_steward_name, "
            f"safety_reviewer_name, updated_at) ON public.commerce_taxonomy_releases TO {role}"
        )
    )
    for table_name in TAXONOMY_TABLES[1:]:
        bind.execute(
            sa.text(
                f"GRANT INSERT, UPDATE, DELETE ON TABLE public.{table_name} TO {role}"
            )
        )
    for table_name in TAXONOMY_TABLES:
        bind.execute(
            sa.text(
                f"GRANT USAGE, SELECT ON SEQUENCE public.{table_name}_id_seq TO {role}"
            )
        )
    bind.execute(sa.text("RESET ROLE"))


def downgrade() -> None:
    return
