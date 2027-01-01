from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import schemas, database
from ..repositories.spending_repo import SpendingRepository
from ..services import spending_service

router = APIRouter(
    prefix="/api/spending",
    tags=["spending"],
)


@router.get("/periods/current", response_model=schemas.SpendingCurrent)
def get_current_period(db: Session = Depends(database.get_db)):
    return spending_service.get_current(db)


@router.put("/periods/current", response_model=schemas.SpendingCurrent)
def update_current_period(data: schemas.SpendingCurrentUpdate, db: Session = Depends(database.get_db)):
    return spending_service.update_current(db, data)


@router.get("/periods", response_model=list[schemas.SpendingPeriod])
def list_periods(limit: int = 6, db: Session = Depends(database.get_db)):
    return SpendingRepository(db).list_recent(limit)


@router.put("/periods/{period_id}", response_model=schemas.SpendingPeriod)
def update_period(period_id: int, data: schemas.SpendingPeriodUpdate, db: Session = Depends(database.get_db)):
    row = SpendingRepository(db).update(period_id, data)
    if row is None:
        raise HTTPException(status_code=404, detail="Spending period not found")
    return row


@router.delete("/periods/{period_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_period(period_id: int, db: Session = Depends(database.get_db)):
    if not SpendingRepository(db).delete(period_id):
        raise HTTPException(status_code=404, detail="Spending period not found")
    return None
