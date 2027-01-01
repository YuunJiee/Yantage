'use client';

import { useState, useEffect } from 'react';
import { Plus, Pencil, ShieldCheck, AlertTriangle, AlertCircle } from 'lucide-react';
import { usePrivacy } from "@/components/PrivacyProvider";
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { cn, formatMoney } from '@/lib/utils';
import { createBudgetCategory, updateBudgetCategory, deleteBudgetCategory } from '@/lib/api';
import { useBudgetCategories, useIncomeItems, useDashboard, useSpendingCurrent, useSpendingPeriods, useSetting } from '@/lib/hooks';
import { useFormSubmit } from '@/lib/useFormSubmit';
import { useToast } from '@/components/ui/toast';
import { AssetIcon } from '@/components/IconPicker';
import { IncomeItemDialog } from '@/components/budget/IncomeItemDialog';
import { PageError } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import type { BudgetCategory, IncomeItem, SpendingPeriod } from '@/lib/types';
import {
    getColors, MACRO_GROUPS, GROUP_ZH,
    DEFICIT_WARNING_THRESHOLD, INVESTMENT_RATIO_HEALTHY_THRESHOLD, DEFAULT_EMERGENCY_FUND_TARGET_MONTHS,
} from '@/components/budget/constants';
import {
    computeTotalIncome,
    computeTotalBudget,
    computeInvestmentRatio,
    computeEmergencyFund,
    groupBudgetsByMacroGroup,
} from '@/components/budget/budgetMetrics';
import { BudgetCategoryFormSheet, type BudgetFormState } from '@/components/budget/BudgetCategoryFormSheet';
import { SpendingDialog } from '@/components/budget/SpendingDialog';
import {
    computeSpendingBudget, computeFixedBudget, computePeriodStatus, computeSavingsRate, formatPeriodRange, localToday,
    currentSpent as computeCurrentSpent, needsFirstEntry, periodSpent,
} from '@/components/budget/spendingMetrics';
import { RecurringSection } from '@/components/budget/RecurringSection';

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
    const { value: emergencyMonthsRaw, isLoading: emergencyMonthsLoading } = useSetting('emergency_fund_target_months');
    const emergencyMonths = Number(emergencyMonthsRaw) > 0 ? Number(emergencyMonthsRaw) : DEFAULT_EMERGENCY_FUND_TARGET_MONTHS;

    const isLoading = budgetsLoading || incomeLoading || dashboardLoading || currentLoading || periodsLoading || emergencyMonthsLoading;
    const isError = budgetsError || incomeError || dashboardError || currentError || periodsError;
    const refreshAll = () => { refreshBudgets(); refreshIncome(); refreshDashboard(); refreshCurrent(); refreshPeriods(); };

    const [spendingDialog, setSpendingDialog] = useState<{ open: boolean; period: SpendingPeriod | null; isCurrent: boolean }>(
        { open: false, period: null, isCurrent: true },
    );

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
    const totalBudget = computeTotalBudget(categories);
    const deficit = totalIncome - totalBudget;
    const investmentRatio = computeInvestmentRatio(categories, totalIncome);
    const { fluidAssetsTotal, target: emergencyFundTarget, progress: emergencyFundProgress } =
        computeEmergencyFund(categories, dashboard?.assets ?? [], emergencyMonths);

    const spendingBudget = computeSpendingBudget(categories);
    const afterFixed = totalIncome - computeFixedBudget(categories);
    const currentEntry = spendingCurrent?.entry ?? null;
    const currentSpent = spendingCurrent ? computeCurrentSpent(spendingCurrent) : 0;
    const cardSource = spendingCurrent?.card_spent_source ?? 'manual';
    const periodStatus = spendingCurrent ? computePeriodStatus({
        periodStart: spendingCurrent.period_start, periodEnd: spendingCurrent.period_end,
        spendingBudget, spent: currentSpent, today: localToday(), reserved: spendingCurrent.recurring_pending,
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

    // Rendered in both the loading and loaded states, so the top of the page never moves.
    const header = (
        <div className="mb-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground mb-2">財務規劃</p>
            <h1 className="font-display text-2xl font-medium tracking-tight">預算規劃</h1>
        </div>
    );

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
                        <>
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
                                信用卡{cardSource === 'cards' && '（依卡片計算）'} {privateMoney(spendingCurrent.card_spent)} · 其他 {privateMoney(currentEntry?.other_spent ?? 0)}
                                {spendingCurrent.recurring_charged > 0 && <> · 固定扣款 {privateMoney(spendingCurrent.recurring_charged)}</>}
                                {spendingBudget > 0 && !periodStatus.overspent && <> · 本期預算剩 {privateMoney(periodStatus.remaining)}</>}
                                {spendingCurrent.recurring_pending > 0 && <>（已預留待扣 {privateMoney(spendingCurrent.recurring_pending)}）</>}
                            </p>
                        </>
                    )}

                    {closedPeriods.length > 0 && (
                        <div className="mt-6">
                            <h3 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground mb-3">過去幾期</h3>
                            <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                                {closedPeriods.map(p => {
                                    const spent = periodSpent(p);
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
                                                {p.card_spent_source === 'cards' && <span className="block text-[10px] font-normal text-muted-foreground">依信用卡計算</span>}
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
                            <p className="text-[11px] text-muted-foreground mt-1.5">以目前的預算與預期收入計算</p>
                        </div>
                    )}
                </section>
            )}

            {spendingCurrent && (
                <RecurringSection periodStart={spendingCurrent.period_start} periodEnd={spendingCurrent.period_end}
                    today={localToday()} fixedBudget={computeFixedBudget(categories)} />
            )}

            {/* ── 差額概覽 ─────────────────────────────── */}
            <section className="mb-8">
                <h2 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground mb-4">本月差額</h2>

                {/* Main diff row */}
                <div className="grid grid-cols-3 divide-x divide-border/50 mb-6">
                    <div className="pr-3 sm:pr-6">
                        <div className="text-[11px] text-muted-foreground mb-1.5">總收入</div>
                        <div className="font-display text-xl sm:text-2xl font-medium tabular-nums leading-none">
                            {privateMoney(totalIncome)}
                        </div>
                    </div>
                    <div className="px-3 sm:px-6">
                        <div className="text-[11px] text-muted-foreground mb-1.5">總預算</div>
                        <div className="font-display text-xl sm:text-2xl font-medium tabular-nums leading-none">
                            {privateMoney(totalBudget)}
                        </div>
                    </div>
                    <div className="pl-3 sm:pl-6">
                        <div className={cn('flex items-center gap-1.5 text-[11px] font-medium mb-1.5', deficitStatus.color)}>
                            <DeficitIcon className="w-3.5 h-3.5" />
                            {deficitStatus.label}
                        </div>
                        <div className={cn('font-display text-xl sm:text-2xl font-medium tabular-nums leading-none', deficitStatus.color)}>
                            {privateMoney(Math.abs(deficit))}
                        </div>
                    </div>
                </div>

                <p className="-mt-3 mb-6 text-[11px] text-muted-foreground tabular-nums">
                    固定收支之後剩 {privateMoney(afterFixed)}（總收入 − 固定生存預算）
                </p>

                {/* Secondary metrics */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-border bg-card px-4 py-3">
                        <div className="flex justify-between items-center mb-2">
                            <span className="text-xs text-muted-foreground">緊急預備金（{emergencyMonths} 個月）</span>
                            <span className="text-sm font-semibold tabular-nums">{emergencyFundProgress.toFixed(0)}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-foreground/70 rounded-full" style={{ width: `${emergencyFundProgress}%` }} />
                        </div>
                        <div className="flex justify-between text-[11px] text-muted-foreground mt-1.5 tabular-nums">
                            <span>流動資產 {privateMoney(fluidAssetsTotal)}</span>
                            <span>{isPrivacyMode ? '••••' : `目標 ${formatMoney(emergencyFundTarget)}`}</span>
                        </div>
                    </div>
                    <div className="rounded-2xl border border-border bg-card px-4 py-3">
                        <div className="flex justify-between items-center mb-2">
                            <span className="text-xs text-muted-foreground">投資佔比</span>
                            <span className={cn('text-sm font-semibold tabular-nums', investmentRatio >= INVESTMENT_RATIO_HEALTHY_THRESHOLD ? 'text-trend-up' : 'text-foreground')}>
                                {investmentRatio.toFixed(1)}%
                            </span>
                        </div>
                        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-foreground/70 rounded-full" style={{ width: `${Math.min(investmentRatio, 100)}%` }} />
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-1.5">
                            {investmentRatio >= INVESTMENT_RATIO_HEALTHY_THRESHOLD ? '投資佔比健康' : `建議投資比例至少 ${INVESTMENT_RATIO_HEALTHY_THRESHOLD}%`}
                        </div>
                    </div>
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

                {/* ── 預算類別 ──────────────────────────────── */}
                <div className="xl:col-span-2">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">預算類別</h2>
                        <button type="button" onClick={openAddBudget} className="-my-1 flex items-center gap-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
                            <Plus className="w-3.5 h-3.5" /> 新增類別
                        </button>
                    </div>

                    {categories.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-border px-4 py-12 text-center">
                            <p className="text-sm text-muted-foreground mb-3">尚無預算類別</p>
                            <Button variant="outline" onClick={openAddBudget}>新增第一筆預算</Button>
                        </div>
                    ) : (
                        <div className="space-y-8">
                            {MACRO_GROUPS.map(group => {
                                const groupCats = groupedBudgets[group];
                                if (!groupCats?.length) return null;
                                const groupTotal = groupCats.reduce((s, c) => s + c.budget_amount, 0);
                                const groupPct = totalBudget > 0 ? (groupTotal / totalBudget) * 100 : 0;

                                return (
                                    <div key={group}>
                                        <div className="flex items-center justify-between mb-3">
                                            <h3 className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">{GROUP_ZH[group]}</h3>
                                            <span className="text-xs text-muted-foreground tabular-nums">
                                                {privateMoney(groupTotal)}
                                                <span className="ml-1">({groupPct.toFixed(0)}%)</span>
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                            {groupCats.map(cat => {
                                                const colors = getColors(cat.color ?? null);
                                                return (
                                                    <button
                                                        type="button"
                                                        key={cat.id}
                                                        onClick={() => openEditBudget(cat)}
                                                        className="block w-full text-left rounded-2xl border border-border bg-card p-4 cursor-pointer hover:border-border/80 transition-colors group relative"
                                                    >
                                                        <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-60 transition-opacity">
                                                            <Pencil className="w-3 h-3 text-muted-foreground" />
                                                        </div>
                                                        <div className="flex items-center gap-2.5 mb-2.5">
                                                            <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0', colors.bg)}>
                                                                <AssetIcon icon={cat.icon || 'ShoppingBag'} className={cn('w-4 h-4', colors.text)} />
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <div className="text-sm font-semibold truncate">{cat.name}</div>
                                                                {cat.note && <div className="text-[10px] text-muted-foreground truncate">{cat.note}</div>}
                                                            </div>
                                                        </div>
                                                        <div className="font-display text-lg font-medium tabular-nums leading-none">
                                                            {privateMoney(cat.budget_amount)}
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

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
