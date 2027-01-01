'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, ShieldCheck, AlertTriangle, AlertCircle } from 'lucide-react';
import { usePrivacy } from "@/components/PrivacyProvider";
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { cn, formatMoney } from '@/lib/utils';
import { createBudgetCategory, updateBudgetCategory, deleteBudgetCategory } from '@/lib/api';
import { useBudgetCategories, useIncomeItems, useDashboard, useSpendingCurrent, useSpendingPeriods, useSetting, useRecurringCharges, useGoals } from '@/lib/hooks';
import { monthlyRecurringTotal, monthlyInGroups, budgetGroupOf } from '@/components/budget/recurringMetrics';
import { useFormSubmit } from '@/lib/useFormSubmit';
import { useToast } from '@/components/ui/toast';
import { AssetIcon } from '@/components/IconPicker';
import { IncomeItemDialog } from '@/components/budget/IncomeItemDialog';
import { PageError } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import type { BudgetCategory, IncomeItem, SpendingPeriod } from '@/lib/types';
import {
    MACRO_GROUPS, GROUP_ZH,
    DEFICIT_WARNING_THRESHOLD, DEFAULT_EMERGENCY_FUND_TARGET_MONTHS,
} from '@/components/budget/constants';
import {
    computeTotalIncome,
    computeTotalBudget,
    computeEmergencyFund,
    groupBudgetsByMacroGroup,
    duplicateCategoryNames,
} from '@/components/budget/budgetMetrics';
import { BudgetCategoryFormSheet, type BudgetFormState } from '@/components/budget/BudgetCategoryFormSheet';
import { SpendingDialog } from '@/components/budget/SpendingDialog';
import {
    computeSpendingBudget, computePeriodStatus, computeSavingsRate, formatPeriodRange, localToday,
    currentSpent as computeCurrentSpent, needsFirstEntry, periodSpent,
} from '@/components/budget/spendingMetrics';
import { judgedSpent, savingsPlanStatus, isSavingsPlan, totalPerPeriod } from '@/components/budget/savingsMetrics';
import { RecurringSummary, RecurringRow } from '@/components/budget/RecurringSection';
import { RecurringChargeDialog } from '@/components/budget/RecurringChargeDialog';
import { IncomeSplitBar, SPLIT_COLORS, type SplitSegment } from '@/components/budget/IncomeSplitBar';
import { NEEDS_GUIDE, SPENDING_GUIDE } from '@/components/budget/constants';
import type { RecurringCharge } from '@/lib/types';

export default function BudgetPage() {
    const { toast } = useToast();
    const { isPrivacyMode } = usePrivacy();
    const privateMoney = usePrivateMoney();
    const {
        categories, refresh: refreshBudgets,
        isLoading: budgetsLoading, isError: budgetsError,
    } = useBudgetCategories();
    const {
        incomeItems, refresh: refreshIncome,
        isLoading: incomeLoading, isError: incomeError,
    } = useIncomeItems();
    const {
        dashboard, isLoading: dashboardLoading, isError: dashboardError,
        refresh: refreshDashboard,
    } = useDashboard();

    const {
        current: spendingCurrent, isLoading: currentLoading, isError: currentError, refresh: refreshCurrent,
    } = useSpendingCurrent();
    const {
        periods: spendingPeriods, isLoading: periodsLoading, isError: periodsError, refresh: refreshPeriods,
    } = useSpendingPeriods();
    // An unreadable setting falls back to the default rather than failing the whole page.
    const { charges: recurringCharges } = useRecurringCharges();
    const { goals } = useGoals();
    const { value: startDayRaw } = useSetting('budget_start_day');
    const { value: emergencyMonthsRaw, isLoading: emergencyMonthsLoading } = useSetting('emergency_fund_target_months');
    const emergencyMonths = Number(emergencyMonthsRaw) > 0 ? Number(emergencyMonthsRaw) : DEFAULT_EMERGENCY_FUND_TARGET_MONTHS;

    const isLoading = budgetsLoading || incomeLoading || dashboardLoading || currentLoading || periodsLoading || emergencyMonthsLoading;
    const isError = budgetsError || incomeError || dashboardError || currentError || periodsError;
    const refreshAll = () => { refreshBudgets(); refreshIncome(); refreshDashboard(); refreshCurrent(); refreshPeriods(); };

    const [spendingDialog, setSpendingDialog] = useState<{ open: boolean; period: SpendingPeriod | null; isCurrent: boolean }>(
        { open: false, period: null, isCurrent: true },
    );

    const [recurringEdit, setRecurringEdit] = useState<{ open: boolean; charge: RecurringCharge | null }>({ open: false, charge: null });
    const [isBudgetDialogOpen, setIsBudgetDialogOpen] = useState(false);
    const [confirmBudgetDelete, setConfirmBudgetDelete] = useState(false);
    const [editingBudgetId, setEditingBudgetId] = useState<number | null>(null);
    const [isIncomeDialogOpen, setIsIncomeDialogOpen] = useState(false);
    const [editingIncomeItem, setEditingIncomeItem] = useState<IncomeItem | null>(null);

    const defaultBudgetForm: BudgetFormState = { name: '', icon: '', budget_amount: '', color: 'emerald', note: '', group_name: 'Unassigned' };
    const [budgetForm, setBudgetForm] = useState<BudgetFormState>(defaultBudgetForm);

    const openAddBudget = () => { setEditingBudgetId(null); setBudgetForm(defaultBudgetForm); setIsBudgetDialogOpen(true); };
    const openEditBudget = (cat: BudgetCategory) => {
        setEditingBudgetId(cat.id);
        setBudgetForm({ name: cat.name, icon: cat.icon ?? '', budget_amount: cat.budget_amount.toString(), color: cat.color ?? 'emerald', note: cat.note ?? '', group_name: cat.group_name || 'Unassigned' });
        setIsBudgetDialogOpen(true);
    };

    const { submit: submitBudget, loading: savingBudget, error: budgetSaveError } = useFormSubmit(async () => {
        const payload = { name: budgetForm.name, icon: budgetForm.icon || null, budget_amount: parseFloat(budgetForm.budget_amount), color: budgetForm.color || null, note: budgetForm.note || null, group_name: budgetForm.group_name || 'Unassigned' };
        if (editingBudgetId) {
            await updateBudgetCategory(editingBudgetId, payload);
        } else {
            await createBudgetCategory(payload);
        }
        setIsBudgetDialogOpen(false);
        refreshBudgets();
    });
    const handleBudgetSubmit = (e: React.FormEvent) => { e.preventDefault(); submitBudget(); };

    const { submit: submitBudgetDelete, loading: deletingBudget, error: budgetDeleteError } = useFormSubmit(async () => {
        if (!editingBudgetId) return;
        await deleteBudgetCategory(editingBudgetId);
        setIsBudgetDialogOpen(false);
        setConfirmBudgetDelete(false);
        refreshBudgets();
    });
    const handleBudgetDelete = () => submitBudgetDelete();

    useEffect(() => {
        if (budgetSaveError) toast(editingBudgetId ? '更新類別失敗' : '新增類別失敗', 'error');
    // Toast once per new error; the edited item only picks the wording.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [budgetSaveError, toast]);

    useEffect(() => {
        if (budgetDeleteError) toast('刪除類別失敗', 'error');
    }, [budgetDeleteError, toast]);

    // Metrics
    const totalIncome = computeTotalIncome(incomeItems);
    // 固定扣款 are part of the budget (docs/specs/recurring-charges.md Revision 4).
    const recurringMonthly = monthlyRecurringTotal(recurringCharges);
    const categoryBudget = computeTotalBudget(categories);
    const totalBudget = computeTotalBudget(categories, recurringMonthly);
    const duplicates = duplicateCategoryNames(categories, recurringCharges.map(c => c.name));
    // Survival cost counts only 必要, categories and charges (budgets-income.md Revision 2).
    const { fluidAssetsTotal, target: emergencyFundTarget, progress: emergencyFundProgress } =
        computeEmergencyFund(categories, dashboard?.assets ?? [], emergencyMonths, monthlyInGroups(recurringCharges, ['Needs']));

    const spendingBudget = computeSpendingBudget(categories, recurringMonthly);
    const investmentBudget = categories.filter(c => c.group_name === 'Savings').reduce((s, c) => s + c.budget_amount, 0);

    // savings-plans.md R5: what dated plans need this period.
    const startDay = Math.min(Math.max(parseInt(startDayRaw ?? '1', 10) || 1, 1), 31);
    const planStatuses = spendingCurrent
        ? goals.filter(g => isSavingsPlan(g) && !g.completed_at)
            .map(g => savingsPlanStatus(g, dashboard?.assets ?? [], spendingCurrent.period_start, startDay, localToday()))
        : [];
    const plansNeed = totalPerPeriod(planStatuses);
    // G3: 收入 − 支出預算 − 投資 − 存錢計畫 = 自由結餘; the 安全/赤字 thresholds apply to it.
    const beforePlans = totalIncome - spendingBudget - investmentBudget;
    const deficit = beforePlans - plansNeed;
    const currentEntry = spendingCurrent?.entry ?? null;
    const currentSpent = spendingCurrent ? computeCurrentSpent(spendingCurrent) : 0;
    const cardSource = spendingCurrent?.card_spent_source ?? 'manual';
    const periodStatus = spendingCurrent ? computePeriodStatus({
        periodStart: spendingCurrent.period_start, periodEnd: spendingCurrent.period_end,
        spendingBudget, spent: judgedSpent(currentSpent, currentEntry?.plan_funded ?? 0), today: localToday(),
        reserved: spendingCurrent.recurring_pending,
    }) : null;
    const closedPeriods = spendingPeriods.filter(p => p.id !== currentEntry?.id).slice(0, 6);
    const openCurrentSpending = () => setSpendingDialog({ open: true, period: currentEntry, isCurrent: true });

    const deficitStatus = deficit > 0
        ? { icon: ShieldCheck, color: 'text-trend-up', label: '安全 · 可儲蓄' }
        : deficit > DEFICIT_WARNING_THRESHOLD
            ? { icon: AlertTriangle, color: 'text-amber-700', label: '小赤字 · 警告' }
            : { icon: AlertCircle, color: 'text-red-700', label: '大赤字 · 危險' };
    const DeficitIcon = deficitStatus.icon;
    const groupedBudgets = groupBudgetsByMacroGroup(categories);
    const money0 = (n: number) => privateMoney(n, '••••', { maximumFractionDigits: 0 });
    // One segment per spending group (categories + its charges), then 投資 and 存錢計畫.
    const groupSpend = (g: string) => (groupedBudgets[g] ?? []).reduce((s, c) => s + c.budget_amount, 0)
        + monthlyRecurringTotal(recurringCharges.filter(c => budgetGroupOf(c) === g));
    const splitSegments: SplitSegment[] = [
        { key: 'Needs', label: GROUP_ZH.Needs, value: groupSpend('Needs') },
        { key: 'Wants', label: GROUP_ZH.Wants, value: groupSpend('Wants') },
        { key: 'Growth', label: GROUP_ZH.Growth, value: groupSpend('Growth') },
        { key: 'Unassigned', label: GROUP_ZH.Unassigned, value: groupSpend('Unassigned') },
        { key: 'Savings', label: GROUP_ZH.Savings, value: investmentBudget },
        { key: 'Plans', label: '存錢計畫', value: plansNeed },
    ];
    const needsShare = totalIncome > 0 ? groupSpend('Needs') / totalIncome : 0;
    const spendingShare = totalIncome > 0 ? spendingBudget / totalIncome : 0;



    // Rendered in both the loading and loaded states, so the top of the page never moves.
    const header = <h1 className="sr-only">預算</h1>;

    if (isLoading) return (
        <div className="mx-auto max-w-5xl px-4 py-8">
            {header}
            <div className="grid grid-cols-3 gap-4 animate-pulse motion-reduce:animate-none">{[1,2,3].map(i => <div key={i} className="h-20 bg-muted rounded-xl" />)}</div>
        </div>
    );

    if (isError) return <PageError onRetry={refreshAll} />;

    return (
        <div className="mx-auto max-w-5xl px-4 py-8 pb-24">

            {header}

            {/* ── 本期支出 ─────────────────────────────── */}
            {spendingCurrent && periodStatus && (
                <section className="mb-8" aria-labelledby="spending-heading">
                    <div className="flex items-center justify-between mb-4">
                        <h2 id="spending-heading" className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                            本期支出
                            <span className="ml-2 normal-case tracking-normal font-normal">
                                {formatPeriodRange(spendingCurrent.period_start, spendingCurrent.period_end)} · 還剩 {periodStatus.daysLeft} 天
                            </span>
                        </h2>
                        {!needsFirstEntry(spendingCurrent) && (
                            <button type="button" onClick={openCurrentSpending} className="-my-1 flex items-center gap-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
                                <Pencil className="w-3.5 h-3.5" /> 更新
                            </button>
                        )}
                    </div>

                    {needsFirstEntry(spendingCurrent) ? (
                        <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center">
                            <p className="text-sm text-muted-foreground mb-3">本期還沒記錄支出</p>
                            <Button variant="outline" onClick={openCurrentSpending}>記錄本期支出</Button>
                        </div>
                    ) : (
                        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                            <div className="grid grid-cols-3 divide-x divide-border/50 mb-4">
                                <div className="pr-3 sm:pr-6">
                                    <div className="text-[11px] text-muted-foreground mb-1.5">已花</div>
                                    <div className="font-display text-xl sm:text-2xl font-medium tabular-nums leading-none">{privateMoney(currentSpent)}</div>
                                </div>
                                <div className="px-3 sm:px-6">
                                    <div className="text-[11px] text-muted-foreground mb-1.5">支出預算</div>
                                    <div className="font-display text-xl sm:text-2xl font-medium tabular-nums leading-none">{privateMoney(spendingBudget)}</div>
                                </div>
                                <div className="pl-3 sm:pl-6">
                                    <div className={cn('text-[11px] mb-1.5', periodStatus.overspent ? 'font-medium text-trend-down' : 'text-muted-foreground')}>
                                        {periodStatus.overspent ? '已超支' : '今天還能花'}
                                    </div>
                                    <div className={cn('font-display text-xl sm:text-2xl font-medium tabular-nums leading-none', periodStatus.overspent && 'text-trend-down')}>
                                        {periodStatus.overspent
                                            ? privateMoney(-periodStatus.remaining)
                                            : privateMoney(periodStatus.dailyAllowance, '••••', { maximumFractionDigits: 0 })}
                                    </div>
                                </div>
                            </div>
                            <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                                <div
                                    className={cn('h-full rounded-full', periodStatus.overspent ? 'bg-trend-down' : 'bg-foreground/70')}
                                    style={{ width: `${(periodStatus.usedRatio ?? 0) * 100}%` }}
                                />
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 tabular-nums">
                                支出預算不含投資 · 信用卡{cardSource === 'cards' && '（依卡片計算）'} {privateMoney(spendingCurrent.card_spent)} · 其他 {privateMoney(currentEntry?.other_spent ?? 0)}
                                {spendingCurrent.recurring_charged > 0 && <> · 固定扣款 {privateMoney(spendingCurrent.recurring_charged)}</>}
                                {spendingBudget > 0 && !periodStatus.overspent && <> · 本期預算剩 {privateMoney(periodStatus.remaining)}</>}
                                {spendingCurrent.recurring_pending > 0 && <>（已預留待扣 {privateMoney(spendingCurrent.recurring_pending)}）</>}
                            </p>
                        </div>
                    )}

                    {closedPeriods.length > 0 && (
                        <div className="mt-6">
                            <h3 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground mb-3">過去幾期</h3>
                            <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                                {closedPeriods.map(p => {
                                    const spent = judgedSpent(periodSpent(p), p.plan_funded);
                                    const rate = computeSavingsRate(totalIncome, spent);
                                    return (
                                        <button
                                            type="button"
                                            key={p.id}
                                            onClick={() => setSpendingDialog({ open: true, period: p, isCurrent: false })}
                                            className="grid w-full grid-cols-3 items-center gap-2 px-4 py-3 text-left hover:bg-muted/40 transition-colors"
                                        >
                                            <span className="text-sm font-medium tabular-nums">
                                                {formatPeriodRange(p.period_start, p.period_end)}
                                                {p.reviewed_at && <span className="ml-1 text-trend-up" aria-label="已確認">✓</span>}
                                                {p.card_spent_source === 'cards' && <span className="block text-[10px] font-normal text-muted-foreground">依信用卡計算</span>}
                                                {p.plan_funded > 0 && <span className="block text-[10px] font-normal text-muted-foreground">含存錢計畫支付 {privateMoney(p.plan_funded)}</span>}
                                            </span>
                                            <span className={cn('text-sm tabular-nums', spendingBudget > 0 && spent > spendingBudget && 'text-trend-down')}>
                                                {privateMoney(spent)}
                                                <span className="text-muted-foreground text-xs"> / {privateMoney(spendingBudget)}</span>
                                            </span>
                                            <span className="text-right text-xs text-muted-foreground tabular-nums">
                                                {rate === null ? '—' : `儲蓄率 ${(rate * 100).toFixed(0)}%`}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </section>
            )}

            {/* ── 差額概覽 ─────────────────────────────── */}
            <section className="mb-8">
                <h2 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground mb-4">本月計畫</h2>

                <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 mb-4">
                    <IncomeSplitBar income={totalIncome} segments={splitSegments}
                        guides={[{ at: NEEDS_GUIDE, label: '50%' }, { at: SPENDING_GUIDE, label: '80%' }]} />
                    {(needsShare > NEEDS_GUIDE || spendingShare > SPENDING_GUIDE) && (
                        <p className="-mt-1 mb-4 text-[11px]">
                            {needsShare > NEEDS_GUIDE && <span className="block font-medium text-amber-700">必要佔 {Math.round(needsShare * 100)}%，超過 50%</span>}
                            {spendingShare > SPENDING_GUIDE && <span className="block font-medium text-amber-700">支出合計佔 {Math.round(spendingShare * 100)}%，超過 80%</span>}
                        </p>
                    )}
                    <dl className="space-y-2 text-sm tabular-nums">
                        <div className="flex justify-between"><dt className="text-muted-foreground">收入</dt><dd>{privateMoney(totalIncome)}</dd></div>
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">− 支出預算<span className="block text-[11px]">類別 {privateMoney(categoryBudget - investmentBudget)} + 固定扣款 {money0(recurringMonthly)}</span></dt>
                            <dd>{money0(spendingBudget)}</dd>
                        </div>
                        {investmentBudget > 0 && (
                            <div className="flex justify-between gap-3">
                                <dt className="text-muted-foreground">− 儲蓄</dt>
                                <dd>{privateMoney(investmentBudget)}</dd>
                            </div>
                        )}
                        {plansNeed > 0 && (
                            <div className="flex justify-between"><dt className="text-muted-foreground">− 存錢計畫每期</dt><dd>{money0(plansNeed)}</dd></div>
                        )}
                        <div className="flex items-end justify-between border-t border-border/60 pt-3">
                            <dt>
                                <span className="block text-xs text-muted-foreground">= 自由結餘</span>
                                <span className={cn('mt-1 flex items-center gap-1.5 text-[11px] font-medium', deficitStatus.color)}>
                                    <DeficitIcon className="w-3.5 h-3.5" />{deficitStatus.label}
                                </span>
                            </dt>
                            <dd className={cn('font-display text-2xl font-medium leading-none', deficitStatus.color)}>
                                {deficit < 0 && '−'}{money0(Math.abs(deficit))}
                            </dd>
                        </div>
                    </dl>
                    {deficit < 0 && beforePlans >= 0 && (
                        <p className="mt-2 text-[11px] font-medium text-amber-700">是存錢計畫讓結餘不夠：考慮調整預算或計畫日期。</p>
                    )}
                    {/* The emergency fund is one line, not a card: it changes slowly (budgets-income.md Revision 1). */}
                    {emergencyFundTarget > 0 && (
                        <div className="mt-4 border-t border-border/60 pt-3">
                            <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                                <span>緊急預備金 · {emergencyMonths} 個月</span>
                                <span>{privateMoney(fluidAssetsTotal, '••••', { maximumFractionDigits: 0 })} / {isPrivacyMode ? '••••' : formatMoney(emergencyFundTarget, { maximumFractionDigits: 0 })} · {emergencyFundProgress.toFixed(0)}%</span>
                            </div>
                            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted">
                                <div className="h-full rounded-full bg-foreground/60" style={{ width: `${emergencyFundProgress}%` }} />
                            </div>
                        </div>
                    )}
                </div>

            </section>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">

                {/* ── 收入 ─────────────────────────────────── */}
                <div className="xl:col-span-1">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">每月預期收入</h2>
                        <button type="button" aria-label="新增收入" onClick={() => { setEditingIncomeItem(null); setIsIncomeDialogOpen(true); }} className="p-1.5 rounded-full hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
                            <Plus className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    {incomeItems.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center">
                            <p className="text-sm text-muted-foreground mb-3">尚未設定預期收入</p>
                            <Button variant="outline" onClick={() => { setEditingIncomeItem(null); setIsIncomeDialogOpen(true); }}>新增收入</Button>
                        </div>
                    ) : (
                        <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                            {incomeItems.map(item => (
                                <button type="button" key={item.id} onClick={() => { setEditingIncomeItem(item); setIsIncomeDialogOpen(true); }} className="flex w-full items-center justify-between px-4 py-3 text-left cursor-pointer hover:bg-muted/40 transition-colors group">
                                    <span className="text-sm font-medium">{item.name}</span>
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-semibold tabular-nums">{privateMoney(item.amount)}</span>
                                        <Pencil className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" />
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* ── 預算：固定扣款 + 類別 (recurring-charges.md Revision 4) ── */}
                <div className="xl:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                        <h2 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">預算</h2>
                        <button type="button" onClick={openAddBudget} className="-my-1 flex items-center gap-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
                            <Plus className="w-3.5 h-3.5" /> 新增類別
                        </button>
                    </div>
                    {duplicates.length > 0 && (
                        <p role="alert" className="mb-3 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                            可能重複：{duplicates.join('、')} 同時是類別和固定扣款，會算兩次。刪掉其中一個。
                        </p>
                    )}

                    <div className="space-y-6">
                        <RecurringSummary charges={recurringCharges} onAdd={() => setRecurringEdit({ open: true, charge: null })} />

                        {categories.length === 0 && (
                            <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center">
                                <p className="text-sm text-muted-foreground mb-3">尚無預算類別</p>
                                <Button variant="outline" onClick={openAddBudget}>新增第一筆預算</Button>
                            </div>
                        )}
                        {MACRO_GROUPS.map(group => {
                            const groupCats = groupedBudgets[group] ?? [];
                            // G1: a group holds its categories and the charges that belong to it.
                            const groupCharges = recurringCharges.filter(c => budgetGroupOf(c) === group);
                            if (!groupCats.length && !groupCharges.length) return null;
                            const groupTotal = groupCats.reduce((s, c) => s + c.budget_amount, 0) + monthlyRecurringTotal(groupCharges);
                            // Share of income, the real constraint; of the budget when no income is set.
                            const base = totalIncome > 0 ? totalIncome : totalBudget;
                            const groupPct = base > 0 ? (groupTotal / base) * 100 : 0;

                            return (
                                <div key={group}>
                                    <div className="flex items-center justify-between mb-2">
                                        <h3 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                                            <span className="h-2 w-2 rounded-full" style={{ background: SPLIT_COLORS[group as keyof typeof SPLIT_COLORS] }} aria-hidden />
                                            {GROUP_ZH[group]}
                                        </h3>
                                        <span className="text-xs text-muted-foreground tabular-nums">
                                            {money0(groupTotal)}
                                            <span className="ml-1">· {groupPct.toFixed(0)}%</span>
                                        </span>
                                    </div>
                                    <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                                        {groupCats.map(cat => {
                                            // Colour follows the group, as in the income bar — nothing to pick.
                                            const tint = SPLIT_COLORS[group as keyof typeof SPLIT_COLORS] ?? SPLIT_COLORS.Unassigned;
                                            return (
                                                <button
                                                    type="button"
                                                    key={cat.id}
                                                    onClick={() => openEditBudget(cat)}
                                                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors"
                                                >
                                                    <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${tint}26`, color: tint }}>
                                                        <AssetIcon icon={cat.icon || 'ShoppingBag'} className="w-4 h-4" />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-sm font-medium truncate">{cat.name}</div>
                                                        {cat.note && <div className="text-[11px] text-muted-foreground truncate">{cat.note}</div>}
                                                    </div>
                                                    <span className="text-sm tabular-nums">{privateMoney(cat.budget_amount)}</span>
                                                    <span className="w-4 shrink-0" />
                                                </button>
                                            );
                                        })}
                                        {groupCharges.map(c => (
                                            <RecurringRow key={`rc-${c.id}`} charge={c} today={localToday()}
                                                periodStart={spendingCurrent?.period_start} periodEnd={spendingCurrent?.period_end}
                                                onEdit={() => setRecurringEdit({ open: true, charge: c })} />
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            <RecurringChargeDialog open={recurringEdit.open} onOpenChange={(o) => setRecurringEdit(e => ({ ...e, open: o }))} charge={recurringEdit.charge} />

            <SpendingDialog
                open={spendingDialog.open}
                onOpenChange={(open) => setSpendingDialog(d => ({ ...d, open }))}
                period={spendingDialog.period}
                isCurrent={spendingDialog.isCurrent}
                cardSource={spendingDialog.isCurrent ? cardSource : (spendingDialog.period?.card_spent_source ?? 'manual')}
            />

            {/* Income Dialog */}
            <IncomeItemDialog open={isIncomeDialogOpen} onOpenChange={setIsIncomeDialogOpen} onSave={refreshIncome} editingItem={editingIncomeItem} />

            {/* Budget Dialog */}
            <BudgetCategoryFormSheet
                isOpen={isBudgetDialogOpen}
                onClose={() => setIsBudgetDialogOpen(false)}
                editingBudgetId={editingBudgetId}
                budgetForm={budgetForm}
                setBudgetForm={setBudgetForm}
                onSubmit={handleBudgetSubmit}
                loading={savingBudget}
                confirmDelete={confirmBudgetDelete}
                setConfirmDelete={setConfirmBudgetDelete}
                onDelete={handleBudgetDelete}
                deleting={deletingBudget}
            />
        </div>
    );
}
