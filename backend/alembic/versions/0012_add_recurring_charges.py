"""add recurring_charges (docs/specs/recurring-charges.md)

Revision ID: 0012
Revises: 0011
"""
import sqlalchemy as sa
from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 0001 builds fresh databases with create_all from models, so the table may already exist.
    if "recurring_charges" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "recurring_charges",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String()),
        sa.Column("amount", sa.Float()),
        sa.Column("day_of_month", sa.Integer()),
        sa.Column("pay_from_asset_id", sa.Integer(), sa.ForeignKey("assets.id")),
        sa.Column("subscription_id", sa.Integer(), sa.ForeignKey("subscriptions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("active", sa.Boolean(), default=True),
        sa.Column("note", sa.String(), nullable=True),
        sa.Column("installments_total", sa.Integer(), nullable=True),
        sa.Column("first_charge_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime()),
    )
    op.create_index("ix_recurring_charges_id", "recurring_charges", ["id"])
    op.create_index("ix_recurring_charges_pay_from_asset_id", "recurring_charges", ["pay_from_asset_id"])


def downgrade() -> None:
    op.drop_table("recurring_charges")
