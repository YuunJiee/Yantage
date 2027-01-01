"""savings plan start date (savings-plans.md Revision 2)

Revision ID: 0018
Revises: 0017
"""
import sqlalchemy as sa
from alembic import op

revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def upgrade():
    if "start_date" not in {c["name"] for c in sa.inspect(op.get_bind()).get_columns("goals")}:
        with op.batch_alter_table("goals") as batch:
            batch.add_column(sa.Column("start_date", sa.Date(), nullable=True))


def downgrade():
    with op.batch_alter_table("goals") as batch:
        batch.drop_column("start_date")
