import json
import logging
from datetime import datetime
from sqlalchemy.orm import Session

from ..repositories.net_worth_history_repo import NetWorthHistoryRepository
from ..utils.category_rules import is_negative_category
from .asset_service import AssetService

logger = logging.getLogger(__name__)


def snapshot_net_worth(db: Session) -> None:
    """Write today's net worth to NetWorthHistory.

    Called by the scheduler after each price update so the history endpoint
    can serve from fast snapshot reads instead of recalculating every request.
    """
    today = datetime.now().strftime("%Y-%m-%d")
    assets = AssetService(db).list_all()

    net_worth = 0.0
    unrealized = 0.0
    breakdown: dict[str, float] = {}

    for asset in assets:
        if not asset.include_in_net_worth:
            continue
        val = asset.value_twd or 0.0
        unrealized += (-1 if is_negative_category(asset.category) else 1) * (asset.unrealized_pl or 0.0)
        if is_negative_category(asset.category):
            net_worth -= val
            breakdown[asset.category] = breakdown.get(asset.category, 0.0) - val
        else:
            net_worth += val
            breakdown[asset.category] = breakdown.get(asset.category, 0.0) + val

    rounded = round(net_worth, 0)

    # Skip writing if net worth is zero — likely means prices failed to fetch
    if rounded == 0:
        logger.info("Net worth snapshot skipped: calculated value is 0 (possible price fetch failure)")
        return

    breakdown_json = json.dumps({k: round(v, 0) for k, v in breakdown.items()})

    try:
        NetWorthHistoryRepository(db).upsert(today, rounded, breakdown_json, round(unrealized, 0))
        logger.info(f"Net worth snapshot saved: {today} = {rounded:,.0f}")
    except Exception as e:
        logger.error(f"Failed to save net worth snapshot: {e}")
        db.rollback()
