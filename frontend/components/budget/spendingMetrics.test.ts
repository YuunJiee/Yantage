import { describe, it, expect } from 'vitest';
import type { BudgetCategory } from '@/lib/types';
import {
    computeSpendingBudget,
    computeFixedBudget,
    computePeriodStatus,
    computeSavingsRate,
    daysSinceUpdate,
} from './spendingMetrics';

const cat = (group_name: string, budget_amount: number) =>
    ({ id: 1, name: 'x', icon: null, color: null, note: null, group_name, budget_amount }) as BudgetCategory;

describe('computeSpendingBudget (docs/specs/monthly-review.md R3)', () => {
    it('counts Fixed, Living, Growth and Unassigned but not Investment', () => {
        const categories = [
            cat('Fixed', 13000), cat('Living', 15000), cat('Growth', 2000),
            cat('Unassigned', 1000), cat('Investment', 10000),
        ];
        expect(computeSpendingBudget(categories)).toBe(31000);
    });

    it('treats a missing group as Unassigned', () => {
        expect(computeSpendingBudget([cat(undefined as unknown as string, 500)])).toBe(500);
    });
});

describe('computeFixedBudget', () => {
    it('sums the Fixed group only', () => {
        expect(computeFixedBudget([cat('Fixed', 13000), cat('Living', 9000)])).toBe(13000);
    });
});

describe('computePeriodStatus (R4)', () => {
    const base = { periodStart: '2026-12-11', periodEnd: '2027-01-10', spendingBudget: 34000 };

    it('divides the remaining budget over the days left, counting today', () => {
        const s = computePeriodStatus({ ...base, spent: 4000, today: '2027-01-01' });
        expect(s.remaining).toBe(30000);
        expect(s.daysLeft).toBe(10);
        expect(s.dailyAllowance).toBe(3000);
        expect(s.overspent).toBe(false);
        expect(s.usedRatio).toBeCloseTo(4000 / 34000);
    });

    it('has one day left on the last day of the period', () => {
        expect(computePeriodStatus({ ...base, spent: 0, today: '2027-01-10' }).daysLeft).toBe(1);
    });

    it('reports overspending instead of a negative allowance', () => {
        const s = computePeriodStatus({ ...base, spent: 35000, today: '2027-01-01' });
        expect(s.remaining).toBe(-1000);
        expect(s.dailyAllowance).toBe(0);
        expect(s.overspent).toBe(true);
        expect(s.usedRatio).toBe(1);
    });

    it('has no used ratio without a budget', () => {
        expect(computePeriodStatus({ ...base, spendingBudget: 0, spent: 10, today: '2027-01-01' }).usedRatio).toBeNull();
    });
});

describe('computeSavingsRate (R4)', () => {
    it('is what is left of income after spending', () => {
        expect(computeSavingsRate(50000, 35000)).toBeCloseTo(0.3);
    });

    it('can go negative', () => {
        expect(computeSavingsRate(50000, 60000)).toBeCloseTo(-0.2);
    });

    it('is null without income rather than dividing by zero', () => {
        expect(computeSavingsRate(0, 100)).toBeNull();
    });
});

describe('daysSinceUpdate (R6)', () => {
    it('counts whole calendar days between the update and today', () => {
        expect(daysSinceUpdate('2026-12-27T23:59:00', '2027-01-01')).toBe(5);
        expect(daysSinceUpdate('2027-01-01T08:00:00', '2027-01-01')).toBe(0);
    });
});
