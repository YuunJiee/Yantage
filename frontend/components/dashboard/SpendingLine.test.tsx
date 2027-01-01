import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PrivacyProvider, usePrivacy } from '@/components/PrivacyProvider';
import type { SpendingCurrent } from '@/lib/types';

const state = {
    current: { current: undefined as SpendingCurrent | undefined, isLoading: false, isError: false },
    budgets: { categories: [] as unknown[], isLoading: false, isError: false },
};

vi.mock('@/lib/hooks', () => ({
    SWR_KEYS: { spendingCurrent: 'current', spendingPeriods: 'periods', dashboard: 'dashboard' },
    useSpendingCurrent: () => state.current,
    useBudgetCategories: () => state.budgets,
    useRecurringCharges: () => ({ charges: [] }),
    useDashboard: () => ({ assets: [] }),
}));

vi.mock('@/lib/api', () => ({
    updateSpendingCurrent: vi.fn(),
    updateSpendingPeriod: vi.fn(),
    deleteSpendingPeriod: vi.fn(),
    createTransaction: vi.fn(),
}));

import { SpendingLine } from './SpendingLine';

const budget = (amount: number, group_name = 'Living') => ({ id: 1, name: 'x', budget_amount: amount, group_name });
const cur = (card: number, updated_at = '2027-01-01T09:00:00', source: 'manual' | 'cards' = 'manual'): SpendingCurrent => ({
    period_start: '2026-12-11', period_end: '2027-01-10', card_spent: card, card_spent_source: source, recurring_charged: 0, recurring_pending: 0, updated_at,
    entry: { id: 1, period_start: '2026-12-11', period_end: '2027-01-10', card_spent: card, card_spent_source: source, other_spent: 0, recurring_charged: 0, plan_funded: 0, reviewed_at: null, updated_at },
});

function PrivacyOn() {
    const { isPrivacyMode, togglePrivacyMode } = usePrivacy();
    return <button onClick={() => !isPrivacyMode && togglePrivacyMode()}>privacy</button>;
}

function renderLine() {
    return render(<PrivacyProvider><PrivacyOn /><SpendingLine /></PrivacyProvider>);
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 1, 12));
    state.current = { current: cur(4000), isLoading: false, isError: false };
    state.budgets = { categories: [budget(34000), budget(99999, 'Investment')], isLoading: false, isError: false };
});

afterEach(() => vi.useRealTimers());

describe('SpendingLine (docs/specs/monthly-review.md)', () => {
    it('shows the daily allowance, remaining budget and days left', () => {
        renderLine();
        expect(screen.getByRole('link')).toHaveTextContent('今天還能花 $3,000 · 本期預算剩 $30,000 · 還剩 10 天');
        expect(screen.getByRole('link')).toHaveAttribute('href', '/budget');
    });

    it('prompts to record when the period has no entry, and opens the dialog', () => {
        state.current.current = { ...cur(0), updated_at: null, entry: null };
        renderLine();
        expect(screen.getByText(/本期還沒記錄支出/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: '記錄' }));
        expect(screen.getByLabelText('信用卡本期已刷')).toBeInTheDocument();
    });

    it('reports overspending instead of an allowance', () => {
        state.current.current = cur(36000);
        renderLine();
        expect(screen.getByRole('link')).toHaveTextContent('本期已超支 $2,000 · 還剩 10 天');
    });

    it('flags a number that has not been updated for more than 3 days', () => {
        state.current.current = cur(4000, '2026-12-27T09:00:00');
        renderLine();
        expect(screen.getByRole('link')).toHaveTextContent('更新於 5 天前');
    });

    it('does not flag a recent update', () => {
        state.current.current = cur(4000, '2026-12-29T09:00:00');
        renderLine();
        expect(screen.getByRole('link')).not.toHaveTextContent('更新於');
    });

    it('is hidden when there is no spending budget (Investment does not count)', () => {
        state.budgets.categories = [budget(10000, 'Investment')];
        const { container } = render(<PrivacyProvider><SpendingLine /></PrivacyProvider>);
        expect(container).toBeEmptyDOMElement();
    });

    it('masks amounts in privacy mode', () => {
        renderLine();
        fireEvent.click(screen.getByRole('button', { name: 'privacy' }));
        expect(screen.getByRole('link')).not.toHaveTextContent('$');
        expect(screen.getByRole('link')).toHaveTextContent('還剩 10 天');
    });

    it('with card tracking, shows the derived spend even before anything was saved this period', () => {
        state.current.current = { ...cur(4000, '2027-01-01T09:00:00', 'cards'), entry: null };
        renderLine();
        expect(screen.getByRole('link')).toHaveTextContent('今天還能花 $3,000');
        expect(screen.queryByText(/本期還沒記錄支出/)).not.toBeInTheDocument();
    });

    it('says so when it cannot load', () => {
        state.current.isError = true;
        renderLine();
        expect(screen.getByText('本期支出暫時無法載入')).toBeInTheDocument();
    });
});
