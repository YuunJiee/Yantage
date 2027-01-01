import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';

const nav = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }));
vi.mock('@/lib/api', () => ({ refreshPrices: vi.fn(), fetchSetting: vi.fn() }));
vi.mock('@/lib/hooks', () => ({ SWR_KEYS: { dashboard: 'dashboard', setting: (k: string) => k } }));
vi.mock('./pageSettings', () => ({
    PAGE_SETTINGS: { '/budget': { title: '預算設定', Component: () => null, keys: [] } },
}));

import { AppHeader } from './AppHeader';

const renderHeader = () => render(<PrivacyProvider><AppHeader /></PrivacyProvider>);

beforeEach(() => { nav.pathname = '/'; });

describe('AppHeader (docs/specs/navigation.md)', () => {
    it('shows refresh only on 總覽', () => {
        renderHeader();
        expect(screen.getByRole('button', { name: '重整報價' })).toBeInTheDocument();
        nav.pathname = '/budget';
        renderHeader();
        expect(screen.getAllByRole('button', { name: '重整報價' })).toHaveLength(1);
    });

    it('shows the page gear only on pages that own settings', () => {
        nav.pathname = '/budget';
        renderHeader();
        expect(screen.getByRole('button', { name: '預算設定' })).toBeInTheDocument();
        nav.pathname = '/more';
        const { container } = renderHeader();
        expect(container.querySelector('[aria-label$="設定"]')).toBeNull();
    });

    it.each([
        ['/history', '/assets', '資產'],
        ['/subscriptions', '/more', '更多'],
        ['/settings', '/more', '更多'],
    ])('sub-page %s links back to its tab', (path, href, label) => {
        nav.pathname = path;
        renderHeader();
        expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', href);
    });

    it('names the tab on tab pages', () => {
        nav.pathname = '/budget';
        renderHeader();
        expect(screen.getByText('預算')).toBeInTheDocument();
    });
});
