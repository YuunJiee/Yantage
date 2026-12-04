import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';
import type { Asset } from '@/lib/types';
import { TopPerformersWidget } from './TopPerformersWidget';

function asset(id: number, name: string, pl: number): Asset {
    return { id, name, category: 'Stock', unrealized_pl: pl, roi: pl / 10 } as Asset;
}

describe('TopPerformersWidget', () => {
    it('keeps gainers out of the 虧損 tab and losers out of the 獲利 tab', () => {
        render(
            <PrivacyProvider>
                <TopPerformersWidget assets={[asset(1, 'Up', 100), asset(2, 'Down', -50)]} />
            </PrivacyProvider>
        );
        expect(screen.getByText('Up')).toBeInTheDocument();
        expect(screen.queryByText('Down')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('虧損'));
        expect(screen.getByText('Down')).toBeInTheDocument();
        expect(screen.queryByText('Up')).not.toBeInTheDocument();
    });
});
