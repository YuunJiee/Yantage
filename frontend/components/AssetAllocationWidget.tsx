'use client';

import { useState, useMemo } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { usePrivacy } from "@/components/PrivacyProvider";
import { cn, formatMoney } from "@/lib/utils";
import type { Asset } from '@/lib/types';
import { CATEGORY_ZH, CATEGORY_CSS_VARS, getSubCategoryLabel } from '@/lib/constants';
import { getAssetDisplayValue } from './AssetAccordion/helpers';

const CHART_THEMES: Record<string, string[]> = {
    'Morandi': ['#A4C3B2', '#E0D5C3', '#D4A59A', '#8199A6', '#8ABF9E', '#C5AFA5'],
};

interface AssetAllocationWidgetProps {
    assets: Asset[];
}

export function AssetAllocationWidget({ assets }: AssetAllocationWidgetProps) {
    const { isPrivacyMode } = usePrivacy();
    const [viewMode, setViewMode] = useState<'Category' | 'SubCategory'>('Category');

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

    const totalValue = data.reduce((acc, curr) => acc + curr.value, 0);
    const legendHeight = Math.max(50, Math.ceil(data.length / 3) * 30 + 20);
    const containerHeight = Math.min(Math.max(420, 360 + legendHeight), 700);
    const colors = CHART_THEMES['Morandi'];

    const getTranslatedName = (name: string) =>
        viewMode === 'SubCategory' ? getSubCategoryLabel(name) : (CATEGORY_ZH[name] ?? name);

    return (
        <div>
            <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold text-muted-foreground">
                    資產配置
                </h2>
                <div className="flex gap-3">
                    {(['Category', 'SubCategory'] as const).map(m => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => setViewMode(m)}
                            aria-pressed={viewMode === m}
                            className={cn('-my-1 py-1 text-xs font-medium transition-colors',
                                viewMode === m ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            {m === 'Category' ? '類別' : '子類別'}
                        </button>
                    ))}
                </div>
            </div>

            <div style={{ width: '100%', height: containerHeight, minHeight: containerHeight, overflow: 'hidden' }}>
                {totalValue === 0 ? (
                    <div className="h-full w-full flex items-center justify-center text-sm text-muted-foreground">
                        尚無資料
                    </div>
                ) : (
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                        <PieChart margin={{ top: 0, right: 0, bottom: 20, left: 0 }}>
                            <Pie
                                data={data}
                                cx="50%"
                                cy="45%"
                                innerRadius={95}
                                outerRadius={130}
                                paddingAngle={2}
                                dataKey="value"
                            >
                                {data.map((entry, index) => {
                                    let fillColor = colors[index % colors.length];
                                    if (viewMode === 'Category') {
                                        const semantic = CATEGORY_CSS_VARS[entry.name];
                                        if (semantic) fillColor = semantic;
                                    }
                                    return (
                                        <Cell key={`cell-${index}`} fill={fillColor} stroke="var(--background)" strokeWidth={2} />
                                    );
                                })}
                            </Pie>
                            <Tooltip
                                formatter={(value, name) => {
                                    if (isPrivacyMode) return ['••••', getTranslatedName(String(name ?? ''))];
                                    const v = Number(value ?? 0);
                                    const percent = totalValue ? (v / totalValue * 100).toFixed(1) : 0;
                                    return [
                                        `${formatMoney(v, { maximumFractionDigits: 0 })} (${percent}%)`,
                                        getTranslatedName(String(name ?? ''))
                                    ];
                                }}
                                contentStyle={{ borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--foreground)', fontSize: '12px' }}
                            />
                            <Legend
                                verticalAlign="bottom"
                                height={legendHeight}
                                iconType="circle"
                                layout="horizontal"
                                align="center"
                                wrapperStyle={{ paddingTop: '20px' }}
                                formatter={(value) => (
                                    <span className="mr-2 text-muted-foreground text-xs font-medium">{getTranslatedName(value)}</span>
                                )}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                )}
            </div>
        </div>
    );
}
