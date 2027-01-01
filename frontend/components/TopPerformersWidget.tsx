'use client';

import { useState, useMemo } from 'react';
import { usePrivacy } from "@/components/PrivacyProvider";
import { TrendingUp, TrendingDown } from 'lucide-react';
import { cn, formatMoney } from "@/lib/utils";
import { useMarketIndices } from '@/lib/hooks';
import { assetDayChange, assetDayPct } from '@/components/dashboard/glance';
import type { Asset } from '@/lib/types';

interface TopPerformersWidgetProps {
    assets: Asset[];
}

type Span = 'today' | 'total';

/** 表現排行 with 今日／累計 and the 大盤 row (docs/specs/home-glance.md R2, R3). */
export function TopPerformersWidget({ assets }: TopPerformersWidgetProps) {
    const { isPrivacyMode } = usePrivacy();
    const indices = useMarketIndices();
    const [mode, setMode] = useState<'Winners' | 'Losers'>('Winners');
    const [span, setSpan] = useState<Span>('today');

    const rows = useMemo(() => {
        const candidates = assets
            .filter(a => a.include_in_net_worth !== false && (a.category === 'Stock' || a.category === 'Crypto'))
            .map(a => span === 'today'
                ? { asset: a, amount: assetDayChange(a), pct: assetDayPct(a) }
                : { asset: a, amount: a.roi ? (a.unrealized_pl ?? 0) : null, pct: a.roi ?? null })
            .filter((r): r is { asset: Asset; amount: number; pct: number | null } => r.amount !== null && r.amount !== 0);
        const sign = mode === 'Winners' ? 1 : -1;
        return candidates.filter(r => r.amount * sign > 0).sort((x, y) => (y.amount - x.amount) * sign).slice(0, 5);
    }, [assets, mode, span]);

    const toggle = (active: boolean) => cn('-my-1 flex items-center gap-1 py-1 text-xs font-medium transition-colors',
        active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground');

    return (
        <div>
            {indices.length > 0 && (
                <p className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums" aria-label="大盤">
                    {indices.map(i => (
                        <span key={i.symbol}>
                            <span className="text-muted-foreground">{i.label}</span>{' '}
                            <span className={cn('font-medium', i.change_pct >= 0 ? 'text-trend-up' : 'text-trend-down')}>
                                {i.change_pct >= 0 ? '+' : ''}{i.change_pct.toFixed(1)}%
                            </span>
                        </span>
                    ))}
                </p>
            )}
            <div className="flex items-center justify-between mb-3">
                <div className="flex gap-3" role="group" aria-label="期間">
                    <button type="button" onClick={() => setSpan('today')} aria-pressed={span === 'today'} className={toggle(span === 'today')}>今日</button>
                    <button type="button" onClick={() => setSpan('total')} aria-pressed={span === 'total'} className={toggle(span === 'total')}>累計</button>
                </div>
                <div className="flex gap-3">
                    <button type="button" onClick={() => setMode('Winners')} aria-pressed={mode === 'Winners'} className={toggle(mode === 'Winners')}>
                        <TrendingUp className="w-3 h-3" /> 獲利
                    </button>
                    <button type="button" onClick={() => setMode('Losers')} aria-pressed={mode === 'Losers'} className={toggle(mode === 'Losers')}>
                        <TrendingDown className="w-3 h-3" /> 虧損
                    </button>
                </div>
            </div>

            {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">尚無資料</p>
            ) : (
                <div className="divide-y divide-border/50">
                    {rows.map(({ asset, amount, pct }, index) => {
                        const isPositive = amount >= 0;
                        return (
                            <div key={asset.id} className="flex items-center gap-3 py-2.5">
                                <span className="w-4 text-xs text-muted-foreground tabular-nums shrink-0">{index + 1}</span>
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium text-foreground truncate">{asset.name}</div>
                                    <div className="text-[11px] text-muted-foreground uppercase tracking-wide">{asset.ticker}</div>
                                </div>
                                <div className="text-right shrink-0">
                                    <div className={cn('font-display text-[0.95rem] font-medium tabular-nums', isPositive ? 'text-trend-up' : 'text-trend-down')}>
                                        {isPrivacyMode ? '••••' : `${isPositive ? '+' : ''}${formatMoney(amount, { maximumFractionDigits: 0 })}`}
                                    </div>
                                    {pct !== null && (
                                        <div className={cn('text-[11px] font-medium tabular-nums', isPositive ? 'text-trend-up' : 'text-trend-down')}>
                                            {pct >= 0 && span === 'today' ? '+' : ''}{pct.toFixed(span === 'today' ? 2 : 1)}%
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
