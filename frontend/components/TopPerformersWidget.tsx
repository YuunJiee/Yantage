'use client';

import { useState, useMemo } from 'react';
import { usePrivacy } from "@/components/PrivacyProvider";
import { TrendingUp, TrendingDown } from 'lucide-react';
import { cn, formatMoney } from "@/lib/utils";
import type { Asset } from '@/lib/types';

interface TopPerformersWidgetProps {
    assets: Asset[];
}

export function TopPerformersWidget({ assets }: TopPerformersWidgetProps) {
    const { isPrivacyMode } = usePrivacy();
    const [mode, setMode] = useState<'Winners' | 'Losers'>('Winners');

    const sortedAssets = useMemo(() => {
        const candidates = assets.filter(a =>
            a.include_in_net_worth !== false &&
            (a.category === 'Stock' || a.category === 'Crypto') &&
            (a.roi !== undefined && a.roi !== 0)
        );
        if (mode === 'Winners') {
            return candidates.filter(a => (a.unrealized_pl || 0) > 0)
                .sort((a, b) => (b.unrealized_pl || 0) - (a.unrealized_pl || 0)).slice(0, 5);
        }
        return candidates.filter(a => (a.unrealized_pl || 0) < 0)
            .sort((a, b) => (a.unrealized_pl || 0) - (b.unrealized_pl || 0)).slice(0, 5);
    }, [assets, mode]);

    return (
        <div>
            <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold text-muted-foreground">
                    表現排行
                </h2>
                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={() => setMode('Winners')}
                        aria-pressed={mode === 'Winners'}
                        className={cn('-my-1 flex items-center gap-1 py-1 text-xs font-medium transition-colors',
                            mode === 'Winners' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <TrendingUp className="w-3 h-3" /> 獲利
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode('Losers')}
                        aria-pressed={mode === 'Losers'}
                        className={cn('-my-1 flex items-center gap-1 py-1 text-xs font-medium transition-colors',
                            mode === 'Losers' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <TrendingDown className="w-3 h-3" /> 虧損
                    </button>
                </div>
            </div>

            {sortedAssets.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">尚無資料</p>
            ) : (
                <div className="divide-y divide-border/50">
                    {sortedAssets.map((asset, index) => {
                        const pl = asset.unrealized_pl || 0;
                        const roi = asset.roi || 0;
                        const isPositive = pl >= 0;

                        return (
                            <div key={asset.id} className="flex items-center gap-3 py-2.5">
                                <span className="w-4 text-xs text-muted-foreground tabular-nums shrink-0">{index + 1}</span>
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium text-foreground truncate">{asset.name}</div>
                                    <div className="text-[11px] text-muted-foreground uppercase tracking-wide">{asset.ticker}</div>
                                </div>
                                <div className="text-right shrink-0">
                                    <div className={cn('font-display text-[0.95rem] font-medium tabular-nums', isPositive ? 'text-trend-up' : 'text-trend-down')}>
                                        {isPrivacyMode ? '••••' : `${isPositive ? '+' : ''}${formatMoney(pl, { maximumFractionDigits: 0 })}`}
                                    </div>
                                    <div className={cn('text-[11px] font-medium tabular-nums', isPositive ? 'text-trend-up' : 'text-trend-down')}>
                                        {roi.toFixed(1)}%
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
