from datetime import date

from sqlalchemy.orm import Session

from .. import models, schemas
from ..repositories.spending_repo import SpendingRepository
from ..utils.budget_period import period_bounds
from .settings_service import get_setting_or_default


def _today() -> date:
    # Naive local date: the container runs with TZ=Asia/Taipei (see migration 0010).
    return date.today()


def _start_day(db: Session) -> int:
    setting = get_setting_or_default(db, "budget_start_day")
    try:
        day = int(setting.value) if setting else 1
    except ValueError:
        return 1
    return day if 1 <= day <= 31 else 1


def _current(db: Session) -> tuple[date, date, models.SpendingPeriod | None]:
    repo = SpendingRepository(db)
    today = _today()
    row = repo.get_containing(today)
    if row is not None:
        return row.period_start, row.period_end, row
    latest = repo.latest_ended_before(today)
    start, end = period_bounds(today, _start_day(db), latest.period_end if latest else None)
    return start, end, None


def get_current(db: Session) -> schemas.SpendingCurrent:
    start, end, row = _current(db)
    return schemas.SpendingCurrent(period_start=start, period_end=end, entry=row)


def update_current(db: Session, data: schemas.SpendingCurrentUpdate) -> schemas.SpendingCurrent:
    start, end, row = _current(db)
    if row is None:
        row = models.SpendingPeriod(
            period_start=start, period_end=end, card_spent=data.card_spent, other_spent=data.other_spent or 0,
        )
        db.add(row)
    else:
        row.card_spent = data.card_spent
        if data.other_spent is not None:
            row.other_spent = data.other_spent
    db.commit()
    db.refresh(row)
    return schemas.SpendingCurrent(period_start=start, period_end=end, entry=row)
