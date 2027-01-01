import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@/lib/hooks', () => ({
    SWR_KEYS: { goals: 'goals', forecast: 'forecast', dashboard: 'dashboard' },
    useDashboard: () => ({ assets: [{ id: 5, name: '旅遊基金', category: 'Fluid' }] }),
}));

vi.mock('@/lib/api', () => ({
    createGoal: vi.fn(),
    updateGoal: vi.fn(),
    deleteGoal: vi.fn(),
}));

import { GoalDialog } from './GoalDialog';

describe('GoalDialog — savings plans only (goals.md Revision 1)', () => {
    it('has no goal-type picker', () => {
        render(<GoalDialog isOpen onClose={() => {}} initialGoal={null} />);
        expect(screen.queryByLabelText('目標類型')).toBeNull();
        expect(screen.getByLabelText('存在哪個帳戶')).toBeInTheDocument();
    });
});

describe('GoalDialog — target_amount must be positive (docs/specs/goals.md Decision 5)', () => {
    it('disables submit when the target amount field is empty', () => {
        render(<GoalDialog isOpen onClose={() => {}} initialGoal={null} />);
        expect(screen.getByRole('button', { name: '新增' })).toBeDisabled();
    });

    it('disables submit when the target amount is 0', () => {
        render(<GoalDialog isOpen onClose={() => {}} initialGoal={null} />);
        const input = screen.getByPlaceholderText('例如：40,000');
        fireEvent.change(input, { target: { value: '0' } });
        expect(screen.getByRole('button', { name: '新增' })).toBeDisabled();
    });

    it('enables submit once a positive target amount is entered', () => {
        render(<GoalDialog isOpen onClose={() => {}} initialGoal={null} />);
        const input = screen.getByPlaceholderText('例如：40,000');
        fireEvent.change(input, { target: { value: '1000000' } });
        expect(screen.getByRole('button', { name: '新增' })).not.toBeDisabled();
    });
});
