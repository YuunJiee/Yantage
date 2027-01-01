"use client";

import { useState, useEffect } from "react";
import { mutate } from "swr";
import { Trash2 } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { useToast } from "@/components/ui/toast";
import { useFormSubmit } from "@/lib/useFormSubmit";
import { usePrivateMoney } from "@/lib/usePrivateMoney";
import { SWR_KEYS, useDashboard } from "@/lib/hooks";
import { toLocalIso } from "@/lib/utils";
import { updateSpendingCurrent, updateSpendingPeriod, deleteSpendingPeriod, createTransaction } from "@/lib/api";
import type { CardSpentSource, SpendingPeriod } from "@/lib/types";
import { formatPeriodRange, creditCards, assetBalance } from "./spendingMetrics";

interface SpendingDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The stored row being edited; null for a current period nobody has reported yet. */
    period: SpendingPeriod | null;
    /** The current period is written through /periods/current (creating its row); past ones by id, and can be deleted. */
    isCurrent: boolean;
    /** 'cards': card spend comes from the credit-card liabilities, so the sheet updates those instead (Revision 2). */
    cardSource: CardSpentSource;
}

const refreshSpending = () => Promise.all([
    mutate(SWR_KEYS.spendingCurrent), mutate(SWR_KEYS.spendingPeriods), mutate(SWR_KEYS.dashboard),
    mutate(SWR_KEYS.lastEndedPeriod),
]);

export function SpendingDialog({ open, onOpenChange, period, isCurrent, cardSource }: SpendingDialogProps) {
    const title = isCurrent || !period ? '更新本期支出' : `修改 ${formatPeriodRange(period.period_start, period.period_end)}`;
    return (
        <Sheet isOpen={open} onClose={() => onOpenChange(false)} title={title}>
            {/* Remounted on every open/close, so each opening starts from the stored values
                while the content still stays through the close animation. */}
            <SpendingForm key={String(open)} onOpenChange={onOpenChange} period={period} isCurrent={isCurrent} cardSource={cardSource} />
        </Sheet>
    );
}

function SpendingForm({ onOpenChange, period, isCurrent, cardSource }: Omit<SpendingDialogProps, 'open'>) {
    const { toast } = useToast();
    const privateMoney = usePrivateMoney();
    const { assets } = useDashboard();
    const cards = creditCards(assets);
    const fromCards = cardSource === 'cards';
    const editsCards = fromCards && isCurrent;

    const [card, setCard] = useState(period && !fromCards ? String(period.card_spent) : "");
    // monthly-review.md Revision 9: in the current period you add what you just spent; the total is kept for you.
    const existingOther = period?.other_spent ?? 0;
    const [otherMode, setOtherMode] = useState<'add' | 'total'>(isCurrent && existingOther > 0 ? 'add' : 'total');
    const adds = otherMode === 'add';
    const [other, setOther] = useState(!adds && existingOther ? String(existingOther) : "");
    const [showPlan, setShowPlan] = useState(!!period?.plan_funded);
    const [planFunded, setPlanFunded] = useState(period && period.plan_funded ? String(period.plan_funded) : "");
    const [owed, setOwed] = useState<Record<number, string>>(
        () => Object.fromEntries(cards.map(c => [c.id, String(assetBalance(c))])),
    );
    const [confirmDelete, setConfirmDelete] = useState(false);

    const cardValue = parseFloat(card);
    const otherInput = other === "" ? 0 : parseFloat(other);
    const otherValue = adds ? existingOther + otherInput : otherInput;
    const planFundedValue = planFunded === "" ? 0 : parseFloat(planFunded);
    const owedValid = cards.every(c => owed[c.id] === undefined || owed[c.id] === "" || parseFloat(owed[c.id]) >= 0);
    const isValid = otherInput >= 0 && otherValue >= 0 && planFundedValue >= 0 && (fromCards ? owedValid : card !== "" && cardValue >= 0);

    const { submit: handleSave, loading: saving, error: saveError } = useFormSubmit(async () => {
        if (!isValid) return;
        if (editsCards) {
            // Same set-balance adjustment QuickAdjust writes; the backend sums these into card spend.
            const date = toLocalIso();
            for (const c of cards) {
                const raw = owed[c.id];
                if (raw === undefined || raw === "") continue;
                const diff = parseFloat(raw) - assetBalance(c);
                if (diff !== 0) await createTransaction(c.id, { amount: diff, buy_price: c.current_price || 1, date });
            }
            await updateSpendingCurrent({ other_spent: otherValue, plan_funded: planFundedValue });
        } else {
            const data = fromCards
                ? { other_spent: otherValue, plan_funded: planFundedValue }
                : { card_spent: cardValue, other_spent: otherValue, plan_funded: planFundedValue };
            if (isCurrent) await updateSpendingCurrent(data);
            else if (period) await updateSpendingPeriod(period.id, data);
        }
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
        <form onSubmit={(e) => { e.preventDefault(); handleSave(); }} className="grid gap-4 py-4">
            {editsCards ? (
                cards.length === 0 ? (
                    <p className="text-sm text-muted-foreground">還沒有信用卡。到 資產 新增一個「信用卡」類型的負債。</p>
                ) : (
                    <div className="space-y-3">
                        {cards.map(c => (
                            <div key={c.id} className="space-y-2">
                                <Label htmlFor={`owed-${c.id}`}>{`${c.name}・目前總欠款`}</Label>
                                <MoneyInput id={`owed-${c.id}`} placeholder="0" value={owed[c.id] ?? ""} onChange={(e) => setOwed(o => ({ ...o, [c.id]: e.target.value }))} />
                            </div>
                        ))}
                        <p className="text-xs text-muted-foreground">銀行 App 裡的「已用額度」。繳卡費請用 ＋ → 繳卡費，不要在這裡扣。</p>
                    </div>
                )
            ) : fromCards ? (
                <div className="flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3 text-sm">
                    <span className="text-muted-foreground">信用卡（依卡片計算）</span>
                    <span className="tabular-nums font-medium">{privateMoney(period?.card_spent ?? 0)}</span>
                </div>
            ) : (
                <div className="space-y-2">
                    <Label htmlFor="spending-card">信用卡本期已刷</Label>
                    <MoneyInput id="spending-card" value={card} onChange={(e) => setCard(e.target.value)} />
                    <p className="text-xs text-muted-foreground">
                        {isCurrent ? '銀行 App 裡的未出帳金額；帳單出來後可改成帳單金額' : '這一期的帳單金額'}
                    </p>
                </div>
            )}
            <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                    <Label htmlFor="spending-other">其他支出</Label>
                    {isCurrent && existingOther > 0 && (
                        <button type="button" onClick={() => { setOtherMode(adds ? 'total' : 'add'); setOther(adds ? String(existingOther) : ''); }}
                            className="text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground">
                            {adds ? '改總額' : '改成加一筆'}
                        </button>
                    )}
                </div>
                <MoneyInput id="spending-other" value={other} onChange={(e) => setOther(e.target.value)} placeholder={adds ? '這次花了多少' : '0'} />
                <p className="text-xs text-muted-foreground tabular-nums">
                    {adds ? <>本期已記 {privateMoney(existingOther)}{otherInput > 0 && <> → <span className="font-medium text-foreground">{privateMoney(otherValue)}</span></>}</>
                        : '現金、轉帳等，不含固定扣款與存錢'}
                </p>
            </div>
            {showPlan ? (
                <div className="space-y-2">
                    <Label htmlFor="spending-plan-funded">其中由存錢計畫支付</Label>
                    <MoneyInput id="spending-plan-funded" value={planFunded} onChange={(e) => setPlanFunded(e.target.value)} placeholder="0" />
                    <p className="text-xs text-muted-foreground">例如旅費從存錢計畫出；這部分不算超支</p>
                </div>
            ) : (
                <button type="button" onClick={() => setShowPlan(true)}
                    className="justify-self-start text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground">
                    有些是從存錢計畫出的？
                </button>
            )}
            <SheetFooter className="justify-between">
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
            </SheetFooter>
        </form>
    );
}
