"""add governed substitute and complement relationships to commerce taxonomy"""

import re

from alembic import op
import sqlalchemy as sa

from app.alembic_guest_owner import application_role, _quoted_role


revision = "20261227_commerce_taxonomy_relationships"
down_revision = "20261225_pool_disbursement_bank_evidence"
branch_labels = None
depends_on = None


def _runtime_role() -> str:
    role = application_role()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", role) or role == "gsn_taxonomy_owner":
        raise RuntimeError("Taxonomy application role is invalid")
    return _quoted_role(role)


def upgrade() -> None:
    bind = op.get_bind()
    postgres = bind.dialect.name == "postgresql"
    if postgres:
        bind.execute(sa.text("RESET ROLE"))
    op.create_table(
        "commerce_taxonomy_relationships",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "release_id",
            sa.Integer(),
            sa.ForeignKey("commerce_taxonomy_releases.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "source_concept_id",
            sa.Integer(),
            sa.ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "target_concept_id",
            sa.Integer(),
            sa.ForeignKey("commerce_taxonomy_concepts.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("relationship_kind", sa.String(length=20), nullable=False),
        sa.Column(
            "created_by_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "relationship_kind IN ('substitute', 'complement')",
            name="ck_commerce_taxonomy_relationship_kind_v1",
        ),
        sa.CheckConstraint(
            "source_concept_id <> target_concept_id",
            name="ck_commerce_taxonomy_relationship_self_v1",
        ),
        sa.UniqueConstraint(
            "release_id",
            "source_concept_id",
            "target_concept_id",
            "relationship_kind",
            name="uq_commerce_taxonomy_relationship_v1",
        ),
    )
    op.create_index(
        "ix_commerce_taxonomy_relationships_release_id",
        "commerce_taxonomy_relationships",
        ["release_id"],
    )
    op.create_index(
        "ix_commerce_taxonomy_relationships_source_concept_id",
        "commerce_taxonomy_relationships",
        ["source_concept_id"],
    )
    op.create_index(
        "ix_commerce_taxonomy_relationships_target_concept_id",
        "commerce_taxonomy_relationships",
        ["target_concept_id"],
    )
    op.create_index(
        "ix_commerce_taxonomy_relationship_source_kind_v1",
        "commerce_taxonomy_relationships",
        ["release_id", "source_concept_id", "relationship_kind"],
    )

    if postgres:
        bind.execute(
            sa.text(
                "ALTER TABLE public.commerce_taxonomy_relationships "
                "OWNER TO gsn_taxonomy_owner"
            )
        )
        bind.execute(sa.text("RESET ROLE"))
        role = _runtime_role()
        bind.execute(sa.text("SET LOCAL ROLE gsn_taxonomy_owner"))
        bind.execute(
            sa.text(
                "GRANT SELECT ON TABLE public.commerce_taxonomy_relationships "
                f"TO {role}"
            )
        )
        bind.execute(
            sa.text(
                "GRANT USAGE, SELECT ON SEQUENCE "
                "public.commerce_taxonomy_relationships_id_seq "
                f"TO {role}"
            )
        )
        bind.execute(sa.text("RESET ROLE"))


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        bind.execute(sa.text("SET LOCAL ROLE gsn_taxonomy_owner"))
    taxonomy_tables = (
        "commerce_taxonomy_releases",
        "commerce_taxonomy_concepts",
        "commerce_taxonomy_proposals",
        "marketplace_shop_capabilities",
        "marketplace_product_capabilities",
        "commerce_taxonomy_relationships",
    )
    populated = []
    inspector = sa.inspect(bind)
    for table_name in taxonomy_tables:
        if inspector.has_table(table_name):
            count = bind.execute(
                sa.text(f'SELECT COUNT(*) FROM "{table_name}"')
            ).scalar() or 0
            if int(count) > 0:
                populated.append(table_name)
    if populated:
        raise RuntimeError(
            "Unsafe commerce taxonomy rollback refused because additive tables contain data: "
            + ", ".join(populated)
        )

    op.drop_index(
        "ix_commerce_taxonomy_relationship_source_kind_v1",
        table_name="commerce_taxonomy_relationships",
    )
    op.drop_index(
        "ix_commerce_taxonomy_relationships_target_concept_id",
        table_name="commerce_taxonomy_relationships",
    )
    op.drop_index(
        "ix_commerce_taxonomy_relationships_source_concept_id",
        table_name="commerce_taxonomy_relationships",
    )
    op.drop_index(
        "ix_commerce_taxonomy_relationships_release_id",
        table_name="commerce_taxonomy_relationships",
    )
    op.drop_table("commerce_taxonomy_relationships")
    if bind.dialect.name == "postgresql":
        bind.execute(sa.text("RESET ROLE"))
