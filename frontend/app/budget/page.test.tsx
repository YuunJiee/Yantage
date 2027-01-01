import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';

const state = {
    budgets: { categories: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    income: { incomeItems: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    dashboard: { dashboard: undefined as unknown, assets: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    current: { current: undefined as unknown, isLoading: false, isError: false, refresh: vi.fn() },
    periods: { periods: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    setting: { value: undefined as string | undefined, isLoading: false, isError: false },
    charges: [] as unknown[],
};

vi.mock('@/lib/hooks', () => ({
    useBudgetCategories: () => state.budgets,
    useIncomeItems: () => state.income,
    useDashboard: () => state.dashboard,
    useSpendingCurrent: () => state.current,
    useSpendingPeriods: () => state.periods,
    useSetting: () => state.setting,
    useRecurringCharges: () => ({ charges: state.charges }),
    useSubscriptions: () => ({ subscriptions: [] }),
    SWR_KEYS: { spendingCurrent: 'current', spendingPeriods: 'periods', recurringCharges: 'recurring', dashboard: 'dashboard' },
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
    state.dashboard = { dashboard: undefined, assets: [], isLoading: false, isError: false, refresh: vi.fn() };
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
        ({ id, period_start: start, period_end: end, card_spent: card, other_spent: 0, recurring_charged: 0, updated_at: `${end}T10:00:00` });

    it('shows PageError when the spending fetch errors', () => {
        reset();
        state.current.isError = true;
        renderPage();
        expect(screen.getByRole('button', { name: /重試|重新|retry/i })).toBeInTheDocument();
    });

    it('prompts to record when the current period has no entry', () => {
        reset();
        state.current.current = { ...current, card_spent: 0, card_spent_source: 'manual', recurring_charged: 0, recurring_pending: 0, updated_at: null, entry: null };
        renderPage();
        expect(screen.getByRole('button', { name: '記錄本期支出' })).toBeInTheDocument();
    });

    it('lists closed periods with their savings rate, excluding the current one', () => {
        reset();
        state.budgets.categories = [{ id: 1, name: 'x', budget_amount: 30000, group_name: 'Living' }];
        state.income.incomeItems = [{ id: 1, name: '薪水', amount: 50000 }];
        const currentRow = row(3, '2026-12-11', '2027-01-10', 4000);
        state.current.current = { ...current, card_spent: 4000, card_spent_source: 'manual', recurring_charged: 0, recurring_pending: 0, updated_at: null, entry: currentRow };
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

describe('BudgetPage — 固定扣款 (docs/specs/recurring-charges.md)', () => {
    it('sets pending bills aside and lists charges with their installment status', () => {
        state.current.current = {
            period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 4000, card_spent_source: 'cards',
            recurring_charged: 599, recurring_pending: 1900, updated_at: null,
            entry: { id: 1, period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 4000, card_spent_source: 'cards', other_spent: 0, recurring_charged: 599, updated_at: '' },
        };
        state.budgets.categories = [{ id: 1, name: '吃飯', budget_amount: 20000, group_name: 'Living' }];
        state.charges = [{
            id: 1, name: '筆電分期', amount: 1900, day_of_month: 5, pay_from_asset_id: 99, subscription_id: null, active: true, note: null,
            installments_total: 12, first_charge_date: '2026-09-01', interval_months: 1, remaining_installments: 7, remaining_amount: 13300, created_at: '2026-01-01T00:00:00',
        }];
        renderPage();
        expect(screen.getByText(/固定扣款 \$599/)).toBeInTheDocument();
        expect(screen.getByText(/已預留待扣 \$1,900/)).toBeInTheDocument();
        expect(screen.getByText('筆電分期')).toBeInTheDocument();
        expect(screen.getByText(/剩 7 期 · 剩餘 \$13,300 · 2027\/08 繳完/)).toBeInTheDocument();
        state.charges = [];
    });
});

describe('BudgetPage — Revision 4: 固定扣款 are part of the budget', () => {
    it('adds recurring charges to the budget, shows the parts, and flags duplicates', () => {
        state.current.current = {
            period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 0, card_spent_source: 'cards',
            recurring_charged: 0, recurring_pending: 0, updated_at: null,
            entry: { id: 1, period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 0, card_spent_source: 'cards', other_spent: 0, recurring_charged: 0, updated_at: '' },
        };
        state.budgets.categories = [
            { id: 1, name: '吃飯', budget_amount: 5000, group_name: 'Living' },
            { id: 2, name: '網路費', budget_amount: 400, group_name: 'Fixed' },
        ];
        const bill = (id: number, name: string, amount: number, interval_months = 1) => ({
            id, name, amount, day_of_month: 5, pay_from_asset_id: null, subscription_id: null, active: true, note: null,
            installments_total: null, first_charge_date: interval_months > 1 ? '2027-03-01' : null, interval_months,
            remaining_installments: null, remaining_amount: null, created_at: '2026-01-01T00:00:00',
        });
        state.charges = [bill(1, '電信費', 588), bill(2, '網路費', 1200, 3)];
        renderPage();
        expect(screen.getByText(/總預算 = 類別 \$5,400 \+ 固定扣款 \$988/)).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent('可能重複：網路費');
        expect(screen.getAllByText('$6,388').length).toBeGreaterThan(0);   // 支出預算 and 總預算 include 988
        state.charges = [];
    });
});
