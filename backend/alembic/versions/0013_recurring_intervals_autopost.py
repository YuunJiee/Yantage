"""recurring_charges: interval_months, last_posted_date (recurring-charges.md Revision 3)

Revision ID: 0013
Revises: 0012
"""
import sqlalchemy as sa
from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def _columns() -> set[str]:
    return {c["name"] for c in sa.inspect(op.get_bind()).get_columns("recurring_charges")}


def upgrade() -> None:
    # 0001/0012 may already have built the table from current models.
    existing = _columns()
    with op.batch_alter_table("recurring_charges") as batch:
        if "interval_months" not in existing:
            batch.add_column(sa.Column("interval_months", sa.Integer(), nullable=True, server_default="1"))
        if "last_posted_date" not in existing:
            batch.add_column(sa.Column("last_posted_date", sa.Date(), nullable=True))
        # Null now means 自己繳; the column was created without NOT NULL, so nothing to relax.


def downgrade() -> None:
    with op.batch_alter_table("recurring_charges") as batch:
        batch.drop_column("last_posted_date")
        batch.drop_column("interval_months")
