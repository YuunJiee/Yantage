"""手機通知 — docs/specs/notifications.md."""
import base64
import json
from dataclasses import dataclass
from datetime import date, timedelta

from cryptography.hazmat.primitives import serialization
from py_vapid import Vapid01, Vapid02
from pywebpush import WebPushException, webpush
from sqlalchemy.orm import Session

from .. import models
from ..constants import AssetCategory
from ..repositories.asset_repo import AssetRepository
from ..repositories.notification_repo import NotificationRepository
from ..repositories.recurring_charge_repo import RecurringChargeRepository
from ..repositories.setting_repo import SettingRepository
from ..repositories.spending_repo import CREDIT_CARD
from ..utils.budget_period import _shift_month, _start_day_in
from ..utils.card_bill import bill_to_pay
from . import recurring_service, spending_service

__all__ = ["WebPushException", "webpush"]

CARD_REMIND_DAYS = 3
RECURRING_MIN_AMOUNT = 300
STALE_DAYS = 3
PAYMENT_GRACE_DAYS = 5  # card-due-reminder.md R3/R4
VAPID_CONTACT = "mailto:yantage@localhost"


@dataclass
class Reminder:
    key: str
    body: str
    url: str = "/"


# ── VAPID keys ────────────────────────────────────────────────────────────────

def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def vapid_keys(db: Session) -> tuple[str, str]:
    """(private PEM, public applicationServerKey). Generated once, kept in system_settings;
    both key names contain "key", so the settings API masks them."""
    settings = SettingRepository(db)
    private, public = settings.get("vapid_private_key"), settings.get("vapid_public_key")
    if private and public and private.value and public.value:
        return private.value, public.value
    vapid = Vapid01()
    vapid.generate_keys()
    pem = vapid.private_pem().decode()
    point = vapid.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    settings.upsert("vapid_private_key", pem)
    settings.upsert("vapid_public_key", _b64url(point))
    return pem, _b64url(point)


# ── What is due (N2) ─────────────────────────────────────────────────────────

def _md(d: date) -> str:
    return f"{d.month}/{d.day}"


def _due_in(year: int, month: int, day: int) -> date:
    return _start_day_in(year, month, day)


def _card_reminders(db: Session, today: date) -> list[Reminder]:
    out = []
    tracking_since = spending_service.tracking_since(db)
    for asset in AssetRepository(db).list_all():
        if asset.category != AssetCategory.LIABILITIES.value or asset.sub_category != CREDIT_CARD or not asset.payment_due_day:
            continue
        txs = list(asset.transactions or [])
        if sum(t.amount for t in txs) <= 0:
            continue
        for offset in (0, 1):
            due = _due_in(*_shift_month(today.year, today.month, offset), asset.payment_due_day)
            days = (due - today).days
            if days not in (0, CARD_REMIND_DAYS):
                continue
            prev = _due_in(*_shift_month(due.year, due.month, -1), asset.payment_due_day)
            lo, hi = prev + timedelta(days=PAYMENT_GRACE_DAYS), due + timedelta(days=PAYMENT_GRACE_DAYS)
            if any(t.is_transfer and t.amount < 0 and lo < t.date.date() <= hi for t in txs):
                continue
            bill = bill_to_pay(((t.date.date(), t.amount, bool(t.is_transfer)) for t in txs), due, asset.statement_day, tracking_since, today)
            amount = f" ${bill:,.0f}" if bill else ""
            body = f"{asset.name} 今天要繳卡費{amount}" if days == 0 else f"{asset.name} {_md(due)} 要繳卡費{amount}（還有 {days} 天）"
            out.append(Reminder(f"card:{asset.id}:{due.isoformat()}:{'today' if days == 0 else 'before'}", body))
    return out


def _recurring_reminder(db: Session, today: date) -> list[Reminder]:
    tomorrow = today + timedelta(days=1)
    due = [c for c in RecurringChargeRepository(db).list_active()
           if c.amount >= RECURRING_MIN_AMOUNT and recurring_service._dates_in(c, tomorrow, tomorrow)]
    if not due:
        return []
    parts = "、".join(f"{c.name} ${c.amount:,.0f}" for c in due)
    return [Reminder(f"recurring:{tomorrow.isoformat()}", f"明天扣款：{parts}", "/budget")]


def _period_reminders(db: Session, today: date) -> list[Reminder]:
    out = []
    current = spending_service.get_current(db)
    if current.period_start == today:
        out.append(Reminder(f"review:{(today - timedelta(days=1)).isoformat()}", "上一期結算好了，來看看"))
    if current.updated_at is not None:
        days = (today - current.updated_at.date()).days
        if days > STALE_DAYS:
            out.append(Reminder(f"stale:{current.period_start.isoformat()}", f"本期支出 {days} 天沒更新了", "/budget"))
    return out


def due_reminders(db: Session, today: date) -> list[Reminder]:
    return _card_reminders(db, today) + _recurring_reminder(db, today) + _period_reminders(db, today)


# ── Sending ──────────────────────────────────────────────────────────────────

def _push(db: Session, payload: dict) -> int:
    """Send to every subscription; drop the ones the push service says are gone (N3)."""
    repo = NotificationRepository(db)
    private_pem, _ = vapid_keys(db)
    # pywebpush reads a str as a file path or base64 DER, never PEM: hand it a parsed key.
    vapid = Vapid02.from_pem(private_pem.encode())
    delivered = 0
    for sub in repo.subscriptions():
        try:
            webpush(
                subscription_info={"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                data=json.dumps(payload, ensure_ascii=False),
                vapid_private_key=vapid,
                vapid_claims={"sub": VAPID_CONTACT},
                ttl=12 * 3600,
            )
            delivered += 1
        except WebPushException as e:
            status = getattr(getattr(e, "response", None), "status_code", None)
            if status in (404, 410):
                repo.delete_subscription(sub.endpoint)
    return delivered


def send_test(db: Session) -> int:
    return _push(db, {"title": "Yantage", "body": "通知設定完成", "url": "/"})


def send_due(db: Session, today: date) -> int:
    """N1/N2: each due reminder once. Nothing is logged when nobody is subscribed (N4)."""
    repo = NotificationRepository(db)
    if not repo.subscriptions():
        return 0
    sent = 0
    for reminder in due_reminders(db, today):
        if repo.was_sent(reminder.key):
            continue
        if _push(db, {"title": "Yantage", "body": reminder.body, "url": reminder.url}):
            sent += 1
        repo.mark_sent(reminder.key)
    return sent


def subscribe(db: Session, endpoint: str, p256dh: str, auth: str) -> None:
    NotificationRepository(db).upsert_subscription(endpoint, p256dh, auth)


def unsubscribe(db: Session, endpoint: str) -> None:
    NotificationRepository(db).delete_subscription(endpoint)


