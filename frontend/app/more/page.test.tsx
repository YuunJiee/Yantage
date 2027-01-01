import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const settings: Record<string, string | undefined> = { budget_start_day: '20', card_tracking_since: '', emergency_fund_target_months: '6' };
vi.mock('@/lib/hooks', () => ({
    useSetting: (key: string) => ({ value: settings[key] }),
    useIntegrations: () => ({ connections: [{ id: 1 }, { id: 2 }] }),
}));
vi.mock('@/components/settings/BudgetSettings', () => ({ BudgetSettings: () => <div>budget settings body</div> }));
vi.mock('@/components/settings/AssetSettings', () => ({ AssetSettings: () => <div>asset settings body</div> }));
vi.mock('@/components/settings/NotificationSettings', () => ({ NotificationSettings: () => <div>push body</div> }));

import MorePage from './page';

describe('更多 (docs/specs/navigation.md Revision 1)', () => {
    it('links every page and shows each setting with its current state', async () => {
        render(<MorePage />);
        expect(screen.getByRole('link', { name: /歷史紀錄/ })).toHaveAttribute('href', '/history');
        expect(screen.getByRole('link', { name: /分帳訂閱/ })).toHaveAttribute('href', '/subscriptions');
        expect(screen.getByRole('link', { name: /資料/ })).toHaveAttribute('href', '/settings');
        expect(screen.getByText('每月 20 號結算 · 信用卡追蹤關 · 緊急預備金 6 個月')).toBeInTheDocument();
        expect(screen.getByText(/2 個串接 · 價格每 60 分鐘更新/)).toBeInTheDocument();
        expect(await screen.findByText('要用 https 網址在 Chrome 開啟')).toBeInTheDocument();   // jsdom: no push
    });

    it('opens a setting in place', () => {
        render(<MorePage />);
        fireEvent.click(screen.getByRole('button', { name: /預算/ }));
        expect(screen.getByText('budget settings body')).toBeInTheDocument();
    });
});
