import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';
import type { Asset } from '@/lib/types';

vi.mock('./AssetActionDialog', () => ({
    AssetActionDialog: ({ asset }: { asset: Asset }) => <div>dialog:{asset.name}</div>,
}));

import { AssetAccordion } from './AssetAccordion';

const assets = [
    { id: 1, name: '台新帳戶', category: 'Fluid', current_price: 1, value_twd: 1000 },
] as Asset[];

function renderAccordion(onActionClick?: () => void) {
    return render(
        <PrivacyProvider>
            <AssetAccordion category="Fluid" title="流動資金" totalAmount={1000} assets={assets}
                onActionClick={onActionClick} actionIcon={<svg />} />
        </PrivacyProvider>
    );
}

beforeEach(() => localStorage.clear());

describe('AssetAccordion keyboard semantics', () => {
    it('category header is a button that reports and toggles its expanded state', () => {
        renderAccordion();
        const header = screen.getByRole('button', { name: /流動資金/ });
        expect(header).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(header);
        expect(header).toHaveAttribute('aria-expanded', 'false');
    });

    it('asset row is a button that opens the asset', () => {
        renderAccordion();
        fireEvent.click(screen.getByRole('button', { name: /台新帳戶/ }));
        expect(screen.getByText('dialog:台新帳戶')).toBeInTheDocument();
    });

    it('header action is its own named button and does not toggle the section', () => {
        const onAction = vi.fn();
        renderAccordion(onAction);
        fireEvent.click(screen.getByRole('button', { name: '管理加密貨幣連接' }));
        expect(onAction).toHaveBeenCalledOnce();
        expect(screen.getByRole('button', { name: /流動資金/ })).toHaveAttribute('aria-expanded', 'true');
    });
});
