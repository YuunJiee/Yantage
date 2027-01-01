'use client';

import { useState } from 'react';
import { CreditCard } from 'lucide-react';
import { useDashboard } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { CardPaymentDialog } from '@/components/budget/CardPaymentDialog';
import { localToday } from '@/components/budget/spendingMetrics';
import { cardDueReminders, type CardReminder } from './cardReminders';

function when(r: CardReminder): string {
    if (r.daysUntil > 0) return `還有 ${r.daysUntil} 天`;
    if (r.daysUntil === 0) return '今天繳款';
    return `已逾期 ${-r.daysUntil} 天`;
}

const shortDate = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;

/** 「中信卡 1/25 繳款 · 還有 3 天」 under the spending line (docs/specs/card-due-reminder.md). */
export function CardDueReminders() {
    const { assets } = useDashboard();
    const [payingCard, setPayingCard] = useState<number | null>(null);
    const reminders = cardDueReminders(assets, localToday());
    if (reminders.length === 0) return null;

    return (
        <section aria-label="繳卡費提醒" className="space-y-1">
            {reminders.map(r => (
                <button key={r.asset.id} type="button" onClick={() => setPayingCard(r.asset.id)}
                    className={cn('flex items-center gap-1.5 text-sm hover:text-foreground transition-colors',
                        r.daysUntil < 0 ? 'text-amber-700' : 'text-muted-foreground')}>
                    <CreditCard className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {r.asset.name} {shortDate(r.dueDate)} 繳款 · {when(r)}
                </button>
            ))}
            <CardPaymentDialog open={payingCard !== null} onOpenChange={(o) => !o && setPayingCard(null)} cardId={payingCard ?? undefined} />
        </section>
    );
}
