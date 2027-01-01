import { describe, it, expect } from 'vitest';
import type { Asset, Goal, PeriodReview } from '@/lib/types';
import { periodsUntil, savingsPlanStatus, totalPerPeriod, judgedSpent, shouldShowReview } from './savingsMetrics';

describe('periodsUntil (savings-plans.md R2)', () => {
    it('counts periods from the current one to the one holding the target date', () => {
        // periods start on the 20th; current 2027-01-20; 6/30 lies in the 6/20 period → Jan…Jun = 6
        expect(periodsUntil('2027-01-20', '2027-06-30', 20)).toBe(6);
        expect(periodsUntil('2027-01-20', '2027-06-19', 20)).toBe(5);
        expect(periodsUntil('2027-01-20', '2027-01-25', 20)).toBe(1);
        expect(periodsUntil('2027-01-01', '2027-12-31', 1)).toBe(12);
    });
});

const trip: Goal = { id: 1, name: '日本畢旅', goal_type: 'SAVINGS', target_amount: 40000, target_date: '2027-06-30', asset_id: 9 };
const acct = (balance: number) => [{ id: 9, name: '日本畢旅', category: 'Fluid', current_price: 1, value_twd: balance,
    transactions: [{ id: 1, asset_id: 9, amount: balance, buy_price: 1, date: '' }] }] as Asset[];

describe('savingsPlanStatus', () => {
    it('spreads what is missing over the periods left', () => {
        const s = savingsPlanStatus(trip, acct(10000), '2027-01-20', 20, '2027-01-22');
        expect(s.saved).toBe(10000);
        expect(s.progress).toBe(0.25);
        expect(s.perPeriod).toBe(5000);
    });

    it('someday plans and reached plans have no per-period amount; past the date is overdue', () => {
        expect(savingsPlanStatus({ ...trip, target_date: null }, acct(0), '2027-01-20', 20, '2027-01-22').perPeriod).toBeNull();
        expect(savingsPlanStatus(trip, acct(45000), '2027-01-20', 20, '2027-01-22').perPeriod).toBeNull();
        const late = savingsPlanStatus(trip, acct(30000), '2027-07-20', 20, '2027-07-22');
        expect(late.overdue).toBe(true);
        expect(late.missing).toBe(10000);
    });

    it('without a linked account nothing is saved yet', () => {
        expect(savingsPlanStatus({ ...trip, asset_id: null }, acct(10000), '2027-01-20', 20, '2027-01-22').saved).toBe(0);
    });

    it('a plan starting in a later period is left out until then, with its planned amount (Revision 2)', () => {
        const later = savingsPlanStatus({ ...trip, start_date: '2027-03-05' }, acct(10000), '2027-01-20', 20, '2027-01-22');
        expect(later.notStarted).toBe(true);
        expect(later.perPeriod).toBeNull();
        expect(later.plannedPerPeriod).toBe(6000);   // 30,000 over the 2/20 … 6/20 periods
        expect(totalPerPeriod([later])).toBe(0);
        const thisPeriod = savingsPlanStatus({ ...trip, start_date: '2027-02-10' }, acct(10000), '2027-01-20', 20, '2027-01-22');
        expect(thisPeriod.notStarted).toBe(false);
        expect(thisPeriod.perPeriod).toBe(5000);
    });

    it('saved by a fixed amount: min(amount, missing) each period and a finish period (Revision 3)', () => {
        const byAmount = { ...trip, target_date: null, monthly_amount: 7000 };
        const s = savingsPlanStatus(byAmount, acct(10000), '2027-01-20', 20, '2027-01-22');
        expect(s.perPeriod).toBe(7000);
        expect(s.finishPeriod).toBe('2027-05-20');   // 30,000 / 7,000 → 5 periods: 1/20 … 5/20
        expect(savingsPlanStatus(byAmount, acct(37000), '2027-01-20', 20, '2027-01-22').perPeriod).toBe(3000);
        const later = savingsPlanStatus({ ...byAmount, start_date: '2027-03-25' }, acct(10000), '2027-01-20', 20, '2027-01-22');
        expect(later.notStarted).toBe(true);
        expect(later.perPeriod).toBeNull();
        expect(later.finishPeriod).toBe('2027-07-20');   // starts in the 3/20 period, then 5 periods
    });

    it('totals per-period needs', () => {
        const a = savingsPlanStatus(trip, acct(10000), '2027-01-20', 20, '2027-01-22');
        const b = savingsPlanStatus({ ...trip, target_date: null }, acct(0), '2027-01-20', 20, '2027-01-22');
        expect(totalPerPeriod([a, b])).toBe(5000);
    });
});

describe('judgedSpent (R6) and shouldShowReview (period-review.md R2)', () => {
    it('leaves plan-funded spending out', () => {
        expect(judgedSpent(50000, 30000)).toBe(20000);
        expect(judgedSpent(1000, 5000)).toBe(0);
    });

    it('shows for 7 days after the period ends, until confirmed', () => {
        const r = { period_end: '2027-01-19', reviewed_at: null } as PeriodReview;
        expect(shouldShowReview(r, '2027-01-19')).toBe(false);
        expect(shouldShowReview(r, '2027-01-20')).toBe(true);
        expect(shouldShowReview(r, '2027-01-26')).toBe(true);
        expect(shouldShowReview(r, '2027-01-27')).toBe(false);
        expect(shouldShowReview({ ...r, reviewed_at: '2027-01-20T09:00:00' }, '2027-01-21')).toBe(false);
    });
});
