import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';
import type { Asset, MarketIndex } from '@/lib/types';
import { TopPerformersWidget } from './TopPerformersWidget';

let indices: MarketIndex[] = [];
vi.mock('@/lib/hooks', () => ({ useMarketIndices: () => indices }));

function asset(id: number, name: string, pl: number, today?: [number, number]): Asset {
    return {
        id, name, category: 'Stock', unrealized_pl: pl, roi: pl / 10, include_in_net_worth: true,
        ...(today ? { current_price: today[0], previous_close: today[1], value_twd: today[0] * 10 } : {}),
    } as Asset;
}

const renderWidget = (assets: Asset[]) => render(<PrivacyProvider><TopPerformersWidget assets={assets} /></PrivacyProvider>);

describe('TopPerformersWidget', () => {
    beforeEach(() => { indices = []; });

    it('keeps gainers out of the 虧損 tab and losers out of the 獲利 tab (累計)', () => {
        renderWidget([asset(1, 'Up', 100), asset(2, 'Down', -50)]);
        fireEvent.click(screen.getByText('累計'));
        expect(screen.getByText('Up')).toBeInTheDocument();
        expect(screen.queryByText('Down')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('虧損'));
        expect(screen.getByText('Down')).toBeInTheDocument();
        expect(screen.queryByText('Up')).not.toBeInTheDocument();
    });

    it('今日 ranks by the move since the previous close (home-glance.md R2)', () => {
        // Big all-time winner that fell today; small one that rose today.
        renderWidget([asset(1, 'Old winner', 9999, [90, 100]), asset(2, 'Today up', 1, [105, 100])]);
        expect(screen.getByText('Today up')).toBeInTheDocument();
        expect(screen.queryByText('Old winner')).not.toBeInTheDocument();
        expect(screen.getByText('+5.00%')).toBeInTheDocument();
    });

    it('shows the 大盤 row only when there are indices (R3)', () => {
        const { unmount } = renderWidget([]);
        expect(screen.queryByLabelText('大盤')).not.toBeInTheDocument();
        unmount();
        indices = [{ symbol: '^TWII', label: '台股', price: 1, change_pct: 0.8 }, { symbol: 'BTC', label: '比特幣', price: 1, change_pct: -2.1 }];
        renderWidget([]);
        expect(screen.getByLabelText('大盤')).toHaveTextContent('台股 +0.8%比特幣 -2.1%');
    });
});
