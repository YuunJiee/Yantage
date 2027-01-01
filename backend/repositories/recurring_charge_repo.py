from datetime import date, datetime

from sqlalchemy.orm import Session

from .. import models
from .base import CrudRepository


class RecurringChargeRepository(CrudRepository[models.RecurringCharge]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, models.RecurringCharge)

    def list_all(self, skip: int = 0, limit: int = 500) -> list[models.RecurringCharge]:
        return self._base_query().order_by(models.RecurringCharge.day_of_month, models.RecurringCharge.id).offset(skip).limit(limit).all()

    def list_active(self) -> list[models.RecurringCharge]:
        return [c for c in self.list_all() if c.active]

    def post(self, charge: models.RecurringCharge, amount: float, buy_price: float, when: datetime, charge_day: date) -> None:
        """One auto-posted row and the bookmark that it was written, in the same commit."""
        self.db.add(models.Transaction(
            asset_id=charge.pay_from_asset_id, amount=amount, buy_price=buy_price,
            date=when, is_transfer=False, note=f"固定扣款・{charge.name}",
        ))
        charge.last_posted_date = charge_day
        self.db.commit()
