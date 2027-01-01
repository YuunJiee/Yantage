import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';

const state = {
    budgets: { categories: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    income: { incomeItems: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    dashboard: { dashboard: undefined as unknown, isLoading: false, isError: false, refresh: vi.fn() },
    current: { current: undefined as unknown, isLoading: false, isError: false, refresh: vi.fn() },
    periods: { periods: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    setting: { value: undefined as string | undefined, isLoading: false, isError: false },
};

vi.mock('@/lib/hooks', () => ({
    useBudgetCategories: () => state.budgets,
    useIncomeItems: () => state.income,
    useDashboard: () => state.dashboard,
    useSpendingCurrent: () => state.current,
    useSpendingPeriods: () => state.periods,
    useSetting: () => state.setting,
    SWR_KEYS: { spendingCurrent: 'current', spendingPeriods: 'periods' },
}));

vi.mock('@/lib/api', () => ({
    createBudgetCategory: vi.fn(),
    updateBudgetCategory: vi.fn(),
    deleteBudgetCategory: vi.fn(),
    createIncomeItem: vi.fn(),
    updateIncomeItem: vi.fn(),
    deleteIncomeItem: vi.fn(),
    updateSpendingCurrent: vi.fn(),
    updateSpendingPeriod: vi.fn(),
    deleteSpendingPeriod: vi.fn(),
}));

import BudgetPage from './page';

function renderPage() {
    return render(<PrivacyProvider><BudgetPage /></PrivacyProvider>);
}

function reset() {
    state.budgets = { categories: [], isLoading: false, isError: false, refresh: vi.fn() };
    state.income = { incomeItems: [], isLoading: false, isError: false, refresh: vi.fn() };
    state.dashboard = { dashboard: undefined, isLoading: false, isError: false, refresh: vi.fn() };
    state.current = { current: undefined, isLoading: false, isError: false, refresh: vi.fn() };
    state.periods = { periods: [], isLoading: false, isError: false, refresh: vi.fn() };
    state.setting = { value: undefined, isLoading: false, isError: false };
}

describe('BudgetPage — combined loading/error gating (docs/specs/budgets-income.md Decision 9)', () => {
    it('shows the loading skeleton when only useIncomeItems is loading', () => {
        reset();
        state.income.isLoading = true;
        const { container } = renderPage();
        expect(container.querySelector('.animate-pulse')).toBeTruthy();
    });

    it('shows the loading skeleton when only useDashboard is loading', () => {
        reset();
        state.dashboard.isLoading = true;
        const { container } = renderPage();
        expect(container.querySelector('.animate-pulse')).toBeTruthy();
    });

    it('shows PageError when only useIncomeItems errors', () => {
        reset();
        state.income.isError = true;
        renderPage();
        expect(screen.getByRole('button', { name: /重試|重新|retry/i })).toBeInTheDocument();
    });

    it('shows PageError when only useDashboard errors', () => {
        reset();
        state.dashboard.isError = true;
        renderPage();
        expect(screen.getByRole('button', { name: /重試|重新|retry/i })).toBeInTheDocument();
    });

    it('renders the page normally when all three hooks are healthy', () => {
        reset();
        renderPage();
        expect(screen.getByText('預算規劃')).toBeInTheDocument();
    });
});

describe('BudgetPage — spending periods (docs/specs/monthly-review.md)', () => {
    const current = { period_start: '2026-12-11', period_end: '2027-01-10' };
    const row = (id: number, start: string, end: string, card: number) =>
        ({ id, period_start: start, period_end: end, card_spent: card, other_spent: 0, updated_at: `${end}T10:00:00` });

    it('shows PageError when the spending fetch errors', () => {
        reset();
        state.current.isError = true;
        renderPage();
        expect(screen.getByRole('button', { name: /重試|重新|retry/i })).toBeInTheDocument();
    });

    it('prompts to record when the current period has no entry', () => {
        reset();
        state.current.current = { ...current, card_spent: 0, card_spent_source: 'manual', updated_at: null, entry: null };
        renderPage();
        expect(screen.getByRole('button', { name: '記錄本期支出' })).toBeInTheDocument();
    });

    it('lists closed periods with their savings rate, excluding the current one', () => {
        reset();
        state.budgets.categories = [{ id: 1, name: 'x', budget_amount: 30000, group_name: 'Living' }];
        state.income.incomeItems = [{ id: 1, name: '薪水', amount: 50000 }];
        const currentRow = row(3, '2026-12-11', '2027-01-10', 4000);
        state.current.current = { ...current, card_spent: 4000, card_spent_source: 'manual', updated_at: null, entry: currentRow };
        state.periods.periods = [currentRow, row(2, '2026-11-11', '2026-12-10', 35000)];
        renderPage();
        expect(screen.getByText('過去幾期')).toBeInTheDocument();
        expect(screen.getByText('11/11 – 12/10')).toBeInTheDocument();
        expect(screen.getByText('儲蓄率 30%')).toBeInTheDocument();
        expect(screen.queryByText('12/11 – 1/10', { selector: 'button span' })).not.toBeInTheDocument();
    });

    it('uses the emergency-fund months setting, defaulting to 6', () => {
        reset();
        renderPage();
        expect(screen.getByText('緊急預備金（6 個月）')).toBeInTheDocument();
        reset();
        state.setting.value = '4';
        renderPage();
        expect(screen.getByText('緊急預備金（4 個月）')).toBeInTheDocument();
    });
});
