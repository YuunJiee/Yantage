"""The bill a credit-card payment settles (docs/specs/card-due-reminder.md Revision 2). Pure functions."""
from datetime import date
from typing import Iterable, Optional

from .budget_period import _shift_month, _start_day_in


def statement_date_for(due: date, statement_day: int) -> date:
    """R8: the latest statement day strictly before the due date."""
    same_month = _start_day_in(due.year, due.month, statement_day)
    return same_month if same_month < due else _start_day_in(*_shift_month(due.year, due.month, -1), statement_day)


def bill_to_pay(txs: Iterable[tuple[date, float, bool]], due: date, statement_day: Optional[int],
                tracking_since: Optional[date], today: date) -> Optional[float]:
    """R9: balance at the statement date minus 繳卡費 transfers after it; None when it can't be known.

    `txs` are (date, amount, is_transfer) rows of the card.
    """
    if not statement_day:
        return None
    statement = statement_date_for(due, statement_day)
    if statement >= today or tracking_since is None or tracking_since > statement:
        return None
    rows = list(txs)
    billed = sum(a for d, a, _ in rows if d <= statement)
    paid = sum(-a for d, a, transfer in rows if transfer and a < 0 and d > statement)
    balance = sum(a for _, a, _ in rows)
    return max(min(billed - paid, balance), 0.0)
