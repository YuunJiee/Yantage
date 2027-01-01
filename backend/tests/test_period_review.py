"""每期結算回顧 — docs/specs/period-review.md, plus savings-plans.md R6 (plan_funded)."""

from datetime import date, datetime

import pytest

from backend import models
from backend.services import recurring_service, spending_service


@pytest.fixture
def today(monkeypatch, db):
    current = {"value": date(2027, 1, 22)}
    monkeypatch.setattr(spending_service, "_today", lambda: current["value"])
    monkeypatch.setattr(recurring_service, "_today", lambda: current["value"])
    db.merge(models.SystemSetting(key="budget_start_day", value="20"))   # current 1/20–2/19, last 12/20–1/19
    db.commit()
    return current


def _snap(db, day, value):
    db.add(models.NetWorthHistory(date=day, value=value))
    db.commit()


def test_nothing_has_ended_yet_without_history(client, db, today):
    body = client.get("/api/spending/periods/last-ended").json()
    assert body["period_start"] == "2026-12-20" and body["period_end"] == "2027-01-19"
    assert body["id"] is None and body["reviewed_at"] is None
    assert body["card_spent"] == 0


def test_reports_the_stored_row_and_net_worth_change_with_nearest_earlier_snapshots(client, db, today):
    db.add(models.SpendingPeriod(period_start=date(2026, 12, 20), period_end=date(2027, 1, 19), card_spent=9000, other_spent=3000))
    _snap(db, "2026-12-17", 1_000_000)      # nearest on/before 12/19
    _snap(db, "2027-01-18", 1_050_000)      # nearest on/before 1/19
    _snap(db, "2027-01-21", 2_000_000)      # after the period: ignored
    body = client.get("/api/spending/periods/last-ended").json()
    assert (body["card_spent"], body["other_spent"]) == (9000, 3000)
    assert (body["net_worth_start"], body["net_worth_end"]) == (1_000_000, 1_050_000)


def test_review_creates_the_row_when_missing_and_stamps_it(client, db, today):
    assert client.post("/api/spending/periods/last-ended/review").status_code == 204
    row = db.query(models.SpendingPeriod).one()
    assert (row.period_start, row.period_end) == (date(2026, 12, 20), date(2027, 1, 19))
    assert row.reviewed_at is not None
    assert client.get("/api/spending/periods/last-ended").json()["reviewed_at"] is not None
    # Periods list shows it as reviewed too.
    assert client.get("/api/spending/periods").json()[0]["reviewed_at"] is not None


def test_review_keeps_the_stored_bounds_of_an_existing_row(client, db, today):
    db.add(models.SpendingPeriod(period_start=date(2026, 12, 15), period_end=date(2027, 1, 19), card_spent=1))
    db.commit()
    body = client.get("/api/spending/periods/last-ended").json()
    assert body["period_start"] == "2026-12-15"


def test_plan_funded_is_stored_and_editable_even_when_card_spend_is_derived(client, db, today):
    db.merge(models.SystemSetting(key="card_tracking_since", value="2026-01-01"))
    db.commit()
    r = client.put("/api/spending/periods/current", json={"other_spent": 100, "plan_funded": 30000})
    assert r.status_code == 200
    assert r.json()["entry"]["plan_funded"] == 30000
    pid = r.json()["entry"]["id"]
    assert client.put(f"/api/spending/periods/{pid}", json={"plan_funded": 25000}).json()["plan_funded"] == 25000
    assert client.put(f"/api/spending/periods/{pid}", json={"plan_funded": -1}).status_code == 422


def test_plan_contributions_are_each_linked_accounts_change_over_the_period(client, db, today):
    trip = models.Asset(name="日本畢旅", category="Fluid", sub_category="Cash", current_price=1)
    db.add(trip)
    db.commit()
    db.add(models.Goal(name="日本畢旅", target_amount=40000, goal_type="SAVINGS", target_date=date(2027, 6, 30), asset_id=trip.id))
    for amount, when in [(5000, datetime(2026, 12, 10)), (6700, datetime(2026, 12, 21)), (-200, datetime(2027, 1, 5)), (6700, datetime(2027, 1, 20))]:
        db.add(models.Transaction(asset_id=trip.id, amount=amount, buy_price=1, date=when))
    db.commit()
    contributions = client.get("/api/spending/periods/last-ended").json()["plan_contributions"]
    assert contributions == [{"goal_id": 1, "name": "日本畢旅", "amount": 6500}]
