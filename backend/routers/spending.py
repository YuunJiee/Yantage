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
    try:
        return spending_service.update_current(db, data)
    except spending_service.SpendingError as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.get("/periods/last-ended", response_model=schemas.PeriodReview)
def last_ended_period(db: Session = Depends(database.get_db)):
    return spending_service.last_ended(db)


@router.post("/periods/last-ended/review", status_code=status.HTTP_204_NO_CONTENT)
def review_last_ended_period(db: Session = Depends(database.get_db)):
    spending_service.review_last_ended(db)
    return None


@router.get("/periods", response_model=list[schemas.SpendingPeriod])
def list_periods(limit: int = 6, db: Session = Depends(database.get_db)):
    return spending_service.list_periods(db, limit)


@router.put("/periods/{period_id}", response_model=schemas.SpendingPeriod)
def update_period(period_id: int, data: schemas.SpendingPeriodUpdate, db: Session = Depends(database.get_db)):
    try:
        period = spending_service.update_period(db, period_id, data)
    except spending_service.SpendingError as e:
        raise HTTPException(status_code=422, detail=str(e))
    if period is None:
        raise HTTPException(status_code=404, detail="Spending period not found")
    return period


@router.post("/card-payments", status_code=status.HTTP_204_NO_CONTENT)
def create_card_payment(data: schemas.CardPaymentCreate, db: Session = Depends(database.get_db)):
    try:
        spending_service.record_card_payment(db, data)
    except spending_service.SpendingError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return None


@router.delete("/periods/{period_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_period(period_id: int, db: Session = Depends(database.get_db)):
    if not SpendingRepository(db).delete(period_id):
        raise HTTPException(status_code=404, detail="Spending period not found")
    return None
