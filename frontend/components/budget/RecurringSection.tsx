'use client';

import { useState } from 'react';
import { Plus, Check } from 'lucide-react';
import { useDashboard, useRecurringCharges } from '@/lib/hooks';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { cn } from '@/lib/utils';
import type { RecurringCharge } from '@/lib/types';
import { RecurringChargeDialog } from './RecurringChargeDialog';
import { chargeDateIn, isFinished, monthlyRecurringTotal, INTERVAL_LABELS } from './recurringMetrics';

const md = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const ym = (iso: string) => `${iso.slice(0, 4)}/${iso.slice(5, 7)}`;

function lastInstallmentMonth(c: RecurringCharge): string | null {
    if (!c.installments_total || !c.first_charge_date) return null;
    const d = new Date(+c.first_charge_date.slice(0, 4), +c.first_charge_date.slice(5, 7) - 1 + c.installments_total - 1, 1);
    return ym(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
}

/** 預算 page: 固定扣款 and 分期 (docs/specs/recurring-charges.md). */
export function RecurringSection({ periodStart, periodEnd, today, fixedBudget }: {
    periodStart: string; periodEnd: string; today: string; fixedBudget: number;
}) {
    const privateMoney = usePrivateMoney();
    const { charges } = useRecurringCharges();
    const { assets } = useDashboard();
    const [editing, setEditing] = useState<{ open: boolean; charge: RecurringCharge | null }>({ open: false, charge: null });
    const accountName = (id: number | null) => id === null ? '自己繳' : (assets.find(a => a.id === id)?.name ?? '—');
    const total = monthlyRecurringTotal(charges);

    return (
        <section className="mb-8" aria-labelledby="recurring-heading">
            <div className="flex items-center justify-between mb-3">
                <h2 id="recurring-heading" className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">固定扣款</h2>
                <button type="button" onClick={() => setEditing({ open: true, charge: null })}
                    className="-my-1 flex items-center gap-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
                    <Plus className="w-3.5 h-3.5" /> 新增
                </button>
            </div>
            {charges.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                    網路費、電信費、訂閱、分期……列在這裡，扣款前會提醒，也會先預留在「今天還能花」裡。
                </p>
            ) : (
                <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                    {charges.map(c => {
                        const date = chargeDateIn(c, periodStart, periodEnd);
                        const charged = date !== null && date <= today;
                        const finished = isFinished(c);
                        const off = !c.active || finished;
                        return (
                            <button key={c.id} type="button" onClick={() => setEditing({ open: true, charge: c })}
                                className={cn('flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors', off && 'opacity-50')}>
                                <span className="w-10 shrink-0 text-xs text-muted-foreground tabular-nums">{c.day_of_month} 號</span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium">{c.name}</span>
                                    <span className="block text-[11px] leading-snug text-muted-foreground">
                                        {accountName(c.pay_from_asset_id)}
                                        {(c.interval_months ?? 1) > 1 && ` · ${INTERVAL_LABELS[c.interval_months] ?? `每 ${c.interval_months} 個月`}`}
                                        {c.installments_total && (finished
                                            ? ' · 已繳完'
                                            : ` · 剩 ${c.remaining_installments} 期 · 剩餘 ${privateMoney(c.remaining_amount ?? 0)} · ${lastInstallmentMonth(c)} 繳完`)}
                                        {!c.active && ' · 暫停'}
                                    </span>
                                </span>
                                <span className="shrink-0 text-sm tabular-nums">{privateMoney(c.amount)}</span>
                                <span className="w-4 shrink-0" aria-label={charged && !off ? `本期已扣（${md(date!)}）` : undefined}>
                                    {charged && !off && <Check className="h-4 w-4 text-trend-up" aria-hidden />}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
            {charges.length > 0 && (
                <p className="text-[11px] text-muted-foreground mt-1.5 tabular-nums">
                    固定扣款平均每月 {privateMoney(total, '••••', { maximumFractionDigits: 0 })} · 固定支出預算 {privateMoney(fixedBudget)}
                </p>
            )}
            <RecurringChargeDialog open={editing.open} onOpenChange={(o) => setEditing(e => ({ ...e, open: o }))} charge={editing.charge} />
        </section>
    );
}
