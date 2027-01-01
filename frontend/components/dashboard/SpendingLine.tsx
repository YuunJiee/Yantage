'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { useBudgetCategories, useRecurringCharges, useSpendingCurrent } from '@/lib/hooks';
import { monthlyRecurringTotal } from '@/components/budget/recurringMetrics';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { cn } from '@/lib/utils';
import { SpendingDialog } from '@/components/budget/SpendingDialog';
import {
    computeSpendingBudget, computePeriodStatus, daysSinceUpdate, localToday, SPENDING_STALE_DAYS,
    currentSpent, needsFirstEntry,
} from '@/components/budget/spendingMetrics';
import { judgedSpent } from '@/components/budget/savingsMetrics';

/** 「今天還能花 · 本期預算剩 · 還剩 N 天」 under the net-worth hero (docs/specs/monthly-review.md). */
export function SpendingLine() {
    const privateMoney = usePrivateMoney();
    const { current, isLoading: currentLoading, isError: currentError } = useSpendingCurrent();
    const { categories, isLoading: budgetsLoading, isError: budgetsError } = useBudgetCategories();
    const { charges } = useRecurringCharges();
    const [isDialogOpen, setIsDialogOpen] = useState(false);

    // Same height as the loaded line, so the sections below don't jump when it arrives.
    if (currentLoading || budgetsLoading) return <div className="h-9" aria-hidden />;
    if (currentError || budgetsError || !current) {
        return <p className="text-xs text-muted-foreground">本期支出暫時無法載入</p>;
    }

    const spendingBudget = computeSpendingBudget(categories, monthlyRecurringTotal(charges));
    if (spendingBudget <= 0) return null;

    const today = localToday();
    const entry = current.entry;
    const dialog = (
        <SpendingDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} period={entry} isCurrent cardSource={current.card_spent_source} />
    );

    if (needsFirstEntry(current)) {
        return (
            <section aria-label="本期支出" className="flex h-9 items-center text-sm text-muted-foreground">
                本期還沒記錄支出 ·
                <button type="button" onClick={() => setIsDialogOpen(true)} className="ml-1 font-medium text-foreground underline-offset-4 hover:underline">
                    記錄
                </button>
                {dialog}
            </section>
        );
    }

    // Judged net of what a savings plan paid (savings-plans.md R6), as on the 預算 page.
    const spent = judgedSpent(currentSpent(current), current.entry?.plan_funded ?? 0);
    const status = computePeriodStatus({
        periodStart: current.period_start, periodEnd: current.period_end, spendingBudget, spent, today,
        reserved: current.recurring_pending,
    });
    const staleDays = current.updated_at ? daysSinceUpdate(current.updated_at, today) : null;

    return (
        <section aria-label="本期支出" className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
                <Link href="/budget" className="min-w-0 text-sm text-muted-foreground hover:text-foreground transition-colors">
                    {status.overspent ? (
                        <span className="font-medium text-trend-down">本期已超支 {privateMoney(-status.remaining)}</span>
                    ) : (
                        <>今天還能花 <span className="font-semibold text-foreground tabular-nums">{privateMoney(status.dailyAllowance, '••••', { maximumFractionDigits: 0 })}</span>
                        {' · '}本期預算剩 <span className="tabular-nums">{privateMoney(status.remaining)}</span></>
                    )}
                    {' · '}還剩 {status.daysLeft} 天
                    {staleDays !== null && staleDays > SPENDING_STALE_DAYS && <span className="text-amber-700"> · 更新於 {staleDays} 天前</span>}
                </Link>
                <button type="button" onClick={() => setIsDialogOpen(true)} aria-label="更新本期支出"
                    className="shrink-0 rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                    <Pencil className="h-3.5 w-3.5" />
                </button>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                <div
                    className={cn('h-full rounded-full', status.overspent ? 'bg-trend-down' : 'bg-foreground/70')}
                    style={{ width: `${(status.usedRatio ?? 0) * 100}%` }}
                />
            </div>
            {dialog}
        </section>
    );
}
