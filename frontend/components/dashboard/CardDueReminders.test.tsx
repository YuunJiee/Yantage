import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const dash = vi.hoisted(() => ({ assets: [] as unknown[] }));
vi.mock('@/lib/hooks', () => ({ useDashboard: () => dash }));
vi.mock('@/components/budget/CardPaymentDialog', () => ({
    CardPaymentDialog: ({ open, cardId }: { open: boolean; cardId?: number }) => open ? <div>paying {cardId}</div> : null,
}));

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
        render(<CardDueReminders />);
        const rows = screen.getAllByRole('button');
        expect(rows.map(r => r.textContent)).toEqual(['中信卡 1/20 繳款 · 已逾期 2 天', '聯邦卡 1/25 繳款 · 還有 3 天']);
        fireEvent.click(rows[1]);
        expect(screen.getByText('paying 1')).toBeInTheDocument();
    });

    it('renders nothing when nothing is due', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2027, 0, 5, 12));
        dash.assets = [card(1, '聯邦卡', 25)];
        const { container } = render(<CardDueReminders />);
        expect(container).toBeEmptyDOMElement();
    });
});
