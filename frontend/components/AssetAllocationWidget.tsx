'use client';

import { useState, useMemo } from 'react';
import { PieChart, Pie, Cell } from 'recharts';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { cn } from "@/lib/utils";
import type { Asset } from '@/lib/types';
import { CATEGORY_ZH, CATEGORY_CSS_VARS, getSubCategoryLabel } from '@/lib/constants';
import { getAssetDisplayValue } from './AssetAccordion/helpers';
import { useSetting } from '@/lib/hooks';
import { parseAllocationTargets } from '@/components/dashboard/glance';

const PALETTE = ['#A4C3B2', '#E0D5C3', '#D4A59A', '#8199A6', '#8ABF9E', '#C5AFA5'];
const SIZE = 132;

interface AssetAllocationWidgetProps {
    assets: Asset[];
    /** Tapping a category in 類別 view; the 資產 page scrolls to its list. */
    onSelectCategory?: (category: string) => void;
}

/** Compact allocation card above the asset list: donut with the total, and each slice's share (navigation.md Revision 2). */
export function AssetAllocationWidget({ assets, onSelectCategory }: AssetAllocationWidgetProps) {
    const privateMoney = usePrivateMoney();
    const [viewMode, setViewMode] = useState<'Category' | 'SubCategory'>('Category');
    const { value: targetsRaw } = useSetting('allocation_targets');
    const targets = viewMode === 'Category' ? parseAllocationTargets(targetsRaw) : {};

    const data = useMemo(() => {
        const map = new Map<string, number>();
        assets.forEach(asset => {
            if (asset.include_in_net_worth === false || asset.category === 'Liabilities') return;
            const key = viewMode === 'Category' ? (asset.category || 'Other') : (asset.sub_category || 'Other');
            map.set(key, (map.get(key) || 0) + getAssetDisplayValue(asset));
        });
        return Array.from(map.entries())
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value)
            .filter(item => item.value > 0);
    }, [assets, viewMode]);

    const total = data.reduce((acc, curr) => acc + curr.value, 0);
    const label = (name: string) => viewMode === 'SubCategory' ? getSubCategoryLabel(name) : (CATEGORY_ZH[name] ?? name);
    const color = (name: string, i: number) => (viewMode === 'Category' && CATEGORY_CSS_VARS[name]) || PALETTE[i % PALETTE.length];

    return (
        <div>
            <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold text-muted-foreground">資產配置</h2>
                <div className="flex gap-3">
                    {(['Category', 'SubCategory'] as const).map(m => (
                        <button key={m} type="button" onClick={() => setViewMode(m)} aria-pressed={viewMode === m}
                            className={cn('-my-1 py-1 text-xs font-medium transition-colors',
                                viewMode === m ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                            {m === 'Category' ? '類別' : '子類別'}
                        </button>
                    ))}
                </div>
            </div>

            {total === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">尚無資料</p>
            ) : (
                <div className="flex items-center gap-4">
                    <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }} aria-hidden>
                        <PieChart width={SIZE} height={SIZE}>
                            <Pie data={data} dataKey="value" cx="50%" cy="50%" innerRadius={44} outerRadius={64} paddingAngle={2}
                                startAngle={90} endAngle={-270} isAnimationActive={false}>
                                {data.map((entry, i) => <Cell key={entry.name} fill={color(entry.name, i)} stroke="var(--card)" strokeWidth={2} />)}
                            </Pie>
                        </PieChart>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-[10px] text-muted-foreground">總資產</span>
                            <span className="text-xs font-semibold tabular-nums">{privateMoney(total, '••••', { notation: 'compact' })}</span>
                        </div>
                    </div>
                    <ul className="min-w-0 flex-1 space-y-0.5">
                        {data.map((entry, i) => {
                            const clickable = viewMode === 'Category' && !!onSelectCategory;
                            const row = (
                                <>
                                    <span className="flex min-w-0 items-center gap-2">
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color(entry.name, i) }} />
                                        <span className="min-w-0 text-left">
                                            <span className="block truncate">{label(entry.name)}</span>
                                            {targets[entry.name] !== undefined && (
                                                // Off by more than 5 points is worth a look (same threshold the old allocation goal used).
                                                <span className={cn('block text-[10px]', Math.abs((entry.value / total) * 100 - targets[entry.name]) > 5 ? 'text-amber-700' : 'text-muted-foreground')}>
                                                    目標 {targets[entry.name]}%
                                                </span>
                                            )}
                                        </span>
                                    </span>
                                    <span className="shrink-0 tabular-nums">
                                        <span className="font-medium">{((entry.value / total) * 100).toFixed(0)}%</span>

                                        <span className="ml-1.5 text-muted-foreground">{privateMoney(entry.value, '••••', { notation: 'compact' })}</span>
                                    </span>
                                </>
                            );
                            return (
                                <li key={entry.name}>
                                    {clickable ? (
                                        <button type="button" onClick={() => onSelectCategory(entry.name)}
                                            className="-mx-1.5 flex w-[calc(100%+0.75rem)] items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-xs hover:bg-muted/60 transition-colors">
                                            {row}
                                        </button>
                                    ) : (
                                        <div className="flex items-center justify-between gap-2 py-1 text-xs">{row}</div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
        </div>
    );
}
