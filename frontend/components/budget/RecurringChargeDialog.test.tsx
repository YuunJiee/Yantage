import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({ createRecurringCharge: vi.fn(), updateRecurringCharge: vi.fn(), deleteRecurringCharge: vi.fn() }));
vi.mock('@/lib/api', () => api);
vi.mock('swr', () => ({ mutate: vi.fn() }));
vi.mock('@/lib/hooks', () => ({
    SWR_KEYS: { recurringCharges: 'rc', spendingCurrent: 'current', spendingPeriods: 'periods' },
    useDashboard: () => ({ assets: [
        { id: 1, name: '聯邦卡', category: 'Liabilities', sub_category: 'Credit Card' },
        { id: 2, name: '台新', category: 'Fluid' },
    ] }),
    useSubscriptions: () => ({ subscriptions: [] }),
}));

import { RecurringChargeDialog } from './RecurringChargeDialog';

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => api.createRecurringCharge.mockClear());

describe('RecurringChargeDialog (docs/specs/recurring-charges.md Revision 3)', () => {
    it('adds a bill every 3 months with its next month as the anchor', async () => {
        const onOpenChange = vi.fn();
        render(<RecurringChargeDialog open onOpenChange={onOpenChange} charge={null} />);
        fill('名稱', '網路費'); fill('每次金額', '1200'); fill('每月幾號扣', '15');
        fill('多久扣一次', '3');
        fill('下一次扣款月份', '2027-03');
        fill('從哪裡扣', '2');
        expect(screen.getByText(/到期會自動記在這個帳戶上/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: '儲存' }));
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
        expect(api.createRecurringCharge).toHaveBeenCalledWith(expect.objectContaining({
            name: '網路費', amount: 1200, day_of_month: 15, interval_months: 3, first_charge_date: '2027-03-01', pay_from_asset_id: 2,
        }));
    });

    it('a self-paid bill sends no account and does not auto-post', async () => {
        render(<RecurringChargeDialog open onOpenChange={() => {}} charge={null} />);
        fill('名稱', '健保費'); fill('每次金額', '826'); fill('每月幾號扣', '20');
        fill('從哪裡扣', 'self');
        expect(screen.getByText(/到期不會自動記帳/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: '儲存' }));
        await waitFor(() => expect(api.createRecurringCharge).toHaveBeenCalledWith(expect.objectContaining({
            pay_from_asset_id: null, interval_months: 1, first_charge_date: null,
        })));
    });

    it('a card installment does not auto-post', () => {
        render(<RecurringChargeDialog open onOpenChange={() => {}} charge={null} />);
        fill('從哪裡扣', '1');
        fireEvent.click(screen.getByRole('radio', { name: '分期' }));
        expect(screen.getByText(/到期不會自動記帳/)).toBeInTheDocument();
    });
});

describe('kind (Revision 5)', () => {
    it('a subscription is saved as kind subscription', async () => {
        render(<RecurringChargeDialog open onOpenChange={() => {}} charge={null} />);
        fireEvent.click(screen.getByRole('radio', { name: '訂閱' }));
        fill('名稱', 'Netflix'); fill('每次金額', '390'); fill('每月幾號扣', '5');
        fireEvent.click(screen.getByRole('button', { name: '儲存' }));
        await waitFor(() => expect(api.createRecurringCharge).toHaveBeenCalledWith(expect.objectContaining({
            name: 'Netflix', kind: 'subscription', installments_total: null,
        })));
    });

    it('starts on the preset group and defaults to 週期性支出', () => {
        const { unmount } = render(<RecurringChargeDialog open onOpenChange={() => {}} charge={null} defaultGroup="installment" />);
        expect(screen.getByRole('radio', { name: '分期' })).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByLabelText('總期數')).toBeInTheDocument();
        unmount();
        render(<RecurringChargeDialog open onOpenChange={() => {}} charge={null} />);
        expect(screen.getByRole('radio', { name: '週期性支出' })).toHaveAttribute('aria-checked', 'true');
        expect(screen.queryByLabelText('總期數')).toBeNull();
    });

    it('follows the kind default for 歸在哪一組 until one is picked (Revision 6)', async () => {
        render(<RecurringChargeDialog open onOpenChange={() => {}} charge={null} />);
        expect(screen.getByLabelText('歸在哪一組')).toHaveValue('Fixed');
        fireEvent.click(screen.getByRole('radio', { name: '訂閱' }));
        expect(screen.getByLabelText('歸在哪一組')).toHaveValue('Living');
        fill('歸在哪一組', 'Growth');
        fireEvent.click(screen.getByRole('radio', { name: '週期性支出' }));
        expect(screen.getByLabelText('歸在哪一組')).toHaveValue('Growth');
        expect(screen.queryByRole('option', { name: '投資' })).toBeNull();
        fill('名稱', '線上課程'); fill('每次金額', '300'); fill('每月幾號扣', '3');
        fireEvent.click(screen.getByRole('button', { name: '儲存' }));
        await waitFor(() => expect(api.createRecurringCharge).toHaveBeenCalledWith(expect.objectContaining({ group_name: 'Growth', kind: 'bill' })));
    });
});
