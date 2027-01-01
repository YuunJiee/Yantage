"""Card spend derived from credit-card liabilities — docs/specs/monthly-review.md Revision 2."""

from datetime import date, datetime

import pytest

from backend import models
from backend.services import spending_service


@pytest.fixture
def today(monkeypatch):
    current = {"value": date(2027, 1, 20)}
    monkeypatch.setattr(spending_service, "_today", lambda: current["value"])
    return current


def _setting(db, key, value):
    db.merge(models.SystemSetting(key=key, value=value))
    db.commit()


def _asset(db, name, category, sub_category=None, price=1.0, **kw):
    a = models.Asset(name=name, category=category, sub_category=sub_category, current_price=price, **kw)
    db.add(a)
    db.commit()
    return a


def _tx(db, asset, amount, when, transfer=False):
    db.add(models.Transaction(asset_id=asset.id, amount=amount, buy_price=1, date=when, is_transfer=transfer))
    db.commit()


@pytest.fixture
def cards(db, today):
    _setting(db, "budget_start_day", "11")  # periods 12/11–1/10, 1/11–2/10
    card_a = _asset(db, "聯邦卡", "Liabilities", "Credit Card")
    card_b = _asset(db, "中信卡", "Liabilities", "Credit Card")
    loan = _asset(db, "就學貸款", "Liabilities", "Other Liability")
    bank = _asset(db, "台新", "Fluid", "Cash")
    return card_a, card_b, loan, bank


def _current(client):
    return client.get("/api/spending/periods/current").json()


def test_tracking_off_uses_the_stored_number(client, db, cards):
    card_a, *_ = cards
    _tx(db, card_a, 5000, datetime(2027, 1, 15))
    client.put("/api/spending/periods/current", json={"card_spent": 1234})
    body = _current(client)
    assert body["card_spent"] == 1234
    assert body["card_spent_source"] == "manual"


def test_derives_card_spend_from_every_credit_card_in_the_period(client, db, cards):
    card_a, card_b, loan, bank = cards
    _setting(db, "card_tracking_since", "2026-12-01")
    _tx(db, card_a, 3000, datetime(2027, 1, 11, 0, 5))   # first day, counts
    _tx(db, card_b, 2000, datetime(2027, 1, 18))
    _tx(db, card_a, -500, datetime(2027, 1, 19))         # refund, reduces
    _tx(db, card_a, -9000, datetime(2027, 1, 19), transfer=True)  # payment, ignored
    _tx(db, card_a, 700, datetime(2027, 1, 10, 23, 0))   # previous period
    _tx(db, loan, 50000, datetime(2027, 1, 15))          # not a credit card
    _tx(db, bank, -3000, datetime(2027, 1, 15))          # not a liability

    body = _current(client)
    assert body["period_start"] == "2027-01-11"
    assert body["card_spent"] == 4500
    assert body["card_spent_source"] == "cards"
    assert body["entry"] is None  # derived even before other_spent is ever saved


def test_the_cut_over_period_adds_card_changes_after_the_switch_to_the_stored_part(client, db, cards):
    card_a, *_ = cards
    client.put("/api/spending/periods/current", json={"card_spent": 1000})  # typed before switching
    _tx(db, card_a, 400, datetime(2027, 1, 14))          # before the switch: already in the 1000
    _setting(db, "card_tracking_since", "2027-01-16")
    _tx(db, card_a, 6000, datetime(2027, 1, 16, 9))      # re-entered as total owed
    assert _current(client)["card_spent"] == 7000


def test_periods_that_ended_before_the_switch_keep_their_stored_number(client, db, cards, today):
    card_a, *_ = cards
    today["value"] = date(2026, 12, 20)
    client.put("/api/spending/periods/current", json={"card_spent": 9702})
    _tx(db, card_a, 9702, datetime(2026, 12, 20))
    today["value"] = date(2027, 1, 20)
    _setting(db, "card_tracking_since", "2027-01-12")
    periods = client.get("/api/spending/periods").json()
    past = next(p for p in periods if p["period_start"] == "2026-12-11")
    assert (past["card_spent"], past["card_spent_source"]) == (9702, "manual")


def test_fully_derived_periods_reject_a_typed_card_amount(client, db, cards):
    _setting(db, "card_tracking_since", "2027-01-01")
    assert client.put("/api/spending/periods/current", json={"card_spent": 5}).status_code == 422
    r = client.put("/api/spending/periods/current", json={"other_spent": 12800})
    assert r.status_code == 200
    period_id = r.json()["entry"]["id"]
    assert client.put(f"/api/spending/periods/{period_id}", json={"card_spent": 5}).status_code == 422
    assert client.put(f"/api/spending/periods/{period_id}", json={"other_spent": 100}).status_code == 200


def test_manual_mode_still_requires_a_card_amount_on_create(client, db, cards):
    assert client.put("/api/spending/periods/current", json={"other_spent": 1}).status_code == 422


def test_staleness_follows_the_newest_card_update(client, db, cards):
    card_a, *_ = cards
    _setting(db, "card_tracking_since", "2027-01-01")
    _tx(db, card_a, 100, datetime(2027, 1, 19, 8, 30))
    assert _current(client)["updated_at"].startswith("2027-01-19T08:30")


# ── 繳卡費 ─────────────────────────────────────────────────────────────────────

def test_card_payment_writes_two_transfers_and_is_not_spending(client, db, cards):
    card_a, _, _, bank = cards
    _setting(db, "card_tracking_since", "2027-01-01")
    _tx(db, card_a, 9702, datetime(2027, 1, 12))
    r = client.post("/api/spending/card-payments", json={
        "card_asset_id": card_a.id, "from_asset_id": bank.id, "amount": 9702, "date": "2027-01-20T10:00:00",
    })
    assert r.status_code == 204
    rows = db.query(models.Transaction).filter(models.Transaction.is_transfer.is_(True)).all()
    assert sorted((t.asset_id, t.amount) for t in rows) == sorted([(card_a.id, -9702), (bank.id, -9702)])
    assert _current(client)["card_spent"] == 9702


@pytest.mark.parametrize("body_fn", [
    lambda c, l, b, s: {"card_asset_id": l.id, "from_asset_id": b.id, "amount": 1},      # not a credit card
    lambda c, l, b, s: {"card_asset_id": c.id, "from_asset_id": s.id, "amount": 1},      # source not Fluid
    lambda c, l, b, s: {"card_asset_id": c.id, "from_asset_id": b.id, "amount": 0},      # amount must be > 0
    lambda c, l, b, s: {"card_asset_id": c.id, "from_asset_id": b.id, "amount": -5},
    lambda c, l, b, s: {"card_asset_id": 999, "from_asset_id": b.id, "amount": 1},       # unknown card
])
def test_card_payment_validation(client, db, cards, body_fn):
    card_a, _, loan, bank = cards
    stock = _asset(db, "0050", "Stock", "ETF", ticker="0050.TW")
    r = client.post("/api/spending/card-payments", json=body_fn(card_a, loan, bank, stock))
    assert r.status_code == 422
    assert db.query(models.Transaction).count() == 0
