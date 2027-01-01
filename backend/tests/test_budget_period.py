"""period_bounds() — docs/specs/monthly-review.md R1/R2."""

from datetime import date

import pytest

from backend.utils.budget_period import period_bounds


@pytest.mark.parametrize(
    "today, start_day, expected",
    [
        # D=1: calendar months.
        (date(2027, 1, 1), 1, (date(2027, 1, 1), date(2027, 1, 31))),
        (date(2027, 1, 31), 1, (date(2027, 1, 1), date(2027, 1, 31))),
        # D=11 across a year boundary (card whose 帳單日 is the 10th).
        (date(2027, 1, 1), 11, (date(2026, 12, 11), date(2027, 1, 10))),
        (date(2027, 1, 10), 11, (date(2026, 12, 11), date(2027, 1, 10))),
        (date(2027, 1, 11), 11, (date(2027, 1, 11), date(2027, 2, 10))),
        # D=31 clamps to the month's last day.
        (date(2027, 2, 15), 31, (date(2027, 1, 31), date(2027, 2, 27))),
        (date(2027, 2, 28), 31, (date(2027, 2, 28), date(2027, 3, 30))),
        (date(2028, 2, 29), 31, (date(2028, 2, 29), date(2028, 3, 30))),
        # D=30 in a 31-day month.
        (date(2027, 1, 31), 30, (date(2027, 1, 30), date(2027, 2, 27))),
    ],
)
def test_period_bounds_follow_start_day(today, start_day, expected):
    assert period_bounds(today, start_day) == expected


def test_today_is_always_inside_its_period():
    for start_day in (1, 10, 28, 29, 30, 31):
        d = date(2027, 1, 1)
        while d.year == 2027:
            start, end = period_bounds(d, start_day)
            assert start <= d <= end
            d = date.fromordinal(d.toordinal() + 1)


def test_starts_after_a_stored_period_that_overlaps_the_computed_one():
    # Stored period ran 12/11–1/10 under D=11; owner switches to D=1 on 1/5,
    # and asks on 1/12: the new period picks up the day after the stored one.
    assert period_bounds(date(2027, 1, 12), 1, latest_end=date(2027, 1, 10)) == (
        date(2027, 1, 11),
        date(2027, 1, 31),
    )


def test_stored_period_older_than_the_computed_start_is_ignored():
    # Months of unreported periods in between: plain R1 applies.
    assert period_bounds(date(2027, 5, 20), 11, latest_end=date(2027, 1, 10)) == (
        date(2027, 5, 11),
        date(2027, 6, 10),
    )
