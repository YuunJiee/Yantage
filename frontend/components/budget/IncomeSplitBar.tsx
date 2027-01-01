'use client';

import { AlertCircle } from 'lucide-react';
import { usePrivateMoney } from '@/lib/usePrivateMoney';

/** Validated with the dataviz palette checks (light, #fff): CVD ΔE ≥ 10.3, normal ≥ 17.4 adjacent.
 *  Ochre and pink sit below 3:1 contrast, so every segment is also named in the legend below. */
export const SPLIT_COLORS = {
    Needs: '#3F9460', Wants: '#D2A23C', Growth: '#C0645A', Unassigned: '#9A9A96', Savings: '#2F7FB8', Plans: '#D9869F',
} as const;

export interface SplitSegment { key: keyof typeof SPLIT_COLORS; label: string; value: number }

/** How income is split: one stacked bar whose full length is income; the empty track is 自由結餘.
 *  Past income, the bar scales to the total and marks where income ends (budgets-income.md Revision 1). */
export function IncomeSplitBar({ income, segments, guides = [] }: {
    income: number; segments: SplitSegment[];
    /** Reference ticks as fractions of income, e.g. 0.5 for 必要 ≤ 50% (budgets-income.md Revision 2). */
    guides?: { at: number; label: string }[];
}) {
    const privateMoney = usePrivateMoney();
    const shown = segments.filter(s => s.value > 0);
    const used = shown.reduce((s, x) => s + x.value, 0);
    const scale = Math.max(income, used);
    if (scale <= 0) return null;
    const over = used - income;
    const pct = (v: number) => (v / scale) * 100;
    const ofIncome = (v: number) => income > 0 ? `${Math.round((v / income) * 100)}%` : '—';

    return (
        <figure className={guides.length ? 'mb-4 pt-3' : 'mb-4'} aria-label="收入分配">
            <div className="relative">
                <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-[4px] bg-muted">
                    {shown.map(s => (
                        <div key={s.key} title={`${s.label} ${privateMoney(s.value, '••••', { maximumFractionDigits: 0 })}（收入的 ${ofIncome(s.value)}）`}
                            className="h-full first:rounded-l-[4px] last:rounded-r-[4px]"
                            style={{ width: `${pct(s.value)}%`, background: SPLIT_COLORS[s.key] }} />
                    ))}
                </div>
                {over > 0 && (
                    <div className="absolute -top-1 -bottom-1 w-[2px] bg-foreground" style={{ left: `${pct(income)}%` }} aria-hidden />
                )}
                {income > 0 && guides.map(g => (
                    <div key={g.at} className="absolute -top-1.5 h-[calc(100%+0.75rem)] w-px bg-foreground/35" style={{ left: `${pct(income * g.at)}%` }} aria-hidden>
                        <span className="absolute -top-3.5 -translate-x-1/2 text-[9px] leading-none text-muted-foreground">{g.label}</span>
                    </div>
                ))}
            </div>
            <figcaption className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] tabular-nums">
                {shown.map(s => (
                    <span key={s.key} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: SPLIT_COLORS[s.key] }} aria-hidden />
                            {s.label}
                        </span>
                        <span>{ofIncome(s.value)}</span>
                    </span>
                ))}
                {over <= 0 && (
                    <span className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                            <span className="h-2 w-2 shrink-0 rounded-full border border-border bg-muted" aria-hidden />
                            自由結餘
                        </span>
                        <span>{ofIncome(income - used)}</span>
                    </span>
                )}
            </figcaption>
            {over > 0 && (
                <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-red-700">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden />
                    超出收入 {privateMoney(over, '••••', { maximumFractionDigits: 0 })}（黑線是收入）
                </p>
            )}
        </figure>
    );
}
