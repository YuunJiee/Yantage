"""docs/specs/home-glance.md: day change storage, period change, market indices; goals.md Revision 1 migration."""
import os
import sqlite3
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch

from backend import models, schemas
from backend.repositories.asset_repo import AssetRepository
from backend.repositories.net_worth_history_repo import NetWorthHistoryRepository
from backend.repositories.setting_repo import SettingRepository
from backend.services import analytics_service, market_service, price_service, snapshot_service, spending_service


def _stock(db, qty=10, price=100.0, buy=50.0):
    repo = AssetRepository(db)
    a = repo.create(schemas.AssetCreate(name="VT", ticker="VT", category="Stock", current_price=price))
    repo.create_transaction(schemas.TransactionCreate(amount=qty, buy_price=buy), a.id)
    return a


def test_price_update_stores_previous_close(db):
    a = _stock(db)
    with patch.object(price_service, "fetch_stock_quote", return_value=(110.0, 100.0)):
        price_service.update_prices(db)
    fresh = AssetRepository(db).get(a.id)
    assert (fresh.current_price, fresh.previous_close) == (110.0, 100.0)


def test_assets_api_exposes_previous_close(client, db):
    a = _stock(db)
    AssetRepository(db).update_price(a.id, 110.0, 100.0)
    asset = next(x for x in client.get("/api/dashboard").json()["assets"] if x["id"] == a.id)
    assert asset["previous_close"] == 100.0


def test_snapshot_stores_unrealized_pl(db):
    _stock(db, qty=10, price=100.0, buy=50.0)
    snapshot_service.snapshot_net_worth(db)
    row = NetWorthHistoryRepository(db).on_or_before(date.today().isoformat())
    assert row.unrealized_pl > 0


def test_period_change_splits_out_the_market(db, client):
    _stock(db, qty=10, price=100.0, buy=50.0)  # value 1000 (USD→TWD handled by the service), P/L > 0
    start = spending_service.current_period_start(db)
    day_before = (start - timedelta(days=1)).isoformat()
    now_pl = analytics_service.calculate_dashboard_metrics(db).total_pl
    now_nw = analytics_service.calculate_dashboard_metrics(db).net_worth
    NetWorthHistoryRepository(db).upsert(day_before, now_nw - 300, "{}", now_pl - 200)
    body = client.get("/api/stats/period-change").json()
    assert body["change"] == 300
    assert body["market_change"] == 200
    assert body["period_start"] == start.isoformat()


def test_period_change_without_an_earlier_snapshot_is_null(client):
    assert client.get("/api/stats/period-change").json() is None


def test_period_change_market_is_null_on_old_snapshots(db, client):
    start = spending_service.current_period_start(db)
    NetWorthHistoryRepository(db).upsert((start - timedelta(days=3)).isoformat(), 100.0, "{}")
    body = client.get("/api/stats/period-change").json()
    assert body["market_change"] is None


def test_market_indices_use_the_setting_skip_failures_and_cache(db):
    SettingRepository(db).upsert("market_indices", '["^TWII", "BTC", "NOPE"]')
    market_service._cache.clear()
    yahoo = {"^TWII": (22000.0, 20000.0)}
    with patch.object(price_service, "fetch_yahoo_quote", side_effect=lambda s: yahoo.get(s, (0.0, None))) as y, \
         patch.object(price_service, "fetch_crypto_quote", side_effect=lambda s: (99.0, 100.0) if s == "BTC" else (0.0, None)):
        first = market_service.indices(db, now=1000)
        market_service.indices(db, now=1100)
    assert [(i["label"], i["change_pct"]) for i in first] == [("台股", 10.0), ("比特幣", -1.0)]
    assert y.call_count == 1  # cached for 10 minutes


def test_market_indices_endpoint(client, db):
    SettingRepository(db).upsert("market_indices", "[]")
    assert client.get("/api/market/indices").json() == []


def _alembic(data_dir, *args):
    backend = Path(__file__).resolve().parents[1]
    subprocess.run([sys.executable, "-m", "alembic", *args], cwd=backend, check=True, capture_output=True,
                   env={**os.environ, "YANTAGE_DATA_DIR": str(data_dir)})


def test_0017_moves_old_goal_types_into_settings(tmp_path):
    _alembic(tmp_path, "upgrade", "0016")
    db = sqlite3.connect(tmp_path / "sql_app.db")
    db.executemany("INSERT INTO goals (name, target_amount, goal_type, allocation_data) VALUES (?, ?, ?, ?)", [
        ("FIRE", 30_000_000, "NET_WORTH", None), ("small", 1_000, "NET_WORTH", None),
        ("mix", 100, "ASSET_ALLOCATION", '{"Stock": 60, "Fluid": 40}'), ("日本", 40_000, "SAVINGS", None),
    ])
    db.commit()
    _alembic(tmp_path, "upgrade", "0017")
    settings = dict(db.execute("SELECT key, value FROM system_settings"))
    assert float(settings["net_worth_target"]) == 30_000_000
    assert settings["allocation_targets"] == '{"Stock": 60, "Fluid": 40}'
    assert [r[0] for r in db.execute("SELECT name FROM goals")] == ["日本"]
    assert {"previous_close"} <= {r[1] for r in db.execute("PRAGMA table_info(assets)")}
