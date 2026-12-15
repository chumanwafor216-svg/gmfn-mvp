"""restore commerce taxonomy objects when the recorded head has drifted"""

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from types import ModuleType

from alembic import op
import sqlalchemy as sa


revision = "20261215_repair_commerce_taxonomy_schema"
down_revision = "20261215_public_shop_media_lineage"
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


def _load_revision_module(filename: str) -> ModuleType:
    path = Path(__file__).with_name(filename)
    spec = spec_from_file_location(f"gsn_taxonomy_repair_{path.stem}", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load taxonomy migration module: {filename}")
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    existing = {
        table_name
        for table_name in TAXONOMY_TABLES
        if sa.inspect(bind).has_table(table_name)
    }
    if existing:
        if existing != set(TAXONOMY_TABLES):
            missing = sorted(set(TAXONOMY_TABLES) - existing)
            raise RuntimeError(
                "Refusing partial commerce taxonomy repair; missing tables: "
                + ", ".join(missing)
            )
        return

    foundation = _load_revision_module("20261102_commerce_taxonomy_foundation.py")
    authority = _load_revision_module("20261102_commerce_taxonomy_authority.py")
    foundation.upgrade()
    authority.upgrade()


def downgrade() -> None:
    return
