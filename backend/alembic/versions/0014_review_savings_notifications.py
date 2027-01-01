"""period review, savings plans, notifications, recurring kind

period-review.md (reviewed_at), savings-plans.md (goal target_date/asset_id/
completed_at, spending plan_funded), notifications.md (push_subscriptions,
notification_log).

Revision ID: 0014
Revises: 0013
"""
import sqlalchemy as sa
from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def _inspector():
    return sa.inspect(op.get_bind())


def _columns(table: str) -> set[str]:
    return {c["name"] for c in _inspector().get_columns(table)}


def upgrade() -> None:
    # 0001 builds fresh databases from current models, so every step checks first.
    goals = _columns("goals")
    with op.batch_alter_table("goals") as batch:
        if "target_date" not in goals:
            batch.add_column(sa.Column("target_date", sa.Date(), nullable=True))
        if "asset_id" not in goals:
            batch.add_column(sa.Column("asset_id", sa.Integer(), nullable=True))
        if "completed_at" not in goals:
            batch.add_column(sa.Column("completed_at", sa.DateTime(), nullable=True))

    periods = _columns("spending_periods")
    with op.batch_alter_table("spending_periods") as batch:
        if "plan_funded" not in periods:
            batch.add_column(sa.Column("plan_funded", sa.Float(), nullable=False, server_default="0"))
        if "reviewed_at" not in periods:
            batch.add_column(sa.Column("reviewed_at", sa.DateTime(), nullable=True))

    charges = _columns("recurring_charges")
    if "kind" not in charges:
        with op.batch_alter_table("recurring_charges") as batch:
            batch.add_column(sa.Column("kind", sa.String(), nullable=True, server_default="bill"))

    tables = set(_inspector().get_table_names())
    if "push_subscriptions" not in tables:
        op.create_table(
            "push_subscriptions",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("endpoint", sa.String(), nullable=False, unique=True),
            sa.Column("p256dh", sa.String(), nullable=False),
            sa.Column("auth", sa.String(), nullable=False),
            sa.Column("created_at", sa.DateTime()),
        )
        op.create_index("ix_push_subscriptions_id", "push_subscriptions", ["id"])
    if "notification_log" not in tables:
        op.create_table(
            "notification_log",
            sa.Column("key", sa.String(), primary_key=True),
            sa.Column("sent_at", sa.DateTime()),
        )


def downgrade() -> None:
    op.drop_table("notification_log")
    op.drop_table("push_subscriptions")
    with op.batch_alter_table("recurring_charges") as batch:
        batch.drop_column("kind")
    with op.batch_alter_table("spending_periods") as batch:
        batch.drop_column("reviewed_at")
        batch.drop_column("plan_funded")
    with op.batch_alter_table("goals") as batch:
        batch.drop_column("completed_at")
        batch.drop_column("asset_id")
        batch.drop_column("target_date")
