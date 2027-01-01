import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const api = vi.hoisted(() => ({
    updateSetting: vi.fn(),
    fetchIntegrations: vi.fn().mockResolvedValue([]),
    createConnection: vi.fn(),
    deleteConnection: vi.fn(),
    syncProvider: vi.fn(),
}));
vi.mock('@/lib/api', () => api);
vi.mock('@/lib/hooks', () => ({
    useSetting: (key: string) => ({ value: { budget_start_day: '11', emergency_fund_target_months: '6', price_update_interval_minutes: '60' }[key], isError: false, refresh: vi.fn() }),
    useCategoryVisibility: () => ({ visibility: {}, toggle: vi.fn() }),
    useIntegrations: () => ({ connections: [], isLoading: false, isError: false, refresh: vi.fn() }),
    SWR_KEYS: { dashboard: 'dashboard', integrations: 'integrations' },
}));

import { BudgetSettings } from './BudgetSettings';
import { AssetSettings } from './AssetSettings';

beforeEach(() => api.updateSetting.mockClear());

describe('BudgetSettings (docs/specs/navigation.md)', () => {
    it('shows and saves the period start day', () => {
        render(<BudgetSettings />);
        const input = screen.getByLabelText('每月結算日');
        expect(input).toHaveValue(11);
        fireEvent.change(input, { target: { value: '25' } });
        expect(api.updateSetting).toHaveBeenCalledWith('budget_start_day', '25');
    });

    it('saves the emergency-fund months', () => {
        render(<BudgetSettings />);
        fireEvent.change(screen.getByLabelText('緊急預備金目標'), { target: { value: '3' } });
        expect(api.updateSetting).toHaveBeenCalledWith('emergency_fund_target_months', '3');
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
