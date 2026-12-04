'use client';

import { useState, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { AssetActionDialog } from './AssetActionDialog';
import { AssetRowIcon } from './AssetAccordion/AssetRowIcon';
import { getAssetDisplayValue } from './AssetAccordion/helpers';
import { getSubCategoryLabel } from '@/lib/constants';
import { setCategoryCollapsed } from '@/lib/prefs';
import type { Asset, AssetGroup } from '@/lib/types';

const CATEGORY_DOT: Record<string, string> = {
    Fluid: 'bg-emerald-400',
    Crypto: 'bg-orange-400',
    Stock: 'bg-indigo-500',
    Fixed: 'bg-blue-400',
    Receivables: 'bg-amber-400',
    Liabilities: 'bg-red-400',
};

interface AssetAccordionProps {
    category: string;
    title: string;
    totalAmount: number;
    assets: Asset[];
    onActionClick?: () => void;
    actionIcon?: React.ReactNode;
    percentage?: number;
    /** Open state read from the cookie on the server; undefined when the cookie was never set. */
    initialOpen?: boolean;
}

export function AssetAccordion({ category, title, totalAmount, assets, onActionClick, actionIcon, percentage, initialOpen }: AssetAccordionProps) {
    const [isOpen, setIsOpen] = useState(initialOpen ?? true);
    const [isMounted, setIsMounted] = useState(false);
    const [expandedWeb3Groups, setExpandedWeb3Groups] = useState<Record<string, boolean>>({});
    const privateMoney = usePrivateMoney();

    const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
    const [dialogMode, setDialogMode] = useState<'history' | 'edit' | 'adjust'>('history');

    useEffect(() => {
        // One-time migration of open state saved before prefs moved to cookies.
        const legacyKey = `accordion_open_${category}`;
        const legacy = localStorage.getItem(legacyKey);
        localStorage.removeItem(legacyKey);
        if (initialOpen === undefined && legacy !== null) {
            setCategoryCollapsed(category, legacy !== 'true');
            // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time migration from localStorage, which only exists after hydration
            setIsOpen(legacy === 'true');
        }
        const t = setTimeout(() => setIsMounted(true), 100);
        return () => clearTimeout(t);
    }, [category, initialOpen]);

    const toggleOpen = () => {
        const newState = !isOpen;
        setIsOpen(newState);
        setCategoryCollapsed(category, !newState);
    };

    const handleCardClick = (asset: Asset) => {
        setSelectedAsset(asset);
        setDialogMode('history');
    };

    const handleCloseDialogs = () => setSelectedAsset(null);

    const categoryAssets = assets.filter(a => a.category === category);

    const groupedAssets = (() => {
        const web3Groups: Record<string, Asset[]> = {};
        const others: Asset[] = [];

        categoryAssets.forEach(asset => {
            if (asset.source === 'wallet') {
                const key = asset.ticker || asset.name;
                if (!web3Groups[key]) web3Groups[key] = [];
                web3Groups[key].push(asset);
            } else {
                others.push(asset);
            }
        });

        const finalItems: (Asset | AssetGroup)[] = [...others];
        Object.entries(web3Groups).forEach(([key, group]) => {
            if (group.length > 1) {
                finalItems.push({
                    isGroup: true,
                    groupKey: key,
                    assets: group,
                    name: group[0].name.split(' (')[0] || group[0].name,
                    ticker: group[0].ticker,
                    icon: group[0].icon,
                    category: group[0].category,
                    sub_category: group[0].sub_category,
                    totalValue: group.reduce((sum, a) => sum + getAssetDisplayValue(a), 0),
                    last_updated_at: group.reduce((latest: string | null, a) => !latest || (a.last_updated_at && new Date(a.last_updated_at) > new Date(latest)) ? (a.last_updated_at ?? null) : latest, null),
                });
            } else {
                finalItems.push(group[0]);
            }
        });

        const getVal = (item: typeof finalItems[number]) =>
            item.isGroup ? item.totalValue : getAssetDisplayValue(item);
        return finalItems.sort((a, b) => getVal(b) - getVal(a));
    })();

    const toggleGroupExpand = (e: React.MouseEvent, key: string) => {
        e.stopPropagation();
        setExpandedWeb3Groups(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const dot = CATEGORY_DOT[category] ?? 'bg-gray-400';

    return (
        <div>
            {/* ── Category Header Row ─────────────────────────── */}
            <div className="relative flex items-center gap-3 py-3 select-none group">
                {/* Stretched over the whole row so the row stays clickable while the action button sits on top */}
                <h3>
                    <button
                        type="button"
                        onClick={toggleOpen}
                        aria-expanded={isOpen}
                        className="flex items-center gap-3 text-left cursor-pointer after:absolute after:inset-0 after:content-['']"
                    >
                        {/* Color dot */}
                        <span className={cn("w-2 h-2 rounded-full shrink-0", dot)} />

                        {/* Title — uppercase/tracked so it reads as a group label, distinct from item names below */}
                        <span className="text-xs font-semibold uppercase tracking-wider text-foreground/80">
                            {title}
                        </span>

                        {/* Allocation % */}
                        {percentage !== undefined && percentage > 0 && (
                            <span className="text-[11px] text-muted-foreground font-medium tabular-nums">{percentage}%</span>
                        )}
                    </button>
                </h3>

                {/* Right side */}
                <div className="ml-auto flex items-center gap-2">
                    {/* Quick actions */}
                    {onActionClick && actionIcon && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onActionClick(); }}
                            className="relative z-10 p-1.5 rounded-full hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                            aria-label="管理加密貨幣連接"
                        >
                            <span className="w-3.5 h-3.5 block [&>svg]:w-3.5 [&>svg]:h-3.5">{actionIcon}</span>
                        </button>
                    )}
                    {/* Total amount — heavier than item-row amounts so category totals scan first */}
                    <span className="text-base font-bold text-foreground tabular-nums">
                        {privateMoney(totalAmount, '••••', { minimumFractionDigits: 0 })}
                    </span>

                    {/* Chevron */}
                    <ChevronDown className={cn(
                        "w-4 h-4 text-muted-foreground/60 transition-transform duration-200",
                        isMounted && "transition-transform",
                        isOpen ? "rotate-180" : "rotate-0"
                    )} />
                </div>
            </div>


            {/* ── Asset List ─────────────────────────────────── */}
            <div className={cn(
                "grid",
                isMounted && "transition-[grid-template-rows,opacity] duration-200 ease-in-out motion-reduce:transition-none",
                isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
            )}>
                <div className="overflow-hidden">
                    {categoryAssets.length === 0 ? (
                        <div className="py-4 px-1 text-sm text-muted-foreground">尚無資產</div>
                    ) : (
                        <div>
                            {groupedAssets.map(item => {
                                if (item.isGroup) {
                                    const isExpanded = expandedWeb3Groups[item.groupKey];
                                    return (
                                        <div key={item.groupKey}>
                                            <button
                                                type="button"
                                                onClick={(e) => toggleGroupExpand(e, item.groupKey)}
                                                aria-expanded={!!isExpanded}
                                                className="flex w-[calc(100%+0.5rem)] items-center gap-3 py-3 text-left cursor-pointer hover:bg-muted/40 rounded-lg px-1 -mx-1 transition-colors"
                                            >
                                                <AssetRowIcon icon={item.icon} category={item.category} subCategory={item.sub_category} />
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-sm font-medium text-foreground truncate">{item.name}</span>
                                                        <span className="text-[10px] text-muted-foreground font-semibold">{item.assets.length} 條鏈</span>
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground">多鏈</div>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-sm font-semibold tabular-nums">
                                                        {privateMoney(item.totalValue, '••••', { maximumFractionDigits: 0 })}
                                                    </span>
                                                    <ChevronDown className={cn("w-3.5 h-3.5 text-muted-foreground/50 transition-transform", isExpanded && "rotate-180")} />
                                                </div>
                                            </button>

                                            {isExpanded && (
                                                <div className="pl-4 border-l border-border/40 ml-4 mb-1">
                                                    {item.assets.map((asset) => {
                                                        const value = getAssetDisplayValue(asset);
                                                        return (
                                                            <button
                                                                type="button"
                                                                key={asset.id}
                                                                onClick={() => handleCardClick(asset)}
                                                                className="flex w-[calc(100%+1rem)] items-center justify-between py-2.5 text-left cursor-pointer hover:bg-muted/40 rounded-lg px-2 -mx-2 transition-colors"
                                                            >
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-[10px] font-bold text-muted-foreground uppercase w-8 text-center">{asset.network?.substring(0, 3)}</span>
                                                                    <span className="text-xs font-medium">{asset.network}</span>
                                                                </div>
                                                                <span className="text-xs font-semibold tabular-nums">
                                                                    {privateMoney(value, '••••', { maximumFractionDigits: 0 })}
                                                                </span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                            <div className="h-px bg-border/40" />
                                        </div>
                                    );
                                }

                                const asset = item;
                                const value = getAssetDisplayValue(asset);

                                return (
                                    <button
                                        type="button"
                                        key={asset.id}
                                        onClick={() => handleCardClick(asset)}
                                        className={cn(
                                            "flex w-[calc(100%+0.5rem)] items-center gap-3 py-3 text-left cursor-pointer hover:bg-muted/40 rounded-lg px-1 -mx-1 transition-colors group/row",
                                            asset.include_in_net_worth === false && "opacity-50"
                                        )}
                                    >
                                        {/* Icon */}
                                        <AssetRowIcon icon={asset.icon} category={asset.category} subCategory={asset.sub_category} />

                                        {/* Name + meta */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-sm font-medium text-foreground truncate">{asset.name}</span>
                                                {asset.include_in_net_worth === false && (
                                                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">不計入</span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                {(asset.ticker || asset.sub_category) && (
                                                    <span className="text-[11px] text-muted-foreground uppercase tracking-wide">
                                                        {asset.ticker || (asset.sub_category ? getSubCategoryLabel(asset.sub_category) : '')}
                                                    </span>
                                                )}
                                                {asset.last_updated_at && (asset.ticker || asset.sub_category) && (
                                                    <span className="text-muted-foreground/40 text-[11px]">·</span>
                                                )}
                                                {asset.last_updated_at && (
                                                    <span className="text-[11px] text-muted-foreground">
                                                        {asset.last_updated_at.slice(5, 10).replace('-', '/')}
                                                    </span>
                                                )}
                                                {asset.category === 'Liabilities' && asset.payment_due_day && (
                                                    <span className="text-[11px] text-muted-foreground">每月 {asset.payment_due_day} 日</span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Right side: amount */}
                                        <div className="text-right shrink-0">
                                            <div className="text-sm font-semibold text-foreground tabular-nums">
                                                {privateMoney(value, '••••', { maximumFractionDigits: 0 })}
                                            </div>
                                            {totalAmount > 0 && asset.include_in_net_worth !== false && (
                                                <div className="text-[11px] text-muted-foreground tabular-nums">
                                                    {Math.round((value / totalAmount) * 100)}%
                                                </div>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {/* Bottom spacing inside expanded section */}
                    <div className="pb-2" />
                </div>
            </div>

            {selectedAsset && (
                <AssetActionDialog
                    key={`${selectedAsset?.id}-${dialogMode}`}
                    isOpen={!!selectedAsset}
                    onClose={handleCloseDialogs}
                    asset={selectedAsset}
                    initialMode={dialogMode}
                />
            )}
        </div>
    );
}
