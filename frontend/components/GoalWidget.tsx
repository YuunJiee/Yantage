'use client';

import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { useGoals, useSetting, useSpendingCurrent } from '@/lib/hooks';
import { savingsPlanStatus, isSavingsPlan, type SavingsPlanStatus } from '@/components/budget/savingsMetrics';
import { localToday } from '@/components/budget/spendingMetrics';
import type { Goal, DashboardData, Asset } from '@/lib/types';
import { Target, AlertTriangle } from 'lucide-react';

// Savings plans only (goals.md Revision 1): 淨值目標 sits on the hero, 目標配置 on the 資產 allocation card.
export function GoalWidget({ dashboardData, onEditGoal, onAddGoal }: {
    dashboardData: DashboardData | null | undefined;
    onEditGoal: (goal: Goal) => void;
    onAddGoal: () => void;
}) {
    const privateMoney = usePrivateMoney();
    const { goals, isError: goalsError, refresh: refreshGoals } = useGoals();
    const { current } = useSpendingCurrent();
    const { value: startDayRaw } = useSetting('budget_start_day');

    const assets: Asset[] = dashboardData?.assets || [];

    const fmt = (n: number) => privateMoney(n, '••••', { notation: 'compact' });

    if (goalsError) return (
        <button
            onClick={() => refreshGoals()}
            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl border border-dashed border-destructive/40 text-destructive hover:border-destructive/60 transition-colors"
        >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="text-sm">存錢計畫載入失敗，點這裡重試</span>
        </button>
    );

    const today = localToday();
    const startDay = Math.min(Math.max(parseInt(startDayRaw ?? '1', 10) || 1, 1), 31);
    const planStatus = (g: Goal) => savingsPlanStatus(g, assets, current?.period_start ?? today, startDay, today);
    const activeGoals = goals.filter(g => !g.completed_at && isSavingsPlan(g));
    // Neither a date nor a monthly amount yet (savings-plans.md R3, Revision 3).
    const isSomeday = (g: Goal) => !g.target_date && !g.monthly_amount;
    const someday = activeGoals.filter(isSomeday);
    const shown = activeGoals.filter(g => !isSomeday(g));

    const money0 = (n: number) => privateMoney(n, '••••', { maximumFractionDigits: 0 });
    const md = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
    const planLine = (s: SavingsPlanStatus) => [
        s.notStarted && s.goal.start_date ? `${md(s.goal.start_date)} 開始` : null,
        s.notStarted ? (s.plannedPerPeriod !== null ? `每期 ${money0(s.plannedPerPeriod)}` : null)
            : s.perPeriod !== null ? `每期${s.goal.monthly_amount && !s.goal.target_date ? '' : '還要'}存 ${money0(s.perPeriod)}` : `還差 ${money0(s.missing)}`,
        s.finishPeriod ? `預計 ${s.finishPeriod.slice(0, 4)}/${+s.finishPeriod.slice(5, 7)} 存到` : null,
    ].filter(Boolean).join(' · ');

    const savingsRow = (s: SavingsPlanStatus) => (
        <button type="button" key={s.goal.id} onClick={() => onEditGoal(s.goal)} className="block w-full text-left cursor-pointer">
            <div className="flex items-baseline justify-between mb-2">
                <span className="text-xs font-semibold text-muted-foreground">
                    {s.goal.name}{s.goal.target_date && <span className="font-normal"> · {+s.goal.target_date.slice(5, 7)}/{+s.goal.target_date.slice(8, 10)}</span>}
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">{fmt(s.saved)} / {fmt(s.goal.target_amount)}</span>
            </div>
            <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-foreground/70 rounded-full transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${s.progress * 100}%` }} />
            </div>
            <div className="mt-1.5 text-[11px] tabular-nums">
                {!s.goal.asset_id ? <span className="text-amber-700">還沒連結帳戶，點這裡設定</span>
                    : s.progress >= 1 ? <span className="text-emerald-700 font-medium">已存夠</span>
                    : s.overdue ? <span className="text-amber-700">已到期 · 還差 {privateMoney(s.missing)}</span>
                    : <span className="text-muted-foreground">{planLine(s)}</span>}
            </div>
        </button>
    );

    if (activeGoals.length === 0) return (
        <button
            onClick={onAddGoal}
            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl border border-dashed border-border/60 text-muted-foreground hover:border-foreground/30 hover:text-foreground transition-colors group"
        >
            <Target className="w-4 h-4 shrink-0 group-hover:text-foreground transition-colors" />
            <span className="text-sm">新增存錢計畫</span>
        </button>
    );

    return (
        <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {shown.map(goal => savingsRow(planStatus(goal)))}
        </div>
        {someday.length > 0 && (
            <details className="group rounded-xl bg-muted/40 px-3 py-2">
                <summary className="cursor-pointer text-xs font-medium text-muted-foreground">想做的事（{someday.length}）</summary>
                <div className="mt-3 space-y-4 pb-1">{someday.map(g => savingsRow(planStatus(g)))}</div>
            </details>
        )}
        </div>
    );
}
