from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session

from .. import models, schemas
from ..constants import AssetCategory
from ..repositories.asset_repo import AssetRepository
from ..repositories.goal_repo import GoalRepository
from ..repositories.net_worth_history_repo import NetWorthHistoryRepository
from ..repositories.spending_repo import CREDIT_CARD, SpendingRepository
from ..utils.budget_period import period_bounds
from ..utils.currency import is_usd_denominated
from . import recurring_service
from .settings_service import get_setting_or_default


class SpendingError(ValueError):
    """A write the spending rules refuse; the router turns it into a 422."""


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


def _tracking_since(db: Session) -> date | None:
    setting = get_setting_or_default(db, "card_tracking_since")
    try:
        return date.fromisoformat(setting.value) if setting and setting.value else None
    except ValueError:
        return None


def _current_bounds(db: Session) -> tuple[date, date, models.SpendingPeriod | None]:
    repo = SpendingRepository(db)
    today = _today()
    row = repo.get_containing(today)
    if row is not None:
        return row.period_start, row.period_end, row
    latest = repo.latest_ended_before(today)
    start, end = period_bounds(today, _start_day(db), latest.period_end if latest else None)
    return start, end, None


def current_period_start(db: Session) -> date:
    return _current_bounds(db)[0]


def _fully_derived(start: date, since: date | None) -> bool:
    return since is not None and since <= start


def _resolve(db: Session, start: date, end: date, row: models.SpendingPeriod | None):
    """(card_spent, source, updated_at) for a period — docs/specs/monthly-review.md Revision 2."""
    since = _tracking_since(db)
    stored = row.card_spent if row else 0.0
    row_updated = row.updated_at if row else None
    if since is None or end < since:
        return stored, "manual", row_updated
    repo = SpendingRepository(db)
    # The cut-over period keeps what was typed before the switch and adds card changes from then on.
    from_day = start if _fully_derived(start, since) else since
    card = repo.card_spend(from_day, end) + (0.0 if _fully_derived(start, since) else stored)
    card -= recurring_service.installment_principal(db, start, end, since)
    latest = repo.latest_card_change(from_day, end)
    updated = max((d for d in (row_updated, latest) if d is not None), default=None)
    return card, "cards", updated


def _recurring(db: Session, start: date, end: date, source: str) -> tuple[float, float]:
    return recurring_service.period_totals(db, start, end, _today(), card_tracking=source == "cards")


def _period(db: Session, row: models.SpendingPeriod) -> schemas.SpendingPeriod:
    card, source, updated = _resolve(db, row.period_start, row.period_end, row)
    charged, _ = _recurring(db, row.period_start, row.period_end, source)
    return schemas.SpendingPeriod(
        id=row.id, period_start=row.period_start, period_end=row.period_end,
        card_spent=card, card_spent_source=source, other_spent=row.other_spent,
        recurring_charged=charged, plan_funded=row.plan_funded or 0, reviewed_at=row.reviewed_at,
        updated_at=updated or row.updated_at,
    )


def get_current(db: Session) -> schemas.SpendingCurrent:
    start, end, row = _current_bounds(db)
    card, source, updated = _resolve(db, start, end, row)
    charged, pending = _recurring(db, start, end, source)
    return schemas.SpendingCurrent(
        period_start=start, period_end=end, card_spent=card, card_spent_source=source,
        recurring_charged=charged, recurring_pending=pending,
        updated_at=updated, entry=_period(db, row) if row else None,
    )


def list_periods(db: Session, limit: int) -> list[schemas.SpendingPeriod]:
    return [_period(db, row) for row in SpendingRepository(db).list_recent(limit)]


def _check_card_write(db: Session, start: date, card_spent: float | None) -> None:
    if card_spent is not None and _fully_derived(start, _tracking_since(db)):
        raise SpendingError("card_spent is derived from credit-card liabilities for this period")


def update_current(db: Session, data: schemas.SpendingCurrentUpdate) -> schemas.SpendingCurrent:
    start, end, row = _current_bounds(db)
    _check_card_write(db, start, data.card_spent)
    if row is None:
        if data.card_spent is None and not _fully_derived(start, _tracking_since(db)):
            raise SpendingError("card_spent is required while card spend is entered by hand")
        row = models.SpendingPeriod(
            period_start=start, period_end=end,
            card_spent=data.card_spent or 0, other_spent=data.other_spent or 0, plan_funded=data.plan_funded or 0,
        )
        db.add(row)
    else:
        if data.card_spent is not None:
            row.card_spent = data.card_spent
        if data.other_spent is not None:
            row.other_spent = data.other_spent
        if data.plan_funded is not None:
            row.plan_funded = data.plan_funded
        row.updated_at = datetime.now()
    db.commit()
    db.refresh(row)
    return get_current(db)


def update_period(db: Session, period_id: int, data: schemas.SpendingPeriodUpdate) -> schemas.SpendingPeriod | None:
    repo = SpendingRepository(db)
    row = repo.get(period_id)
    if row is None:
        return None
    _check_card_write(db, row.period_start, data.card_spent)
    return _period(db, repo.update(period_id, data))


def record_card_payment(db: Session, data: schemas.CardPaymentCreate) -> None:
    assets = AssetRepository(db)
    card = assets.get(data.card_asset_id)
    source = assets.get(data.from_asset_id)
    if card is None or card.category != AssetCategory.LIABILITIES.value or card.sub_category != CREDIT_CARD:
        raise SpendingError("card_asset_id must be a credit-card liability")
    if source is None or source.category != AssetCategory.FLUID.value or is_usd_denominated(source):
        raise SpendingError("from_asset_id must be a TWD cash account")
    SpendingRepository(db).add_card_payment(card, source, data.amount, data.date or datetime.now())


# ── 每期結算回顧 (docs/specs/period-review.md) ───────────────────────────────

def _last_ended_bounds(db: Session) -> tuple[date, date, models.SpendingPeriod | None]:
    """R1: the period just before the current one — its stored row, or derived bounds."""
    repo = SpendingRepository(db)
    current_start, _, _ = _current_bounds(db)
    day_before = current_start - timedelta(days=1)
    row = repo.get_containing(day_before)
    if row is not None:
        return row.period_start, row.period_end, row
    older = repo.latest_ended_before(day_before)
    start, _ = period_bounds(day_before, _start_day(db), older.period_end if older else None)
    return start, day_before, None


def _plan_contributions(db: Session, start: date, end: date) -> list[schemas.PlanContribution]:
    """Each active savings plan's linked-account change over the period (savings-plans.md Decision 2)."""
    out = []
    spending = SpendingRepository(db)
    assets = AssetRepository(db)
    for goal in GoalRepository(db).list_all():
        if goal.goal_type != "SAVINGS" or goal.asset_id is None or goal.completed_at is not None:
            continue
        asset = assets.get(goal.asset_id)
        if asset is None or is_usd_denominated(asset):
            continue  # TWD plans only; a USD account has no reliable TWD change here
        change = spending.asset_change(asset.id, start, end) * (asset.current_price or 1)
        out.append(schemas.PlanContribution(goal_id=goal.id, name=goal.name, amount=change))
    return out


def last_ended(db: Session) -> schemas.PeriodReview:
    start, end, row = _last_ended_bounds(db)
    card, source, _ = _resolve(db, start, end, row)
    charged, _ = _recurring(db, start, end, source)
    history = NetWorthHistoryRepository(db)
    before = history.value_on_or_before((start - timedelta(days=1)).isoformat())
    after = history.value_on_or_before(end.isoformat())
    return schemas.PeriodReview(
        id=row.id if row else None, period_start=start, period_end=end,
        card_spent=card, card_spent_source=source,
        other_spent=row.other_spent if row else 0, recurring_charged=charged,
        plan_funded=(row.plan_funded or 0) if row else 0, reviewed_at=row.reviewed_at if row else None,
        net_worth_start=before, net_worth_end=after,
        plan_contributions=_plan_contributions(db, start, end),
    )


def review_last_ended(db: Session) -> None:
    """R4 確認: creates the row if the period never had one, then stamps it."""
    start, end, row = _last_ended_bounds(db)
    if row is None:
        row = models.SpendingPeriod(period_start=start, period_end=end, card_spent=0, other_spent=0)
        db.add(row)
    row.reviewed_at = datetime.now()
    db.commit()
