
import requests
import logging
import time
from sqlalchemy.orm import Session
from ..repositories.setting_repo import SettingRepository

logger = logging.getLogger(__name__)

_RATE_SETTING_KEY = "exchange_rate_usdtwd"

# Cache duration in seconds (e.g., 5 minutes)
CACHE_DURATION = 300
_rate_cache = {
    "rate": 32.0, # Default fallback
    "timestamp": 0
}

def get_usdt_twd_rate(db: Session = None) -> float:
    """
    Get the current USDT/TWD exchange rate.
    Uses caching to avoid excessive API calls.
    Prioritizes MAX API -> DB Saved Value -> Hardcoded Fallback.
    """
    global _rate_cache
    now = time.time()
    
    # Check Cache
    if now - _rate_cache["timestamp"] < CACHE_DURATION:
        return _rate_cache["rate"]
        
    # Fetch from External Source (MAX)
    rate = fetch_rate_from_max()
    
    if rate:
        _rate_cache["rate"] = rate
        _rate_cache["timestamp"] = now
        
        # Update DB if session provided
        if db:
            try:
                SettingRepository(db).upsert(_RATE_SETTING_KEY, str(rate))
            except Exception as e:
                logger.error(f"Failed to update exchange rate in DB: {e}")

        return rate

    # Fallback to DB if external fetch failed
    if db:
        try:
            setting = SettingRepository(db).get(_RATE_SETTING_KEY)
            if setting:
                _rate_cache["rate"] = float(setting.value)
        except Exception as e:
            logger.error(f"Failed to read exchange rate from DB: {e}")

    # Cache failures too, or every asset valued would wait on its own request.
    _rate_cache["timestamp"] = now
    logger.warning(f"Using fallback USDT/TWD rate {_rate_cache['rate']}")
    return _rate_cache["rate"]

def fetch_rate_from_max() -> float:
    try:
        response = requests.get("https://max-api.maicoin.com/api/v3/tickers?markets[]=usdttwd", timeout=5)
        if response.status_code == 200:
            data = response.json()
            for item in data:
                if item['market'] == 'usdttwd':
                    rate = float(item['last'])
                    logger.info(f"Fetched USDT/TWD rate from MAX: {rate}")
                    return rate
    except Exception as e:
        logger.error(f"Error fetching rate from MAX: {e}")
    return None
