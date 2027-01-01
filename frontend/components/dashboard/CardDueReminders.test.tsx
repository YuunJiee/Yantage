import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const dash = vi.hoisted(() => ({ assets: [] as unknown[], charges: [] as unknown[] }));
vi.mock('@/lib/hooks', () => ({ useDashboard: () => dash, useRecurringCharges: () => ({ charges: dash.charges }) }));
vi.mock('@/components/budget/CardPaymentDialog', () => ({
    CardPaymentDialog: ({ open, cardId }: { open: boolean; cardId?: number }) => open ? <div>paying {cardId}</div> : null,
}));

import { PrivacyProvider } from '@/components/PrivacyProvider';
import { CardDueReminders } from './CardDueReminders';

const card = (id: number, name: string, due: number) => ({
    id, name, category: 'Liabilities', sub_category: 'Credit Card', payment_due_day: due,
    transactions: [{ id, asset_id: id, amount: 9000, buy_price: 1, date: '2027-01-02T10:00:00' }],
});

afterEach(() => vi.useRealTimers());

describe('CardDueReminders (docs/specs/card-due-reminder.md)', () => {
    it('lists due cards and opens 繳卡費 for the tapped one', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2027, 0, 22, 12));
        dash.assets = [card(1, '聯邦卡', 25), card(2, '中信卡', 20), card(3, '遠卡', 10)];
        render(<PrivacyProvider><CardDueReminders /></PrivacyProvider>);
        const rows = screen.getAllByRole('button');
        expect(rows.map(r => r.textContent)).toEqual(['中信卡 1/20 繳款 · 已逾期 2 天', '聯邦卡 1/25 繳款 · 還有 3 天']);
        fireEvent.click(rows[1]);
        expect(screen.getByText('paying 1')).toBeInTheDocument();
    });

    it('renders nothing when nothing is due', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2027, 0, 5, 12));
        dash.assets = [card(1, '聯邦卡', 25)];
        const { container } = render(<PrivacyProvider><CardDueReminders /></PrivacyProvider>);
        expect(container.querySelector('section')).toBeNull();
    });

    it('lists bills due in the next 3 days', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2027, 0, 8, 12));
        dash.assets = [];
        dash.charges = [{ id: 1, name: '中華電信', amount: 599, day_of_month: 10, pay_from_asset_id: 1, subscription_id: null, active: true, note: null,
            installments_total: null, first_charge_date: null, interval_months: 1, remaining_installments: null, remaining_amount: null, created_at: '' }];
        render(<PrivacyProvider><CardDueReminders /></PrivacyProvider>);
        expect(screen.getByText('2 天後：中華電信 $599')).toBeInTheDocument();
        dash.charges = [];
    });
});
