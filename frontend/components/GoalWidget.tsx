'use client';

import { cn } from '@/lib/utils';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { useGoals, useForecast, useSetting, useSpendingCurrent } from '@/lib/hooks';
import { savingsPlanStatus, isSavingsPlan, type SavingsPlanStatus } from '@/components/budget/savingsMetrics';
import { localToday } from '@/components/budget/spendingMetrics';
import type { Goal, DashboardData, Asset } from '@/lib/types';
import { CATEGORY_ZH, POSITIVE_CATEGORIES } from '@/lib/constants';
import { getAssetDisplayValue } from './AssetAccordion/helpers';
import { Target, AlertTriangle } from 'lucide-react';

const POSITIVE_CATEGORY_SET: ReadonlySet<string> = new Set(POSITIVE_CATEGORIES);

function parseAllocation(data?: string | null): Record<string, number> | null {
    if (!data) return null;
    try {
        const parsed = JSON.parse(data);
        if (typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch { }
    return null;
}


export function GoalWidget({ dashboardData, onEditGoal, onAddGoal }: {
    dashboardData: DashboardData | null | undefined;
    onEditGoal: (goal: Goal) => void;
    onAddGoal: () => void;
}) {
    const privateMoney = usePrivateMoney();
    const { goals, isError: goalsError, refresh: refreshGoals } = useGoals();
    const { forecastsByGoalId: forecasts } = useForecast();
    const { current } = useSpendingCurrent();
    const { value: startDayRaw } = useSetting('budget_start_day');

    const netWorth = dashboardData?.net_worth || 0;
    const assets: Asset[] = dashboardData?.assets || [];
    // Positive assets only (excludes Liabilities) — matches how "assets" is
    // defined everywhere else in the app; see docs/specs/goals.md R2.
    const totalValue = assets
        .filter(a => a.include_in_net_worth !== false && POSITIVE_CATEGORY_SET.has(a.category))
        .reduce((s, a) => s + getAssetDisplayValue(a), 0);
    const categoryValue = (cat: string) =>
        assets.filter(a => a.include_in_net_worth !== false && a.category === cat).reduce((s, a) => s + getAssetDisplayValue(a), 0);

    const fmt = (n: number) => privateMoney(n, '••••', { notation: 'compact' });

    if (goalsError) return (
        <button
            onClick={() => refreshGoals()}
            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl border border-dashed border-destructive/40 text-destructive hover:border-destructive/60 transition-colors"
        >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="text-sm">目標載入失敗，點擊重試</span>
        </button>
    );

    const today = localToday();
    const startDay = Math.min(Math.max(parseInt(startDayRaw ?? '1', 10) || 1, 1), 31);
    const planStatus = (g: Goal) => savingsPlanStatus(g, assets, current?.period_start ?? today, startDay, today);
    const activeGoals = goals.filter(g => !g.completed_at);
    const someday = activeGoals.filter(g => isSavingsPlan(g) && !g.target_date);
    const shown = activeGoals.filter(g => !(isSavingsPlan(g) && !g.target_date));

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
                    : s.perPeriod !== null ? <span className="text-muted-foreground">每期還要存 {privateMoney(s.perPeriod, '••••', { maximumFractionDigits: 0 })}</span>
                    : <span className="text-muted-foreground">還差 {privateMoney(s.missing)}</span>}
            </div>
        </button>
    );

    if (activeGoals.length === 0) return (
        <button
            onClick={onAddGoal}
            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl border border-dashed border-border/60 text-muted-foreground hover:border-foreground/30 hover:text-foreground transition-colors group"
        >
            <Target className="w-4 h-4 shrink-0 group-hover:text-foreground transition-colors" />
            <span className="text-sm">設定財務目標</span>
        </button>
    );

    return (
        <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {shown.map((goal) => {

                /* ── SAVINGS (docs/specs/savings-plans.md) ─── */
                if (goal.goal_type === 'SAVINGS') return savingsRow(planStatus(goal));

                /* ── NET_WORTH ─────────────────────────────── */
                if (goal.goal_type === 'NET_WORTH') {
                    const progress = Math.max(0, Math.min((netWorth / goal.target_amount) * 100, 100));
                    const forecast = forecasts[goal.id];
                    const remaining = goal.target_amount - netWorth;
                    const isComplete = netWorth >= goal.target_amount;

                    return (
                        <button
                            type="button"
                            key={goal.id}
                            onClick={() => onEditGoal(goal)}
                            className="block w-full text-left cursor-pointer group"
                        >
                            <div className="flex items-baseline justify-between mb-2">
                                <span className="text-xs font-semibold text-muted-foreground">{goal.name}</span>
                                <span className="text-[11px] text-muted-foreground tabular-nums">
                                    {fmt(netWorth)} / {fmt(goal.target_amount)}
                                </span>
                            </div>
                            <div className="flex items-end justify-between mb-2">
                                <div className="flex items-end gap-2">
                                    <span className="font-display text-[1.6rem] font-medium tracking-tight tabular-nums leading-none">{progress.toFixed(1)}%</span>
                                    {forecast && !isComplete && (
                                        <span className="text-[11px] text-muted-foreground mb-0.5">預計 {forecast.predicted_date}</span>
                                    )}
                                    {isComplete && (
                                        <span className="text-[11px] text-emerald-700 mb-0.5 font-medium">已達成</span>
                                    )}
                                </div>
                                {!isComplete && (
                                    <span className="text-[11px] text-muted-foreground tabular-nums">還差 {fmt(remaining)}</span>
                                )}
                            </div>
                            <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                                <div className="h-full bg-foreground/70 transition-[width] duration-700 motion-reduce:transition-none rounded-full" style={{ width: `${progress}%` }} />
                            </div>
                        </button>
                    );
                }

                /* ── ASSET_ALLOCATION ──────────────────────── */
                if (goal.goal_type === 'ASSET_ALLOCATION') {
                    const allocation = parseAllocation(goal.allocation_data);
                    if (!allocation) return null;

                    const entries = Object.entries(allocation) as [string, number][];
                    const isBalanced = entries.every(([cat, tgt]) => {
                        const cur = totalValue > 0 ? (categoryValue(cat) / totalValue) * 100 : 0;
                        return Math.abs(cur - tgt) <= 5;
                    });

                    return (
                        <button type="button" key={goal.id} onClick={() => onEditGoal(goal)} className="block w-full text-left cursor-pointer">
                            <div className="flex items-baseline justify-between mb-3">
                                <span className="text-xs font-semibold text-muted-foreground">{goal.name}</span>
                                <span className={cn('text-xs font-medium', isBalanced ? 'text-emerald-700' : 'text-amber-700')}>
                                    {isBalanced ? '已平衡' : '失衡'}
                                </span>
                            </div>
                            <div className="space-y-2.5">
                                {entries.map(([cat, targetPct]) => {
                                    const currentPct = totalValue > 0 ? (categoryValue(cat) / totalValue) * 100 : 0;
                                    const diff = currentPct - targetPct;
                                    const barOk = Math.abs(diff) <= 5;

                                    return (
                                        <div key={cat}>
                                            <div className="flex justify-between text-xs mb-1">
                                                <span className="text-muted-foreground">{CATEGORY_ZH[cat] ?? cat}</span>
                                                <span className="tabular-nums text-muted-foreground">
                                                    {currentPct.toFixed(1)}%
                                                    <span> / {targetPct}%</span>
                                                    {diff !== 0 && (
                                                        <span className={cn('ml-1', diff > 0 ? 'text-amber-700' : 'text-red-600')}>
                                                            ({diff > 0 ? '+' : ''}{diff.toFixed(1)}%)
                                                        </span>
                                                    )}
                                                </span>
                                            </div>
                                            <div className="h-1 w-full bg-muted rounded-full overflow-hidden relative">
                                                <div
                                                    className="absolute top-0 bottom-0 w-px bg-foreground/20 z-10"
                                                    style={{ left: `${Math.min(targetPct, 100)}%` }}
                                                />
                                                <div
                                                    className={cn('h-full transition-[width] duration-700 motion-reduce:transition-none rounded-full', barOk ? 'bg-emerald-500/70' : diff > 5 ? 'bg-amber-400/70' : 'bg-red-400/70')}
                                                    style={{ width: `${Math.min(currentPct, 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </button>
                    );
                }

                return null;
            })}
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
