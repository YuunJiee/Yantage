"use client";

import { useState, useEffect } from "react";
import { mutate } from "swr";
import { Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { useToast } from "@/components/ui/toast";
import { useFormSubmit } from "@/lib/useFormSubmit";
import { SWR_KEYS } from "@/lib/hooks";
import { updateSpendingCurrent, updateSpendingPeriod, deleteSpendingPeriod } from "@/lib/api";
import type { SpendingPeriod } from "@/lib/types";
import { formatPeriodRange } from "./spendingMetrics";

interface SpendingDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The stored row being edited; null for a current period nobody has reported yet. */
    period: SpendingPeriod | null;
    /** The current period is written through /periods/current (creating its row); past ones by id, and can be deleted. */
    isCurrent: boolean;
}

const refreshSpending = () => Promise.all([mutate(SWR_KEYS.spendingCurrent), mutate(SWR_KEYS.spendingPeriods)]);

export function SpendingDialog({ open, onOpenChange, period, isCurrent }: SpendingDialogProps) {
    const title = isCurrent || !period ? '更新本期支出' : `修改 ${formatPeriodRange(period.period_start, period.period_end)}`;
    return (
        <Sheet isOpen={open} onClose={() => onOpenChange(false)} title={title}>
            {/* Remounted on every open/close, so each opening starts from the period's stored values
                while the content still stays through the close animation. */}
            <SpendingForm key={String(open)} onOpenChange={onOpenChange} period={period} isCurrent={isCurrent} />
        </Sheet>
    );
}

function SpendingForm({ onOpenChange, period, isCurrent }: Omit<SpendingDialogProps, 'open'>) {
    const { toast } = useToast();
    const [card, setCard] = useState(period ? String(period.card_spent) : "");
    const [other, setOther] = useState(period && period.other_spent ? String(period.other_spent) : "");
    const [confirmDelete, setConfirmDelete] = useState(false);

    const cardValue = parseFloat(card);
    const otherValue = other === "" ? 0 : parseFloat(other);
    const isValid = card !== "" && cardValue >= 0 && otherValue >= 0;

    const { submit: handleSave, loading: saving, error: saveError } = useFormSubmit(async () => {
        if (!isValid) return;
        const data = { card_spent: cardValue, other_spent: otherValue };
        if (isCurrent) await updateSpendingCurrent(data);
        else if (period) await updateSpendingPeriod(period.id, data);
        await refreshSpending();
        onOpenChange(false);
    });

    const { submit: handleDelete, loading: deleting, error: deleteError } = useFormSubmit(async () => {
        if (!period) return;
        await deleteSpendingPeriod(period.id);
        await refreshSpending();
        onOpenChange(false);
    });

    useEffect(() => {
        if (saveError) toast('儲存支出失敗', 'error');
    }, [saveError, toast]);

    useEffect(() => {
        if (deleteError) toast('刪除失敗', 'error');
    }, [deleteError, toast]);

    const loading = saving || deleting;

    return (
        <form
            onSubmit={(e) => { e.preventDefault(); handleSave(); }}
            className="grid gap-4 py-4"
        >
            <div className="space-y-2">
                <Label htmlFor="spending-card">信用卡本期已刷</Label>
                <MoneyInput id="spending-card" value={card} onChange={(e) => setCard(e.target.value)} />
                <p className="text-xs text-muted-foreground">
                    {isCurrent ? '銀行 App 裡的未出帳金額；帳單出來後可改成帳單金額' : '這一期的帳單金額'}
                </p>
            </div>
            <div className="space-y-2">
                <Label htmlFor="spending-other">其他支出</Label>
                <MoneyInput id="spending-other" value={other} onChange={(e) => setOther(e.target.value)} placeholder="0" />
                <p className="text-xs text-muted-foreground">轉帳房租、現金等；不含存錢與投資</p>
            </div>
            <div className="flex justify-between mt-2">
                {!isCurrent && period ? (
                    confirmDelete ? (
                        <ConfirmDelete onConfirm={() => handleDelete()} onCancel={() => setConfirmDelete(false)} loading={deleting} />
                    ) : (
                        <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)} disabled={loading} aria-label="刪除這一期"
                            className="px-3 text-destructive/70 hover:text-destructive hover:bg-transparent">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    )
                ) : <div />}
                <div className="space-x-2">
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>取消</Button>
                    <Button type="submit" disabled={loading || !isValid}>{saving ? '儲存中…' : '儲存'}</Button>
                </div>
            </div>
        </form>
    );
}
