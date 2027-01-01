import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';

const api = vi.hoisted(() => ({
    updateSpendingCurrent: vi.fn(),
    updateSpendingPeriod: vi.fn(),
    deleteSpendingPeriod: vi.fn(),
    createTransaction: vi.fn(),
}));
const dash = vi.hoisted(() => ({ assets: [] as unknown[] }));
vi.mock('@/lib/api', () => api);
vi.mock('swr', () => ({ mutate: vi.fn() }));
vi.mock('@/lib/hooks', () => ({
    SWR_KEYS: { spendingCurrent: 'current', spendingPeriods: 'periods', dashboard: 'dashboard' },
    useDashboard: () => dash,
}));

import { SpendingDialog } from './SpendingDialog';

const past = { id: 7, period_start: '2026-12-01', period_end: '2026-12-31', card_spent: 9000, card_spent_source: 'manual' as const, other_spent: 12800, recurring_charged: 0, plan_funded: 0, reviewed_at: null, updated_at: '2026-12-31T10:00:00' };

describe('SpendingDialog (docs/specs/monthly-review.md)', () => {
    it('requires a non-negative card amount', () => {
        render(<PrivacyProvider><SpendingDialog open onOpenChange={() => {}} period={null} isCurrent cardSource="manual" /></PrivacyProvider>);
        const save = screen.getByRole('button', { name: '儲存' });
        expect(save).toBeDisabled();
        fireEvent.change(screen.getByLabelText('信用卡本期已刷'), { target: { value: '-1' } });
        expect(save).toBeDisabled();
        fireEvent.change(screen.getByLabelText('信用卡本期已刷'), { target: { value: '5000' } });
        expect(save).not.toBeDisabled();
        fireEvent.change(screen.getByLabelText('其他支出'), { target: { value: '-5' } });
        expect(save).toBeDisabled();
    });

    it('writes the current period through /current, with an empty other amount as 0', async () => {
        const onOpenChange = vi.fn();
        render(<PrivacyProvider><SpendingDialog open onOpenChange={onOpenChange} period={null} isCurrent cardSource="manual" /></PrivacyProvider>);
        fireEvent.change(screen.getByLabelText('信用卡本期已刷'), { target: { value: '5000' } });
        fireEvent.click(screen.getByRole('button', { name: '儲存' }));
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
        expect(api.updateSpendingCurrent).toHaveBeenCalledWith({ card_spent: 5000, other_spent: 0, plan_funded: 0 });
        expect(screen.queryByRole('button', { name: '刪除這一期' })).not.toBeInTheDocument();
    });

    it('edits a past period by id, prefilled, and can delete it', async () => {
        render(<PrivacyProvider><SpendingDialog open onOpenChange={() => {}} period={past} isCurrent={false} cardSource="manual" /></PrivacyProvider>);
        expect(screen.getAllByText('修改 12/1 – 12/31').length).toBeGreaterThan(0);
        fireEvent.change(screen.getByLabelText('信用卡本期已刷'), { target: { value: '9702' } });
        fireEvent.click(screen.getByRole('button', { name: '儲存' }));
        await waitFor(() => expect(api.updateSpendingPeriod).toHaveBeenCalledWith(7, { card_spent: 9702, other_spent: 12800, plan_funded: 0 }));

        fireEvent.click(screen.getByRole('button', { name: '刪除這一期' }));
        fireEvent.click(screen.getByRole('button', { name: '確定' }));
        await waitFor(() => expect(api.deleteSpendingPeriod).toHaveBeenCalledWith(7));
    });

    describe('with card tracking (Revision 2)', () => {
        const card = (id: number, name: string, balance: number) => ({
            id, name, category: 'Liabilities', sub_category: 'Credit Card', current_price: 1,
            transactions: [{ id, asset_id: id, amount: balance, buy_price: 1, date: '2027-01-01' }],
        });

        it('updates each card to its total owed as a balance diff, then saves other spending', async () => {
            dash.assets = [card(1, '聯邦卡', 9702), card(2, '中信卡', 0), { id: 3, name: '台新', category: 'Fluid' }];
            api.updateSpendingCurrent.mockClear(); api.createTransaction.mockClear();
            const onOpenChange = vi.fn();
            render(<PrivacyProvider><SpendingDialog open onOpenChange={onOpenChange} period={null} isCurrent cardSource="cards" /></PrivacyProvider>);
            expect(screen.queryByLabelText('信用卡本期已刷')).not.toBeInTheDocument();
            expect(screen.getByLabelText('聯邦卡・目前總欠款')).toHaveValue('9,702');
            fireEvent.change(screen.getByLabelText('聯邦卡・目前總欠款'), { target: { value: '12000' } });
            fireEvent.change(screen.getByLabelText('其他支出'), { target: { value: '12800' } });
            fireEvent.click(screen.getByRole('button', { name: '儲存' }));
            await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
            expect(api.createTransaction).toHaveBeenCalledTimes(1);  // unchanged card writes nothing
            expect(api.createTransaction).toHaveBeenCalledWith(1, expect.objectContaining({ amount: 2298, buy_price: 1 }));
            expect(api.updateSpendingCurrent).toHaveBeenCalledWith({ other_spent: 12800, plan_funded: 0 });
        });

        it('a derived past period only edits other spending', async () => {
            api.updateSpendingPeriod.mockClear();
            const derived = { ...past, card_spent_source: 'cards' as const };
            render(<PrivacyProvider><SpendingDialog open onOpenChange={() => {}} period={derived} isCurrent={false} cardSource="cards" /></PrivacyProvider>);
            expect(screen.getByText('信用卡（依卡片計算）')).toBeInTheDocument();
            fireEvent.click(screen.getByRole('button', { name: '儲存' }));
            await waitFor(() => expect(api.updateSpendingPeriod).toHaveBeenCalledWith(7, { other_spent: 12800, plan_funded: 0 }));
        });
    });
});

describe('SpendingDialog — add to 其他支出 (monthly-review.md Revision 9)', () => {
    it('in the current period, what you type is added to the stored total', async () => {
        api.updateSpendingCurrent.mockClear();
        dash.assets = [];
        const current = { ...past, id: 8, other_spent: 3000, card_spent: 100 };
        render(<PrivacyProvider><SpendingDialog open onOpenChange={() => {}} period={current} isCurrent cardSource="manual" /></PrivacyProvider>);
        fireEvent.change(screen.getByLabelText('信用卡本期已刷'), { target: { value: '100' } });
        fireEvent.change(screen.getByLabelText('其他支出'), { target: { value: '200' } });
        expect(screen.getByText('$3,200')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: '儲存' }));
        await waitFor(() => expect(api.updateSpendingCurrent).toHaveBeenCalledWith({ card_spent: 100, other_spent: 3200, plan_funded: 0 }));
    });
});
