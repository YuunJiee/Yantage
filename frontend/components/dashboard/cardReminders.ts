import type { Asset } from '@/lib/types';
import { creditCards, assetBalance } from '@/components/budget/spendingMetrics';

/** docs/specs/card-due-reminder.md R4 */
export const REMIND_DAYS_BEFORE = 7;
export const OVERDUE_GRACE_DAYS = 5;

export interface CardReminder {
    asset: Asset;
    dueDate: string;   // YYYY-MM-DD
    /** Negative when overdue. */
    daysUntil: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** R2: the due day in a month, clamped to the month's last day. `month` is 1-based. */
export function dueDateIn(year: number, month: number, day: number): string {
    const last = new Date(year, month, 0).getDate();
    return `${year}-${pad(month)}-${pad(Math.min(day, last))}`;
}

const toUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
const addDays = (iso: string, n: number) => new Date(toUtc(iso) + n * 86_400_000).toISOString().slice(0, 10);

function dueDates(day: number, today: string): string[] {
    const y = +today.slice(0, 4), m = +today.slice(5, 7);
    return [-2, -1, 0, 1].map(offset => {
        const d = new Date(y, m - 1 + offset, 1);
        return dueDateIn(d.getFullYear(), d.getMonth() + 1, day);
    });
}

/** R3: a 繳卡費 transfer in (previous due + grace, due + grace]; the windows don't overlap. */
function isPaid(asset: Asset, prevDue: string, due: string): boolean {
    const from = addDays(prevDue, OVERDUE_GRACE_DAYS), to = addDays(due, OVERDUE_GRACE_DAYS);
    return (asset.transactions ?? []).some(t => {
        const day = t.date.slice(0, 10);
        return t.is_transfer && t.amount < 0 && day > from && day <= to;
    });
}

/** R7: ordinary decreases in the R3 window — likely a payment typed in by hand. */
export function unmarkedPayments(asset: Asset, dueDate: string): NonNullable<Asset['transactions']> {
    const y = +dueDate.slice(0, 4), m = +dueDate.slice(5, 7);
    const prev = new Date(y, m - 2, 1);
    const prevDue = dueDateIn(prev.getFullYear(), prev.getMonth() + 1, asset.payment_due_day ?? +dueDate.slice(8, 10));
    const from = addDays(prevDue, OVERDUE_GRACE_DAYS), to = addDays(dueDate, OVERDUE_GRACE_DAYS);
    return (asset.transactions ?? []).filter(t => {
        const day = t.date.slice(0, 10);
        return !t.is_transfer && t.amount < 0 && day > from && day <= to;
    });
}

export function cardDueReminders(assets: Asset[], today: string): CardReminder[] {
    const reminders: CardReminder[] = [];
    for (const asset of creditCards(assets)) {
        if (!asset.payment_due_day || assetBalance(asset) <= 0) continue;
        const dates = dueDates(asset.payment_due_day, today);
        for (let i = 1; i < dates.length; i++) {
            const daysUntil = daysBetween(today, dates[i]);
            if (daysUntil < -OVERDUE_GRACE_DAYS || daysUntil > REMIND_DAYS_BEFORE) continue;
            if (isPaid(asset, dates[i - 1], dates[i])) continue;
            reminders.push({ asset, dueDate: dates[i], daysUntil });
            break;
        }
    }
    return reminders.sort((a, b) => a.daysUntil - b.daysUntil);
}
