from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import database, schemas
from ..repositories.recurring_charge_repo import RecurringChargeRepository
from ..services import recurring_service

router = APIRouter(prefix="/api/recurring-charges", tags=["recurring-charges"])


# Next.js strips the trailing slash when proxying, so both spellings are served (as in goals.py).
@router.get("", include_in_schema=False)
@router.get("/", response_model=list[schemas.RecurringCharge])
def list_charges(db: Session = Depends(database.get_db)):
    return recurring_service.list_all(db)


@router.post("", include_in_schema=False)
@router.post("/", response_model=schemas.RecurringCharge)
def create_charge(data: schemas.RecurringChargeCreate, db: Session = Depends(database.get_db)):
    try:
        return recurring_service.create(db, data)
    except recurring_service.RecurringChargeError as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.put("/{charge_id}", response_model=schemas.RecurringCharge)
def update_charge(charge_id: int, data: schemas.RecurringChargeUpdate, db: Session = Depends(database.get_db)):
    try:
        charge = recurring_service.update(db, charge_id, data)
    except recurring_service.RecurringChargeError as e:
        raise HTTPException(status_code=422, detail=str(e))
    if charge is None:
        raise HTTPException(status_code=404, detail="Recurring charge not found")
    return charge


@router.delete("/{charge_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_charge(charge_id: int, db: Session = Depends(database.get_db)):
    if not RecurringChargeRepository(db).delete(charge_id):
        raise HTTPException(status_code=404, detail="Recurring charge not found")
    return None
