import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const settings = vi.hoisted(() => ({ values: {} as Record<string, string> }));
vi.mock('swr', () => ({ mutate: vi.fn() }));
const api = vi.hoisted(() => ({
    updateSetting: vi.fn(),
    updateSpendingCurrent: vi.fn(),
    updateSpendingPeriod: vi.fn(),
    deleteSpendingPeriod: vi.fn(),
    createTransaction: vi.fn(),
    fetchIntegrations: vi.fn().mockResolvedValue([]),
    createConnection: vi.fn(),
    deleteConnection: vi.fn(),
    syncProvider: vi.fn(),
}));
vi.mock('@/lib/api', () => api);
vi.mock('@/lib/hooks', () => ({
    useSetting: (key: string) => ({ value: settings.values[key], isError: false, refresh: vi.fn() }),
    useSpendingCurrent: () => ({ current: undefined }),
    useDashboard: () => ({ assets: [] }),
    useCategoryVisibility: () => ({ visibility: {}, toggle: vi.fn() }),
    useIntegrations: () => ({ connections: [], isLoading: false, isError: false, refresh: vi.fn() }),
    SWR_KEYS: { dashboard: 'dashboard', integrations: 'integrations', spendingCurrent: 'current', spendingPeriods: 'periods' },
}));

import { PrivacyProvider } from '@/components/PrivacyProvider';
import { BudgetSettings } from './BudgetSettings';
import { AssetSettings } from './AssetSettings';

beforeEach(() => {
    api.updateSetting.mockClear();
    settings.values = { budget_start_day: '11', emergency_fund_target_months: '6', price_update_interval_minutes: '60', card_tracking_since: '' };
});

describe('BudgetSettings (docs/specs/navigation.md)', () => {
    it('shows and saves the period start day', () => {
        render(<PrivacyProvider><BudgetSettings /></PrivacyProvider>);
        const input = screen.getByLabelText('每月結算日');
        expect(input).toHaveValue(11);
        fireEvent.change(input, { target: { value: '25' } });
        expect(api.updateSetting).toHaveBeenCalledWith('budget_start_day', '25');
    });

    it('saves the emergency-fund months', () => {
        render(<PrivacyProvider><BudgetSettings /></PrivacyProvider>);
        fireEvent.change(screen.getByLabelText('緊急預備金目標'), { target: { value: '3' } });
        expect(api.updateSetting).toHaveBeenCalledWith('emergency_fund_target_months', '3');
    });
});

describe('BudgetSettings — card tracking (docs/specs/monthly-review.md Revision 2)', () => {
    it('turning it on stamps today and opens the card update sheet', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2027, 0, 2, 12));
        render(<PrivacyProvider><BudgetSettings /></PrivacyProvider>);
        const toggle = screen.getByRole('switch', { name: '以信用卡欠款計算本期支出' });
        expect(toggle).toHaveAttribute('aria-checked', 'false');
        fireEvent.click(toggle);
        await screen.findAllByText('更新本期支出');
        expect(api.updateSetting).toHaveBeenCalledWith('card_tracking_since', '2027-01-02');
        vi.useRealTimers();
    });

    it('turning it off clears the setting', async () => {
        settings.values.card_tracking_since = '2027-01-02';
        render(<PrivacyProvider><BudgetSettings /></PrivacyProvider>);
        expect(screen.getByText(/自 2027-01-02 起/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('switch', { name: '以信用卡欠款計算本期支出' }));
        await vi.waitFor(() => expect(api.updateSetting).toHaveBeenCalledWith('card_tracking_since', ''));
    });
});

describe('AssetSettings (docs/specs/navigation.md)', () => {
    it('opens the integration dialog', () => {
        render(<AssetSettings />);
        fireEvent.click(screen.getByText('串接整合'));
        expect(screen.getAllByText('串接整合').length).toBeGreaterThan(1);
    });

    it('holds the price refresh interval and category visibility', () => {
        render(<AssetSettings />);
        expect(screen.getByLabelText('價格更新頻率')).toBeInTheDocument();
        expect(screen.getByText('顯示的資產類別')).toBeInTheDocument();
    });
});
