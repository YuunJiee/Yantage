import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrivacyProvider } from '@/components/PrivacyProvider';
import { IncomeSplitBar } from './IncomeSplitBar';

const r = (income: number, values: number[]) => render(<PrivacyProvider><IncomeSplitBar income={income} segments={[
    { key: 'Fixed', label: '固定生存', value: values[0] },
    { key: 'Living', label: '生活支出', value: values[1] },
    { key: 'Plans', label: '存錢計畫', value: values[2] },
]} /></PrivacyProvider>);

describe('IncomeSplitBar (budgets-income.md Revision 1)', () => {
    it('names every segment with its share of income, and the rest as 自由結餘', () => {
        r(20000, [10000, 5000, 0]);
        expect(screen.getByText('固定生存').nextSibling).toHaveTextContent('50%');
        expect(screen.getByText('自由結餘').nextSibling).toHaveTextContent('25%');
        expect(screen.queryByText('存錢計畫')).toBeNull();
    });

    it('says by how much the plan exceeds income', () => {
        r(20000, [15000, 5000, 3000]);
        expect(screen.getByText(/超出收入 \$3,000/)).toBeInTheDocument();
        expect(screen.queryByText('自由結餘')).toBeNull();
    });
});
