from sqlalchemy import Column, Integer, String, Float, Date, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from .database import Base

class CryptoConnection(Base):
    __tablename__ = "crypto_connections"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String) # e.g. "My Pionex", "Main Wallet"
    provider = Column(String) # "pionex", "max", "wallet"
    api_key = Column(String, nullable=True)
    api_secret = Column(String, nullable=True)
    address = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.now)

    assets = relationship("Asset", back_populates="connection", cascade="all, delete-orphan")

class Asset(Base):
    __tablename__ = "assets"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    ticker = Column(String, index=True) # e.g., AAPL, BTC/USDT
    category = Column(String, index=True) # e.g., Fluid, Stock, Crypto, Fixed, Receivables, Liabilities
    sub_category = Column(String, nullable=True) # e.g., Cash, Stock, Real Estate
    current_price = Column(Float, default=0.0)
    # Yahoo previous close / Binance 24h open, for 今天 on the home screen (home-glance.md R1).
    previous_close = Column(Float, nullable=True)
    last_updated_at = Column(DateTime, default=datetime.now)
    include_in_net_worth = Column(Boolean, default=True)
    icon = Column(String, nullable=True)
    payment_due_day = Column(Integer, nullable=True)  # Day of month for credit card payment (1-31)
    statement_day = Column(Integer, nullable=True)  # credit card 每月結帳日 (card-due-reminder.md Revision 2)
    source = Column(String, default="manual") # manual, max, binance
    
    # Pro Features
    network = Column(String, nullable=True) # e.g. "Scroll", "Ethereum", "BSC"
    contract_address = Column(String, nullable=True) # 0x...
    decimals = Column(Integer, default=18) # for Web3 precision

    # Multi-Integration
    connection_id = Column(Integer, ForeignKey("crypto_connections.id"), nullable=True, index=True)
    connection = relationship("CryptoConnection", back_populates="assets")

    transactions = relationship("Transaction", back_populates="asset", cascade="all, delete-orphan")

class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)
    asset_id = Column(Integer, ForeignKey("assets.id"), index=True)
    amount = Column(Float) # Quantity
    buy_price = Column(Float) # Average Cost
    date = Column(DateTime, default=datetime.now)
    is_transfer = Column(Boolean, default=False)
    note = Column(String, nullable=True)  # Optional memo / description

    asset = relationship("Asset", back_populates="transactions")

class Goal(Base):
    __tablename__ = "goals"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    target_amount = Column(Float)
    goal_type = Column(String)  # "SAVINGS" (goals.md Revision 1; older rows may hold other values)
    allocation_data = Column(String, nullable=True)  # JSON: {"Stock": 60, "Fluid": 40} for ASSET_ALLOCATION
    # SAVINGS (docs/specs/savings-plans.md): empty date = someday; the account holds the money.
    target_date = Column(Date, nullable=True)
    start_date = Column(Date, nullable=True)  # empty = saving now (savings-plans.md Revision 2)
    monthly_amount = Column(Float, nullable=True)  # saved by amount instead of by date (Revision 3)
    asset_id = Column(Integer, ForeignKey("assets.id", ondelete="SET NULL"), nullable=True)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.now)


class BudgetCategory(Base):
    __tablename__ = "budget_categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)          # e.g. "食物", "交通"
    icon = Column(String, nullable=True)       # lucide-react icon name, e.g. "ShoppingBag"
    budget_amount = Column(Float)              # Monthly budget in TWD
    color = Column(String, nullable=True)      # Optional color hint
    note = Column(String, nullable=True)       # Optional note
    group_name = Column(String, nullable=True) # BudgetGroup value: "Needs", "Wants", "Growth", "Savings", "Unassigned"
    created_at = Column(DateTime, default=datetime.now)

class IncomeItem(Base):
    __tablename__ = "income_items"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)          # e.g. "Salary", "Dividend"
    amount = Column(Float)                     # Expected monthly income
    created_at = Column(DateTime, default=datetime.now)

class SpendingPeriod(Base):
    """What was actually spent in one budget period, as two hand-entered
    totals (docs/specs/monthly-review.md). Bounds are stored, not derived,
    so changing budget_start_day never moves a past period."""
    __tablename__ = "spending_periods"

    id = Column(Integer, primary_key=True, index=True)
    period_start = Column(Date, unique=True, nullable=False)
    period_end = Column(Date, nullable=False)
    card_spent = Column(Float, nullable=False, default=0)
    other_spent = Column(Float, nullable=False, default=0)
    # Spending paid out of a savings plan: left out when judging the budget (savings-plans.md R6).
    plan_funded = Column(Float, nullable=False, default=0)
    reviewed_at = Column(DateTime, nullable=True)   # period-review.md R4
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)


class PushSubscription(Base):
    """One browser/device that opted into push (docs/specs/notifications.md)."""
    __tablename__ = "push_subscriptions"

    id = Column(Integer, primary_key=True, index=True)
    endpoint = Column(String, unique=True, nullable=False)
    p256dh = Column(String, nullable=False)
    auth = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.now)


class NotificationLog(Base):
    """Reminders already sent, so each goes out once (notifications.md N2)."""
    __tablename__ = "notification_log"

    key = Column(String, primary_key=True)
    sent_at = Column(DateTime, default=datetime.now)

class SystemSetting(Base):
    __tablename__ = "system_settings"
    key = Column(String, primary_key=True, index=True)
    value = Column(String)


class RecurringCharge(Base):
    """A bill that arrives on the same day every month (docs/specs/recurring-charges.md)."""
    __tablename__ = "recurring_charges"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    amount = Column(Float)
    day_of_month = Column(Integer)
    # Null = 自己繳: paid by hand, no account to post to (Revision 3).
    pay_from_asset_id = Column(Integer, ForeignKey("assets.id"), index=True, nullable=True)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id", ondelete="SET NULL"), nullable=True)
    active = Column(Boolean, default=True)
    note = Column(String, nullable=True)
    # 分期 (recurring-charges.md Revision 2): both set, or both empty for an ongoing bill.
    installments_total = Column(Integer, nullable=True)
    # Also the anchor month of a bill that isn't monthly (Revision 3).
    first_charge_date = Column(Date, nullable=True)
    interval_months = Column(Integer, default=1)
    # "bill" 週期性支出 | "subscription" 訂閱 — presentation only (Revision 5).
    kind = Column(String, default="bill")
    # Budget group; null = the kind's default, resolved by the frontend (Revision 6).
    group_name = Column(String, nullable=True)
    # Newest charge date already written onto the paying account by auto-posting (R8).
    last_posted_date = Column(Date, nullable=True)
    # A charge only counts from the day it was listed, so adding one never rewrites past periods.
    created_at = Column(DateTime, default=datetime.now)


class NetWorthHistory(Base):
    """Daily net worth snapshots for fast historical queries."""
    __tablename__ = "net_worth_history"

    id = Column(Integer, primary_key=True, index=True)
    date = Column(String, unique=True, index=True)  # YYYY-MM-DD
    value = Column(Float)
    breakdown = Column(String, nullable=True)   # JSON: {"Fluid": 100, "Stock": 200, ...}
    unrealized_pl = Column(Float, nullable=True)  # for 本期淨值變化's market share (home-glance.md R5)
    created_at = Column(DateTime, default=datetime.now)


class Subscription(Base):
    __tablename__ = "subscriptions"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    total_cost = Column(Float)            # 每月費用（TWD），涵蓋所有份數
    total_shares = Column(Integer)        # 總份數（所有人）
    my_shares = Column(Integer)           # 我自己負責的份數
    collection_period_months = Column(Integer, default=6)  # 收款週期（月）
    created_at = Column(DateTime, default=datetime.now)

    members = relationship("SubscriptionMember", back_populates="subscription", cascade="all, delete-orphan")
    cycles = relationship("CollectionCycle", back_populates="subscription", cascade="all, delete-orphan")


class SubscriptionMember(Base):
    """需要向我付款的成員（不含我自己負責的份）"""
    __tablename__ = "subscription_members"

    id = Column(Integer, primary_key=True, index=True)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id"), index=True)
    name = Column(String)

    subscription = relationship("Subscription", back_populates="members")
    payments = relationship("CyclePayment", back_populates="member", cascade="all, delete-orphan")


class CollectionCycle(Base):
    __tablename__ = "collection_cycles"

    id = Column(Integer, primary_key=True, index=True)
    subscription_id = Column(Integer, ForeignKey("subscriptions.id"), index=True)
    cycle_start = Column(String)          # YYYY-MM-DD
    note = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.now)

    subscription = relationship("Subscription", back_populates="cycles")
    payments = relationship("CyclePayment", back_populates="cycle", cascade="all, delete-orphan")


class CyclePayment(Base):
    __tablename__ = "cycle_payments"

    id = Column(Integer, primary_key=True, index=True)
    cycle_id = Column(Integer, ForeignKey("collection_cycles.id"), index=True)
    member_id = Column(Integer, ForeignKey("subscription_members.id"), index=True)
    amount = Column(Float, nullable=True)     # Pinned at cycle-creation time — see SubscriptionService.create_cycle
    paid_at = Column(String, nullable=True)   # YYYY-MM-DD，null = 未付

    cycle = relationship("CollectionCycle", back_populates="payments")
    member = relationship("SubscriptionMember", back_populates="payments")
