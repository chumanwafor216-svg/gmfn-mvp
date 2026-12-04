"""add optional decision case fields to Market Wisdom"""

from alembic import op
import sqlalchemy as sa


revision = "20261204_market_wisdom_decision_case"
down_revision = "20261203_public_discovery_guest_enquiries"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("market_wisdom_entries", sa.Column("case_status", sa.String(length=120), nullable=True))
    op.add_column("market_wisdom_entries", sa.Column("decision_prompt", sa.Text(), nullable=True))
    op.add_column("market_wisdom_entries", sa.Column("decision_choices_json", sa.Text(), nullable=True))
    op.add_column("market_wisdom_entries", sa.Column("outcome", sa.Text(), nullable=True))
    op.add_column("market_wisdom_entries", sa.Column("mechanism", sa.Text(), nullable=True))
    op.add_column("market_wisdom_entries", sa.Column("proof_next_week", sa.Text(), nullable=True))




def downgrade() -> None:
    op.drop_column("market_wisdom_entries", "proof_next_week")
    op.drop_column("market_wisdom_entries", "mechanism")
    op.drop_column("market_wisdom_entries", "outcome")
    op.drop_column("market_wisdom_entries", "decision_choices_json")
    op.drop_column("market_wisdom_entries", "decision_prompt")
    op.drop_column("market_wisdom_entries", "case_status")
