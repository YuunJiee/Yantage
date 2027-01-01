"""day change, snapshot unrealized P/L, goals → settings (home-glance.md, goals.md Revision 1)

Revision ID: 0017
Revises: 0016
"""
import json

import sqlalchemy as sa
from alembic import op

revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def _add(table, column):
    if column.name not in {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}:
        with op.batch_alter_table(table) as batch:
            batch.add_column(column)


def _set_if_unset(bind, key, value):
    if bind.execute(sa.text("SELECT 1 FROM system_settings WHERE key = :k"), {"k": key}).first() is None:
        bind.execute(sa.text("INSERT INTO system_settings (key, value) VALUES (:k, :v)"), {"k": key, "v": value})


def upgrade():
    _add("assets", sa.Column("previous_close", sa.Float(), nullable=True))
    _add("net_worth_history", sa.Column("unrealized_pl", sa.Float(), nullable=True))

    bind = op.get_bind()
    target = bind.execute(sa.text("SELECT MAX(target_amount) FROM goals WHERE goal_type = 'NET_WORTH'")).scalar()
    if target:
        _set_if_unset(bind, "net_worth_target", str(target))
    for (data,) in bind.execute(sa.text("SELECT allocation_data FROM goals WHERE goal_type = 'ASSET_ALLOCATION' ORDER BY id")):
        try:
            parsed = json.loads(data or "")
        except (json.JSONDecodeError, TypeError):
            continue
        if isinstance(parsed, dict) and parsed:
            _set_if_unset(bind, "allocation_targets", json.dumps(parsed))
            break
    bind.execute(sa.text("DELETE FROM goals WHERE goal_type IN ('NET_WORTH', 'ASSET_ALLOCATION')"))


def downgrade():
    with op.batch_alter_table("net_worth_history") as batch:
        batch.drop_column("unrealized_pl")
    with op.batch_alter_table("assets") as batch:
        batch.drop_column("previous_close")
