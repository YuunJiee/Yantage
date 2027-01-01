import { describe, it, expect } from 'vitest';
import type { Asset } from '@/lib/types';
import { cardDueReminders, dueDateIn, unmarkedPayments, billToPay, currentBill, statementDateFor } from './cardReminders';

let nextId = 1;
const tx = (amount: number, date: string, is_transfer = false) =>
    ({ id: nextId++, asset_id: 0, amount, buy_price: 1, date: `${date}T10:00:00`, is_transfer });
const card = (id: number, due: number | null, txs = [tx(9000, '2026-12-01')], over: Partial<Asset> = {}) =>
    ({ id, name: `卡${id}`, category: 'Liabilities', sub_category: 'Credit Card', payment_due_day: due, transactions: txs, ...over }) as Asset;

describe('dueDateIn (spec R2)', () => {
    it('clamps to the last day of short months', () => {
        expect(dueDateIn(2027, 2, 31)).toBe('2027-02-28');
        expect(dueDateIn(2028, 2, 30)).toBe('2028-02-29');
        expect(dueDateIn(2027, 4, 31)).toBe('2027-04-30');
        expect(dueDateIn(2027, 1, 5)).toBe('2027-01-05');
    });
});

describe('cardDueReminders (docs/specs/card-due-reminder.md)', () => {
    it('shows from 7 days before to 5 days after the due date', () => {
        const c = [card(1, 25)];
        expect(cardDueReminders(c, '2027-01-17')).toEqual([]);
        expect(cardDueReminders(c, '2027-01-18')).toEqual([{ asset: c[0], dueDate: '2027-01-25', daysUntil: 7 }]);
        expect(cardDueReminders(c, '2027-01-25')[0].daysUntil).toBe(0);
        expect(cardDueReminders(c, '2027-01-30')[0].daysUntil).toBe(-5);
        expect(cardDueReminders(c, '2027-01-31')).toEqual([]);
    });

    it('carries last month\'s unpaid due date across the month boundary', () => {
        expect(cardDueReminders([card(1, 30)], '2027-02-02')).toEqual([
            expect.objectContaining({ dueDate: '2027-01-30', daysUntil: -3 }),
        ]);
    });

    it('a 繳卡費 transfer in the cycle clears it; one from the previous cycle does not', () => {
        const paid = card(1, 25, [tx(9000, '2026-12-01'), tx(-9000, '2027-01-20', true)]);
        expect(cardDueReminders([paid], '2027-01-22')).toEqual([]);
        const old = card(2, 25, [tx(9000, '2026-12-01'), tx(-9000, '2026-12-24', true), tx(4000, '2027-01-05')]);
        expect(cardDueReminders([old], '2027-01-22')).toHaveLength(1);
    });

    it('a payment a few days late still counts for that due date', () => {
        const late = card(1, 25, [tx(9000, '2026-12-01'), tx(-9000, '2027-01-27', true)]);
        expect(cardDueReminders([late], '2027-01-28')).toEqual([]);
    });

    it('a plain negative balance change is not a payment', () => {
        const c = card(1, 25, [tx(9000, '2026-12-01'), tx(-3000, '2027-01-20')]);
        expect(cardDueReminders([c], '2027-01-22')).toHaveLength(1);
    });

    it('skips cards with nothing owed, no due day, and non-card liabilities', () => {
        const assets = [
            card(1, 25, [tx(9000, '2026-12-01'), tx(-9000, '2026-12-02')]),
            card(2, null),
            card(3, 25, undefined, { sub_category: 'Loan' }),
        ];
        expect(cardDueReminders(assets, '2027-01-22')).toEqual([]);
    });

    it('lists the soonest first', () => {
        const r = cardDueReminders([card(1, 28), card(2, 24)], '2027-01-22');
        expect(r.map(x => x.asset.id)).toEqual([2, 1]);
    });
});


describe('unmarkedPayments (Revision 1 R7)', () => {
    it('finds the hand-typed decrease in the cycle: 中信卡 paid 12/22 for the 1/1 bill', () => {
        const paidByHand = tx(-8674, '2026-12-22');
        const c = card(17, 1, [tx(9000, '2026-12-04'), paidByHand, tx(26283, '2027-01-01')]);
        expect(cardDueReminders([c], '2027-01-02')).toEqual([expect.objectContaining({ dueDate: '2027-01-01', daysUntil: -1 })]);
        expect(unmarkedPayments(c, '2027-01-01')).toEqual([paidByHand]);
    });

    it('ignores transfers, increases and decreases from the previous cycle', () => {
        const c = card(1, 25, [tx(9000, '2026-12-01'), tx(-500, '2027-01-03'), tx(-300, '2027-01-10', true), tx(200, '2027-01-12'), tx(-100, '2026-12-20')]);
        expect(unmarkedPayments(c, '2027-01-25').map(t => t.amount)).toEqual([-500]);
    });

    it('once marked as a transfer, the reminder clears', () => {
        const c = card(17, 1, [tx(9000, '2026-12-04'), tx(-8674, '2026-12-22', true), tx(26283, '2027-01-01')]);
        expect(cardDueReminders([c], '2027-01-02')).toEqual([]);
    });
});

describe('the bill to pay (card-due-reminder.md Revision 2)', () => {
    const card = (txs: { amount: number; date: string; is_transfer?: boolean }[], statement_day: number | null = 10) => ({
        id: 1, name: '中信卡', category: 'Liabilities', sub_category: 'Credit Card', current_price: 1,
        payment_due_day: 25, statement_day,
        transactions: txs.map((t, i) => ({ id: i + 1, asset_id: 1, buy_price: 1, is_transfer: false, ...t })),
    }) as unknown as Asset;
    const rows = [{ amount: 9000, date: '2026-12-01' }, { amount: 3000, date: '2027-01-15' }];

    it('R8: the latest statement day before the due date', () => {
        expect(statementDateFor('2027-01-25', 10)).toBe('2027-01-10');
        expect(statementDateFor('2027-02-01', 16)).toBe('2027-01-16');
        expect(statementDateFor('2027-03-31', 31)).toBe('2027-02-28');
    });

    it('R9: balance at the statement minus later payments, only with tracking', () => {
        expect(billToPay(card(rows), '2027-01-25', '2027-01-22', '2026-11-01')).toBe(9000);
        expect(billToPay(card([...rows, { amount: -4000, date: '2027-01-18', is_transfer: true }]), '2027-01-25', '2027-01-22', '2026-11-01')).toBe(5000);
        expect(billToPay(card(rows), '2027-01-25', '2027-01-22', '')).toBeNull();
        expect(billToPay(card(rows), '2027-01-25', '2027-01-22', '2027-01-12')).toBeNull();
        expect(billToPay(card(rows, null), '2027-01-25', '2027-01-22', '2026-11-01')).toBeNull();
        expect(billToPay(card(rows), '2027-01-25', '2027-01-10', '2026-11-01')).toBeNull();
    });

    it('currentBill picks the due date still open whose statement has passed', () => {
        expect(currentBill(card(rows), '2027-01-22', '2026-11-01')).toBe(9000);
        expect(currentBill(card(rows), '2027-01-05', '2026-11-01')).toBeNull();   // 1/25's statement (1/10) not yet
    });
});
