"""Shift timestamps written while the Docker backend ran in UTC to Asia/Taipei

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-04

Before docker-compose set TZ=Asia/Taipei, the container ran in UTC: provider
syncs stored datetime.now() as UTC, and the frontend sent UTC ("...Z") times
that SQLite stored without their zone. Everything is now naive Taipei time,
so the old rows are 8 hours early.

Runs only inside the Docker deployment (YANTAGE_DATA_DIR=/data with
TZ=Asia/Taipei). A local dev database already used local time, so there it
is recorded as applied without changing anything.

Rows are shifted only if they are older than "now in UTC" at migration time:
rows written after the restart are local time, so they are at least 8 hours
later than that. Not recoverable: a transaction whose date was re-saved in
the old edit dialog drifted another 8 hours earlier per save.
"""
import os
from datetime import datetime, timezone
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: Union[str, None] = "0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_COLUMNS = [
    ("transactions", "date"),
    ("assets", "last_updated_at"),
    ("crypto_connections", "created_at"),
    ("goals", "created_at"),
    ("budget_categories", "created_at"),
    ("income_items", "created_at"),
    ("net_worth_history", "created_at"),
    ("subscriptions", "created_at"),
    ("collection_cycles", "created_at"),
]


def _is_docker_deployment() -> bool:
    return os.environ.get("YANTAGE_DATA_DIR") == "/data" and os.environ.get("TZ") == "Asia/Taipei"


def upgrade() -> None:
    if not _is_docker_deployment():
        return
    cutoff = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")
    for table, column in _COLUMNS:
        op.execute(sa.text(
            f"UPDATE {table} SET {column} = strftime('%Y-%m-%d %H:%M:%f', {column}, '+8 hours') "
            f"WHERE {column} IS NOT NULL AND {column} < :cutoff"
        ).bindparams(cutoff=cutoff))


def downgrade() -> None:
    pass  # Which rows were shifted is not recorded; restore the pre-deploy backup instead.
