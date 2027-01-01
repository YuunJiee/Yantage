import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';
import type { Asset, DashboardData, Goal } from '@/lib/types';

const goals: Goal[] = [];

vi.mock('@/lib/hooks', () => ({
    useGoals: () => ({ goals, isError: false, isLoading: false, refresh: vi.fn() }),
    useSpendingCurrent: () => ({ current: { period_start: '2027-01-20' } }),
    useSetting: () => ({ value: '20' }),
}));

import { GoalWidget } from './GoalWidget';

function asset(overrides: Partial<Asset>): Asset {
    return { id: 1, name: 'A', category: 'Fluid', current_price: 0, value_twd: 0, ...overrides } as Asset;
}

function renderWidget(data: DashboardData | null) {
    return render(
        <PrivacyProvider>
            <GoalWidget dashboardData={data} onEditGoal={() => {}} onAddGoal={() => {}} />
        </PrivacyProvider>
    );
}

beforeEach(() => {
    goals.length = 0;
    localStorage.clear();
});

describe('GoalWidget — savings plans only (goals.md Revision 1)', () => {
    it('ignores old goal types still stored in the database', () => {
        goals.push({ id: 1, name: 'Retire', goal_type: 'NET_WORTH', target_amount: 1_000_000 });
        renderWidget({ net_worth: 0, assets: [] } as unknown as DashboardData);
        expect(screen.queryByText('Retire')).toBeNull();
        expect(screen.getByText('新增存錢計畫')).toBeInTheDocument();
    });
});

describe('GoalWidget — SAVINGS (docs/specs/savings-plans.md)', () => {
    it('shows saved vs target from the linked account and what each period still needs', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2027-01-22T10:00:00'));
        goals.push({ id: 3, name: '日本畢旅', goal_type: 'SAVINGS', target_amount: 40000, target_date: '2027-06-30', asset_id: 7 });
        goals.push({ id: 4, name: '牙套', goal_type: 'SAVINGS', target_amount: 80000, target_date: null, asset_id: null });
        goals.push({ id: 5, name: '舊計畫', goal_type: 'SAVINGS', target_amount: 100, target_date: null, asset_id: null, completed_at: '2026-12-01T00:00:00' });
        const assets = [asset({ id: 7, category: 'Fluid', current_price: 1, value_twd: 10000, transactions: [{ id: 1, asset_id: 7, amount: 10000, buy_price: 1, date: '' }] as Asset['transactions'] })];
        renderWidget({ net_worth: 0, assets } as unknown as DashboardData);
        expect(screen.getByText('日本畢旅')).toBeInTheDocument();
        expect(screen.getByText(/每期還要存 \$5,000/)).toBeInTheDocument();
        expect(screen.getByText('想做的事（1）')).toBeInTheDocument();
        expect(screen.queryByText('舊計畫')).toBeNull();
        vi.useRealTimers();
    });

    it('a plan saved by a monthly amount shows its pace and finish (Revision 3)', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2027-01-22T10:00:00'));
        goals.push({ id: 6, name: '牙套', goal_type: 'SAVINGS', target_amount: 30000, target_date: null, monthly_amount: 10000, asset_id: 7 });
        const assets = [asset({ id: 7, category: 'Fluid', current_price: 1, value_twd: 0, transactions: [] })];
        renderWidget({ net_worth: 0, assets } as unknown as DashboardData);
        expect(screen.getByText('每期存 $10,000 · 預計 2027/3 存到')).toBeInTheDocument();
        expect(screen.queryByText(/想做的事/)).toBeNull();
        vi.useRealTimers();
    });
});
