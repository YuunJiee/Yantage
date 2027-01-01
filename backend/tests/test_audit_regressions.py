"""Regression tests for the 2026-12 audit findings."""

from datetime import date, datetime, timedelta
from unittest.mock import MagicMock, patch

import pandas as pd
import pytest

from backend import models, schemas
from backend.repositories.asset_repo import AssetRepository
from backend.repositories.setting_repo import SettingRepository
from backend.services import analytics_service, exchange_rate_service, price_service
from backend.services.dashboard_service import calculate_dashboard_metrics
from backend.services.providers.max import MaxProvider
from backend.services.providers.pionex import PionexProvider
from backend.utils.tickers import is_taiwan_ticker, to_yahoo_ticker


def _asset(db, amount=1.0, on=None, **fields):
    repo = AssetRepository(db)
    asset = repo.create(schemas.AssetCreate(**{"name": "x", "category": "Fluid", **fields}))
    repo.create_transaction(schemas.TransactionCreate(amount=amount, buy_price=1, date=on), asset.id)
    return asset


def _connection(db, provider):
    conn = models.CryptoConnection(name="c", provider=provider, api_key="k", api_secret="s")
    db.add(conn)
    db.commit()
    return conn


def _quantity(db, ticker):
    asset = db.query(models.Asset).filter_by(ticker=ticker).one()
    return sum(t.amount for t in asset.transactions)


def test_price_update_leaves_max_twd_price_alone(db):
    asset = _asset(db, ticker="BTC", category="Crypto", source="max", current_price=3_000_000)
    with patch.object(price_service, "fetch_crypto_quote", return_value=(95_000.0, 94_000.0)):
        price_service.update_prices(db)
    assert AssetRepository(db).get(asset.id).current_price == 3_000_000


@pytest.mark.parametrize("second, expected", [
    ([{"currency": "eth", "balance": "0"}], 0),
    ([], 0),
    ([{"currency": "eth", "balance": "0", "locked": "2"}], 2),
])
def test_max_sync_zeroes_sold_but_not_locked_coins(db, second, expected):
    _connection(db, "max")
    for accounts in ([{"currency": "eth", "balance": "2"}], second):
        def get(url, accounts=accounts, **_):
            body = [{"market": "ethtwd", "last": "100000"}] if "tickers" in url else accounts
            return MagicMock(status_code=200, json=lambda: body)
        with patch("backend.services.providers.max.requests.get", side_effect=get):
            assert MaxProvider().sync(db)
    assert _quantity(db, "ETH") == expected


@pytest.mark.parametrize("data, expected", [({"balances": []}, 0), ({}, 2)])
def test_pionex_sync_zeroes_sold_coins_but_not_on_malformed_answer(db, data, expected):
    _connection(db, "pionex")
    for payload in ({"balances": [{"coin": "ETH", "free": "2", "frozen": "0"}]}, data):
        def get(url, payload=payload, **_):
            body = {"result": True, "data": {"tickers": []} if "tickers" in url else payload}
            return MagicMock(status_code=200, json=lambda: body)
        with patch("backend.services.providers.pionex.requests.get", side_effect=get):
            PionexProvider().sync(db)
    assert _quantity(db, "ETH") == expected


def test_null_transaction_update_is_rejected(db, client):
    asset = _asset(db)
    res = client.put(f"/api/assets/transactions/{asset.transactions[0].id}", json={"amount": None})
    assert res.status_code == 422
    assert client.get("/api/dashboard/").status_code == 200


def test_net_worth_counts_more_than_100_assets(db):
    for _ in range(101):
        _asset(db)
    assert calculate_dashboard_metrics(db).net_worth == 101


def test_payment_due_day_is_saved_on_create(client):
    res = client.post("/api/assets/", json={"name": "card", "category": "Liabilities", "payment_due_day": 5})
    assert res.json()["payment_due_day"] == 5


@pytest.mark.parametrize("ticker, taiwan, yahoo", [
    ("2330", True, "2330.TW"),
    ("00679B", True, "00679B.TW"),
    ("6488.TWO", True, "6488.TWO"),
    ("AAPL", False, "AAPL"),
    ("600519.SS", False, "600519.SS"),
])
def test_taiwan_tickers(ticker, taiwan, yahoo):
    assert is_taiwan_ticker(ticker) is taiwan
    assert to_yahoo_ticker(ticker) == yahoo


def test_yahoo_history_carries_friday_over_weekend_and_to_today():
    start = date.today() - timedelta(days=20)
    weekdays = pd.bdate_range(start - timedelta(days=7), date.today() - timedelta(days=3))
    frame = pd.DataFrame({("Close", "AAPL"): range(1, len(weekdays) + 1)}, index=weekdays, dtype=float)
    with patch.object(analytics_service.yf, "download", return_value=frame):
        history = analytics_service.fetch_yahoo_history(["AAPL"], start)["AAPL"]
    friday = next(d for d in weekdays if d.weekday() == 4 and d.date() >= start)
    for offset in (1, 2):
        assert history[str((friday + timedelta(days=offset)).date())] == history[str(friday.date())]
    assert history[str(date.today())] == len(weekdays)


def test_first_deposit_is_not_growth(db):
    _asset(db, amount=3_000_000, on=datetime.now() - timedelta(days=30))
    SettingRepository(db).upsert("net_worth_target", "10000000")
    with patch.object(analytics_service, "fetch_yahoo_history", return_value={}):
        assert analytics_service.compute_goal_forecast(db)["avg_monthly_growth"] == 0


def test_very_slow_growth_does_not_overflow(db):
    SettingRepository(db).upsert("net_worth_target", "10000000")
    history = [{"date": str(date.today() - timedelta(days=180 - i)), "value": i} for i in range(181)]
    with patch.object(analytics_service, "get_net_worth_history", return_value=history):
        assert analytics_service.compute_goal_forecast(db)["predicted_date"] == "成長趨勢不明"


def test_failed_rate_lookup_is_cached(db):
    with patch.dict(exchange_rate_service._rate_cache, {"rate": 32.0, "timestamp": 0}), \
         patch.object(exchange_rate_service, "fetch_rate_from_max", return_value=None) as fetch:
        for _ in range(5):
            exchange_rate_service.get_usdt_twd_rate(db)
    assert fetch.call_count == 1



def test_startup_migration_keeps_app_loggers_enabled(tmp_path, monkeypatch):
    import logging
    import os
    from alembic import command
    from alembic.config import Config

    monkeypatch.setenv("YANTAGE_DATA_DIR", str(tmp_path))
    app_logger = logging.getLogger("backend.services.price_service")
    command.upgrade(Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini")), "head")
    assert not app_logger.disabled



@pytest.mark.parametrize("docker, expected", [
    (True, ["2026-01-01 10:00:00.000", "2999-01-01 02:00:00.000000"]),
    (False, ["2026-01-01 02:00:00.000000", "2999-01-01 02:00:00.000000"]),
])
def test_utc_shift_migration_only_shifts_old_rows_in_docker(monkeypatch, docker, expected):
    import importlib.util
    from pathlib import Path
    from alembic.migration import MigrationContext
    from alembic.operations import Operations
    from sqlalchemy import create_engine, text

    path = next((Path(__file__).parent.parent / "alembic" / "versions").glob("0010_*.py"))
    spec = importlib.util.spec_from_file_location("m0010", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    monkeypatch.setenv("YANTAGE_DATA_DIR", "/data" if docker else "/somewhere/else")
    monkeypatch.setenv("TZ", "Asia/Taipei")

    engine = create_engine("sqlite://")
    models.Base.metadata.create_all(engine)
    with engine.begin() as con:
        con.execute(text("INSERT INTO assets (id, name, category) VALUES (1, 'x', 'Fluid')"))
        for d in ("2026-01-01 02:00:00.000000", "2999-01-01 02:00:00.000000"):
            con.execute(text("INSERT INTO transactions (asset_id, amount, buy_price, date) VALUES (1, 1, 1, :d)"), {"d": d})
        with Operations.context(MigrationContext.configure(con)):
            migration.upgrade()
        rows = [r[0] for r in con.execute(text("SELECT date FROM transactions ORDER BY id"))]
    assert rows == expected
