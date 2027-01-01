from datetime import date, datetime, time

from sqlalchemy.orm import Session

from .. import models
from ..constants import AssetCategory
from .base import CrudRepository

CREDIT_CARD = "Credit Card"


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

    def _card_changes(self, start: date, end: date):
        """Non-transfer balance changes on credit-card liabilities, start..end inclusive."""
        return (
            self.db.query(models.Transaction)
            .join(models.Asset, models.Transaction.asset_id == models.Asset.id)
            .filter(
                models.Asset.category == AssetCategory.LIABILITIES.value,
                models.Asset.sub_category == CREDIT_CARD,
                models.Transaction.is_transfer.isnot(True),
                models.Transaction.date >= datetime.combine(start, time.min),
                models.Transaction.date <= datetime.combine(end, time.max),
            )
        )

    def card_spend(self, start: date, end: date) -> float:
        return float(sum(t.amount for t in self._card_changes(start, end)))

    def latest_card_change(self, start: date, end: date) -> datetime | None:
        latest = self._card_changes(start, end).order_by(models.Transaction.date.desc()).first()
        return latest.date if latest else None

    def add_card_payment(self, card: models.Asset, source: models.Asset, amount: float, when: datetime) -> None:
        """Both sides of a card payment in one commit, so neither can exist alone."""
        self.db.add_all([
            models.Transaction(asset_id=card.id, amount=-amount, buy_price=card.current_price or 1,
                               date=when, is_transfer=True, note="繳卡費"),
            models.Transaction(asset_id=source.id, amount=-amount, buy_price=source.current_price or 1,
                               date=when, is_transfer=True, note=f"繳卡費 · {card.name}"),
        ])
        self.db.commit()

    def asset_change(self, asset_id: int, start: date, end: date) -> float:
        """Sum of an asset's transactions dated start..end inclusive (units, not TWD)."""
        rows = (
            self.db.query(models.Transaction)
            .filter(
                models.Transaction.asset_id == asset_id,
                models.Transaction.date >= datetime.combine(start, time.min),
                models.Transaction.date <= datetime.combine(end, time.max),
            )
        )
        return float(sum(t.amount for t in rows))
