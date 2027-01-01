"""0016 renames budget groups both ways (budgets-income.md Revision 2)."""

import os
import sqlite3
import subprocess
import sys
from pathlib import Path


def _alembic(data_dir, *args):
    backend = Path(__file__).resolve().parents[1]
    subprocess.run([sys.executable, "-m", "alembic", *args], cwd=backend, check=True, capture_output=True,
                   env={**os.environ, "YANTAGE_DATA_DIR": str(data_dir)})


def test_0016_renames_groups_and_back(tmp_path):
    _alembic(tmp_path, "upgrade", "0015")
    db = sqlite3.connect(tmp_path / "sql_app.db")
    db.executemany("INSERT INTO budget_categories (name, budget_amount, group_name) VALUES (?, ?, ?)",
                   [("房租", 1, "Fixed"), ("吃飯", 1, "Living"), ("美股", 1, "Investment"), ("課程", 1, "Growth"), ("x", 1, None)])
    db.execute("INSERT INTO recurring_charges (name, amount, day_of_month, active, interval_months, kind, group_name) VALUES ('電信', 1, 1, 1, 1, 'bill', 'Fixed')")
    db.commit()
    _alembic(tmp_path, "upgrade", "0016")
    assert [r[0] for r in db.execute("SELECT group_name FROM budget_categories ORDER BY id")] == ["Needs", "Wants", "Savings", "Growth", None]
    assert db.execute("SELECT group_name FROM recurring_charges").fetchone()[0] == "Needs"
    _alembic(tmp_path, "downgrade", "0015")
    assert [r[0] for r in db.execute("SELECT group_name FROM budget_categories ORDER BY id")] == ["Fixed", "Living", "Investment", "Growth", None]
