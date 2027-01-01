import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';
import type { Asset } from '@/lib/types';
import { AssetAllocationWidget } from './AssetAllocationWidget';

const asset = (id: number, category: string, value: number, sub_category = 'Cash') =>
    ({ id, name: `a${id}`, category, sub_category, current_price: 1, value_twd: value,
        transactions: [{ id, asset_id: id, amount: value, buy_price: 1, date: '' }] }) as unknown as Asset;

describe('AssetAllocationWidget (navigation.md Revision 2)', () => {
    it('shows each category share beside the donut, leaves out liabilities, and jumps to a category', () => {
        const onSelect = vi.fn();
        render(<PrivacyProvider><AssetAllocationWidget onSelectCategory={onSelect}
            assets={[asset(1, 'Stock', 7500), asset(2, 'Fluid', 2500), asset(3, 'Liabilities', 9000)]} /></PrivacyProvider>);
        expect(screen.getByRole('button', { name: /股票.*75%/ })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /25%/ })).toBeInTheDocument();
        expect(screen.queryByText(/負債/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /股票/ }));
        expect(onSelect).toHaveBeenCalledWith('Stock');
    });
});
