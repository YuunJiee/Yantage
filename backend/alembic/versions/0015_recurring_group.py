"""recurring charge budget group (recurring-charges.md Revision 6)

Revision ID: 0015
Revises: 0014
"""
import sqlalchemy as sa
from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade():
    columns = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("recurring_charges")}
    if "group_name" not in columns:
        with op.batch_alter_table("recurring_charges") as batch:
            batch.add_column(sa.Column("group_name", sa.String(), nullable=True))


def downgrade():
    with op.batch_alter_table("recurring_charges") as batch:
        batch.drop_column("group_name")
