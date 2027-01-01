'use client';

import { mutate } from 'swr';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { updateTransaction } from '@/lib/api';
import { SWR_KEYS } from '@/lib/hooks';
import { useFormSubmit } from '@/lib/useFormSubmit';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import type { Asset } from '@/lib/types';

const md = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;

/** card-due-reminder.md Revision 1 R7: mark an earlier hand-typed decrease as the 繳卡費. */
export function MarkPaidSheet({ card, dueDate, payments, onClose, onPayInstead }: {
    card: Asset | null; dueDate: string; payments: NonNullable<Asset['transactions']>; onClose: () => void;
    /** None of these was the payment: record it as 繳卡費 instead. */
    onPayInstead?: () => void;
}) {
    const privateMoney = usePrivateMoney();
    const { submit, loading } = useFormSubmit(async (id: number) => {
        await updateTransaction(id, { is_transfer: true });
        await Promise.all([mutate(SWR_KEYS.dashboard), mutate(SWR_KEYS.spendingCurrent)]);
        onClose();
    });

    return (
        <Sheet isOpen={card !== null} onClose={onClose} title="已經繳過了？">
            <div className="space-y-4 py-2">
                <p className="text-sm text-muted-foreground">
                    {card?.name} {md(dueDate)} 這期手動調低過這些餘額，哪一筆是繳卡費？
                </p>
                <div className="rounded-2xl border border-border divide-y divide-border/50">
                    {payments.map(t => (
                        <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                            <span className="text-sm tabular-nums">{md(t.date.slice(0, 10))} · {privateMoney(-t.amount)}</span>
                            <Button type="button" variant="outline" className="h-9" disabled={loading} onClick={() => submit(t.id)}>是這筆</Button>
                        </div>
                    ))}
                </div>
                {onPayInstead && (
                    <button type="button" onClick={onPayInstead}
                        className="text-sm font-medium underline underline-offset-4 decoration-border hover:decoration-foreground">
                        都不是，去繳卡費
                    </button>
                )}
            </div>
        </Sheet>
    );
}
