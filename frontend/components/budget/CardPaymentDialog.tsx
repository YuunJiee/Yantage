"use client";

import { useState, useEffect } from "react";
import { mutate } from "swr";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { CustomSelect } from "@/components/ui/custom-select";
import { useToast } from "@/components/ui/toast";
import { useFormSubmit } from "@/lib/useFormSubmit";
import { usePrivateMoney } from "@/lib/usePrivateMoney";
import { SWR_KEYS, useDashboard } from "@/lib/hooks";
import { toLocalIso } from "@/lib/utils";
import { createCardPayment } from "@/lib/api";
import { creditCards, paymentSources, assetBalance } from "./spendingMetrics";

/** ＋ → 繳卡費: pays a card from a cash account as transfers, so it isn't spending (Revision 2). */
interface CardPaymentDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Preselects this card, e.g. from the due reminder. */
    cardId?: number;
}

export function CardPaymentDialog({ open, onOpenChange, cardId }: CardPaymentDialogProps) {
    return (
        <Sheet isOpen={open} onClose={() => onOpenChange(false)} title="繳卡費">
            <CardPaymentForm key={String(open)} onOpenChange={onOpenChange} initialCardId={cardId} />
        </Sheet>
    );
}

function CardPaymentForm({ onOpenChange, initialCardId }: { onOpenChange: (open: boolean) => void; initialCardId?: number }) {
    const { toast } = useToast();
    const privateMoney = usePrivateMoney();
    const { assets } = useDashboard();
    const cards = creditCards(assets);
    const sources = paymentSources(assets);
    const [cardId, setCardId] = useState(() => {
        const initial = cards.find(c => c.id === initialCardId) ?? cards[0];
        return initial ? String(initial.id) : "";
    });
    const [fromId, setFromId] = useState(sources[0] ? String(sources[0].id) : "");
    const [amount, setAmount] = useState("");
    const [date, setDate] = useState(toLocalIso());

    const value = parseFloat(amount);
    const isValid = cardId !== "" && fromId !== "" && value > 0;
    const card = cards.find(c => String(c.id) === cardId);

    const { submit, loading, error } = useFormSubmit(async () => {
        if (!isValid) return;
        await createCardPayment({ card_asset_id: Number(cardId), from_asset_id: Number(fromId), amount: value, date });
        await Promise.all([mutate(SWR_KEYS.dashboard), mutate(SWR_KEYS.spendingCurrent), mutate(SWR_KEYS.spendingPeriods)]);
        onOpenChange(false);
    });

    useEffect(() => {
        if (error) toast('繳卡費失敗', 'error');
    }, [error, toast]);

    if (cards.length === 0 || sources.length === 0) {
        return (
            <p className="py-4 text-sm text-muted-foreground">
                {cards.length === 0 ? '還沒有信用卡。到 資產 新增一個「信用卡」類型的負債。' : '還沒有可以扣款的現金帳戶。'}
            </p>
        );
    }

    return (
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid gap-4 py-4">
            <div className="space-y-2">
                <Label htmlFor="pay-card">信用卡</Label>
                <CustomSelect id="pay-card" value={cardId} onChange={setCardId}
                    options={cards.map(c => ({ value: String(c.id), label: c.name }))} />
                {card && <p className="text-xs text-muted-foreground tabular-nums">目前欠款 {privateMoney(assetBalance(card))}</p>}
            </div>
            <div className="space-y-2">
                <Label htmlFor="pay-from">從哪個帳戶扣</Label>
                <CustomSelect id="pay-from" value={fromId} onChange={setFromId}
                    options={sources.map(s => ({ value: String(s.id), label: s.name }))} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="pay-amount">繳款金額</Label>
                <MoneyInput id="pay-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
                <p className="text-xs text-muted-foreground">繳多少填多少；繳卡費不算支出</p>
            </div>
            <div className="space-y-2">
                <Label htmlFor="pay-date">日期</Label>
                <input id="pay-date" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2 mt-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>取消</Button>
                <Button type="submit" disabled={loading || !isValid}>{loading ? '儲存中…' : '儲存'}</Button>
            </div>
        </form>
    );
}
