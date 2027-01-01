import type { Asset, BudgetCategory, SpendingCurrent, SpendingPeriod } from '@/lib/types';

// docs/specs/monthly-review.md R3/R4/R6. Dates are 'YYYY-MM-DD' strings in local
// (Taipei) time, as the backend returns them; compared as UTC midnights so DST
// and the browser's zone never shift a day.

const DAY_MS = 24 * 60 * 60 * 1000;

function dayNumber(isoDate: string): number {
    const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d) / DAY_MS;
}

/** Today as 'YYYY-MM-DD' in the browser's local zone. */
export function localToday(now: Date = new Date()): string {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** Money moved into investments isn't spending, so the Investment group is left out. */
export function computeSpendingBudget(categories: BudgetCategory[], recurringMonthly = 0): number {
    return categories
        .filter(c => (c.group_name || 'Unassigned') !== 'Investment')
        .reduce((s, c) => s + c.budget_amount, 0) + recurringMonthly;
}

/** 固定扣款 count as fixed costs (recurring-charges.md Revision 4). */
export function computeFixedBudget(categories: BudgetCategory[], recurringMonthly = 0): number {
    return categories.filter(c => c.group_name === 'Fixed').reduce((s, c) => s + c.budget_amount, 0) + recurringMonthly;
}

export function computePeriodStatus({ periodEnd, spendingBudget, spent, today, reserved = 0 }: {
    periodStart: string;
    periodEnd: string;
    spendingBudget: number;
    spent: number;
    today: string;
    /** 固定扣款 still to come this period, set aside before spreading the rest (recurring-charges.md R5). */
    reserved?: number;
}) {
    const remaining = spendingBudget - spent - reserved;
    const daysLeft = Math.max(dayNumber(periodEnd) - dayNumber(today) + 1, 1);
    const overspent = remaining < 0;
    return {
        remaining,
        daysLeft,
        dailyAllowance: overspent ? 0 : remaining / daysLeft,
        overspent,
        usedRatio: spendingBudget > 0 ? Math.min(spent / spendingBudget, 1) : null,
    };
}

export function computeSavingsRate(income: number, spent: number): number | null {
    return income > 0 ? (income - spent) / income : null;
}

export function daysSinceUpdate(updatedAt: string, today: string): number {
    return dayNumber(today) - dayNumber(updatedAt);
}

/** The dashboard line flags the hand-entered number once it is older than this. */
export const SPENDING_STALE_DAYS = 3;

/** "12/11 – 1/10" from two 'YYYY-MM-DD' dates. */
export function formatPeriodRange(start: string, end: string): string {
    const md = (iso: string) => { const [, m, d] = iso.split('-'); return `${Number(m)}/${Number(d)}`; };
    return `${md(start)} – ${md(end)}`;
}

/** What the current period has spent so far: card part (typed or derived) plus other spending. */
export function currentSpent(current: SpendingCurrent): number {
    return current.card_spent + (current.entry?.other_spent ?? 0) + current.recurring_charged;
}

/** A stored period's total: card part, other spending, and bank-paid 固定扣款. */
export function periodSpent(p: SpendingPeriod): number {
    return p.card_spent + p.other_spent + p.recurring_charged;
}

/** Nothing to show yet: card spend is typed by hand and nobody has typed it this period. */
export function needsFirstEntry(current: SpendingCurrent): boolean {
    return current.card_spent_source === 'manual' && current.entry === null;
}

export function creditCards(assets: Asset[]): Asset[] {
    return assets.filter(a => a.category === 'Liabilities' && a.sub_category === 'Credit Card');
}

/** TWD cash accounts a card can be paid from. */
export function paymentSources(assets: Asset[]): Asset[] {
    return assets.filter(a => a.category === 'Fluid');
}

/** Balance as the sum of its transactions — the same figure QuickAdjust sets against. */
export function assetBalance(asset: Asset): number {
    return (asset.transactions ?? []).reduce((s, t) => s + t.amount, 0);
}
