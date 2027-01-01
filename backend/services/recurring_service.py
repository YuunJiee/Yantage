"""固定扣款 — docs/specs/recurring-charges.md."""
from datetime import date

from sqlalchemy.orm import Session

from .. import models, schemas
from ..constants import AssetCategory
from ..repositories.asset_repo import AssetRepository
from ..repositories.recurring_charge_repo import RecurringChargeRepository
from ..repositories.spending_repo import CREDIT_CARD
from ..utils.budget_period import charge_dates


class RecurringChargeError(ValueError):
    pass


def _is_card(asset: models.Asset | None) -> bool:
    return asset is not None and asset.category == AssetCategory.LIABILITIES.value and asset.sub_category == CREDIT_CARD


def _check_pay_from(db: Session, asset_id: int) -> None:
    asset = AssetRepository(db).get(asset_id)
    if not (_is_card(asset) or (asset is not None and asset.category == AssetCategory.FLUID.value)):
        raise RecurringChargeError("pay_from_asset_id must be a credit card or a cash account")


def create(db: Session, data: schemas.RecurringChargeCreate) -> models.RecurringCharge:
    _check_pay_from(db, data.pay_from_asset_id)
    return RecurringChargeRepository(db).create(data)


def update(db: Session, charge_id: int, data: schemas.RecurringChargeUpdate) -> models.RecurringCharge | None:
    if data.pay_from_asset_id is not None:
        _check_pay_from(db, data.pay_from_asset_id)
    return RecurringChargeRepository(db).update(charge_id, data)


def period_totals(db: Session, start: date, end: date, today: date, card_tracking: bool) -> tuple[float, float]:
    """(charged, pending) for a period. Charged counts only bills that reach spending through
    this rule: bank-paid ones, and card-paid ones while card spend is typed by hand (R3/R4).
    Pending sets aside every bill still to come, whatever pays it (R5)."""
    assets = AssetRepository(db)
    charged = pending = 0.0
    for charge in RecurringChargeRepository(db).list_active():
        listed = charge.created_at.date() if charge.created_at else start
        via_card = _is_card(assets.get(charge.pay_from_asset_id))
        for day in charge_dates(charge.day_of_month, start, end):
            if day > today:
                pending += charge.amount
            elif day >= listed and not (via_card and card_tracking):
                charged += charge.amount
    return charged, pending
