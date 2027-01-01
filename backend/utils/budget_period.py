import calendar
from datetime import date, timedelta


def _start_day_in(year: int, month: int, start_day: int) -> date:
    return date(year, month, min(start_day, calendar.monthrange(year, month)[1]))


def _shift_month(year: int, month: int, delta: int) -> tuple[int, int]:
    index = year * 12 + (month - 1) + delta
    return index // 12, index % 12 + 1


def period_bounds(today: date, start_day: int, latest_end: date | None = None) -> tuple[date, date]:
    """Inclusive (start, end) of the spending period containing `today`.

    `start_day` is the first day of each period, clamped to short months.
    `latest_end` is the end of the newest stored period: it keeps its own
    bounds even after the setting changes, so a new period must begin after
    it (docs/specs/monthly-review.md R2).
    """
    start = _start_day_in(today.year, today.month, start_day)
    if start > today:
        start = _start_day_in(*_shift_month(today.year, today.month, -1), start_day)
    if latest_end is not None and latest_end >= start:
        start = latest_end + timedelta(days=1)

    next_start = _start_day_in(start.year, start.month, start_day)
    if next_start <= start:
        next_start = _start_day_in(*_shift_month(start.year, start.month, 1), start_day)
    return start, next_start - timedelta(days=1)


def charge_dates(day_of_month: int, start: date, end: date) -> list[date]:
    """Dates a monthly charge on `day_of_month` falls on within start..end inclusive,
    clamped to short months (docs/specs/recurring-charges.md R1)."""
    dates, (year, month) = [], (start.year, start.month)
    while (year, month) <= (end.year, end.month):
        d = _start_day_in(year, month, day_of_month)
        if start <= d <= end:
            dates.append(d)
        year, month = _shift_month(year, month, 1)
    return dates


def installment_dates(day_of_month: int, first_charge: date, total: int, interval_months: int = 1) -> list[date]:
    """Every installment date: `day_of_month` in the month of `first_charge` and every
    `interval_months` after it, `total` in all (recurring-charges.md Revision 2)."""
    return [_start_day_in(*_shift_month(first_charge.year, first_charge.month, k * interval_months), day_of_month)
            for k in range(total)]


def interval_dates(day_of_month: int, anchor: date, interval_months: int, start: date, end: date) -> list[date]:
    """Charge dates within start..end for a bill every `interval_months`, counted forwards
    and backwards from the anchor's month (recurring-charges.md Revision 3 R1')."""
    anchor_index = anchor.year * 12 + anchor.month - 1
    first_index = start.year * 12 + start.month - 1
    # First month at or after `start` that is a whole number of intervals from the anchor.
    index = first_index + (anchor_index - first_index) % interval_months
    dates = []
    while True:
        d = _start_day_in(index // 12, index % 12 + 1, day_of_month)
        if d > end:
            return dates
        if d >= start:
            dates.append(d)
        index += interval_months
