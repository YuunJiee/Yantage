from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from .. import schemas, database
from ..repositories.goal_repo import GoalRepository
from ..services import goal_service

router = APIRouter(
    prefix="/api/goals",
    tags=["goals"],
    responses={404: {"description": "Not found"}},
)


@router.get("", include_in_schema=False)
@router.get("/", response_model=List[schemas.Goal])
def read_goals(skip: int = 0, limit: int = 100, db: Session = Depends(database.get_db)):
    return GoalRepository(db).list_all(skip=skip, limit=limit)


@router.post("", include_in_schema=False)
@router.post("/", response_model=schemas.Goal)
def create_goal(goal: schemas.GoalCreate, db: Session = Depends(database.get_db)):
    try:
        return goal_service.create(db, goal)
    except goal_service.GoalError as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.put("/{goal_id}", response_model=schemas.Goal)
def update_goal(goal_id: int, goal: schemas.GoalUpdate, db: Session = Depends(database.get_db)):
    repo = GoalRepository(db)
    existing = repo.get(goal_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="Goal not found")
    if goal.goal_type is not None and goal.goal_type != existing.goal_type:
        raise HTTPException(
            status_code=422,
            detail="Cannot change an existing goal's type — delete and recreate it instead",
        )
    try:
        return goal_service.update(db, goal_id, goal)
    except goal_service.GoalError as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.put("/{goal_id}/completed", response_model=schemas.Goal)
def set_goal_completed(goal_id: int, data: schemas.GoalCompletion, db: Session = Depends(database.get_db)):
    goal = goal_service.set_completed(db, goal_id, data.completed)
    if goal is None:
        raise HTTPException(status_code=404, detail="Goal not found")
    return goal


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(goal_id: int, db: Session = Depends(database.get_db)):
    if not GoalRepository(db).delete(goal_id):
        raise HTTPException(status_code=404, detail="Goal not found")
    return None
