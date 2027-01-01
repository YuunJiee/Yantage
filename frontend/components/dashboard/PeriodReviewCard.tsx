'use client';

import { useState } from 'react';
import { mutate } from 'swr';
import { Check } from 'lucide-react';
import { SWR_KEYS, useBudgetCategories, useIncomeItems, useLastEndedPeriod, useRecurringCharges } from '@/lib/hooks';
import { reviewLastEndedPeriod } from '@/lib/api';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { useFormSubmit } from '@/lib/useFormSubmit';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SpendingDialog } from '@/components/budget/SpendingDialog';
import { computeSpendingBudget, computeSavingsRate, formatPeriodRange, localToday } from '@/components/budget/spendingMetrics';
import { computeTotalIncome } from '@/components/budget/budgetMetrics';
import { monthlyRecurringTotal } from '@/components/budget/recurringMetrics';
import { judgedSpent, reviewSpent, shouldShowReview } from '@/components/budget/savingsMetrics';
import type { SpendingPeriod } from '@/lib/types';

/** 「上一期結算」 at the top of the home page (docs/specs/period-review.md). */
export function PeriodReviewCard() {
    const privateMoney = usePrivateMoney();
    const { review } = useLastEndedPeriod();
    const { categories } = useBudgetCategories();
    const { charges } = useRecurringCharges();
    const { incomeItems } = useIncomeItems();
    const [editing, setEditing] = useState(false);

    const { submit: confirm, loading } = useFormSubmit(async () => {
        await reviewLastEndedPeriod();
        await Promise.all([mutate(SWR_KEYS.lastEndedPeriod), mutate(SWR_KEYS.spendingPeriods)]);
    });

    if (!review || !shouldShowReview(review, localToday())) return null;

    const spent = reviewSpent(review);
    const judged = judgedSpent(spent, review.plan_funded);
    const budget = computeSpendingBudget(categories, monthlyRecurringTotal(charges));
    const diff = budget - judged;
    const income = computeTotalIncome(incomeItems);
    const rate = computeSavingsRate(income, judged);
    const netWorthChange = review.net_worth_start !== null && review.net_worth_end !== null
        ? review.net_worth_end - review.net_worth_start : null;
    const asPeriod: SpendingPeriod | null = review.id === null ? null : {
        id: review.id, period_start: review.period_start, period_end: review.period_end,
        card_spent: review.card_spent, card_spent_source: review.card_spent_source, other_spent: review.other_spent,
        recurring_charged: review.recurring_charged, plan_funded: review.plan_funded, reviewed_at: review.reviewed_at, updated_at: '',
    };

    return (
        <section aria-label="上一期結算" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
            <h2 className="text-xs font-semibold text-muted-foreground mb-3">
                上一期結算 <span className="font-normal tabular-nums">· {formatPeriodRange(review.period_start, review.period_end)}</span>
            </h2>
            <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-muted-foreground">已花 <span className="font-display text-xl text-foreground tabular-nums">{privateMoney(spent)}</span></span>
                {budget > 0 && (
                    <span className={cn('text-sm font-medium tabular-nums', diff < 0 ? 'text-trend-down' : 'text-trend-up')}>
                        {diff < 0 ? `超支 ${privateMoney(-diff)}` : `省下 ${privateMoney(diff)}`}
                    </span>
                )}
            </div>
            {budget > 0 && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div className={cn('h-full rounded-full', diff < 0 ? 'bg-trend-down' : 'bg-foreground/70')}
                        style={{ width: `${Math.min(judged / budget, 1) * 100}%` }} />
                </div>
            )}
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <dt className="text-muted-foreground">支出預算</dt><dd className="text-right tabular-nums">{privateMoney(budget)}</dd>
                {review.plan_funded > 0 && <><dt className="text-muted-foreground">由存錢計畫支付</dt><dd className="text-right tabular-nums">{privateMoney(review.plan_funded)}</dd></>}
                <dt className="text-muted-foreground">存下</dt>
                <dd className="text-right tabular-nums">{privateMoney(income - judged)}{rate !== null && ` · ${(rate * 100).toFixed(0)}%`}</dd>
                {netWorthChange !== null && <>
                    <dt className="text-muted-foreground">淨值變化<span className="text-[10px]">（含市值變動）</span></dt>
                    <dd className={cn('text-right tabular-nums', netWorthChange < 0 ? 'text-trend-down' : 'text-trend-up')}>
                        {netWorthChange >= 0 ? '+' : '−'}{privateMoney(Math.abs(netWorthChange))}
                    </dd>
                </>}
                {review.plan_contributions.map(c => (
                    <div key={c.goal_id} className="contents">
                        <dt className="text-muted-foreground">存入 {c.name}</dt>
                        <dd className="text-right tabular-nums">{privateMoney(c.amount)}</dd>
                    </div>
                ))}
            </dl>
            <div className="mt-4 flex justify-end gap-2">
                {asPeriod && <Button type="button" variant="outline" className="h-9" onClick={() => setEditing(true)}>修改</Button>}
                <Button type="button" className="h-9" onClick={() => confirm()} disabled={loading}>
                    <Check className="mr-1 h-3.5 w-3.5" aria-hidden />確認
                </Button>
            </div>
            <SpendingDialog open={editing} onOpenChange={setEditing} period={asPeriod} isCurrent={false}
                cardSource={review.card_spent_source} />
        </section>
    );
}
