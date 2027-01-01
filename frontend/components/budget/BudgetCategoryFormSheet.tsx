'use client';

import { Trash2 } from 'lucide-react';
import { Sheet, SheetFooter } from '@/components/ui/sheet';
import { SPLIT_COLORS } from './IncomeSplitBar';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { ConfirmDelete } from '@/components/ui/confirm-delete';
import { IconPicker } from '@/components/IconPicker';
import { cn } from '@/lib/utils';
import { MACRO_GROUPS, GROUP_ZH } from './constants';

export interface BudgetFormState {
    name: string;
    icon: string;
    budget_amount: string;
    color: string;
    note: string;
    group_name: string;
}

interface BudgetCategoryFormSheetProps {
    isOpen: boolean;
    onClose: () => void;
    editingBudgetId: number | null;
    budgetForm: BudgetFormState;
    setBudgetForm: (form: BudgetFormState) => void;
    onSubmit: (e: React.FormEvent) => void;
    loading?: boolean;
    confirmDelete: boolean;
    setConfirmDelete: (v: boolean) => void;
    onDelete: () => void;
    deleting?: boolean;
}

export function BudgetCategoryFormSheet({
    isOpen,
    onClose,
    editingBudgetId,
    budgetForm,
    setBudgetForm,
    onSubmit,
    loading = false,
    confirmDelete,
    setConfirmDelete,
    onDelete,
    deleting = false,
}: BudgetCategoryFormSheetProps) {
    const amountValid = budgetForm.budget_amount !== ''
        && !isNaN(parseFloat(budgetForm.budget_amount))
        && parseFloat(budgetForm.budget_amount) >= 0;
    return (
        <Sheet
            isOpen={isOpen}
            onClose={onClose}
            title={editingBudgetId ? '編輯類別' : '新增類別'}
        >
            <form onSubmit={onSubmit} className="space-y-0">

                {/* ── 圖示 & 名稱 ──────────────────────────── */}
                <div className="pb-5">
                    <label htmlFor="budget-name" className="block text-sm font-medium text-foreground mb-3">名稱</label>
                    <div className="flex gap-3 items-end">
                        <IconPicker
                            value={budgetForm.icon}
                            onChange={(icon: string) => setBudgetForm({ ...budgetForm, icon })}
                            defaultIcon="ShoppingBag"
                            className="shrink-0 h-11 w-11 rounded-xl border-border"
                            iconClassName="w-5 h-5 text-foreground"
                        />
                        <Input id="budget-name"
                            placeholder="例如：食物、交通、娛樂"
                            value={budgetForm.name}
                            onChange={e => setBudgetForm({ ...budgetForm, name: e.target.value })}
                            required
                            className="flex-1"
                        />
                    </div>
                </div>

                {/* ── 預算金額 ──────────────────────────────── */}
                <div className="border-t border-border/20 py-5">
                    <label htmlFor="budget-amount" className="block text-sm font-medium text-foreground mb-3">每月預算</label>
                    <MoneyInput id="budget-amount"
                        className="tabular-nums"
                        value={budgetForm.budget_amount}
                        onChange={e => setBudgetForm({ ...budgetForm, budget_amount: e.target.value })}
                        required
                    />
                </div>

                {/* ── 大項分類 ──────────────────────────────── */}
                <div className="border-t border-border/20 py-5">
                    <p id="budget-group-label" className="text-sm font-medium text-foreground mb-3">分組</p>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="budget-group-label">
                        {MACRO_GROUPS.map(g => (
                            <button key={g} type="button" role="radio" aria-checked={budgetForm.group_name === g}
                                onClick={() => setBudgetForm({ ...budgetForm, group_name: g })}
                                className={cn(
                                    'flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium transition-colors',
                                    budgetForm.group_name === g
                                        ? 'bg-foreground text-background border-foreground'
                                        : 'bg-transparent border-border/60 hover:bg-muted text-muted-foreground hover:text-foreground'
                                )}>
                                <span className="h-2 w-2 rounded-full" style={{ background: SPLIT_COLORS[g as keyof typeof SPLIT_COLORS] }} aria-hidden />
                                {GROUP_ZH[g]}
                            </button>
                        ))}
                    </div>
                </div>

                {/* ── 備註 ─────────────────────────────────── */}
                <div className="border-t border-border/20 py-5">
                    <label htmlFor="budget-note" className="block text-sm font-medium text-foreground mb-3">備註（選填）</label>
                    <Input id="budget-note"
                        placeholder="例如：包含外食和買菜"
                        value={budgetForm.note}
                        onChange={e => setBudgetForm({ ...budgetForm, note: e.target.value })}
                    />
                </div>

                {/* ── 操作 ─────────────────────────────────── */}
                <SheetFooter className="justify-between">
                    {editingBudgetId ? (
                        confirmDelete ? (
                            <ConfirmDelete
                                onConfirm={onDelete}
                                onCancel={() => setConfirmDelete(false)}
                                loading={deleting}
                            />
                        ) : (
                            <button type="button" onClick={() => setConfirmDelete(true)} disabled={loading}
                                className="flex items-center gap-1.5 text-sm text-destructive/70 hover:text-destructive transition-colors">
                                <Trash2 className="w-3.5 h-3.5" />
                                刪除
                            </button>
                        )
                    ) : <span />}
                    <Button type="submit" disabled={loading || !amountValid}>
                        {loading ? (editingBudgetId ? '儲存中…' : '新增中…') : (editingBudgetId ? '儲存' : '新增')}
                    </Button>
                </SheetFooter>
            </form>
        </Sheet>
    );
}
