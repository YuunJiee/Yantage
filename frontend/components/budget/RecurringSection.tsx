'use client';

import { Plus, Check } from 'lucide-react';
import { useDashboard } from '@/lib/hooks';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { cn } from '@/lib/utils';
import type { RecurringCharge } from '@/lib/types';
import { chargeDateIn, isFinished, monthlyRecurringTotal, INTERVAL_LABELS, GROUP_LABELS, groupOf, type ChargeGroup } from './recurringMetrics';

const md = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const ym = (iso: string) => `${iso.slice(0, 4)}/${iso.slice(5, 7)}`;
const KINDS: ChargeGroup[] = ['bill', 'subscription', 'installment'];

function lastInstallmentMonth(c: RecurringCharge): string | null {
    if (!c.installments_total || !c.first_charge_date) return null;
    const step = c.interval_months || 1;
    const d = new Date(+c.first_charge_date.slice(0, 4), +c.first_charge_date.slice(5, 7) - 1 + (c.installments_total - 1) * step, 1);
    return ym(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
}

/** 「固定扣款 平均每月 $X：週期性 $a · 訂閱 $b · 分期 $c」 + 新增 (recurring-charges.md Revision 6). */
export function RecurringSummary({ charges, onAdd }: { charges: RecurringCharge[]; onAdd: () => void }) {
    const privateMoney = usePrivateMoney();
    const money = (n: number) => privateMoney(n, '••••', { maximumFractionDigits: 0 });
    if (charges.length === 0) {
        return (
            <button type="button" onClick={onAdd}
                className="w-full rounded-2xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground hover:border-foreground/30 hover:text-foreground transition-colors">
                <Plus className="mx-auto mb-1 h-4 w-4" aria-hidden />
                新增固定扣款：電信、網路、訂閱、分期……扣款前會提醒，也會先預留在「今天還能花」裡。
            </button>
        );
    }
    const parts = KINDS.map(k => ({ k, total: monthlyRecurringTotal(charges.filter(c => groupOf(c) === k)) })).filter(p => p.total > 0);
    return (
        <section aria-label="固定扣款" className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
            <div className="min-w-0">
                <p className="text-sm font-medium">固定扣款 <span className="tabular-nums">平均每月 {money(monthlyRecurringTotal(charges))}</span></p>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                    {parts.map(p => `${GROUP_LABELS[p.k]} ${money(p.total)}`).join(' · ')}
                </p>
            </div>
            <button type="button" onClick={onAdd} aria-label="新增固定扣款"
                className="-my-1 flex shrink-0 items-center gap-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
                <Plus className="w-3.5 h-3.5" /> 新增
            </button>
        </section>
    );
}

/** One charge inside its budget group's card: day, account, kind tag, amount, ✓ once charged this period. */
export function RecurringRow({ charge: c, periodStart, periodEnd, today, onEdit }: {
    charge: RecurringCharge; periodStart?: string; periodEnd?: string; today: string; onEdit: () => void;
}) {
    const privateMoney = usePrivateMoney();
    const { assets } = useDashboard();
    const account = c.pay_from_asset_id === null ? '自己繳' : (assets.find(a => a.id === c.pay_from_asset_id)?.name ?? '—');
    const date = periodStart && periodEnd ? chargeDateIn(c, periodStart, periodEnd) : null;
    const finished = isFinished(c);
    const off = !c.active || finished;
    const charged = date !== null && date <= today && !off;
    const kind = groupOf(c);
    const tag = kind === 'installment'
        ? (finished ? '分期·已繳完' : `分期·剩 ${c.remaining_installments} 期`)
        : GROUP_LABELS[kind];

    return (
        <button type="button" onClick={onEdit}
            className={cn('flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors', off && 'opacity-50')}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-muted text-[11px] font-medium tabular-nums text-muted-foreground">
                {c.day_of_month}號
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{c.name}</span>
                    <span className="shrink-0 rounded-md bg-muted px-1.5 py-px text-[10px] text-muted-foreground">{tag}</span>
                </span>
                <span className="block text-[11px] leading-snug text-muted-foreground">
                    {account}
                    {(c.interval_months ?? 1) > 1 && ` · ${INTERVAL_LABELS[c.interval_months] ?? `每 ${c.interval_months} 個月`}`}
                    {kind === 'installment' && !finished && ` · 剩餘 ${privateMoney(c.remaining_amount ?? 0)} · ${lastInstallmentMonth(c)} 繳完`}
                    {!c.active && ' · 暫停'}
                </span>
            </span>
            <span className="shrink-0 text-sm tabular-nums">{privateMoney(c.amount)}</span>
            <span className="w-4 shrink-0" aria-label={charged ? `本期已扣（${md(date!)}）` : undefined}>
                {charged && <Check className="h-4 w-4 text-trend-up" aria-hidden />}
            </span>
        </button>
    );
}
