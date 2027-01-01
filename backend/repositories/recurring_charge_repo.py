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
