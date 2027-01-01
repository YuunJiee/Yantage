import { describe, it, expect } from 'vitest';
import type { Asset, BudgetCategory, SpendingCurrent } from '@/lib/types';
import {
    computeSpendingBudget,
    computeFixedBudget,
    computePeriodStatus,
    computeSavingsRate,
    daysSinceUpdate,
    currentSpent,
    needsFirstEntry,
    creditCards,
    paymentSources,
    assetBalance,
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

describe('Revision 2 helpers (card spend from credit-card liabilities)', () => {
    const current = (over: Partial<SpendingCurrent>): SpendingCurrent => ({
        period_start: '2027-01-11', period_end: '2027-02-10', card_spent: 0, card_spent_source: 'manual', recurring_charged: 0, recurring_pending: 0,
        updated_at: null, entry: null, ...over,
    });
    const entry = { id: 1, period_start: '2027-01-11', period_end: '2027-02-10', card_spent: 0, card_spent_source: 'cards' as const, other_spent: 12800, recurring_charged: 0, plan_funded: 0, reviewed_at: null, updated_at: '' };

    it('adds other spending to the resolved card spend', () => {
        expect(currentSpent(current({ card_spent: 4500, entry }))).toBe(17300);
        expect(currentSpent(current({ card_spent: 4500 }))).toBe(4500);
    });

    it('needs a first entry only while card spend is typed by hand', () => {
        expect(needsFirstEntry(current({}))).toBe(true);
        expect(needsFirstEntry(current({ card_spent_source: 'cards' }))).toBe(false);
        expect(needsFirstEntry(current({ entry }))).toBe(false);
    });

    it('picks credit-card liabilities and cash accounts, and sums a balance', () => {
        const assets = [
            { id: 1, name: 'a', category: 'Liabilities', sub_category: 'Credit Card', transactions: [{ id: 1, asset_id: 1, amount: 900, buy_price: 1, date: '' }, { id: 2, asset_id: 1, amount: -300, buy_price: 1, date: '' }] },
            { id: 2, name: 'b', category: 'Liabilities', sub_category: 'Loan' },
            { id: 3, name: 'c', category: 'Fluid' },
        ] as Asset[];
        expect(creditCards(assets).map(a => a.id)).toEqual([1]);
        expect(paymentSources(assets).map(a => a.id)).toEqual([3]);
        expect(assetBalance(assets[0])).toBe(600);
    });
});

describe('Revision 4: 固定扣款 are part of the budget', () => {
    const cats = [
        { id: 1, name: '吃飯', budget_amount: 5000, group_name: 'Living' },
        { id: 2, name: '美股', budget_amount: 500, group_name: 'Investment' },
        { id: 3, name: '交通', budget_amount: 500, group_name: 'Fixed' },
    ] as BudgetCategory[];
    it('adds the recurring monthly average to the spending and fixed budgets', () => {
        expect(computeSpendingBudget(cats, 4017)).toBe(9517);
        expect(computeFixedBudget(cats, 4017)).toBe(4517);
        expect(computeSpendingBudget(cats)).toBe(5500);
    });
});
