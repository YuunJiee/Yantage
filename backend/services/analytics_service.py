import math
import json
import logging
import yfinance as yf
import pandas as pd
from collections import defaultdict
from datetime import datetime, timedelta, date
from sqlalchemy.orm import Session

from ..repositories.asset_repo import AssetRepository
from ..repositories.goal_repo import GoalRepository
from ..repositories.net_worth_history_repo import NetWorthHistoryRepository
from ..utils.math import safe_float
from ..utils.currency import is_usd_denominated
from ..utils.tickers import is_taiwan_ticker, to_yahoo_ticker
from ..utils.category_rules import is_negative_category
from ..constants import AssetCategory, GoalType
from ..services.exchange_rate_service import get_usdt_twd_rate
from ..services.dashboard_service import calculate_dashboard_metrics

logger = logging.getLogger(__name__)


# ── Range parsing ─────────────────────────────────────────────────────────────

def parse_range(range_str: str) -> date:
    today = datetime.now().date()
    if range_str == "30d":  return today - timedelta(days=30)
    if range_str == "3mo":  return today - timedelta(days=90)
    if range_str == "6mo":  return today - timedelta(days=180)
    if range_str == "1y":   return today - timedelta(days=365)
    if range_str == "ytd":  return date(today.year, 1, 1)
    if range_str == "all":  return date(2020, 1, 1)
    return today - timedelta(days=365)


# ── Yahoo Finance helpers ─────────────────────────────────────────────────────

def fetch_yahoo_history(symbols, start_date: date) -> dict:
    try:
        fetch_start = (start_date - timedelta(days=7)).strftime("%Y-%m-%d")
        today = datetime.now().date()
        data = yf.download(
            symbols,
            start=fetch_start,
            end=str(today + timedelta(days=1)),
            progress=False,
        )['Close']
        history_map = {}
        # Every calendar day, so weekends/holidays carry the last close.
        days = pd.date_range(fetch_start, today)
        if isinstance(data, pd.DataFrame) and not data.empty:
            for col in data.columns:
                series = data[col].dropna().reindex(days, method="ffill").bfill()
                history_map[col] = {d.strftime("%Y-%m-%d"): val for d, val in series.items()}
        elif isinstance(data, pd.Series) and not data.empty:
            symbol = symbols[0] if isinstance(symbols, list) else symbols
            series = data.dropna().reindex(days, method="ffill").bfill()
            history_map[symbol] = {d.strftime("%Y-%m-%d"): val for d, val in series.items()}
        return history_map
    except Exception as e:
        logger.error(f"fetch_yahoo_history failed for {symbols}: {e}")
        return {}


def _yf_ticker_for_asset(asset) -> str | None:
    """Return the Yahoo Finance symbol for an asset, or None if not applicable."""
    if asset.category not in (AssetCategory.STOCK, AssetCategory.CRYPTO) or not asset.ticker:
        return None
    t = asset.ticker
    if asset.category == AssetCategory.STOCK:
        t = to_yahoo_ticker(t)
    if ("Crypto" in (asset.sub_category or "") or asset.category == AssetCategory.CRYPTO) and "-" not in t:
        t = f"{t}-USD"
    return t


# ── Net worth history ─────────────────────────────────────────────────────────

def get_net_worth_history(db: Session, range_str: str = "30d") -> list[dict]:
    today = datetime.now().date()
    start_date = parse_range(range_str)

    # Fast path: serve from pre-computed daily snapshots when coverage ≥ 80%.
    snapshots = NetWorthHistoryRepository(db).list_since(start_date.strftime("%Y-%m-%d"))
    expected_days = (today - start_date).days + 1
    if snapshots and len(snapshots) >= max(1, int(expected_days * 0.8)):
        return [
            {
                "date": s.date,
                "value": safe_float(s.value),
                "breakdown": json.loads(s.breakdown) if s.breakdown else {},
            }
            for s in snapshots
        ]

    # Slow path: rebuild from transactions + Yahoo Finance price history.
    assets = AssetRepository(db).list_all()

    yf_ticker_map: dict[int, str] = {}
    tickers = []
    for asset in assets:
        t = _yf_ticker_for_asset(asset)
        if t:
            yf_ticker_map[asset.id] = t
            tickers.append(t)

    price_history = fetch_yahoo_history(tickers, start_date) if tickers else {}
    usdtwd_history = fetch_yahoo_history("USDTWD=X", start_date).get("USDTWD=X", {})
    current_usdtwd = get_usdt_twd_rate(db)

    all_txns = []
    for asset in assets:
        for txn in asset.transactions:
            t_date = txn.date.date() if isinstance(txn.date, datetime) else txn.date
            all_txns.append((t_date, asset.id, txn.amount))
    all_txns.sort(key=lambda x: x[0])
    # Days before anything was recorded are unknown, not zero.
    if all_txns:
        start_date = min(today, max(start_date, all_txns[0][0]))

    balances: dict[int, float] = defaultdict(float)
    txn_idx = 0
    while txn_idx < len(all_txns) and all_txns[txn_idx][0] < start_date:
        _, aid, amt = all_txns[txn_idx]
        balances[aid] += amt
        txn_idx += 1

    result = []
    current_date = start_date
    while current_date <= today:
        date_str = current_date.strftime("%Y-%m-%d")

        while txn_idx < len(all_txns) and all_txns[txn_idx][0] == current_date:
            _, aid, amt = all_txns[txn_idx]
            balances[aid] += amt
            txn_idx += 1

        rate = usdtwd_history.get(date_str) or current_usdtwd
        day_total = 0.0
        cat_totals: dict[str, float] = defaultdict(float)

        for asset in assets:
            if not asset.include_in_net_worth:
                continue
            qty = balances[asset.id]
            if qty == 0:
                continue

            price = 1.0
            t = yf_ticker_map.get(asset.id)
            if t:
                hist = price_history.get(t, {})
                yf_price = hist.get(date_str)
                if yf_price is not None and (math.isnan(yf_price) or math.isinf(yf_price)):
                    yf_price = None
                if yf_price is not None:
                    price = yf_price if is_taiwan_ticker(t) else yf_price * rate
                else:
                    fallback = asset.current_price
                    price = fallback * rate if is_usd_denominated(asset) else fallback
            elif asset.category in (AssetCategory.STOCK, AssetCategory.CRYPTO):
                price = asset.current_price

            val = qty * price
            if is_negative_category(asset.category):
                day_total -= val
                cat_totals[asset.category] -= val
            else:
                day_total += val
                cat_totals[asset.category] += val

        result.append({
            "date": date_str,
            "value": safe_float(round(day_total, 0)),
            "breakdown": {k: safe_float(round(v, 0)) for k, v in cat_totals.items()},
        })
        current_date += timedelta(days=1)

    return result


# ── Goal forecast ─────────────────────────────────────────────────────────────

def compute_goal_forecast(db: Session) -> dict:
    today = datetime.now().date()
    history_data = get_net_worth_history(db, range_str="6mo")

    avg_growth = 0.0
    if history_data and len(history_data) > 10:
        days = (date.fromisoformat(history_data[-1]['date']) - date.fromisoformat(history_data[0]['date'])).days
        if days > 0:
            avg_growth = (history_data[-1]['value'] - history_data[0]['value']) / (days / 30.4375)

    goals = GoalRepository(db).list_all()
    nw_goals = [g for g in goals if g.goal_type == GoalType.NET_WORTH]
    # Live figure, not the (possibly stale-by-a-day) history snapshot — see
    # docs/specs/goals.md R3. The growth *trend* above still legitimately
    # needs the 6-month history window; only the current position doesn't.
    current_nw = calculate_dashboard_metrics(db).net_worth

    forecasts = []
    for goal in nw_goals:
        remaining = goal.target_amount - current_nw
        if remaining <= 0:
            prediction, months_to_go = "已達成", 0
        elif avg_growth <= 0 or remaining / avg_growth > 1200:  # over 100 years
            prediction, months_to_go = "成長趨勢不明", 999
        else:
            months_to_go = remaining / avg_growth
            future_date = today + timedelta(days=int(months_to_go * 30))
            prediction = f"{future_date.year}年{future_date.month}月"

        forecasts.append({
            "goal_id":            goal.id,
            "current_amount":     current_nw,
            "target_amount":      goal.target_amount,
            "avg_monthly_growth": round(avg_growth, 0),
            "months_to_reach":    round(months_to_go, 1),
            "predicted_date":     prediction,
        })

    return {"growth_rate_6mo": round(avg_growth, 0), "forecasts": forecasts}


