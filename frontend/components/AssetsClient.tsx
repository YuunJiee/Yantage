'use client';

import { useState } from 'react';
import Link from 'next/link';
import { SWRConfig } from 'swr';
import { Plus, Link as LinkIcon, ChevronRight, History } from 'lucide-react';
import { SWR_KEYS, useCategoryVisibility, useDashboard } from '@/lib/hooks';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { cn } from '@/lib/utils';
import { CATEGORY_ZH, DASHBOARD_CATEGORY_ORDER, POSITIVE_CATEGORIES } from '@/lib/constants';
import type { DashboardData } from '@/lib/types';
import { getAssetDisplayValue } from './AssetAccordion/helpers';
import { AssetAccordion } from './AssetAccordion';
import { AssetAllocationWidget } from './AssetAllocationWidget';
import { AddAssetDialog } from './AddAssetDialog';
import { IntegrationDialog } from './IntegrationDialog';

interface AssetsClientProps {
    /** Server-rendered initial data, so the list is in the first paint. */
    data: DashboardData;
    visibleCategoriesRaw?: string;
    /** Open state per category from the cookie; undefined when never set. */
    collapsedCategories?: string[];
}

export function AssetsClient({ visibleCategoriesRaw, ...rest }: AssetsClientProps) {
    const fallback: Record<string, unknown> = {};
    if (visibleCategoriesRaw !== undefined) {
        fallback[SWR_KEYS.setting('visible_categories')] = { key: 'visible_categories', value: visibleCategoriesRaw };
    }
    return (
        <SWRConfig value={{ fallback }}>
            <Assets {...rest} />
        </SWRConfig>
    );
}

/** 資產 tab: the asset list moved off the home page (docs/specs/navigation.md). */
function Assets({ data: initialData, collapsedCategories }: Omit<AssetsClientProps, 'visibleCategoriesRaw'>) {
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isIntegrationOpen, setIsIntegrationOpen] = useState(false);
    const [view, setView] = useState<'list' | 'chart'>('list');
    const { visibility } = useCategoryVisibility();
    const { dashboard } = useDashboard(initialData);
    const privateMoney = usePrivateMoney();
    const { assets } = dashboard ?? initialData;

    const categoryTotal = (cat: string) => assets
        .filter(a => a.category === cat && a.include_in_net_worth !== false)
        .reduce((sum, a) => sum + getAssetDisplayValue(a), 0);
    const totalPositive = POSITIVE_CATEGORIES.reduce((sum, cat) => sum + categoryTotal(cat), 0);
    const visibleOrder = DASHBOARD_CATEGORY_ORDER.filter(cat => visibility[cat] !== false);

    return (
        <div className="mx-auto max-w-2xl px-4 py-6 space-y-6">
            <div className="flex gap-2.5">
                <button
                    type="button"
                    onClick={() => setIsAddOpen(true)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-foreground py-3 text-sm font-medium text-background hover:opacity-85 active:scale-[0.98] transition-[opacity,transform]"
                >
                    <Plus className="h-4 w-4" aria-hidden /> 新增帳戶
                </button>
                <button
                    type="button"
                    onClick={() => setIsIntegrationOpen(true)}
                    className="flex items-center justify-center gap-2 rounded-xl border border-border/60 px-4 py-3 text-sm font-medium text-foreground/80 hover:bg-muted/60 hover:text-foreground transition-colors"
                >
                    <LinkIcon className="h-4 w-4" aria-hidden /> 串接
                </button>
            </div>

            <section>
                <div className="flex items-center justify-between px-1 mb-3">
                    <h1 className="text-xs font-semibold text-muted-foreground">
                        總資產 <span className="tabular-nums">{privateMoney(totalPositive)}</span>
                    </h1>
                    <div className="flex gap-1 rounded-lg border border-border/60 bg-muted/40 p-0.5">
                        {(['list', 'chart'] as const).map(v => (
                            <button
                                key={v}
                                type="button"
                                onClick={() => setView(v)}
                                aria-pressed={view === v}
                                className={cn(
                                    'rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-200',
                                    view === v ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {v === 'list' ? '明細' : '配置'}
                            </button>
                        ))}
                    </div>
                </div>

                {view === 'chart' ? (
                    <div className="rounded-2xl border border-border bg-card px-4 py-4">
                        <AssetAllocationWidget assets={assets} />
                    </div>
                ) : (
                    <div className="rounded-2xl border border-border bg-card px-4 divide-y divide-border/50">
                        {visibleOrder.map(category => {
                            const total = categoryTotal(category);
                            return (
                                <AssetAccordion
                                    key={category}
                                    category={category}
                                    title={CATEGORY_ZH[category] ?? category}
                                    totalAmount={total}
                                    assets={assets}
                                    onActionClick={category === 'Crypto' ? () => setIsIntegrationOpen(true) : undefined}
                                    actionIcon={<LinkIcon className="w-5 h-5" />}
                                    percentage={totalPositive > 0 ? Math.round((total / totalPositive) * 100) : 0}
                                    initialOpen={collapsedCategories === undefined ? undefined : !collapsedCategories.includes(category)}
                                />
                            );
                        })}
                    </div>
                )}
            </section>

            <Link href="/history" className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 hover:bg-muted/40 transition-colors">
                <span className="flex items-center gap-3">
                    <History className="h-4 w-4 text-muted-foreground" aria-hidden />
                    <span className="text-sm font-medium">歷史紀錄</span>
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground/50" aria-hidden />
            </Link>

            <AddAssetDialog isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} />
            <IntegrationDialog isOpen={isIntegrationOpen} onClose={() => setIsIntegrationOpen(false)} />
        </div>
    );
}
