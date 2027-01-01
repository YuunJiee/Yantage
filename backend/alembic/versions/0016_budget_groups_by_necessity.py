"""budget groups by necessity (budgets-income.md Revision 2)

Fixed → Needs, Living → Wants, Investment → Savings; Growth and Unassigned stay.
A category that was 生活支出 but is a need (吃飯, 交通) is moved by the owner, not here.

Revision ID: 0016
Revises: 0015
"""
from alembic import op

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None

FORWARD = {"Fixed": "Needs", "Living": "Wants", "Investment": "Savings"}


def _rename(mapping):
    for table in ("budget_categories", "recurring_charges"):
        for old, new in mapping.items():
            op.execute(f"UPDATE {table} SET group_name = '{new}' WHERE group_name = '{old}'")


def upgrade():
    _rename(FORWARD)


def downgrade():
    _rename({new: old for old, new in FORWARD.items()})
