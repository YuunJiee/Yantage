'use client';

import { useState, useEffect } from 'react';
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from '@/components/ui/MoneyInput';
import { CustomSelect } from "@/components/ui/custom-select";
import { mutate } from 'swr';
import { cn } from "@/lib/utils";

import { createGoal, updateGoal, deleteGoal, createAsset, setGoalCompleted } from '@/lib/api';
import { SWR_KEYS, useDashboard } from '@/lib/hooks';
import { useFormSubmit } from '@/lib/useFormSubmit';
import { ConfirmDelete } from '@/components/ui/confirm-delete';
import { useToast } from '@/components/ui/toast';
import { Trash2 } from 'lucide-react';
import type { Goal } from '@/lib/types';
import { CATEGORY_ZH, POSITIVE_CATEGORIES } from '@/lib/constants';

type AllocationMap = Record<string, number>; // { Fluid: 20, Stock: 50, ... }
type GoalType = Goal['goal_type'];
/** Sentinel for 「新建一個帳戶」 in the account select (savings-plans.md UI). */
const NEW_ACCOUNT = 'new';

function parseAllocation(allocationData?: string): AllocationMap {
    if (!allocationData) return { Stock: 60, Fluid: 40 };
    try {
        const parsed = JSON.parse(allocationData);
        if (typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch { }
    // Legacy: plain category name string (pre-migration data)
    return { [allocationData]: 100 };
}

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
        mutate(SWR_KEYS.forecast);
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

    const [goalType, setGoalType] = useState<GoalType>('NET_WORTH');
    const [targetDate, setTargetDate] = useState('');
    const [accountId, setAccountId] = useState<string>(NEW_ACCOUNT);
    const { submit: toggleDone, loading: togglingDone } = useFormSubmit(async () => {
        if (!initialGoal) return;
        await setGoalCompleted(initialGoal.id, !initialGoal.completed_at);
        onClose();
        refreshGoals();
    });
    const [name, setName] = useState('');
    const [targetAmount, setTargetAmount] = useState('');
    // Allocation map: category -> target %
    const [allocation, setAllocation] = useState<AllocationMap>({ Stock: 60, Fluid: 20, Crypto: 20 });

    const goalTypes = [
        { value: 'NET_WORTH', label: 'FIRE / 淨值目標' },
        { value: 'ASSET_ALLOCATION', label: '資產配置目標' },
        { value: 'SAVINGS', label: '存錢計畫（出國、牙套…）' },
    ];

    useEffect(() => {
        if (initialGoal) {
            // Reset each time the sheet opens; it stays mounted while closed.
            setGoalType(initialGoal.goal_type || 'NET_WORTH');
            setName(initialGoal.name || '');
            setTargetAmount(String(initialGoal.target_amount || ''));
            setTargetDate(initialGoal.target_date ?? '');
            setAccountId(initialGoal.asset_id ? String(initialGoal.asset_id) : '');
            if (initialGoal.goal_type === 'ASSET_ALLOCATION') {
                setAllocation(parseAllocation(initialGoal.allocation_data));
            }
        } else {
            setGoalType('NET_WORTH');
            setName('');
            setTargetAmount('');
            setTargetDate('');
            setAccountId(NEW_ACCOUNT);
            setAllocation({ Stock: 60, Fluid: 20, Crypto: 20 });
        }
    }, [initialGoal, isOpen]);

    // ----- Allocation editor helpers -----
    const total = Object.values(allocation).reduce((s, v) => s + (v || 0), 0);
    const remaining = 100 - total;

    const setPercent = (category: string, value: number) => {
        setAllocation(prev => ({ ...prev, [category]: Math.max(0, Math.min(100, value)) }));
    };

    const addCategory = (cat: string) => {
        if (cat in allocation) return;
        setAllocation(prev => ({ ...prev, [cat]: 0 }));
    };

    const removeCategory = (cat: string) => {
        const next = { ...allocation };
        delete next[cat];
        setAllocation(next);
    };

    const availableToAdd = POSITIVE_CATEGORIES.filter(c => !(c in allocation));

    // ----- Submit -----
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (goalType === 'ASSET_ALLOCATION' && Math.abs(total - 100) > 0.01) return;

        const payload =
            goalType === 'SAVINGS'
                ? {
                    name,
                    target_amount: parseFloat(targetAmount),
                    goal_type: 'SAVINGS',
                    allocation_data: null,
                    target_date: targetDate || null,
                    asset_id: accountId === NEW_ACCOUNT ? NEW_ACCOUNT : (accountId ? Number(accountId) : null),
                }
                : goalType === 'NET_WORTH'
                ? {
                    name,
                    target_amount: parseFloat(targetAmount),
                    goal_type: 'NET_WORTH',
                    allocation_data: null,
                }
                : {
                    name,
                    target_amount: 100,
                    goal_type: 'ASSET_ALLOCATION',
                    allocation_data: JSON.stringify(allocation),
                };

        submitGoal(payload);
    };

    // ----- Delete -----
    const handleDelete = () => submitDelete();

    const isAllocation = goalType === 'ASSET_ALLOCATION';
    const isValid = isAllocation ? Math.abs(total - 100) <= 0.01 : !!targetAmount && parseFloat(targetAmount) > 0;

    return (
        <Sheet isOpen={isOpen} onClose={onClose} title={initialGoal ? '更新財務目標' : '設定財務目標'}>
            <form onSubmit={handleSubmit} className="space-y-0">

                {/* ── 目標類型 ──────────────────────────── */}
                <div className="pb-5">
                    <label htmlFor="goal-type" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground mb-3">目標類型</label>
                    <CustomSelect id="goal-type"
                        value={goalType}
                        onChange={(v) => setGoalType(v as GoalType)}
                        options={goalTypes}
                        disabled={!!initialGoal}
                    />
                    {initialGoal && (
                        <p className="text-[11px] text-muted-foreground mt-1.5">
                            目標類型建立後無法變更，如需改變類型請刪除後重新建立。
                        </p>
                    )}
                </div>

                {/* ── 基本資訊 ───────────────────────────── */}
                <div className="border-t border-border/20 py-5 space-y-4">
                    <label htmlFor="goal-name" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">目標名稱</label>
                    <Input id="goal-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        placeholder={isAllocation ? '例如：平衡型配置' : goalType === 'SAVINGS' ? '例如：日本畢旅' : '例如：FIRE 2030'}
                        className="-mt-2"
                    />

                    {!isAllocation && (
                        <div className="space-y-1.5 mt-4">
                            <label htmlFor="goal-amount" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">目標金額（TWD）</label>
                            <MoneyInput id="goal-amount"
                                className="tabular-nums"
                                value={targetAmount}
                                onChange={(e) => setTargetAmount(e.target.value)}
                                required
                                placeholder={goalType === 'SAVINGS' ? '例如：40,000' : '例如：30,000,000'}
                            />
                        </div>
                    )}

                    {goalType === 'SAVINGS' && (
                        <>
                            <div className="space-y-1.5 mt-4">
                                <label htmlFor="goal-date" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">想在什麼時候做到（選填）</label>
                                <Input id="goal-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                                <p className="text-[11px] text-muted-foreground">還沒決定就留空，會放在「想做的事」，先不算每期要存多少。</p>
                            </div>
                            <div className="space-y-1.5 mt-4">
                                <label htmlFor="goal-account" className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">存在哪個帳戶</label>
                                <CustomSelect id="goal-account" value={accountId} onChange={setAccountId}
                                    options={[
                                        ...(initialGoal ? [] : [{ value: NEW_ACCOUNT, label: '新建一個帳戶（用計畫名稱）' }]),
                                        ...cashAccounts.map(a => ({ value: String(a.id), label: a.name })),
                                        { value: '', label: '先不連結' },
                                    ]} />
                                <p className="text-[11px] text-muted-foreground">進度就是這個帳戶的餘額。</p>
                            </div>
                        </>
                    )}
                </div>

                {/* ── 配置編輯器 ─────────────────────────── */}
                {isAllocation && (
                    <div className="border-t border-border/20 py-5 space-y-3">
                        <div className="flex items-center justify-between">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">目標配置</p>
                            <span className={cn(
                                'font-display text-sm font-medium tabular-nums',
                                Math.abs(total - 100) <= 0.01 ? 'text-trend-up' : 'text-destructive'
                            )}>
                                {total.toFixed(0)}%
                            </span>
                        </div>

                        <div className="space-y-2">
                            {Object.entries(allocation).map(([cat, pct]) => (
                                <div key={cat} className="flex items-center gap-3">
                                    <span className="w-20 text-sm text-muted-foreground shrink-0">{CATEGORY_ZH[cat] ?? cat}</span>
                                    <div className="relative flex-1">
                                        <Input
                                            type="number" min="0" max="100" step="1"
                                            value={pct}
                                            onChange={(e) => setPercent(cat, Number(e.target.value))}
                                            aria-label={`${CATEGORY_ZH[cat] ?? cat} 目標百分比`}
                                            className="tabular-nums text-right pr-7 h-9 w-full"
                                        />
                                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/60 text-sm pointer-events-none">%</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => removeCategory(cat)}
                                        disabled={Object.keys(allocation).length <= 1}
                                        className="shrink-0 text-muted-foreground/40 hover:text-destructive transition-colors disabled:opacity-20"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            ))}
                        </div>

                        {availableToAdd.length > 0 && (
                            <div className="flex gap-1.5 flex-wrap pt-1">
                                {availableToAdd.map(cat => (
                                    <button key={cat} type="button" onClick={() => addCategory(cat)}
                                        className="text-[11px] px-2.5 py-1 rounded-lg border border-dashed border-border/60 text-muted-foreground hover:border-primary hover:text-foreground transition-colors">
                                        + {CATEGORY_ZH[cat] ?? cat}
                                    </button>
                                ))}
                            </div>
                        )}

                        {Math.abs(total - 100) > 0.01 && (
                            <p className="text-[11px] text-destructive">
                                {remaining > 0 ? `還差 ${remaining.toFixed(0)}% 未分配` : '總計超過 100%，請調整。'}
                            </p>
                        )}
                    </div>
                )}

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
                    {initialGoal?.goal_type === 'SAVINGS' && !confirmDelete && (
                        <Button type="button" variant="outline" onClick={() => toggleDone()} disabled={togglingDone} className="ml-auto mr-2">
                            {initialGoal.completed_at ? '重新開啟' : '完成'}
                        </Button>
                    )}
                    <Button type="submit" disabled={loading || !isValid}>
                        {loading ? '儲存中…' : (initialGoal ? '更新目標' : '設定目標')}
                    </Button>
                </div>
            </form>
        </Sheet>
    );
}
