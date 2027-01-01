import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';

const state = {
    budgets: { categories: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    income: { incomeItems: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    dashboard: { dashboard: undefined as unknown, assets: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    current: { current: undefined as unknown, isLoading: false, isError: false, refresh: vi.fn() },
    periods: { periods: [] as unknown[], isLoading: false, isError: false, refresh: vi.fn() },
    setting: { value: undefined as string | undefined, isLoading: false, isError: false },
    charges: [] as unknown[],
    goals: [] as unknown[],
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
    useGoals: () => ({ goals: state.goals }),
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
    state.charges = [];
    state.goals = [];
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
        ({ id, period_start: start, period_end: end, card_spent: card, other_spent: 0, recurring_charged: 0, plan_funded: 0, reviewed_at: null, updated_at: `${end}T10:00:00` });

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
        state.budgets.categories = [{ id: 1, name: '吃飯', budget_amount: 5000, group_name: 'Living' }];
        renderPage();
        expect(screen.getByText('緊急預備金（6 個月生活費）')).toBeInTheDocument();
        reset();
        state.budgets.categories = [{ id: 1, name: '吃飯', budget_amount: 5000, group_name: 'Living' }];
        state.setting.value = '4';
        renderPage();
        expect(screen.getByText('緊急預備金（4 個月生活費）')).toBeInTheDocument();
    });
});

describe('BudgetPage — 固定扣款 (docs/specs/recurring-charges.md)', () => {
    it('sets pending bills aside and lists charges with their installment status', () => {
        state.current.current = {
            period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 4000, card_spent_source: 'cards',
            recurring_charged: 599, recurring_pending: 1900, updated_at: null,
            entry: { id: 1, period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 4000, card_spent_source: 'cards', other_spent: 0, recurring_charged: 599, plan_funded: 0, reviewed_at: null, updated_at: '' },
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
        expect(screen.getByText('分期·剩 7 期')).toBeInTheDocument();
        expect(screen.getByText(/剩餘 \$13,300 · 2027\/08 繳完/)).toBeInTheDocument();
        state.charges = [];
    });
});

describe('BudgetPage — Revision 4: 固定扣款 are part of the budget', () => {
    it('adds recurring charges to the budget, shows the parts, and flags duplicates', () => {
        state.current.current = {
            period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 0, card_spent_source: 'cards',
            recurring_charged: 0, recurring_pending: 0, updated_at: null,
            entry: { id: 1, period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 0, card_spent_source: 'cards', other_spent: 0, recurring_charged: 0, plan_funded: 0, reviewed_at: null, updated_at: '' },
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
        expect(screen.getByText(/類別 \$5,400 \+ 固定扣款 \$988/)).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent('可能重複：網路費');
        expect(screen.getAllByText('$6,388').length).toBeGreaterThan(0);   // 支出預算 and 總預算 include 988
        state.charges = [];
    });
});

describe('BudgetPage — Revision 6: charges sit in their budget group; 本月計畫 is a flow', () => {
    const entry = { id: 1, period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 0, card_spent_source: 'cards', other_spent: 0, recurring_charged: 0, plan_funded: 0, reviewed_at: null, updated_at: '' };
    const charge = (id: number, name: string, over: object = {}) => ({
        id, name, amount: 500, day_of_month: 5, pay_from_asset_id: null, subscription_id: null, active: true, note: null,
        installments_total: null, first_charge_date: null, interval_months: 1, kind: 'bill',
        remaining_installments: null, remaining_amount: null, created_at: '2026-01-01T00:00:00', ...over,
    });

    it('puts each charge in its budget group, tagged with its kind, and counts it in the group total', () => {
        reset();
        state.current.current = { period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 0, card_spent_source: 'cards', recurring_charged: 0, recurring_pending: 0, updated_at: null, entry };
        state.charges = [
            charge(1, '電信費'),
            charge(2, 'Netflix', { kind: 'subscription' }),
            charge(3, '筆電', { installments_total: 30, first_charge_date: '2026-12-01', remaining_installments: 29, remaining_amount: 14500, group_name: 'Growth' }),
        ];
        state.budgets.categories = [{ id: 1, name: '吃飯', budget_amount: 5000, group_name: 'Living' }];
        renderPage();
        const group = (name: string) => screen.getByRole('heading', { name }).parentElement!.parentElement!;
        expect(within(group('固定生存')).getByText('電信費')).toBeInTheDocument();
        expect(within(group('生活支出')).getByText('Netflix')).toBeInTheDocument();
        expect(within(group('生活支出')).getByText('訂閱')).toBeInTheDocument();
        expect(within(group('生活支出')).getByText('$5,500')).toBeInTheDocument();       // 吃飯 5,000 + Netflix 500
        expect(within(group('成長')).getByText('分期·剩 29 期')).toBeInTheDocument();
        expect(screen.getByText('週期性支出 $500 · 訂閱 $500 · 分期 $500')).toBeInTheDocument();
    });

    it('compares what dated savings plans need with the planned surplus', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2027-01-22T10:00:00'));
        reset();
        state.current.current = { period_start: '2027-01-20', period_end: '2027-02-19', card_spent: 0, card_spent_source: 'cards', recurring_charged: 0, recurring_pending: 0, updated_at: null, entry };
        state.setting.value = '20';
        state.income.incomeItems = [{ id: 1, name: '薪水', amount: 30000 }];
        state.budgets.categories = [{ id: 1, name: '吃飯', budget_amount: 27000, group_name: 'Living' }];
        state.goals = [{ id: 1, name: '日本畢旅', goal_type: 'SAVINGS', target_amount: 40000, target_date: '2027-06-30', asset_id: null }];
        renderPage();
        // 6 periods (Jan–Jun 20th starts) → 40000 / 6 ≈ 6,667; 30,000 − 27,000 − 6,667 = −3,667
        expect(screen.getByText('− 存錢計畫每期').nextSibling).toHaveTextContent('$6,667');
        expect(screen.getByText('−$3,667')).toBeInTheDocument();
        expect(screen.getByText(/是存錢計畫讓結餘不夠/)).toBeInTheDocument();
        vi.useRealTimers();
    });
});
