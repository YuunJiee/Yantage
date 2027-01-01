import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({
    updateSpendingCurrent: vi.fn(),
    updateSpendingPeriod: vi.fn(),
    deleteSpendingPeriod: vi.fn(),
}));
vi.mock('@/lib/api', () => api);
vi.mock('swr', () => ({ mutate: vi.fn() }));
vi.mock('@/lib/hooks', () => ({ SWR_KEYS: { spendingCurrent: 'current', spendingPeriods: 'periods' } }));

import { SpendingDialog } from './SpendingDialog';

const past = { id: 7, period_start: '2026-12-01', period_end: '2026-12-31', card_spent: 9000, other_spent: 12800, updated_at: '2026-12-31T10:00:00' };

describe('SpendingDialog (docs/specs/monthly-review.md)', () => {
    it('requires a non-negative card amount', () => {
        render(<SpendingDialog open onOpenChange={() => {}} period={null} isCurrent />);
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
        render(<SpendingDialog open onOpenChange={onOpenChange} period={null} isCurrent />);
        fireEvent.change(screen.getByLabelText('信用卡本期已刷'), { target: { value: '5000' } });
        fireEvent.click(screen.getByRole('button', { name: '儲存' }));
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
        expect(api.updateSpendingCurrent).toHaveBeenCalledWith({ card_spent: 5000, other_spent: 0 });
        expect(screen.queryByRole('button', { name: '刪除這一期' })).not.toBeInTheDocument();
    });

    it('edits a past period by id, prefilled, and can delete it', async () => {
        render(<SpendingDialog open onOpenChange={() => {}} period={past} isCurrent={false} />);
        expect(screen.getAllByText('修改 12/1 – 12/31').length).toBeGreaterThan(0);
        fireEvent.change(screen.getByLabelText('信用卡本期已刷'), { target: { value: '9702' } });
        fireEvent.click(screen.getByRole('button', { name: '儲存' }));
        await waitFor(() => expect(api.updateSpendingPeriod).toHaveBeenCalledWith(7, { card_spent: 9702, other_spent: 12800 }));

        fireEvent.click(screen.getByRole('button', { name: '刪除這一期' }));
        fireEvent.click(screen.getByRole('button', { name: '確定' }));
        await waitFor(() => expect(api.deleteSpendingPeriod).toHaveBeenCalledWith(7));
    });
});
