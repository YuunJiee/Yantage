import { useState, useEffect } from "react";
import { Sheet, SheetFooter } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateTransaction, deleteTransaction } from "@/lib/api";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { useToast } from "@/components/ui/toast";
import { toLocalIso } from "@/lib/utils";
import { Trash2 } from "lucide-react";

import type { Transaction } from '@/lib/types';

interface TransactionEditDialogProps {
    isOpen: boolean;
    onClose: () => void;
    transaction: Transaction | null;
    onSuccess: () => void;
}

export function TransactionEditDialog({ isOpen, onClose, transaction, onSuccess }: TransactionEditDialogProps) {
    const { toast } = useToast();
    const [date, setDate] = useState("");
    const [amount, setAmount] = useState("");
    const [price, setPrice] = useState("");
    const [loading, setLoading] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);

    useEffect(() => {
        if (transaction) {
            setDate(toLocalIso(new Date(transaction.date || new Date())));
            setAmount(transaction.amount?.toString() || "0");
            setPrice(transaction.buy_price?.toString() || "0");
        }
    }, [transaction]);

    const isValid = !!date && !isNaN(parseFloat(amount)) && !isNaN(parseFloat(price));

    const handleSave = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!transaction) return;
        setLoading(true);
        try {
            await updateTransaction(transaction.id, {
                date,
                amount: parseFloat(amount),
                buy_price: parseFloat(price)
            });
            onSuccess();
            onClose();
        } catch (error) {
            console.error("Failed to update transaction", error);
            toast('更新交易失敗', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!transaction) return;
        setLoading(true);
        try {
            await deleteTransaction(transaction.id);
            onSuccess();
            onClose();
        } catch (error) {
            console.error("Failed to delete transaction", error);
            toast('刪除交易失敗', 'error');
        } finally {
            setLoading(false);
        }
    };

    if (!transaction) return null;
    // Cash moves are stored at price 1; only priced holdings need a unit price.
    const isPriced = transaction.buy_price !== 1;

    return (
        <Sheet isOpen={isOpen} onClose={onClose} title="編輯交易">
            <form onSubmit={handleSave} className="space-y-0">

                {/* ── 日期 ────────────────────────────────── */}
                <div className="pb-5">
                    <label htmlFor="tx-date" className="block text-sm font-medium text-foreground mb-3">日期與時間</label>
                    <Input id="tx-date"
                        type="datetime-local"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                    />
                </div>

                {/* ── 數量 & 單價 ──────────────────────────── */}
                <div className="border-t border-border/20 py-5">
                    <div className={cn('grid gap-3', isPriced && 'grid-cols-2')}>
                        <div className="space-y-1.5">
                            <label htmlFor="tx-amount" className="block text-sm font-medium">{isPriced ? '數量' : '金額'}</label>
                            <div className="flex gap-2">
                                {/* iOS number keypads have no minus key. */}
                                <button type="button" onClick={() => setAmount(v => v.startsWith('-') ? v.slice(1) : `-${v}`)}
                                    className={cn('h-10 w-12 shrink-0 rounded-xl border text-xs font-medium',
                                        amount.startsWith('-') ? 'border-trend-down/40 text-trend-down' : 'border-trend-up/40 text-trend-up')}>
                                    {amount.startsWith('-') ? '減少' : '增加'}
                                </button>
                                <MoneyInput id="tx-amount"
                                    value={amount.replace(/^-/, '')}
                                    onChange={(e) => setAmount((amount.startsWith('-') ? '-' : '') + e.target.value.replace(/^-/, ''))}
                                    className="tabular-nums flex-1"
                                />
                            </div>
                        </div>
                        {isPriced && <div className="space-y-1.5">
                            <label htmlFor="tx-price" className="block text-sm font-medium">單價</label>
                            <MoneyInput id="tx-price"
                                value={price}
                                onChange={(e) => setPrice(e.target.value)}
                                className="tabular-nums"
                            />
                        </div>}
                    </div>
                </div>

                {/* ── 操作 ────────────────────────────────── */}
                <SheetFooter className="justify-between">
                    {confirmDelete ? (
                        <ConfirmDelete
                            onConfirm={handleDelete}
                            onCancel={() => setConfirmDelete(false)}
                            loading={loading}
                        />
                    ) : (
                        <button type="button" onClick={() => setConfirmDelete(true)} disabled={loading}
                            className="-my-1 py-1 flex items-center gap-1.5 text-sm text-destructive/70 hover:text-destructive transition-colors disabled:opacity-50">
                            <Trash2 className="w-3.5 h-3.5" />
                            刪除
                        </button>
                    )}
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" onClick={onClose} disabled={loading}>取消</Button>
                        <Button type="submit" disabled={loading || !isValid}>{loading ? '儲存中…' : '儲存'}</Button>
                    </div>
                </SheetFooter>
            </form>
        </Sheet>
    );
}
