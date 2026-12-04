from abc import ABC, abstractmethod
from threading import Lock

from sqlalchemy.orm import Session


class ExchangeProvider(ABC):
    #: Minutes between scheduled syncs. Override per-provider (see wallet.py)
    #: — scheduler.py reads this instead of hardcoding an interval per provider,
    #: so adding a new provider needs no scheduler.py changes.
    sync_interval_minutes: int = 60

    def __init__(self) -> None:
        self._sync_lock = Lock()

    def sync(self, db: Session) -> bool:
        """Sync balances from exchange to DB. Returns True on success.

        Serialized: overlapping runs (button + scheduler) would each create the
        same new asset."""
        # shortcut: in-process lock, needs a DB lock if the backend ever runs several workers
        with self._sync_lock:
            return self._sync(db)

    @abstractmethod
    def _sync(self, db: Session) -> bool:
        ...
