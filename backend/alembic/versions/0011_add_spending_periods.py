"""Add spending_periods (docs/specs/monthly-review.md)

Revision ID: 0011
Revises: 0010
Create Date: 2027-01-01
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0011"
down_revision: Union[str, None] = "0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Guarded: on a fresh install, 0001's create_all() already built this
    # table from the current models.py.
    if "spending_periods" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "spending_periods",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("period_start", sa.Date(), nullable=False, unique=True),
        sa.Column("period_end", sa.Date(), nullable=False),
        sa.Column("card_spent", sa.Float(), nullable=False, server_default="0"),
        sa.Column("other_spent", sa.Float(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime()),
    )


def downgrade() -> None:
    op.drop_table("spending_periods")
