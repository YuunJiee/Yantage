"""固定扣款 and 分期 — docs/specs/recurring-charges.md."""
from datetime import date

from sqlalchemy.orm import Session

from .. import models, schemas
from ..constants import AssetCategory
from ..repositories.asset_repo import AssetRepository
from ..repositories.recurring_charge_repo import RecurringChargeRepository
from ..repositories.spending_repo import CREDIT_CARD
from ..utils.budget_period import charge_dates, installment_dates


class RecurringChargeError(ValueError):
    pass


def _today() -> date:
    return date.today()


def _is_card(asset: models.Asset | None) -> bool:
    return asset is not None and asset.category == AssetCategory.LIABILITIES.value and asset.sub_category == CREDIT_CARD


def _check_pay_from(db: Session, asset_id: int) -> None:
    asset = AssetRepository(db).get(asset_id)
    if not (_is_card(asset) or (asset is not None and asset.category == AssetCategory.FLUID.value)):
        raise RecurringChargeError("pay_from_asset_id must be a credit card or a cash account")


def _installments(charge: models.RecurringCharge) -> list[date] | None:
    if charge.installments_total is None or charge.first_charge_date is None:
        return None
    return installment_dates(charge.day_of_month, charge.first_charge_date, charge.installments_total)


def _dates_in(charge: models.RecurringCharge, start: date, end: date) -> list[date]:
    all_dates = _installments(charge)
    if all_dates is None:
        return charge_dates(charge.day_of_month, start, end)
    return [d for d in all_dates if start <= d <= end]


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
    if data.pay_from_asset_id is not None:
        _check_pay_from(db, data.pay_from_asset_id)
    fields = data.model_dump(exclude_unset=True)
    total = fields.get("installments_total", existing.installments_total)
    first = fields.get("first_charge_date", existing.first_charge_date)
    if (total is None) != (first is None):
        raise RecurringChargeError("installments_total and first_charge_date go together")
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
