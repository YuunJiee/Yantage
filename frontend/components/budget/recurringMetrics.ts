import type { RecurringCharge } from '@/lib/types';
import { dueDateIn } from '@/components/dashboard/cardReminders';

/** docs/specs/recurring-charges.md R6 */
export const RECURRING_REMIND_DAYS = 3;
export const RECURRING_REMIND_MIN_AMOUNT = 300;

const toUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);

const monthIndex = (iso: string) => +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1;
const dateAt = (index: number, day: number) => dueDateIn(Math.floor(index / 12), index % 12 + 1, day);

/** The charge's date inside [start, end], if it has one there (R1, Revision 2 installments, Revision 3 intervals). */
export function chargeDateIn(c: RecurringCharge, start: string, end: string): string | null {
    const step = c.interval_months || 1;
    const anchor = c.first_charge_date ? monthIndex(c.first_charge_date) : null;
    const last = anchor !== null && c.installments_total ? anchor + (c.installments_total - 1) * step : null;
    let index = monthIndex(start);
    if (anchor !== null) index += (((anchor - index) % step) + step) % step;
    for (; index <= monthIndex(end); index += step) {
        if (c.installments_total && anchor !== null && (index < anchor || index > (last as number))) continue;
        const date = dateAt(index, c.day_of_month);
        if (date >= start && date <= end) return date;
    }
    return null;
}

export const isFinished = (c: RecurringCharge) => c.remaining_installments === 0;

/** How a charge is paid — the three kinds the owner keeps apart (Revision 5). */
export type ChargeGroup = 'bill' | 'subscription' | 'installment';
export const GROUP_LABELS: Record<ChargeGroup, string> = { bill: '週期性支出', subscription: '訂閱', installment: '分期' };
export const groupOf = (c: RecurringCharge): ChargeGroup => c.installments_total ? 'installment' : (c.kind ?? 'bill');

/** What a charge is for — a budget group, never Savings (Revision 6, budgets-income.md Revision 2). */
export type RecurringBudgetGroup = NonNullable<RecurringCharge['group_name']>;
export const RECURRING_BUDGET_GROUPS: RecurringBudgetGroup[] = ['Needs', 'Wants', 'Growth', 'Unassigned'];
export const DEFAULT_BUDGET_GROUP: Record<ChargeGroup, RecurringBudgetGroup> = { bill: 'Needs', subscription: 'Wants', installment: 'Wants' };
export const budgetGroupOf = (c: RecurringCharge): RecurringBudgetGroup => c.group_name ?? DEFAULT_BUDGET_GROUP[groupOf(c)];

/** Monthly average of the charges in the given budget groups (G1, G2). */
export function monthlyInGroups(charges: RecurringCharge[], groups: readonly string[]): number {
    return monthlyRecurringTotal(charges.filter(c => groups.includes(budgetGroupOf(c))));
}

export interface UpcomingCharge { charge: RecurringCharge; date: string; daysUntil: number }

/** Bills due today … in RECURRING_REMIND_DAYS days, of at least the reminder amount (R6). */
export function upcomingCharges(charges: RecurringCharge[], today: string): UpcomingCharge[] {
    const until = new Date(toUtc(today) + RECURRING_REMIND_DAYS * 86_400_000).toISOString().slice(0, 10);
    return charges
        .filter(c => c.active && !isFinished(c) && c.amount >= RECURRING_REMIND_MIN_AMOUNT)
        .flatMap(c => {
            const date = chargeDateIn(c, today, until);
            return date ? [{ charge: c, date, daysUntil: daysBetween(today, date) }] : [];
        })
        .sort((a, b) => a.daysUntil - b.daysUntil);
}

/** What the active bills average per month — compared with the Fixed budget (R7). */
export function monthlyRecurringTotal(charges: RecurringCharge[]): number {
    // Non-monthly bills count at their monthly average (Revision 3 R7').
    return charges.filter(c => c.active && !isFinished(c)).reduce((s, c) => s + c.amount / (c.interval_months || 1), 0);
}

export const INTERVAL_LABELS: Record<number, string> = { 1: '每月', 2: '每 2 個月', 3: '每 3 個月', 6: '每半年', 12: '每年' };
