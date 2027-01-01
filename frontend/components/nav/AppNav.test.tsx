import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

const nav = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/lib/hooks', () => ({
    useSpendingCurrent: () => ({ current: { period_start: '2027-01-01', period_end: '2027-01-31', entry: null } }),
    SWR_KEYS: { spendingCurrent: 'current', spendingPeriods: 'periods' },
}));
vi.mock('@/lib/api', () => ({ updateSpendingCurrent: vi.fn(), updateSpendingPeriod: vi.fn(), deleteSpendingPeriod: vi.fn() }));
vi.mock('@/components/AddAssetDialog', () => ({ AddAssetDialog: ({ isOpen }: { isOpen: boolean }) => isOpen ? <div>add-asset-dialog</div> : null }));
vi.mock('@/components/GoalDialog', () => ({ GoalDialog: ({ isOpen }: { isOpen: boolean }) => isOpen ? <div>goal-dialog</div> : null }));

import { AppNav } from './AppNav';

const bottomBar = () => screen.getAllByRole('navigation', { name: '主要導覽' })[1];

beforeEach(() => { nav.pathname = '/'; });

describe('AppNav (docs/specs/navigation.md)', () => {
    it('links the four tabs to their routes, in bar order with ＋ in the middle', () => {
        render(<AppNav />);
        const bar = bottomBar();
        expect(within(bar).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['總覽', '/'], ['資產', '/assets'], ['預算', '/budget'], ['更多', '/more'],
        ]);
        expect(within(bar).getByRole('button', { name: '記一筆' })).toBeInTheDocument();
    });

    it.each([
        ['/', '總覽'], ['/history', '資產'], ['/budget', '預算'], ['/subscriptions', '更多'], ['/settings', '更多'],
    ])('marks the tab for %s as current', (path, label) => {
        nav.pathname = path;
        render(<AppNav />);
        expect(within(bottomBar()).getByRole('link', { current: 'page' })).toHaveTextContent(label);
    });

    it('opens the 記一筆 sheet and each action opens its dialog', () => {
        render(<AppNav />);
        fireEvent.click(within(bottomBar()).getByRole('button', { name: '記一筆' }));
        fireEvent.click(screen.getByRole('button', { name: /更新本期支出/ }));
        expect(screen.getByLabelText('信用卡本期已刷')).toBeInTheDocument();
    });

    it.each([
        ['新增帳戶', 'add-asset-dialog'],
        ['新增目標', 'goal-dialog'],
    ])('%s opens its dialog', (label, marker) => {
        render(<AppNav />);
        fireEvent.click(within(bottomBar()).getByRole('button', { name: '記一筆' }));
        fireEvent.click(screen.getByRole('button', { name: label }));
        expect(screen.getByText(marker)).toBeInTheDocument();
    });
});
