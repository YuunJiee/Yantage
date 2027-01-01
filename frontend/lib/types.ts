/**
 * Shared TypeScript interfaces for Yantage frontend.
 * Import from here instead of using `any`.
 */

export interface Transaction {
    id: number;
    asset_id: number;
    amount: number;
    buy_price: number;
    date: string;
    note?: string;
    is_transfer?: boolean;
}

export interface Asset {
    id: number;
    name: string;
    ticker?: string | null;
    category: 'Fluid' | 'Stock' | 'Crypto' | 'Fixed' | 'Receivables' | 'Liabilities';
    sub_category?: string | null;
    source?: string;
    icon?: string | null;
    current_price?: number;
    /** Previous close (stocks) or 24h open (coins), for 今天 (home-glance.md R1). */
    previous_close?: number | null;
    include_in_net_worth?: boolean;
    payment_due_day?: number | null;
    statement_day?: number | null;
    // Computed fields returned by /api/dashboard/
    value_twd?: number;
    unrealized_pl?: number;
    roi?: number;
    transactions?: Transaction[];
    // Integration fields
    connection_id?: number;
    network?: string;
    contract_address?: string;
    decimals?: number;
    last_updated_at?: string;
    /** Nested integration connection, if asset is linked to an exchange/wallet */
    connection?: {
        id: number;
        name: string;
        provider: string;
    } | null;
    /** Discriminant — ensures AssetGroup narrows correctly in union types */
    isGroup?: never;
}


export interface Goal {
    id: number;
    name: string;
    /** Only SAVINGS is written now (goals.md Revision 1); old rows may hold other values. */
    goal_type: string;
    target_amount: number;
    /** SAVINGS (docs/specs/savings-plans.md): null = someday. */
    target_date?: string | null;
    start_date?: string | null;
    monthly_amount?: number | null;
    /** SAVINGS: the account that holds the money. */
    asset_id?: number | null;
    completed_at?: string | null;
}

export interface BudgetCategory {
    id: number;
    name: string;
    icon?: string | null;
    budget_amount: number;
    color?: string | null;
    note?: string | null;
    group_name?: string | null;
    created_at: string;
}

export interface IncomeItem {
    id: number;
    name: string;
    amount: number;
    created_at: string;
}

/** One budget period's actual spending (docs/specs/monthly-review.md). Dates are 'YYYY-MM-DD'. */
/** 'cards' = derived from credit-card liabilities (docs/specs/monthly-review.md Revision 2). */
export type CardSpentSource = 'manual' | 'cards';

export interface SpendingPeriod {
    id: number;
    period_start: string;
    period_end: string;
    card_spent: number;
    card_spent_source: CardSpentSource;
    other_spent: number;
    /** Bank-paid 固定扣款 already charged in the period (recurring-charges.md R3). */
    recurring_charged: number;
    /** Paid out of a savings plan: left out when judging the budget (savings-plans.md R6). */
    plan_funded: number;
    reviewed_at: string | null;
    updated_at: string;
}

/** The period that just ended, for the home review card (docs/specs/period-review.md). */
export interface PeriodReview {
    id: number | null;
    period_start: string;
    period_end: string;
    card_spent: number;
    card_spent_source: CardSpentSource;
    other_spent: number;
    recurring_charged: number;
    plan_funded: number;
    reviewed_at: string | null;
    net_worth_start: number | null;
    net_worth_end: number | null;
    plan_contributions: { goal_id: number; name: string; amount: number }[];
}

export interface SpendingCurrent {
    period_start: string;
    period_end: string;
    /** Resolved for the period even before any entry exists. */
    card_spent: number;
    card_spent_source: CardSpentSource;
    recurring_charged: number;
    /** 固定扣款 still to come this period — set aside from 今天還能花 (R5). */
    recurring_pending: number;
    updated_at: string | null;
    entry: SpendingPeriod | null;
}

/** 固定扣款 / 分期 (docs/specs/recurring-charges.md). */
export interface RecurringCharge {
    id: number;
    name: string;
    amount: number;
    day_of_month: number;
    /** null = 自己繳（超商／臨櫃） (Revision 3). */
    pay_from_asset_id: number | null;
    subscription_id: number | null;
    active: boolean;
    note: string | null;
    installments_total: number | null;
    /** Installment start, or the anchor month of a bill that isn't monthly. */
    first_charge_date: string | null;
    interval_months: number;
    /** 週期性支出 or 訂閱; an installment is any charge with installments_total (Revision 5). */
    kind: 'bill' | 'subscription';
    /** Budget group; null = the kind's default (Revision 6, see recurringMetrics.budgetGroupOf). */
    group_name: 'Needs' | 'Wants' | 'Growth' | 'Unassigned' | null;
    remaining_installments: number | null;
    remaining_amount: number | null;
    created_at: string;
}

export type RecurringChargeInput = Omit<RecurringCharge, 'id' | 'created_at' | 'remaining_installments' | 'remaining_amount'>;

export interface DashboardData {
    net_worth: number;
    total_pl: number;
    total_roi: number;
    exchange_rate: number;
    assets: Asset[];
    updated_at: string;
}

/** A web3 wallet group combining multiple wallet addresses of the same token */
export interface AssetGroup {
    isGroup: true;
    groupKey: string;
    assets: Asset[];
    name: string;
    ticker?: string | null;
    icon?: string | null;
    category: Asset['category'];
    sub_category?: string | null;
    totalValue: number;
    last_updated_at: string | null;
}

/** /api/stats/forecast: the net_worth_target setting and when the trend reaches it (home-glance.md R6). */
export interface NetWorthForecast {
    target: number;
    current_amount: number;
    remaining: number;
    avg_monthly_growth: number;
    months_to_reach: number;
    predicted_date: string;
}

/** /api/stats/period-change (home-glance.md R5). */
export interface PeriodChange {
    period_start: string;
    start_value: number;
    current_value: number;
    change: number;
    market_change: number | null;
}

/** /api/market/indices (home-glance.md R3). */
export interface MarketIndex {
    symbol: string;
    label: string;
    price: number;
    change_pct: number;
}

/** Net-worth history data point returned by /api/stats/history */
export interface HistoryPoint {
    date: string;
    value: number;
    breakdown?: Record<string, number>;
}

/** Ticker lookup result returned by /api/assets/lookup/{ticker} */
export interface TickerLookupResult {
    name?: string;
    symbol?: string;
    price?: number;
    error?: string;
}


// --- Subscription split types ---

export interface SubscriptionMember {
    id: number;
    subscription_id: number;
    name: string;
}

export interface CyclePayment {
    id: number;
    cycle_id: number;
    member_id: number;
    amount: number;
    paid_at: string | null;
    member: SubscriptionMember;
}

export interface CollectionCycle {
    id: number;
    subscription_id: number;
    cycle_start: string;
    note: string | null;
    created_at: string;
    payments: CyclePayment[];
}

export interface Subscription {
    id: number;
    name: string;
    total_cost: number;
    total_shares: number;
    my_shares: number;
    collection_period_months: number;
    created_at: string;
    members: SubscriptionMember[];
    cycles: CollectionCycle[];
}
