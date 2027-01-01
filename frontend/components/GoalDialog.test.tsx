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
        fireEvent.change(screen.getByLabelText('名稱'), { target: { value: '牙套' } });
        const input = screen.getByPlaceholderText('例如：40,000');
        fireEvent.change(input, { target: { value: '1000000' } });
        expect(screen.getByRole('button', { name: '新增' })).not.toBeDisabled();
    });
});

describe('GoalDialog — start date (savings-plans.md Revision 2)', () => {
    it('asks for a start only once there is a target date, and refuses one after it', () => {
        render(<GoalDialog isOpen onClose={() => {}} initialGoal={null} />);
        expect(screen.queryByLabelText('從什麼時候開始存（選填）')).toBeNull();
        fireEvent.change(screen.getByPlaceholderText('例如：40,000'), { target: { value: '80000' } });
        fireEvent.change(screen.getByLabelText('想在什麼時候做到（選填）'), { target: { value: '2027-06-30' } });
        fireEvent.change(screen.getByLabelText('從什麼時候開始存（選填）'), { target: { value: '2027-08-01' } });
        expect(screen.getByText('要在目標日期之前')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '新增' })).toBeDisabled();
    });
});

describe('GoalDialog — save a fixed amount per month (savings-plans.md Revision 3)', () => {
    it('previews how long it takes and requires the monthly amount', () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2027-01-10T10:00:00'));
        render(<GoalDialog isOpen onClose={() => {}} initialGoal={null} />);
        fireEvent.change(screen.getByLabelText('名稱'), { target: { value: '牙套' } });
        fireEvent.change(screen.getByPlaceholderText('例如：40,000'), { target: { value: '80000' } });
        fireEvent.click(screen.getByRole('radio', { name: '每月存固定金額' }));
        expect(screen.getByRole('button', { name: '新增' })).toBeDisabled();
        fireEvent.change(screen.getByLabelText('每月存多少'), { target: { value: '10000' } });
        expect(screen.getByText('約 8 個月，預計 2027/8 存到')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '新增' })).not.toBeDisabled();
        vi.useRealTimers();
    });
});
