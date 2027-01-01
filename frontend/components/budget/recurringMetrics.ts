import type { RecurringCharge } from '@/lib/types';
import { dueDateIn } from '@/components/dashboard/cardReminders';

/** docs/specs/recurring-charges.md R6 */
export const RECURRING_REMIND_DAYS = 3;
export const RECURRING_REMIND_MIN_AMOUNT = 300;

const toUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);

/** All of an installment plan's dates, or null for an ongoing bill (Revision 2). */
function installmentDates(c: RecurringCharge): string[] | null {
    if (!c.installments_total || !c.first_charge_date) return null;
    const y = +c.first_charge_date.slice(0, 4), m = +c.first_charge_date.slice(5, 7);
    return Array.from({ length: c.installments_total }, (_, k) => {
        const d = new Date(y, m - 1 + k, 1);
        return dueDateIn(d.getFullYear(), d.getMonth() + 1, c.day_of_month);
    });
}

/** The charge's date inside [start, end], if it has one there (R1). */
export function chargeDateIn(c: RecurringCharge, start: string, end: string): string | null {
    const plan = installmentDates(c);
    if (plan) return plan.find(d => d >= start && d <= end) ?? null;
    const y = +start.slice(0, 4), m = +start.slice(5, 7);
    for (let k = 0; k <= 12; k++) {
        const d = new Date(y, m - 1 + k, 1);
        const date = dueDateIn(d.getFullYear(), d.getMonth() + 1, c.day_of_month);
        if (date > end) return null;
        if (date >= start) return date;
    }
    return null;
}

export const isFinished = (c: RecurringCharge) => c.remaining_installments === 0;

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

/** What the active bills add up to per month — compared with the Fixed budget (R7). */
export function monthlyRecurringTotal(charges: RecurringCharge[]): number {
    return charges.filter(c => c.active && !isFinished(c)).reduce((s, c) => s + c.amount, 0);
}
