import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';
import type { PeriodReview } from '@/lib/types';

const state = vi.hoisted(() => ({ review: undefined as unknown }));
const api = vi.hoisted(() => ({ reviewLastEndedPeriod: vi.fn(), updateSpendingPeriod: vi.fn(), updateSpendingCurrent: vi.fn(), deleteSpendingPeriod: vi.fn(), createTransaction: vi.fn() }));
vi.mock('@/lib/api', () => api);
vi.mock('swr', () => ({ mutate: vi.fn() }));
vi.mock('@/lib/hooks', () => ({
    SWR_KEYS: { lastEndedPeriod: 'last', spendingPeriods: 'periods', spendingCurrent: 'current', dashboard: 'dashboard' },
    useLastEndedPeriod: () => ({ review: state.review }),
    useBudgetCategories: () => ({ categories: [{ id: 1, name: '吃飯', budget_amount: 20000, group_name: 'Living' }] }),
    useRecurringCharges: () => ({ charges: [] }),
    useIncomeItems: () => ({ incomeItems: [{ id: 1, name: '薪水', amount: 40000 }] }),
    useDashboard: () => ({ assets: [] }),
}));

import { PeriodReviewCard } from './PeriodReviewCard';

const review: PeriodReview = {
    id: 3, period_start: '2026-12-20', period_end: '2027-01-19', card_spent: 18000, card_spent_source: 'manual',
    other_spent: 2000, recurring_charged: 1000, plan_funded: 3000, reviewed_at: null,
    net_worth_start: 500000, net_worth_end: 512000,
    plan_contributions: [{ goal_id: 1, name: '日本畢旅', amount: 6700 }],
};

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-21T10:00:00'));
    api.reviewLastEndedPeriod.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

const renderCard = () => render(<PrivacyProvider><PeriodReviewCard /></PrivacyProvider>);

describe('PeriodReviewCard (docs/specs/period-review.md)', () => {
    it('judges the budget net of plan-funded spending and shows savings, net worth and plans', () => {
        state.review = review;
        renderCard();
        expect(screen.getByText('$21,000')).toBeInTheDocument();           // 已花 includes everything
        expect(screen.getByText('省下 $2,000')).toBeInTheDocument();         // 20000 − (21000 − 3000)
        expect(screen.getByText(/\$22,000 · 55%/)).toBeInTheDocument();     // 存下 40000 − 18000
        expect(screen.getByText('+$12,000')).toBeInTheDocument();
        expect(screen.getByText('存入 日本畢旅')).toBeInTheDocument();
    });

    it('confirming marks the period reviewed', async () => {
        state.review = review;
        renderCard();
        fireEvent.click(screen.getByRole('button', { name: /確認/ }));
        await waitFor(() => expect(api.reviewLastEndedPeriod).toHaveBeenCalled());
    });

    it('is hidden once reviewed or after 7 days', () => {
        state.review = { ...review, reviewed_at: '2027-01-20T09:00:00' };
        const { container, unmount } = renderCard();
        expect(container).toBeEmptyDOMElement();
        unmount();
        vi.setSystemTime(new Date('2027-01-27T10:00:00'));
        state.review = review;
        expect(renderCard().container).toBeEmptyDOMElement();
    });
});
