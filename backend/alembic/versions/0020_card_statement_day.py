"""credit card 每月結帳日 (card-due-reminder.md Revision 2)

Revision ID: 0020
Revises: 0019
"""
import sqlalchemy as sa
from alembic import op

revision = "0020"
down_revision = "0019"
branch_labels = None
depends_on = None


def upgrade():
    if "statement_day" not in {c["name"] for c in sa.inspect(op.get_bind()).get_columns("assets")}:
        with op.batch_alter_table("assets") as batch:
            batch.add_column(sa.Column("statement_day", sa.Integer(), nullable=True))


def downgrade():
    with op.batch_alter_table("assets") as batch:
        batch.drop_column("statement_day")
