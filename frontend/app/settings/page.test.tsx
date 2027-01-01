import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/lib/api', () => ({
    fetchDashboardData: vi.fn(),
    apiFetch: vi.fn(),
    API_URL: 'http://localhost:8000/api',
}));

import SettingsPage from './page';

describe('SettingsPage — global settings only (docs/specs/navigation.md)', () => {
    it('keeps data management', () => {
        render(<SettingsPage />);
        expect(screen.getByText('匯出資產')).toBeInTheDocument();
        expect(screen.getByText('系統重置')).toBeInTheDocument();
    });

    it('no longer holds page links or page-specific settings', () => {
        render(<SettingsPage />);
        for (const moved of ['預算規劃', '歷史紀錄', '分帳訂閱', '串接整合', '價格更新頻率', '每月結算日', '緊急預備金目標', '資產顯示設定']) {
            expect(screen.queryByText(moved)).not.toBeInTheDocument();
        }
    });
});
