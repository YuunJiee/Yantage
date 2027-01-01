import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';

const api = vi.hoisted(() => ({ createCardPayment: vi.fn() }));
const dash = vi.hoisted(() => ({ assets: [] as unknown[], trackingSince: '' }));
vi.mock('@/lib/api', () => api);
vi.mock('swr', () => ({ mutate: vi.fn() }));
vi.mock('@/lib/hooks', () => ({
    SWR_KEYS: { dashboard: 'dashboard', spendingCurrent: 'current', spendingPeriods: 'periods' },
    useDashboard: () => dash,
    useSetting: () => ({ value: dash.trackingSince ?? '' }),
}));

import { CardPaymentDialog } from './CardPaymentDialog';

const renderDialog = (onOpenChange = vi.fn()) =>
    render(<PrivacyProvider><CardPaymentDialog open onOpenChange={onOpenChange} /></PrivacyProvider>);

beforeEach(() => {
    api.createCardPayment.mockClear();
    dash.assets = [
        { id: 1, name: '聯邦卡', category: 'Liabilities', sub_category: 'Credit Card', transactions: [{ id: 1, asset_id: 1, amount: 9702, buy_price: 1, date: '' }] },
        { id: 2, name: '台新', category: 'Fluid' },
        { id: 3, name: '就學貸款', category: 'Liabilities', sub_category: 'Loan' },
    ];
});

describe('CardPaymentDialog (docs/specs/monthly-review.md Revision 2)', () => {
    it('pays the card from a cash account', async () => {
        const onOpenChange = vi.fn();
        renderDialog(onOpenChange);
        expect(screen.getByText('目前欠款 $9,702')).toBeInTheDocument();
        const save = screen.getByRole('button', { name: '記錄繳款' });
        expect(save).toBeDisabled();
        fireEvent.change(screen.getByLabelText('繳款金額'), { target: { value: '9702' } });
        fireEvent.click(save);
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
        expect(api.createCardPayment).toHaveBeenCalledWith(expect.objectContaining({ card_asset_id: 1, from_asset_id: 2, amount: 9702 }));
    });

    it('rejects a zero amount', () => {
        renderDialog();
        fireEvent.change(screen.getByLabelText('繳款金額'), { target: { value: '0' } });
        expect(screen.getByRole('button', { name: '記錄繳款' })).toBeDisabled();
    });

    it('explains when there is no credit card yet', () => {
        dash.assets = [{ id: 2, name: '台新', category: 'Fluid' }];
        renderDialog();
        expect(screen.getByText(/還沒有信用卡/)).toBeInTheDocument();
    });
});

describe('CardPaymentDialog preselection', () => {
    it('selects the card it was opened for', () => {
        dash.assets = [
            { id: 1, name: '聯邦卡', category: 'Liabilities', sub_category: 'Credit Card', transactions: [] },
            { id: 4, name: '中信卡', category: 'Liabilities', sub_category: 'Credit Card', transactions: [{ id: 9, asset_id: 4, amount: 500, buy_price: 1, date: '' }] },
            { id: 2, name: '台新', category: 'Fluid' },
        ];
        render(<PrivacyProvider><CardPaymentDialog open onOpenChange={() => {}} cardId={4} /></PrivacyProvider>);
        expect(screen.getByText('目前欠款 $500')).toBeInTheDocument();
    });
});

describe('CardPaymentDialog — this statement vs everything owed (card-due-reminder.md Revision 2)', () => {
    it('offers 這期帳單 and 全部欠款 when they differ', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2027-01-22T10:00:00'));
        dash.trackingSince = '2026-11-01';
        dash.assets = [
            { id: 4, name: '中信卡', category: 'Liabilities', sub_category: 'Credit Card', current_price: 1, payment_due_day: 25, statement_day: 10,
              transactions: [{ id: 1, asset_id: 4, amount: 9000, buy_price: 1, date: '2026-12-01' }, { id: 2, asset_id: 4, amount: 3000, buy_price: 1, date: '2027-01-15' }] },
            { id: 2, name: '台新', category: 'Fluid' },
        ];
        render(<PrivacyProvider><CardPaymentDialog open onOpenChange={() => {}} cardId={4} /></PrivacyProvider>);
        fireEvent.click(screen.getByRole('button', { name: '這期帳單 $9,000' }));
        expect(screen.getByLabelText('繳款金額')).toHaveValue('9,000');
        expect(screen.getByRole('button', { name: '全部欠款 $12,000' })).toBeInTheDocument();
        dash.trackingSince = '';
        vi.useRealTimers();
    });
});
