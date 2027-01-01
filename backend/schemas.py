import json

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from typing import List, Literal, Optional
from datetime import date, datetime

from .constants import AssetCategory, Provider, GoalType, BudgetGroup


def _validate_allocation_data(value: Optional[str]) -> Optional[str]:
    """Shared by GoalBase/GoalUpdate: allocation_data, when present, must be
    a JSON object of category -> percent whose values sum to ~100 (see
    docs/specs/goals.md Decision 5)."""
    if value is None:
        return value
    try:
        parsed = json.loads(value)
    except (json.JSONDecodeError, TypeError):
        raise ValueError("allocation_data must be valid JSON")
    if not isinstance(parsed, dict) or not parsed:
        raise ValueError("allocation_data must be a non-empty JSON object")
    total = 0.0
    for v in parsed.values():
        if not isinstance(v, (int, float)) or isinstance(v, bool):
            raise ValueError("allocation_data values must be numbers")
        total += v
    if abs(total - 100) > 0.01:
        raise ValueError("allocation_data percentages must sum to 100")
    return value


def _reject_null(value):
    """Update fields may be omitted, but null in a required column breaks every later read."""
    if value is None:
        raise ValueError("must not be null")
    return value


# Transaction Schemas
class TransactionBase(BaseModel):
    amount: float
    buy_price: float
    date: Optional[datetime] = None
    is_transfer: Optional[bool] = False
    note: Optional[str] = None  # Optional memo

class TransactionCreate(TransactionBase):
    pass

class TransactionUpdate(BaseModel):
    amount: Optional[float] = None
    buy_price: Optional[float] = None
    date: Optional[datetime] = None
    is_transfer: Optional[bool] = None
    note: Optional[str] = None

    _not_null = field_validator('amount', 'buy_price', 'date')(_reject_null)

class Transaction(TransactionBase):
    id: int
    asset_id: int
    date: datetime

    model_config = ConfigDict(from_attributes=True)

# Asset Schemas
class AssetBase(BaseModel):
    name: str
    ticker: Optional[str] = None
    category: AssetCategory
    sub_category: Optional[str] = None
    include_in_net_worth: Optional[bool] = True
    icon: Optional[str] = None
    payment_due_day: Optional[int] = None  # Day of month for credit card payment (1-31)
    value_twd: Optional[float] = 0.0 # Computed field
    unrealized_pl: Optional[float] = 0.0 # Computed field
    roi: Optional[float] = 0.0 # Computed field

    source: Optional[str] = "manual"
    
    # Web3 / Wallet Fields
    network: Optional[str] = None
    contract_address: Optional[str] = None
    decimals: Optional[int] = 18
    connection_id: Optional[int] = None

class AssetCreate(AssetBase):
    current_price: Optional[float] = None

class AssetUpdate(BaseModel):
    name: Optional[str] = None
    ticker: Optional[str] = None
    category: Optional[AssetCategory] = None
    sub_category: Optional[str] = None
    include_in_net_worth: Optional[bool] = None
    icon: Optional[str] = None
    payment_due_day: Optional[int] = None
    source: Optional[str] = None
    network: Optional[str] = None
    contract_address: Optional[str] = None
    decimals: Optional[int] = None
    connection_id: Optional[int] = None

    _not_null = field_validator('name', 'category')(_reject_null)

# Crypto Connection Schema
class CryptoConnection(BaseModel):
    id: int
    name: str # e.g. "My Pionex"
    provider: Provider

    model_config = ConfigDict(from_attributes=True)

class Asset(AssetBase):
    id: int
    current_price: float
    last_updated_at: datetime
    transactions: List[Transaction] = []
    connection: Optional[CryptoConnection] = None

    model_config = ConfigDict(from_attributes=True)

class DashboardData(BaseModel):
    net_worth: float
    total_pl: float
    total_roi: float
    exchange_rate: float
    assets: List[Asset]
    updated_at: datetime
    
# Goal Schemas
class GoalBase(BaseModel):
    name: str
    target_amount: float = Field(gt=0)
    goal_type: GoalType
    allocation_data: Optional[str] = None   # JSON: {"Stock": 60, "Fluid": 40} for ASSET_ALLOCATION
    # SAVINGS only (docs/specs/savings-plans.md).
    target_date: Optional[date] = None
    asset_id: Optional[int] = None

    _check_allocation_data = field_validator('allocation_data')(_validate_allocation_data)

class GoalCreate(GoalBase):
    pass

class GoalUpdate(BaseModel):
    name: Optional[str] = None
    target_amount: Optional[float] = Field(default=None, gt=0)
    goal_type: Optional[GoalType] = None
    allocation_data: Optional[str] = None
    target_date: Optional[date] = None
    asset_id: Optional[int] = None

    _not_null = field_validator('name', 'target_amount', 'goal_type')(_reject_null)

    _check_allocation_data = field_validator('allocation_data')(_validate_allocation_data)

class Goal(BaseModel):
    """Deliberately does NOT inherit GoalBase — GoalBase's Field/validator
    constraints are write-time policy (see docs/specs/goals.md Decision 5)
    and must not be re-applied when serializing an existing row for a GET
    response. A pre-existing goal from before that validation existed
    (e.g. legacy allocation_data stored as a bare category string, per the
    frontend's own documented fallback for that exact case) would otherwise
    fail response-model validation and 500 the entire list endpoint.

    goal_type is `str`, not `GoalType`, for the same reason — confirmed in
    production: a goal predating the two-value GoalType enum had
    goal_type='MONTHLY_SPENDING', which 500'd GET /api/goals/ even after
    the fix above, since this field was still strictly typed. The frontend
    already renders any goal_type it doesn't recognize as nothing
    (GoalWidget.tsx returns null for a goal whose type doesn't match either
    known branch), so this degrades safely."""
    id: int
    name: str
    target_amount: float
    goal_type: str
    allocation_data: Optional[str] = None
    target_date: Optional[date] = None
    asset_id: Optional[int] = None
    completed_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class GoalForecast(BaseModel):
    goal_id: int
    current_amount: float
    target_amount: float
    avg_monthly_growth: float
    months_to_reach: float
    predicted_date: str

class ForecastResponse(BaseModel):
    growth_rate_6mo: float
    forecasts: List[GoalForecast]



# Budget Category Schemas
class BudgetCategoryBase(BaseModel):
    name: str
    icon: Optional[str] = None
    budget_amount: float = Field(ge=0)
    color: Optional[str] = None
    note: Optional[str] = None
    group_name: Optional[BudgetGroup] = None

class BudgetCategoryCreate(BudgetCategoryBase):
    pass

class BudgetCategoryUpdate(BaseModel):
    name: Optional[str] = None
    icon: Optional[str] = None
    budget_amount: Optional[float] = Field(default=None, ge=0)
    color: Optional[str] = None
    note: Optional[str] = None
    group_name: Optional[BudgetGroup] = None

    _not_null = field_validator('name', 'budget_amount')(_reject_null)

class IncomeItemBase(BaseModel):
    name: str
    amount: float = Field(ge=0)

class IncomeItemCreate(IncomeItemBase):
    pass

class IncomeItemUpdate(BaseModel):
    name: Optional[str] = None
    amount: Optional[float] = Field(default=None, ge=0)

    _not_null = field_validator('name', 'amount')(_reject_null)

# IncomeItem/BudgetCategory response schemas deliberately do NOT inherit
# their *Base — the Base's Field(ge=0)/enum constraints are write-time
# policy (docs/specs/budgets-income.md Decision 4/5) and must not be
# re-applied when serializing an existing row for a GET response, or a
# pre-existing row that predates that validation (e.g. a legacy negative
# amount, or a group_name outside the enum from a direct-API write before
# this pass) would fail response-model validation and 500 the whole list
# endpoint — see the identical fix for Goal below.
class IncomeItem(BaseModel):
    id: int
    name: str
    amount: float
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class BudgetCategory(BaseModel):
    id: int
    name: str
    icon: Optional[str] = None
    budget_amount: float
    color: Optional[str] = None
    note: Optional[str] = None
    group_name: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

# Spending periods (docs/specs/monthly-review.md). Same split as above: the
# >= 0 rule lives only on the write schemas, never on SpendingPeriod.
class SpendingCurrentUpdate(BaseModel):
    # Required only while card spend is typed by hand; with card tracking on
    # it is derived and sending it is refused (service layer).
    card_spent: Optional[float] = Field(default=None, ge=0)
    other_spent: Optional[float] = Field(default=None, ge=0)
    plan_funded: Optional[float] = Field(default=None, ge=0)

    _not_null = field_validator('card_spent', 'other_spent', 'plan_funded')(_reject_null)

class SpendingPeriodUpdate(BaseModel):
    card_spent: Optional[float] = Field(default=None, ge=0)
    other_spent: Optional[float] = Field(default=None, ge=0)
    plan_funded: Optional[float] = Field(default=None, ge=0)

    _not_null = field_validator('card_spent', 'other_spent', 'plan_funded')(_reject_null)

# ── Recurring charges (docs/specs/recurring-charges.md) ──────────────────────
RECURRING_INTERVALS = (1, 2, 3, 6, 12)
RecurringKind = Literal["bill", "subscription"]
# Not "Savings": a charge is spending (recurring-charges.md Revision 6, budgets-income.md Revision 2).
RecurringGroup = Literal["Needs", "Wants", "Growth", "Unassigned"]

def _check_interval(v):
    if v is not None and v not in RECURRING_INTERVALS:
        raise ValueError(f'interval_months must be one of {RECURRING_INTERVALS}')
    return v

def check_recurring_anchor(installments_total, first_charge_date, interval_months) -> None:
    """Installment plans and non-monthly bills need an anchor month (recurring-charges.md Revision 3)."""
    if first_charge_date is None and (installments_total is not None or (interval_months or 1) > 1):
        raise ValueError('first_charge_date is required for installments and non-monthly bills')

class RecurringChargeCreate(BaseModel):
    name: str = Field(min_length=1)
    amount: float = Field(ge=0)
    day_of_month: int = Field(ge=1, le=31)
    # None = 自己繳（超商／臨櫃）.
    pay_from_asset_id: Optional[int] = None
    subscription_id: Optional[int] = None
    active: bool = True
    note: Optional[str] = None
    installments_total: Optional[int] = Field(default=None, ge=1)
    first_charge_date: Optional[date] = None
    interval_months: int = 1
    kind: RecurringKind = "bill"
    group_name: Optional[RecurringGroup] = None

    _interval = field_validator('interval_months')(_check_interval)

    @model_validator(mode='after')
    def _anchor(self):
        check_recurring_anchor(self.installments_total, self.first_charge_date, self.interval_months)
        return self

class RecurringChargeUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1)
    amount: Optional[float] = Field(default=None, ge=0)
    day_of_month: Optional[int] = Field(default=None, ge=1, le=31)
    pay_from_asset_id: Optional[int] = None
    subscription_id: Optional[int] = None
    active: Optional[bool] = None
    note: Optional[str] = None
    installments_total: Optional[int] = Field(default=None, ge=1)
    first_charge_date: Optional[date] = None
    interval_months: Optional[int] = None
    kind: Optional[RecurringKind] = None
    # null resets to the kind's default.
    group_name: Optional[RecurringGroup] = None

    _not_null = field_validator('name', 'amount', 'day_of_month', 'active', 'interval_months', 'kind')(_reject_null)
    _interval = field_validator('interval_months')(_check_interval)

class RecurringCharge(BaseModel):
    id: int
    name: str
    amount: float
    day_of_month: int
    pay_from_asset_id: Optional[int] = None
    subscription_id: Optional[int] = None
    active: bool
    note: Optional[str] = None
    installments_total: Optional[int] = None
    first_charge_date: Optional[date] = None
    interval_months: int = 1
    kind: str = "bill"
    group_name: Optional[str] = None
    # As of today; None for an ongoing bill.
    remaining_installments: Optional[int] = None
    remaining_amount: Optional[float] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

CardSpentSource = Literal["manual", "cards"]

class SpendingPeriod(BaseModel):
    id: int
    period_start: date
    period_end: date
    # Resolved: the stored number, or derived from credit-card liabilities (Revision 2).
    card_spent: float
    card_spent_source: CardSpentSource = "manual"
    other_spent: float
    # Bank-paid recurring charges already charged in this period (recurring-charges.md R3/R4).
    recurring_charged: float = 0
    plan_funded: float = 0
    reviewed_at: Optional[datetime] = None
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

class SpendingCurrent(BaseModel):
    period_start: date
    period_end: date
    card_spent: float
    card_spent_source: CardSpentSource
    recurring_charged: float = 0
    # Still to be charged this period; set aside from 今天還能花 (recurring-charges.md R5).
    recurring_pending: float = 0
    updated_at: Optional[datetime] = None
    entry: Optional[SpendingPeriod] = None

class GoalCompletion(BaseModel):
    """True stamps completed_at, False clears it (savings-plans.md R7)."""
    completed: bool

class PlanContribution(BaseModel):
    goal_id: int
    name: str
    amount: float

class PeriodReview(BaseModel):
    """The period that just ended, for the home review card (docs/specs/period-review.md)."""
    id: Optional[int] = None
    period_start: date
    period_end: date
    card_spent: float
    card_spent_source: CardSpentSource
    other_spent: float
    recurring_charged: float
    plan_funded: float
    reviewed_at: Optional[datetime] = None
    net_worth_start: Optional[float] = None
    net_worth_end: Optional[float] = None
    plan_contributions: List[PlanContribution] = []

class PushKeys(BaseModel):
    p256dh: str = Field(min_length=1)
    auth: str = Field(min_length=1)

class PushSubscriptionCreate(BaseModel):
    endpoint: str = Field(min_length=1)
    keys: PushKeys

class PushSubscriptionDelete(BaseModel):
    endpoint: str

class CardPaymentCreate(BaseModel):
    card_asset_id: int
    from_asset_id: int
    amount: float = Field(gt=0)
    date: Optional[datetime] = None

class SystemSettingBase(BaseModel):
    key: str
    value: str

class SystemSetting(SystemSettingBase):
    model_config = ConfigDict(from_attributes=True)


class TickerLookupResult(BaseModel):
    name: Optional[str] = None
    symbol: Optional[str] = None
    price: Optional[float] = None
    error: Optional[str] = None


# --- Integration / Connection schemas ---

class ConnectionCreate(BaseModel):
    name: str
    provider: Provider
    api_key: Optional[str] = None
    api_secret: Optional[str] = None
    address: Optional[str] = None

class ConnectionResponse(BaseModel):
    id: int
    name: str
    provider: Provider
    api_key_masked: Optional[str] = None
    address: Optional[str] = None
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


# --- Subscription / Split schemas ---

class SubscriptionMemberBase(BaseModel):
    name: str

class SubscriptionMemberCreate(SubscriptionMemberBase):
    pass

class SubscriptionMemberUpdate(BaseModel):
    name: Optional[str] = None

    _not_null = field_validator('name')(_reject_null)

class SubscriptionMember(SubscriptionMemberBase):
    id: int
    subscription_id: int

    model_config = ConfigDict(from_attributes=True)


class CyclePaymentBase(BaseModel):
    member_id: int
    amount: float
    paid_at: Optional[str] = None

class CyclePaymentUpdate(BaseModel):
    paid_at: Optional[str] = None

class CyclePayment(CyclePaymentBase):
    id: int
    cycle_id: int

    model_config = ConfigDict(from_attributes=True)


class CyclePaymentWithMember(CyclePayment):
    member: SubscriptionMember

    model_config = ConfigDict(from_attributes=True)


class CollectionCycleBase(BaseModel):
    cycle_start: str
    note: Optional[str] = None

class CollectionCycleCreate(CollectionCycleBase):
    pass

class CollectionCycle(CollectionCycleBase):
    id: int
    subscription_id: int
    created_at: datetime
    payments: List[CyclePaymentWithMember] = []

    model_config = ConfigDict(from_attributes=True)


class SubscriptionBase(BaseModel):
    name: str
    total_cost: float = Field(ge=0)
    total_shares: int = Field(ge=1)
    my_shares: int = Field(ge=1)
    collection_period_months: Optional[int] = 6

    @model_validator(mode='after')
    def _check_shares(self):
        if self.my_shares > self.total_shares:
            raise ValueError("my_shares must be <= total_shares")
        return self

class SubscriptionCreate(SubscriptionBase):
    members: List[SubscriptionMemberCreate] = []

class SubscriptionUpdate(BaseModel):
    name: Optional[str] = None
    total_cost: Optional[float] = Field(default=None, ge=0)
    total_shares: Optional[int] = Field(default=None, ge=1)
    my_shares: Optional[int] = Field(default=None, ge=1)
    collection_period_months: Optional[int] = None

    _not_null = field_validator('name', 'total_cost', 'total_shares', 'my_shares', 'collection_period_months')(_reject_null)

    @model_validator(mode='after')
    def _check_shares(self):
        if self.my_shares is not None and self.total_shares is not None and self.my_shares > self.total_shares:
            raise ValueError("my_shares must be <= total_shares")
        return self

# Deliberately does NOT inherit SubscriptionBase — its Field(ge=..)/
# _check_shares constraints are write-time policy (docs/specs/
# subscriptions.md R6) and must not be re-applied when serializing an
# existing row for a GET response — see the identical Goal/BudgetCategory/
# IncomeItem fix above.
class Subscription(BaseModel):
    id: int
    name: str
    total_cost: float
    total_shares: int
    my_shares: int
    collection_period_months: int
    created_at: datetime
    members: List[SubscriptionMember] = []
    cycles: List[CollectionCycle] = []

    model_config = ConfigDict(from_attributes=True)
