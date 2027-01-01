"""大盤 line on the home screen (docs/specs/home-glance.md R3)."""
import json
import time
import logging

from sqlalchemy.orm import Session

from . import price_service
from .settings_service import get_setting_or_default

logger = logging.getLogger(__name__)

LABELS = {"^TWII": "台股", "^GSPC": "S&P 500", "^IXIC": "那斯達克", "^DJI": "道瓊", "BTC": "比特幣", "ETH": "以太幣"}
CACHE_SECONDS = 600
_cache: dict[str, tuple[float, dict | None]] = {}


def _symbols(db: Session) -> list[str]:
    setting = get_setting_or_default(db, "market_indices")
    try:
        value = json.loads(setting.value) if setting else []
    except (json.JSONDecodeError, TypeError):
        return []
    return [s.strip() for s in value if isinstance(s, str) and s.strip()] if isinstance(value, list) else []


def _fetch(symbol: str) -> dict | None:
    is_yahoo = symbol.startswith("^") or "." in symbol
    price, previous = price_service.fetch_yahoo_quote(symbol) if is_yahoo else price_service.fetch_crypto_quote(symbol)
    if price <= 0 or not previous:
        return None
    return {"symbol": symbol, "label": LABELS.get(symbol.upper(), symbol), "price": price,
            "change_pct": round((price / previous - 1) * 100, 2)}


def indices(db: Session, now: float | None = None) -> list[dict]:
    now = time.time() if now is None else now
    result = []
    for symbol in _symbols(db):
        cached = _cache.get(symbol)
        if cached is None or now - cached[0] > CACHE_SECONDS:
            try:
                cached = (now, _fetch(symbol))
            except Exception as e:  # one bad symbol never hides the others
                logger.error(f"market index {symbol} failed: {e}")
                cached = (now, None)
            _cache[symbol] = cached
        if cached[1] is not None:
            result.append(cached[1])
    return result
