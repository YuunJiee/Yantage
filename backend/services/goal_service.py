"""Goal writes that need more than the generic repository: savings plans (docs/specs/savings-plans.md)."""
from datetime import datetime

from sqlalchemy.orm import Session

from .. import models, schemas
from ..repositories.asset_repo import AssetRepository
from ..repositories.goal_repo import GoalRepository


class GoalError(ValueError):
    pass


def _check_asset(db: Session, asset_id: int | None) -> None:
    if asset_id is not None and AssetRepository(db).get(asset_id) is None:
        raise GoalError("asset_id does not exist")


def create(db: Session, data: schemas.GoalCreate) -> models.Goal:
    _check_asset(db, data.asset_id)
    return GoalRepository(db).create(data)


def update(db: Session, goal_id: int, data: schemas.GoalUpdate) -> models.Goal | None:
    repo = GoalRepository(db)
    if "asset_id" in data.model_fields_set:
        _check_asset(db, data.asset_id)
    return repo.update(goal_id, data)


def set_completed(db: Session, goal_id: int, completed: bool) -> models.Goal | None:
    repo = GoalRepository(db)
    goal = repo.get(goal_id)
    if goal is None:
        return None
    return repo.set_completed(goal, datetime.now() if completed else None)
