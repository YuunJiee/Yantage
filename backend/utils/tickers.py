import re

# Bare Taiwan codes: 4-digit stocks plus ETF/bond codes such as 00878, 006208, 00679B.
_BARE_TW_CODE = re.compile(r"\d{4,6}[A-Z]?")


def is_taiwan_ticker(ticker: str) -> bool:
    t = ticker.upper()
    return t.endswith((".TW", ".TWO")) or _BARE_TW_CODE.fullmatch(t) is not None


def to_yahoo_ticker(ticker: str) -> str:
    """Suffix bare Taiwan codes with .TW (OTC stocks must be entered as .TWO)."""
    return f"{ticker}.TW" if _BARE_TW_CODE.fullmatch(ticker.upper()) else ticker
