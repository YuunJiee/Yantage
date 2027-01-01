"""savings plan saved by a fixed monthly amount (savings-plans.md Revision 3)

Revision ID: 0019
Revises: 0018
"""
import sqlalchemy as sa
from alembic import op

revision = "0019"
down_revision = "0018"
branch_labels = None
depends_on = None


def upgrade():
    if "monthly_amount" not in {c["name"] for c in sa.inspect(op.get_bind()).get_columns("goals")}:
        with op.batch_alter_table("goals") as batch:
            batch.add_column(sa.Column("monthly_amount", sa.Float(), nullable=True))


def downgrade():
    with op.batch_alter_table("goals") as batch:
        batch.drop_column("monthly_amount")
