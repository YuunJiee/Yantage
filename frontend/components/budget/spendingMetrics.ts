import type { BudgetCategory } from '@/lib/types';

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
export function computeSpendingBudget(categories: BudgetCategory[]): number {
    return categories
        .filter(c => (c.group_name || 'Unassigned') !== 'Investment')
        .reduce((s, c) => s + c.budget_amount, 0);
}

export function computeFixedBudget(categories: BudgetCategory[]): number {
    return categories.filter(c => c.group_name === 'Fixed').reduce((s, c) => s + c.budget_amount, 0);
}

export function computePeriodStatus({ periodEnd, spendingBudget, spent, today }: {
    periodStart: string;
    periodEnd: string;
    spendingBudget: number;
    spent: number;
    today: string;
}) {
    const remaining = spendingBudget - spent;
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
