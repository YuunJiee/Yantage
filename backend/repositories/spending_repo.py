from datetime import date

from sqlalchemy.orm import Session

from .. import models
from .base import CrudRepository


class SpendingRepository(CrudRepository[models.SpendingPeriod]):
    def __init__(self, db: Session) -> None:
        super().__init__(db, models.SpendingPeriod)

    def get_containing(self, day: date) -> models.SpendingPeriod | None:
        return (
            self._base_query()
            .filter(models.SpendingPeriod.period_start <= day, models.SpendingPeriod.period_end >= day)
            .first()
        )

    def latest_ended_before(self, day: date) -> models.SpendingPeriod | None:
        return (
            self._base_query()
            .filter(models.SpendingPeriod.period_end < day)
            .order_by(models.SpendingPeriod.period_end.desc())
            .first()
        )

    def list_recent(self, limit: int) -> list[models.SpendingPeriod]:
        return self._base_query().order_by(models.SpendingPeriod.period_start.desc()).limit(limit).all()
