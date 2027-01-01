'use client';

import { useState, useEffect } from 'react';
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from '@/components/ui/MoneyInput';
import { CustomSelect } from "@/components/ui/custom-select";
import { mutate } from 'swr';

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
            setAccountId(initialGoal.asset_id ? String(initialGoal.asset_id) : '');
        } else {
            setName('');
            setTargetAmount('');
            setTargetDate('');
            setStartDate('');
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
            target_date: targetDate || null,
            start_date: startDate || null,
            asset_id: accountId === NEW_ACCOUNT ? NEW_ACCOUNT : (accountId ? Number(accountId) : null),
        };

        submitGoal(payload);
    };

    // ----- Delete -----
    const handleDelete = () => submitDelete();

    const startAfterTarget = !!startDate && !!targetDate && startDate > targetDate;
    const isValid = !!targetAmount && parseFloat(targetAmount) > 0 && !startAfterTarget;

    return (
        <Sheet isOpen={isOpen} onClose={onClose} title={initialGoal ? '存錢計畫' : '新增存錢計畫'}>
            <form onSubmit={handleSubmit} className="space-y-0">

                {/* ── 基本資訊 ───────────────────────────── */}
                <div className="pb-5 space-y-4">
                    <label htmlFor="goal-name" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">目標名稱</label>
                    <Input id="goal-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        placeholder="例如：日本畢旅"
                        className="-mt-2"
                    />

                        <div className="space-y-1.5 mt-4">
                            <label htmlFor="goal-amount" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">目標金額（TWD）</label>
                            <MoneyInput id="goal-amount"
                                className="tabular-nums"
                                value={targetAmount}
                                onChange={(e) => setTargetAmount(e.target.value)}
                                required
                                placeholder="例如：40,000"
                            />
                        </div>

                            <div className="space-y-1.5 mt-4">
                                <label htmlFor="goal-date" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">想在什麼時候做到（選填）</label>
                                <Input id="goal-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                                <p className="text-[11px] text-muted-foreground">還沒決定就留空，會放在「想做的事」，先不算每期要存多少。</p>
                            </div>
                            {targetDate && (
                                <div className="space-y-1.5 mt-4">
                                    <label htmlFor="goal-start" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">從什麼時候開始存（選填）</label>
                                    <Input id="goal-start" type="date" value={startDate} max={targetDate} onChange={(e) => setStartDate(e.target.value)} />
                                    {startAfterTarget
                                        ? <p className="text-[11px] text-destructive">要在目標日期之前</p>
                                        : <p className="text-[11px] text-muted-foreground">留空就是現在；開始之前不算進本月計畫。</p>}
                                </div>
                            )}
                            <div className="space-y-1.5 mt-4">
                                <label htmlFor="goal-account" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">存在哪個帳戶</label>
                                <CustomSelect id="goal-account" value={accountId} onChange={setAccountId}
                                    options={[
                                        ...(initialGoal ? [] : [{ value: NEW_ACCOUNT, label: '新建一個帳戶（用計畫名稱）' }]),
                                        ...cashAccounts.map(a => ({ value: String(a.id), label: a.name })),
                                        { value: '', label: '先不連結' },
                                    ]} />
                            </div>
                </div>

                {/* ── 操作按鈕 ───────────────────────────── */}
                <div className="border-t border-border/20 pt-4 flex items-center justify-between">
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
                    {initialGoal && !confirmDelete && (
                        <Button type="button" variant="outline" onClick={() => toggleDone()} disabled={togglingDone} className="ml-auto mr-2">
                            {initialGoal.completed_at ? '重新開啟' : '完成'}
                        </Button>
                    )}
                    <Button type="submit" disabled={loading || !isValid}>
                        {loading ? '儲存中…' : (initialGoal ? '儲存' : '新增')}
                    </Button>
                </div>
            </form>
        </Sheet>
    );
}
