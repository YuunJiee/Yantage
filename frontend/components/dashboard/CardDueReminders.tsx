'use client';

import { useState } from 'react';
import { CreditCard, CalendarClock } from 'lucide-react';
import { useDashboard, useRecurringCharges, useSetting } from '@/lib/hooks';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { upcomingCharges } from '@/components/budget/recurringMetrics';
import { cn } from '@/lib/utils';
import { CardPaymentDialog } from '@/components/budget/CardPaymentDialog';
import { localToday } from '@/components/budget/spendingMetrics';
import { billToPay, cardDueReminders, unmarkedPayments, type CardReminder } from './cardReminders';
import { MarkPaidSheet } from './MarkPaidSheet';

function when(r: CardReminder): string {
    if (r.daysUntil > 0) return `還有 ${r.daysUntil} 天`;
    if (r.daysUntil === 0) return '今天繳款';
    return `已逾期 ${-r.daysUntil} 天`;
}

const shortDate = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;

/** Under the spending line: 「中信卡 1/25 繳款 · 還有 3 天」 (card-due-reminder.md)
 *  and 「3 天後：中華電信 $599」 (recurring-charges.md R6). */
export function CardDueReminders() {
    const { assets } = useDashboard();
    const { charges } = useRecurringCharges();
    const privateMoney = usePrivateMoney();
    const { value: trackingSince } = useSetting('card_tracking_since');
    const [payingCard, setPayingCard] = useState<number | null>(null);
    const [marking, setMarking] = useState<CardReminder | null>(null);
    const today = localToday();
    const reminders = cardDueReminders(assets, today);
    const upcoming = upcomingCharges(charges, today);
    if (reminders.length === 0 && upcoming.length === 0) return null;

    return (
        <section aria-label="提醒" className="space-y-1">
            {reminders.map(r => { const bill = billToPay(r.asset, r.dueDate, today, trackingSince); return (
                <div key={r.asset.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <button type="button" onClick={() => setPayingCard(r.asset.id)}
                        className={cn('flex items-center gap-1.5 text-sm hover:text-foreground transition-colors',
                            r.daysUntil < 0 ? 'text-amber-700' : 'text-muted-foreground')}>
                        <CreditCard className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        {r.asset.name} {shortDate(r.dueDate)} 繳款{bill ? ` · 應繳 ${privateMoney(bill, '••••', { maximumFractionDigits: 0 })}` : ''} · {when(r)}
                    </button>
                    {unmarkedPayments(r.asset, r.dueDate).length > 0 && (
                        <button type="button" onClick={() => setMarking(r)}
                            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
                            已經繳過了？
                        </button>
                    )}
                </div>
            ); })}
            {upcoming.map(u => (
                <p key={`rc-${u.charge.id}`} className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {u.daysUntil === 0 ? '今天' : u.daysUntil === 1 ? '明天' : `${u.daysUntil} 天後`}：{u.charge.name} {privateMoney(u.charge.amount)}
                </p>
            ))}
            <MarkPaidSheet card={marking?.asset ?? null} dueDate={marking?.dueDate ?? ''}
                payments={marking ? unmarkedPayments(marking.asset, marking.dueDate) : []} onClose={() => setMarking(null)}
                onPayInstead={() => { const id = marking?.asset.id ?? null; setMarking(null); setPayingCard(id); }} />
            <CardPaymentDialog open={payingCard !== null} onOpenChange={(o) => !o && setPayingCard(null)} cardId={payingCard ?? undefined} />
        </section>
    );
}
