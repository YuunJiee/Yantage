from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import schemas
from ..database import get_db
from ..services import analytics_service

router = APIRouter(
    prefix="/api/stats",
    tags=["stats"],
)


@router.get("/history")
def get_net_worth_history(range: str = "30d", db: Session = Depends(get_db)):
    return analytics_service.get_net_worth_history(db, range_str=range)


@router.get("/forecast", response_model=Optional[schemas.NetWorthForecast])
def get_goal_forecast(db: Session = Depends(get_db)):
    return analytics_service.compute_goal_forecast(db)


@router.get("/period-change", response_model=Optional[schemas.PeriodChange])
def get_period_change(db: Session = Depends(get_db)):
    return analytics_service.compute_period_change(db)
