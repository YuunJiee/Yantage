"""手機通知 — docs/specs/notifications.md. pywebpush is mocked, except one test that runs it for real up to the HTTP post."""

from datetime import date, datetime

import pytest

from backend import models
from backend.services import notification_service, recurring_service, spending_service


class FakeResponse:
    def __init__(self, status_code):
        self.status_code = status_code


@pytest.fixture
def sent(monkeypatch):
    class Calls(list):
        pass
    calls, fail = Calls(), {}

    def fake_webpush(subscription_info, data, **kw):
        calls.append((subscription_info["endpoint"], data))
        if subscription_info["endpoint"] in fail:
            raise notification_service.WebPushException("gone", response=FakeResponse(fail[subscription_info["endpoint"]]))
    monkeypatch.setattr(notification_service, "webpush", fake_webpush)
    calls.fail = fail
    return calls


@pytest.fixture
def today(monkeypatch, db):
    current = {"value": date(2027, 1, 22)}
    for mod in (spending_service, recurring_service):
        monkeypatch.setattr(mod, "_today", lambda: current["value"])
    db.merge(models.SystemSetting(key="budget_start_day", value="20"))
    db.commit()
    return current


def _subscribe(client, endpoint="https://push.example/a"):
    return client.post("/api/notifications/subscriptions", json={"endpoint": endpoint, "keys": {"p256dh": "k", "auth": "a"}})


def _card(db, due_day, balance=9000, transfers=()):
    card = models.Asset(name="中信卡", category="Liabilities", sub_category="Credit Card", current_price=1, payment_due_day=due_day)
    db.add(card)
    db.commit()
    db.add(models.Transaction(asset_id=card.id, amount=balance, buy_price=1, date=datetime(2026, 12, 1)))
    for amount, when in transfers:
        db.add(models.Transaction(asset_id=card.id, amount=amount, buy_price=1, date=when, is_transfer=True))
    db.commit()
    return card


def _bodies(db, day):
    return [r.body for r in notification_service.due_reminders(db, day)]


def test_vapid_public_key_is_stable_and_not_in_settings(client, db):
    k1 = client.get("/api/notifications/vapid-public-key").json()["key"]
    assert k1 == client.get("/api/notifications/vapid-public-key").json()["key"]
    assert len(k1) > 80
    listed = {s["key"]: s["value"] for s in client.get("/api/settings/").json()}
    assert "vapid_private_key" not in listed or "PRIVATE" not in (listed["vapid_private_key"] or "")


def test_subscribe_update_unsubscribe(client, db):
    assert _subscribe(client).status_code == 204
    assert _subscribe(client).status_code == 204
    assert db.query(models.PushSubscription).count() == 1
    assert client.request("DELETE", "/api/notifications/subscriptions", json={"endpoint": "https://push.example/a"}).status_code == 204
    assert db.query(models.PushSubscription).count() == 0


def test_test_push_reaches_every_subscription_and_gone_ones_are_removed(client, db, sent):
    _subscribe(client, "https://push.example/a")
    _subscribe(client, "https://push.example/gone")
    sent.fail["https://push.example/gone"] = 410
    assert client.post("/api/notifications/test").json() == {"sent": 1}
    assert [e for e, _ in sent] == ["https://push.example/a", "https://push.example/gone"]
    assert [s.endpoint for s in db.query(models.PushSubscription)] == ["https://push.example/a"]


def test_card_due_three_days_before_and_on_the_day(db, today):
    _card(db, 25)
    assert _bodies(db, date(2027, 1, 22)) == ["中信卡 1/25 要繳卡費（還有 3 天）"]
    assert _bodies(db, date(2027, 1, 23)) == []
    assert _bodies(db, date(2027, 1, 25)) == ["中信卡 今天要繳卡費"]


def test_card_due_skipped_when_paid_or_nothing_owed(db, today):
    _card(db, 25, transfers=[(-9000, datetime(2027, 1, 20))])   # still owes 0 → skipped
    _card(db, 25, balance=12000, transfers=[(-9000, datetime(2027, 1, 20))])  # paid in window
    assert _bodies(db, date(2027, 1, 22)) == []


def test_card_due_in_early_next_month(db, today):
    _card(db, 1)
    assert _bodies(db, date(2027, 1, 29)) == ["中信卡 2/1 要繳卡費（還有 3 天）"]


def test_recurring_tomorrow_merged_and_small_ones_skipped(db, today):
    bank = models.Asset(name="台新", category="Fluid", current_price=1)
    db.add(bank)
    db.commit()
    for name, amount in [("中華電信", 599), ("網路費", 400), ("App", 90)]:
        db.add(models.RecurringCharge(name=name, amount=amount, day_of_month=23, pay_from_asset_id=bank.id, active=True, interval_months=1))
    db.commit()
    assert _bodies(db, date(2027, 1, 22)) == ["明天扣款：中華電信 $599、網路費 $400"]


def test_new_period_and_stale_spending(db, today):
    assert _bodies(db, date(2027, 1, 20)) == ["上一期結算好了，來看看"]
    db.add(models.SpendingPeriod(period_start=date(2027, 1, 20), period_end=date(2027, 2, 19), card_spent=1,
                                 updated_at=datetime(2027, 1, 21, 10)))
    db.commit()
    today["value"] = date(2027, 1, 25)
    assert _bodies(db, date(2027, 1, 25)) == ["本期支出 4 天沒更新了"]


def test_send_due_sends_each_reminder_once(client, db, today, sent):
    _subscribe(client)
    _card(db, 25)
    assert notification_service.send_due(db, date(2027, 1, 22)) == 1
    assert notification_service.send_due(db, date(2027, 1, 22)) == 0
    assert len(sent) == 1


def test_send_due_without_subscribers_logs_nothing(db, today, sent):
    _card(db, 25)
    assert notification_service.send_due(db, date(2027, 1, 22)) == 0
    assert db.query(models.NotificationLog).count() == 0


def test_real_pywebpush_accepts_our_stored_key(client, db, monkeypatch):
    """Regression (prod 500, 2027-01-02): the stored PEM must be usable by the real pywebpush.
    Only the HTTP post is replaced; key parsing, VAPID signing and payload encryption are real."""
    import base64
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    import pywebpush

    browser_key = ec.generate_private_key(ec.SECP256R1())
    p256dh = base64.urlsafe_b64encode(browser_key.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)).decode().rstrip("=")
    auth = base64.urlsafe_b64encode(b"0123456789abcdef").decode().rstrip("=")
    client.post("/api/notifications/subscriptions", json={"endpoint": "https://fcm.googleapis.com/fcm/send/x", "keys": {"p256dh": p256dh, "auth": auth}})

    posted = []

    class Ok:
        status_code = 201
        text = ""
        headers: dict = {}

    monkeypatch.setattr(pywebpush.requests, "post", lambda url, **kw: posted.append((url, kw["headers"])) or Ok())
    r = client.post("/api/notifications/test")
    assert r.status_code == 200 and r.json() == {"sent": 1}
    assert posted[0][1]["Authorization"].startswith("vapid t=")


def test_card_due_names_the_bill_with_a_statement_day_and_tracking(db, today):
    """card-due-reminder.md Revision 2 R8/R9: spend after the 1/10 statement isn't part of the 1/25 bill."""
    card = _card(db, 25, balance=9000)
    card.statement_day = 10
    db.add(models.Transaction(asset_id=card.id, amount=3000, buy_price=1, date=datetime(2027, 1, 15)))
    db.commit()
    assert _bodies(db, date(2027, 1, 22)) == ["中信卡 1/25 要繳卡費（還有 3 天）"]   # tracking off: no amount
    db.merge(models.SystemSetting(key="card_tracking_since", value="2026-11-01"))
    db.commit()
    assert _bodies(db, date(2027, 1, 22)) == ["中信卡 1/25 要繳卡費 $9,000（還有 3 天）"]


def test_bill_to_pay_rules():
    from backend.utils.card_bill import bill_to_pay, statement_date_for
    assert statement_date_for(date(2027, 1, 25), 10) == date(2027, 1, 10)
    assert statement_date_for(date(2027, 2, 1), 16) == date(2027, 1, 16)
    assert statement_date_for(date(2027, 3, 31), 31) == date(2027, 2, 28)
    rows = [(date(2026, 12, 1), 9000, False), (date(2027, 1, 15), 3000, False), (date(2027, 1, 18), -2000, True)]
    assert bill_to_pay(rows, date(2027, 1, 25), 10, date(2026, 11, 1), date(2027, 1, 22)) == 7000
    assert bill_to_pay(rows, date(2027, 1, 25), 10, None, date(2027, 1, 22)) is None          # no tracking
    assert bill_to_pay(rows, date(2027, 1, 25), 10, date(2027, 1, 12), date(2027, 1, 22)) is None  # tracking began after
    assert bill_to_pay(rows, date(2027, 1, 25), None, date(2026, 11, 1), date(2027, 1, 22)) is None
    assert bill_to_pay(rows, date(2027, 1, 25), 10, date(2026, 11, 1), date(2027, 1, 10)) is None   # statement not passed
    assert bill_to_pay(rows + [(date(2027, 1, 19), -9000, True)], date(2027, 1, 25), 10, date(2026, 11, 1), date(2027, 1, 22)) == 0
