"""固定扣款 — docs/specs/recurring-charges.md."""

from datetime import date, datetime

import pytest

from backend import models
from backend.services import spending_service


@pytest.fixture
def today(monkeypatch):
    current = {"value": date(2027, 1, 25)}
    monkeypatch.setattr(spending_service, "_today", lambda: current["value"])
    return current


def _setting(db, key, value):
    db.merge(models.SystemSetting(key=key, value=value))
    db.commit()


@pytest.fixture
def accounts(db, today):
    _setting(db, "budget_start_day", "20")  # period 1/20–2/19
    card = models.Asset(name="聯邦卡", category="Liabilities", sub_category="Credit Card", current_price=1)
    bank = models.Asset(name="台新", category="Fluid", sub_category="Cash", current_price=1)
    loan = models.Asset(name="就學貸款", category="Liabilities", sub_category="Loan", current_price=1)
    db.add_all([card, bank, loan])
    db.commit()
    return card, bank, loan


def _charge(client, pay_from, day, amount, name="x", **kw):
    r = client.post("/api/recurring-charges/", json={
        "name": name, "amount": amount, "day_of_month": day, "pay_from_asset_id": pay_from.id, **kw,
    })
    assert r.status_code == 200, r.text
    return r.json()


def _backdate(db, charge_id, when=datetime(2026, 1, 1)):
    db.get(models.RecurringCharge, charge_id).created_at = when
    db.commit()


def test_crud_and_validation(client, db, accounts):
    card, bank, loan = accounts
    c = _charge(client, bank, 10, 599, name="中華電信")
    assert c["active"] is True
    assert client.get("/api/recurring-charges/").json()[0]["name"] == "中華電信"
    assert client.put(f"/api/recurring-charges/{c['id']}", json={"amount": 699}).json()["amount"] == 699
    for bad in [{"pay_from_asset_id": loan.id}, {"pay_from_asset_id": 999}, {"day_of_month": 0}, {"day_of_month": 32}, {"amount": -1}]:
        body = {"name": "x", "amount": 1, "day_of_month": 1, "pay_from_asset_id": bank.id, **bad}
        assert client.post("/api/recurring-charges/", json=body).status_code == 422, bad
    assert client.put(f"/api/recurring-charges/{c['id']}", json={"pay_from_asset_id": loan.id}).status_code == 422
    assert client.delete(f"/api/recurring-charges/{c['id']}").status_code == 204
    assert client.delete(f"/api/recurring-charges/{c['id']}").status_code == 404


def test_bank_paid_charges_count_once_charged_and_pending_ones_are_set_aside(client, db, accounts):
    card, bank, _ = accounts
    for day, amount, pay in [(22, 599, bank), (25, 1000, bank), (5, 300, bank), (10, 390, card)]:
        _backdate(db, _charge(client, pay, day, amount)["id"])
    paused = _charge(client, bank, 21, 5000, active=False)
    _backdate(db, paused["id"])
    _setting(db, "card_tracking_since", "2026-12-01")

    body = client.get("/api/spending/periods/current").json()
    assert body["recurring_charged"] == 1599          # 1/22 + 1/25 (the day itself counts); card bill comes via the card
    assert body["recurring_pending"] == 300 + 390     # 2/5 bank + 2/10 card are still to come


def test_card_paid_charges_count_when_card_tracking_is_off(client, db, accounts):
    card, *_ = accounts
    _backdate(db, _charge(client, card, 21, 390)["id"])
    assert client.get("/api/spending/periods/current").json()["recurring_charged"] == 390


def test_a_charge_added_later_does_not_count_before_it_existed(client, db, accounts, today):
    _, bank, _ = accounts
    c = _charge(client, bank, 22, 599)        # created "now" (real clock), after 1/22 in this test's world? set explicitly:
    _backdate(db, c["id"], datetime(2027, 1, 24, 9))
    assert client.get("/api/spending/periods/current").json()["recurring_charged"] == 0


def test_past_periods_include_their_bank_paid_charges(client, db, accounts, today):
    _, bank, _ = accounts
    _backdate(db, _charge(client, bank, 22, 599)["id"])
    today["value"] = date(2026, 12, 30)
    client.put("/api/spending/periods/current", json={"card_spent": 100})
    today["value"] = date(2027, 1, 25)
    past = [p for p in client.get("/api/spending/periods").json() if p["period_start"] == "2026-12-20"][0]
    assert past["recurring_charged"] == 599
