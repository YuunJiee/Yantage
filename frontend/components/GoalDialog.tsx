'use client';

import { useState, useEffect } from 'react';
import { Sheet, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from '@/components/ui/MoneyInput';
import { CustomSelect } from "@/components/ui/custom-select";
import { mutate } from 'swr';
import { cn } from "@/lib/utils";
import { getAssetDisplayValue } from './AssetAccordion/helpers';

import { createGoal, updateGoal, deleteGoal, createAsset, setGoalCompleted } from '@/lib/api';
import { SWR_KEYS, useDashboard } from '@/lib/hooks';
import { useFormSubmit } from '@/lib/useFormSubmit';
import { ConfirmDelete } from '@/components/ui/confirm-delete';
import { useToast } from '@/components/ui/toast';
import { Trash2 } from 'lucide-react';
import type { Goal } from '@/lib/types';

// Savings plans only (goals.md Revision 1): 淨值目標 and 目標配置 are settings in the page gears.
/** Sentinel for 「新建一個帳戶」 in the account select (savings-plans.md UI). */
const NEW_ACCOUNT = 'new';

interface GoalDialogProps {
    isOpen: boolean;
    onClose: () => void;
    initialGoal?: Goal | null;
}

export function GoalDialog({ isOpen, onClose, initialGoal }: GoalDialogProps) {
    const { toast } = useToast();
    const { assets } = useDashboard();
    const cashAccounts = assets.filter(a => a.category === 'Fluid');
    const refreshGoals = () => {
        mutate(SWR_KEYS.goals);
        mutate(SWR_KEYS.dashboard);
    };
    const { submit: submitGoal, loading, error: goalError } = useFormSubmit(async (payload: Record<string, unknown>) => {
        if (payload.asset_id === NEW_ACCOUNT) {
            // A plan gets its own sub-account, named after it (the owner keeps one account per plan).
            const created = await createAsset({ name: String(payload.name), ticker: null, category: 'Fluid', sub_category: 'Cash', current_price: 1, icon: 'PiggyBank' });
            payload = { ...payload, asset_id: created.id };
        }
        if (initialGoal) {
            await updateGoal(initialGoal.id, payload);
        } else {
            await createGoal(payload as Parameters<typeof createGoal>[0]);
        }
        onClose();
        refreshGoals();
    });
    const { submit: submitDelete, loading: deleting, error: deleteError } = useFormSubmit(async () => {
        if (!initialGoal) return;
        await deleteGoal(initialGoal.id);
        onClose();
        refreshGoals();
    });
    const [confirmDelete, setConfirmDelete] = useState(false);

    useEffect(() => {
        if (goalError) toast(initialGoal ? '更新目標失敗' : '新增目標失敗', 'error');
    // Toast once per new error; the edited item only picks the wording.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [goalError, toast]);

    useEffect(() => {
        if (deleteError) toast('刪除目標失敗', 'error');
    }, [deleteError, toast]);

    const [targetDate, setTargetDate] = useState('');
    const [startDate, setStartDate] = useState('');
    // savings-plans.md Revision 3: save toward a date, or a fixed amount each month.
    const [mode, setMode] = useState<'date' | 'monthly'>('date');
    const [monthly, setMonthly] = useState('');
    const [accountId, setAccountId] = useState<string>(NEW_ACCOUNT);
    const { submit: toggleDone, loading: togglingDone } = useFormSubmit(async () => {
        if (!initialGoal) return;
        await setGoalCompleted(initialGoal.id, !initialGoal.completed_at);
        onClose();
        refreshGoals();
    });
    const [name, setName] = useState('');
    const [targetAmount, setTargetAmount] = useState('');

    useEffect(() => {
        if (initialGoal) {
            // Reset each time the sheet opens; it stays mounted while closed.
            setName(initialGoal.name || '');
            setTargetAmount(String(initialGoal.target_amount || ''));
            setTargetDate(initialGoal.target_date ?? '');
            setStartDate(initialGoal.start_date ?? '');
            setMode(!initialGoal.target_date && initialGoal.monthly_amount ? 'monthly' : 'date');
            setMonthly(initialGoal.monthly_amount ? String(initialGoal.monthly_amount) : '');
            setAccountId(initialGoal.asset_id ? String(initialGoal.asset_id) : '');
        } else {
            setName('');
            setTargetAmount('');
            setTargetDate('');
            setStartDate('');
            setMode('date');
            setMonthly('');
            setAccountId(NEW_ACCOUNT);
        }
    }, [initialGoal, isOpen]);

    // ----- Submit -----
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload = {
            name,
            target_amount: parseFloat(targetAmount),
            goal_type: 'SAVINGS',
            target_date: mode === 'date' ? (targetDate || null) : null,
            monthly_amount: mode === 'monthly' ? parseFloat(monthly) : null,
            start_date: (mode === 'date' ? targetDate : monthly) ? (startDate || null) : null,
            asset_id: accountId === NEW_ACCOUNT ? NEW_ACCOUNT : (accountId ? Number(accountId) : null),
        };

        submitGoal(payload);
    };

    // ----- Delete -----
    const handleDelete = () => submitDelete();

    const startAfterTarget = mode === 'date' && !!startDate && !!targetDate && startDate > targetDate;
    const monthlyValue = parseFloat(monthly);
    const isValid = name.trim() !== '' && !!targetAmount && parseFloat(targetAmount) > 0 && !startAfterTarget
        && (mode === 'date' || monthlyValue > 0);
    // Preview for 每月存固定金額: months to cover what the linked account doesn't hold yet.
    const linked = accountId && accountId !== NEW_ACCOUNT ? assets.find(a => String(a.id) === accountId) : undefined;
    const stillNeeded = Math.max((parseFloat(targetAmount) || 0) - (linked ? getAssetDisplayValue(linked) : 0), 0);
    const monthsNeeded = monthlyValue > 0 && stillNeeded > 0 ? Math.ceil(stillNeeded / monthlyValue) : null;
    const finishLabel = (() => {
        if (monthsNeeded === null) return null;
        const from = startDate ? new Date(`${startDate}T00:00:00`) : new Date();
        const d = new Date(from.getFullYear(), from.getMonth() + monthsNeeded - 1, 1);
        return `約 ${monthsNeeded} 個月，預計 ${d.getFullYear()}/${d.getMonth() + 1} 存到`;
    })();
    const hasPlan = mode === 'date' ? !!targetDate : monthlyValue > 0;

    return (
        <Sheet isOpen={isOpen} onClose={onClose} title={initialGoal ? '編輯存錢計畫' : '新增存錢計畫'}>
            <form onSubmit={handleSubmit} className="space-y-0">

                {/* ── 基本資訊 ───────────────────────────── */}
                <div className="pb-5 space-y-4">
                    <label htmlFor="goal-name" className="block text-sm font-medium text-foreground">名稱</label>
                    <Input id="goal-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        placeholder="例如：日本畢旅"
                        className="-mt-2"
                    />

                        <div className="space-y-1.5 mt-4">
                            <label htmlFor="goal-amount" className="block text-sm font-medium text-foreground">目標金額</label>
                            <MoneyInput id="goal-amount"
                                className="tabular-nums"
                                value={targetAmount}
                                onChange={(e) => setTargetAmount(e.target.value)}
                                required
                                placeholder="例如：40,000"
                            />
                        </div>

                            <div className="mt-4 space-y-3">
                                <div role="radiogroup" aria-label="怎麼存" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                                    {([['date', '到某天前存到'], ['monthly', '每月存固定金額']] as const).map(([m, label]) => (
                                        <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                                            className={cn('rounded-lg py-1.5 text-sm transition-colors', mode === m ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                {mode === 'date' ? (
                                    <div className="space-y-1.5">
                                        <label htmlFor="goal-date" className="block text-sm font-medium text-foreground">想在什麼時候做到（選填）</label>
                                        <Input id="goal-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                                        <p className="text-xs text-muted-foreground">還沒決定就留空，先放在「想做的事」。</p>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5">
                                        <label htmlFor="goal-monthly" className="block text-sm font-medium text-foreground">每月存多少</label>
                                        <MoneyInput id="goal-monthly" className="tabular-nums" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="例如：3,000" />
                                        {finishLabel && <p className="text-xs font-medium text-foreground">{finishLabel}</p>}
                                    </div>
                                )}
                            </div>
                            {hasPlan && (
                                <div className="space-y-1.5 mt-4">
                                    <label htmlFor="goal-start" className="block text-sm font-medium text-foreground">從什麼時候開始存（選填）</label>
                                    <Input id="goal-start" type="date" value={startDate} max={mode === 'date' ? targetDate : undefined} onChange={(e) => setStartDate(e.target.value)} />
                                    {startAfterTarget
                                        ? <p className="text-xs text-destructive">要在目標日期之前</p>
                                        : <p className="text-xs text-muted-foreground">留空就是現在；開始之前不算進本月計畫。</p>}
                                </div>
                            )}
                            <div className="space-y-1.5 mt-4">
                                <label htmlFor="goal-account" className="block text-sm font-medium text-foreground">存在哪個帳戶</label>
                                <CustomSelect id="goal-account" value={accountId} onChange={setAccountId}
                                    options={[
                                        ...(initialGoal ? [] : [{ value: NEW_ACCOUNT, label: '新建一個帳戶（用計畫名稱）' }]),
                                        ...cashAccounts.map(a => ({ value: String(a.id), label: a.name })),
                                        { value: '', label: '先不連結' },
                                    ]} />
                            </div>
                </div>

                {/* ── 操作按鈕 ───────────────────────────── */}
                {initialGoal && !confirmDelete && (
                    <button type="button" onClick={() => toggleDone()} disabled={togglingDone}
                        className="mt-5 text-sm font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground">
                        {initialGoal.completed_at ? '重新開啟計畫' : '標記為已達成'}
                    </button>
                )}
                <SheetFooter className="justify-between">
                    {initialGoal ? (
                        confirmDelete ? (
                            <ConfirmDelete
                                onConfirm={handleDelete}
                                onCancel={() => setConfirmDelete(false)}
                                loading={deleting}
                            />
                        ) : (
                            <button type="button" onClick={() => setConfirmDelete(true)}
                                className="-my-1 py-1 flex items-center gap-1.5 text-sm text-destructive/70 hover:text-destructive transition-colors">
                                <Trash2 className="w-3.5 h-3.5" />
                                刪除
                            </button>
                        )
                    ) : <span />}
                    <Button type="submit" disabled={loading || !isValid}>
                        {loading ? (initialGoal ? '儲存中…' : '新增中…') : (initialGoal ? '儲存' : '新增')}
                    </Button>
                </SheetFooter>
            </form>
        </Sheet>
    );
}
