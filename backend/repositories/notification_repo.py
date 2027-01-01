from sqlalchemy.orm import Session

from .. import models


class NotificationRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def subscriptions(self) -> list[models.PushSubscription]:
        return self.db.query(models.PushSubscription).order_by(models.PushSubscription.id).all()

    def upsert_subscription(self, endpoint: str, p256dh: str, auth: str) -> None:
        sub = self.db.query(models.PushSubscription).filter_by(endpoint=endpoint).first()
        if sub is None:
            self.db.add(models.PushSubscription(endpoint=endpoint, p256dh=p256dh, auth=auth))
        else:
            sub.p256dh, sub.auth = p256dh, auth
        self.db.commit()

    def delete_subscription(self, endpoint: str) -> None:
        self.db.query(models.PushSubscription).filter_by(endpoint=endpoint).delete()
        self.db.commit()

    def was_sent(self, key: str) -> bool:
        return self.db.get(models.NotificationLog, key) is not None

    def mark_sent(self, key: str) -> None:
        self.db.add(models.NotificationLog(key=key))
        self.db.commit()
