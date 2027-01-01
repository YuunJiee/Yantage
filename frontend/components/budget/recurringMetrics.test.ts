import { describe, it, expect } from 'vitest';
import type { RecurringCharge } from '@/lib/types';
import { chargeDateIn, upcomingCharges, monthlyRecurringTotal, budgetGroupOf, monthlyInGroups } from './recurringMetrics';

const charge = (over: Partial<RecurringCharge>): RecurringCharge => ({
    id: 1, name: '中華電信', amount: 599, day_of_month: 10, pay_from_asset_id: 1, subscription_id: null,
    active: true, note: null, installments_total: null, first_charge_date: null,
    interval_months: 1, kind: 'bill', group_name: null, remaining_installments: null, remaining_amount: null, created_at: '2026-01-01T00:00:00', ...over,
});

describe('recurringMetrics (docs/specs/recurring-charges.md)', () => {
    it('finds the charge date inside a period that spans two months', () => {
        expect(chargeDateIn(charge({ day_of_month: 5 }), '2027-01-20', '2027-02-19')).toBe('2027-02-05');
        expect(chargeDateIn(charge({ day_of_month: 31 }), '2027-02-01', '2027-02-28')).toBe('2027-02-28');
    });

    it('installments only fall within their plan', () => {
        const plan = charge({ day_of_month: 5, installments_total: 3, first_charge_date: '2027-01-05' });
        expect(chargeDateIn(plan, '2027-03-01', '2027-03-31')).toBe('2027-03-05');
        expect(chargeDateIn(plan, '2027-04-01', '2027-04-30')).toBeNull();
    });

    it('reminds 0–3 days ahead, from NT$300, skipping paused and finished ones', () => {
        const list = [
            charge({ id: 1, day_of_month: 12 }),
            charge({ id: 2, day_of_month: 10, amount: 1200 }),
            charge({ id: 3, day_of_month: 11, amount: 90 }),
            charge({ id: 4, day_of_month: 11, active: false }),
            charge({ id: 5, day_of_month: 11, installments_total: 2, first_charge_date: '2026-01-11', remaining_installments: 0 }),
            charge({ id: 6, day_of_month: 14 }),
        ];
        expect(upcomingCharges(list, '2027-01-10').map(u => [u.charge.id, u.daysUntil])).toEqual([[2, 0], [1, 2]]);
    });

    it('totals active, unfinished charges per month', () => {
        expect(monthlyRecurringTotal([charge({ amount: 599 }), charge({ amount: 1900 }), charge({ amount: 50, active: false })])).toBe(2499);
    });

    it('bills every few months fall only in their months, counted both ways from the anchor', () => {
        const internet = charge({ day_of_month: 15, amount: 1200, interval_months: 3, first_charge_date: '2027-03-01' });
        expect(chargeDateIn(internet, '2026-12-01', '2026-12-31')).toBe('2026-12-15');
        expect(chargeDateIn(internet, '2027-01-01', '2027-02-28')).toBeNull();
        expect(chargeDateIn(internet, '2027-05-20', '2027-06-19')).toBe('2027-06-15');
        expect(monthlyRecurringTotal([internet, charge({ amount: 599 })])).toBe(999);
    });
});

describe('budget groups (Revision 6)', () => {
    it('defaults by kind and honours an explicit choice', () => {
        expect(budgetGroupOf(charge({}))).toBe('Fixed');
        expect(budgetGroupOf(charge({ kind: 'subscription' }))).toBe('Living');
        expect(budgetGroupOf(charge({ installments_total: 30 }))).toBe('Living');
        expect(budgetGroupOf(charge({ installments_total: 30, group_name: 'Growth' }))).toBe('Growth');
    });

    it('sums monthly averages per group', () => {
        const all = [charge({ amount: 600 }), charge({ amount: 1200, interval_months: 3 }), charge({ amount: 390, kind: 'subscription' })];
        expect(monthlyInGroups(all, ['Fixed'])).toBe(1000);
        expect(monthlyInGroups(all, ['Fixed', 'Living'])).toBe(1390);
    });
});
