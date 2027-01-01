"""固定扣款 and 分期 — docs/specs/recurring-charges.md."""
from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session

from .. import models, schemas
from ..constants import AssetCategory
from ..repositories.asset_repo import AssetRepository
from ..repositories.recurring_charge_repo import RecurringChargeRepository
from ..repositories.spending_repo import CREDIT_CARD
from ..utils.budget_period import charge_dates, installment_dates, interval_dates
from ..utils.currency import is_usd_denominated


class RecurringChargeError(ValueError):
    pass


def _today() -> date:
    return date.today()


def _is_card(asset: models.Asset | None) -> bool:
    return asset is not None and asset.category == AssetCategory.LIABILITIES.value and asset.sub_category == CREDIT_CARD


def _check_pay_from(db: Session, asset_id: int | None) -> None:
    if asset_id is None:
        return  # 自己繳
    asset = AssetRepository(db).get(asset_id)
    if not (_is_card(asset) or (asset is not None and asset.category == AssetCategory.FLUID.value)):
        raise RecurringChargeError("pay_from_asset_id must be a credit card or a cash account")


def _interval(charge: models.RecurringCharge) -> int:
    return charge.interval_months or 1


def _installments(charge: models.RecurringCharge) -> list[date] | None:
    if charge.installments_total is None or charge.first_charge_date is None:
        return None
    return installment_dates(charge.day_of_month, charge.first_charge_date, charge.installments_total, _interval(charge))


def _dates_in(charge: models.RecurringCharge, start: date, end: date) -> list[date]:
    if start > end:
        return []
    all_dates = _installments(charge)
    if all_dates is not None:
        return [d for d in all_dates if start <= d <= end]
    if charge.first_charge_date is not None:
        return interval_dates(charge.day_of_month, charge.first_charge_date, _interval(charge), start, end)
    return charge_dates(charge.day_of_month, start, end)


def _listed(charge: models.RecurringCharge, fallback: date) -> date:
    return charge.created_at.date() if charge.created_at else fallback


def to_schema(charge: models.RecurringCharge) -> schemas.RecurringCharge:
    out = schemas.RecurringCharge.model_validate(charge)
    dates = _installments(charge)
    if dates is not None:
        left = sum(1 for d in dates if d > _today())
        out.remaining_installments, out.remaining_amount = left, left * charge.amount
    return out


def list_all(db: Session) -> list[schemas.RecurringCharge]:
    return [to_schema(c) for c in RecurringChargeRepository(db).list_all()]


def create(db: Session, data: schemas.RecurringChargeCreate) -> schemas.RecurringCharge:
    _check_pay_from(db, data.pay_from_asset_id)
    return to_schema(RecurringChargeRepository(db).create(data))


def update(db: Session, charge_id: int, data: schemas.RecurringChargeUpdate) -> schemas.RecurringCharge | None:
    repo = RecurringChargeRepository(db)
    existing = repo.get(charge_id)
    if existing is None:
        return None
    if "pay_from_asset_id" in data.model_fields_set:
        _check_pay_from(db, data.pay_from_asset_id)
    fields = data.model_dump(exclude_unset=True)
    try:
        schemas.check_recurring_anchor(
            fields.get("installments_total", existing.installments_total),
            fields.get("first_charge_date", existing.first_charge_date),
            fields.get("interval_months", existing.interval_months),
        )
    except ValueError as e:
        raise RecurringChargeError(str(e))
    return to_schema(repo.update(charge_id, data))


def period_totals(db: Session, start: date, end: date, today: date, card_tracking: bool) -> tuple[float, float]:
    """(charged, pending) for a period.

    Charged: bank-paid bills (R3), plus card-paid installments while card tracking is on,
    since the card balance won't show them (Revision 2 I1). Card-paid bills come through
    the card itself (R4). Pending sets aside everything still to come (R5)."""
    assets = AssetRepository(db)
    charged = pending = 0.0
    for charge in RecurringChargeRepository(db).list_active():
        via_card = _is_card(assets.get(charge.pay_from_asset_id))
        counts = not via_card or (card_tracking and _installments(charge) is not None)
        for day in _dates_in(charge, start, end):
            if day > today:
                pending += charge.amount
            elif counts and day >= _listed(charge, start):
                charged += charge.amount
    return charged, pending


def installment_principal(db: Session, start: date, end: date, tracking_since: date) -> float:
    """Principal of card installments that entered a card's total owed within start..end,
    to take out of derived card spend (Revision 2 I2)."""
    assets = AssetRepository(db)
    total = 0.0
    for charge in RecurringChargeRepository(db).list_all():
        dates = _installments(charge)
        if dates is None or not _is_card(assets.get(charge.pay_from_asset_id)):
            continue
        anchor = max(_listed(charge, start), tracking_since)
        if start <= anchor <= end:
            total += charge.amount * sum(1 for d in dates if d >= anchor)
    return total


def post_due_charges(db: Session, today: date) -> int:
    """Write each due, not-yet-posted charge onto its paying account (Revision 3 R8).
    Safe to run any number of times: `last_posted_date` remembers what was written."""
    assets = AssetRepository(db)
    repo = RecurringChargeRepository(db)
    posted = 0
    for charge in repo.list_active():
        if charge.pay_from_asset_id is None:
            continue  # 自己繳: no account
        asset = assets.get(charge.pay_from_asset_id)
        if asset is None:
            continue
        if _is_card(asset):
            if _installments(charge) is not None:
                continue  # principal already in the card's total owed (Revision 2 I2)
            amount, price = charge.amount, asset.current_price or 1
        elif asset.category == AssetCategory.FLUID.value and not is_usd_denominated(asset):
            price = asset.current_price or 1
            amount = -charge.amount / price
        else:
            continue
        since = _listed(charge, today)
        if charge.last_posted_date is not None:
            since = max(since, charge.last_posted_date + timedelta(days=1))
        for day in _dates_in(charge, since, today):
            repo.post(charge, amount, price, datetime.combine(day, datetime.min.time()).replace(hour=9), day)
            posted += 1
    return posted
