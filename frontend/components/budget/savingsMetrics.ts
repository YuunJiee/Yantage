import type { Asset, Goal, PeriodReview } from '@/lib/types';
import { getAssetDisplayValue } from '@/components/AssetAccordion/helpers';
import { dueDateIn } from '@/components/dashboard/cardReminders';

const monthIndex = (iso: string) => +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1;
const dayNumber = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;

/** savings-plans.md R2: budget periods from the current one up to the one containing the
 *  target date, inclusive; at least 1. Periods start on `startDay`, clamped to short months. */
export function periodsUntil(currentPeriodStart: string, targetDate: string, startDay: number): number {
    let count = 0;
    for (let index = monthIndex(currentPeriodStart); ; index++) {
        const start = dueDateIn(Math.floor(index / 12), index % 12 + 1, startDay);
        if (start < currentPeriodStart) continue;
        if (start > targetDate) break;
        count++;
    }
    return Math.max(count, 1);
}

/** The start date of the budget period `offset` periods after the one starting `periodStart`. */
export function periodStartAfter(periodStart: string, offset: number, startDay: number): string {
    const index = monthIndex(periodStart) + offset;
    return dueDateIn(Math.floor(index / 12), index % 12 + 1, startDay);
}

/** Revision 3: how many periods a fixed monthly amount needs to cover what is missing. */
export const periodsToFinish = (missing: number, monthly: number) => Math.max(Math.ceil(missing / monthly), 1);

export interface SavingsPlanStatus {
    goal: Goal;
    saved: number;
    /** 0–1, capped. */
    progress: number;
    /** null for someday plans (R3), plans not started yet (Revision 2), or when already reached. */
    perPeriod: number | null;
    /** Starts in a later budget period (Revision 2). */
    notStarted: boolean;
    /** For a plan not started yet: what each period will need from its start. */
    plannedPerPeriod: number | null;
    /** Saved by amount (Revision 3): start date of the period it should be done in. */
    finishPeriod: string | null;
    overdue: boolean;
    missing: number;
}

export const isSavingsPlan = (g: Goal) => g.goal_type === 'SAVINGS';

export function savingsPlanStatus(goal: Goal, assets: Asset[], currentPeriodStart: string, startDay: number, today: string): SavingsPlanStatus {
    const account = goal.asset_id ? assets.find(a => a.id === goal.asset_id) : undefined;
    const saved = account ? getAssetDisplayValue(account) : 0;
    const missing = Math.max(goal.target_amount - saved, 0);
    const progress = goal.target_amount > 0 ? Math.min(saved / goal.target_amount, 1) : 0;
    const base = { goal, saved, progress, overdue: false, missing, notStarted: false, plannedPerPeriod: null, finishPeriod: null };
    if (!goal.target_date && goal.monthly_amount && goal.monthly_amount > 0) {
        const monthly = goal.monthly_amount;
        const waiting = goal.start_date && goal.start_date > currentPeriodStart ? periodsUntil(currentPeriodStart, goal.start_date, startDay) - 1 : 0;
        const finishPeriod = missing > 0 ? periodStartAfter(currentPeriodStart, waiting + periodsToFinish(missing, monthly) - 1, startDay) : null;
        const amount = missing > 0 ? Math.min(monthly, missing) : null;
        return waiting > 0
            ? { ...base, perPeriod: null, notStarted: true, plannedPerPeriod: amount, finishPeriod }
            : { ...base, perPeriod: amount, finishPeriod };
    }
    if (!goal.target_date) return { ...base, perPeriod: null };
    const overdue = goal.target_date < today;
    const periods = periodsUntil(currentPeriodStart, goal.target_date, startDay);
    // Periods before the start one; >0 means the plan begins in a later period.
    const waiting = goal.start_date && goal.start_date > currentPeriodStart ? periodsUntil(currentPeriodStart, goal.start_date, startDay) - 1 : 0;
    if (waiting > 0 && !overdue) {
        return { ...base, perPeriod: null, notStarted: true, plannedPerPeriod: missing > 0 ? missing / Math.max(periods - waiting, 1) : null };
    }
    const perPeriod = missing <= 0 || overdue ? null : missing / periods;
    return { ...base, perPeriod, overdue };
}

/** R5: what the dated plans need this period, together. */
export function totalPerPeriod(statuses: SavingsPlanStatus[]): number {
    return statuses.reduce((s, p) => s + (p.perPeriod ?? 0), 0);
}

/** R6: spending paid out of a plan doesn't count against the budget. */
export function judgedSpent(spent: number, planFunded: number): number {
    return Math.max(spent - planFunded, 0);
}

/** period-review.md R2: from the new period's first day for 7 days, until confirmed. */
export const REVIEW_SHOW_DAYS = 7;
export function shouldShowReview(review: PeriodReview | undefined, today: string): boolean {
    if (!review || review.reviewed_at) return false;
    const daysSinceEnd = dayNumber(today) - dayNumber(review.period_end);
    return daysSinceEnd >= 1 && daysSinceEnd <= REVIEW_SHOW_DAYS;
}

export const reviewSpent = (r: PeriodReview) => r.card_spent + r.other_spent + r.recurring_charged;
