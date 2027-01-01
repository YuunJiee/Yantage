from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import schemas
from ..database import get_db
from ..services import market_service

router = APIRouter(prefix="/api/market", tags=["market"])


@router.get("/indices", response_model=list[schemas.MarketIndex])
def get_indices(db: Session = Depends(get_db)):
    return market_service.indices(db)
