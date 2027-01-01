"""/api/spending — docs/specs/monthly-review.md."""

from datetime import date

import pytest

from backend import models
from backend.services import spending_service


@pytest.fixture
def today(monkeypatch):
    current = {"value": date(2027, 1, 1)}
    monkeypatch.setattr(spending_service, "_today", lambda: current["value"])
    return current


def _set_start_day(db, day: int):
    db.merge(models.SystemSetting(key="budget_start_day", value=str(day)))
    db.commit()


def test_current_without_entry_reports_bounds_and_creates_nothing(client, db, today):
    _set_start_day(db, 11)
    r = client.get("/api/spending/periods/current")
    assert r.status_code == 200
    assert r.json() == {
        "period_start": "2026-12-11", "period_end": "2027-01-10",
        "card_spent": 0, "card_spent_source": "manual", "recurring_charged": 0, "recurring_pending": 0,
        "updated_at": None, "entry": None,
    }
    assert db.query(models.SpendingPeriod).count() == 0


def test_put_current_creates_then_overwrites(client, db, today):
    _set_start_day(db, 11)
    r = client.put("/api/spending/periods/current", json={"card_spent": 5000})
    assert r.status_code == 200
    body = r.json()
    assert body["period_start"] == "2026-12-11"
    assert body["entry"]["card_spent"] == 5000
    assert body["entry"]["other_spent"] == 0

    r = client.put("/api/spending/periods/current", json={"card_spent": 7200, "other_spent": 12800})
    entry = r.json()["entry"]
    assert entry["card_spent"] == 7200  # overwritten, not summed
    assert entry["other_spent"] == 12800

    r = client.put("/api/spending/periods/current", json={"card_spent": 8000})
    assert r.json()["entry"]["other_spent"] == 12800  # omitted = unchanged
    assert db.query(models.SpendingPeriod).count() == 1


def test_changing_start_day_keeps_the_stored_period(client, db, today):
    _set_start_day(db, 11)
    client.put("/api/spending/periods/current", json={"card_spent": 100})
    _set_start_day(db, 1)

    # Still inside the stored 12/11–1/10 period.
    today["value"] = date(2027, 1, 5)
    assert client.get("/api/spending/periods/current").json()["period_end"] == "2027-01-10"

    # Next period starts the day after, ends before the next new start day.
    today["value"] = date(2027, 1, 12)
    r = client.get("/api/spending/periods/current").json()
    assert (r["period_start"], r["period_end"], r["entry"]) == ("2027-01-11", "2027-01-31", None)


def test_list_is_newest_first(client, db, today):
    _set_start_day(db, 1)
    for d in (date(2026, 11, 3), date(2027, 1, 3), date(2026, 12, 3)):
        today["value"] = d
        client.put("/api/spending/periods/current", json={"card_spent": d.month})
    r = client.get("/api/spending/periods?limit=2")
    assert [p["period_start"] for p in r.json()] == ["2027-01-01", "2026-12-01"]


def test_update_and_delete_a_past_period(client, db, today):
    _set_start_day(db, 1)
    today["value"] = date(2026, 12, 20)
    period_id = client.put("/api/spending/periods/current", json={"card_spent": 9000}).json()["entry"]["id"]
    today["value"] = date(2027, 1, 2)

    r = client.put(f"/api/spending/periods/{period_id}", json={"card_spent": 9702})
    assert r.status_code == 200
    assert r.json()["card_spent"] == 9702
    assert r.json()["period_start"] == "2026-12-01"

    assert client.delete(f"/api/spending/periods/{period_id}").status_code == 204
    assert client.delete(f"/api/spending/periods/{period_id}").status_code == 404
    assert client.put(f"/api/spending/periods/{period_id}", json={"card_spent": 1}).status_code == 404


@pytest.mark.parametrize(
    "method, path, body",
    [
        ("put", "/api/spending/periods/current", {"card_spent": -1}),
        ("put", "/api/spending/periods/current", {"card_spent": 1, "other_spent": -1}),
        ("put", "/api/spending/periods/current", {"card_spent": None}),
        ("put", "/api/spending/periods/current", {}),
    ],
)
def test_rejects_invalid_current_writes(client, today, method, path, body):
    assert getattr(client, method)(path, json=body).status_code == 422


def test_rejects_invalid_past_period_writes(client, db, today):
    period_id = client.put("/api/spending/periods/current", json={"card_spent": 1}).json()["entry"]["id"]
    for body in ({"card_spent": -1}, {"other_spent": -5}, {"card_spent": None}, {"other_spent": None}):
        assert client.put(f"/api/spending/periods/{period_id}", json=body).status_code == 422


def test_reading_a_legacy_negative_row_still_serializes(client, db, today):
    # Write-time validation must not leak into read schemas (prod 500 incident).
    db.add(models.SpendingPeriod(
        period_start=date(2027, 1, 1), period_end=date(2027, 1, 31), card_spent=-10, other_spent=-1,
    ))
    db.commit()
    assert client.get("/api/spending/periods").status_code == 200
    assert client.get("/api/spending/periods/current").json()["entry"]["card_spent"] == -10


def test_bad_start_day_setting_falls_back_to_1(client, db, today):
    db.merge(models.SystemSetting(key="budget_start_day", value="abc"))
    db.commit()
    assert client.get("/api/spending/periods/current").json()["period_start"] == "2027-01-01"
