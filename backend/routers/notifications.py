from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from .. import database, schemas
from ..services import notification_service

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("/vapid-public-key")
def vapid_public_key(db: Session = Depends(database.get_db)):
    return {"key": notification_service.vapid_keys(db)[1]}


@router.post("/subscriptions", status_code=status.HTTP_204_NO_CONTENT)
def subscribe(data: schemas.PushSubscriptionCreate, db: Session = Depends(database.get_db)):
    notification_service.subscribe(db, data.endpoint, data.keys.p256dh, data.keys.auth)
    return None


@router.delete("/subscriptions", status_code=status.HTTP_204_NO_CONTENT)
def unsubscribe(data: schemas.PushSubscriptionDelete, db: Session = Depends(database.get_db)):
    notification_service.unsubscribe(db, data.endpoint)
    return None


@router.post("/test")
def send_test(db: Session = Depends(database.get_db)):
    return {"sent": notification_service.send_test(db)}
