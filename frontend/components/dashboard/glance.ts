import type { Asset, BudgetCategory, RecurringCharge } from '@/lib/types';
import { computeEmergencyFund } from '@/components/budget/budgetMetrics';
import { monthlyInGroups } from '@/components/budget/recurringMetrics';

// docs/specs/home-glance.md

/** An asset's move since the previous close in TWD, or null when it has no previous close (R1). */
export function assetDayChange(a: Asset): number | null {
    const cur = a.current_price ?? 0;
    const prev = a.previous_close ?? 0;
    if (cur <= 0 || prev <= 0 || a.include_in_net_worth === false) return null;
    return (a.value_twd ?? 0) * (1 - prev / cur);
}

export function assetDayPct(a: Asset): number | null {
    const cur = a.current_price ?? 0;
    const prev = a.previous_close ?? 0;
    return cur > 0 && prev > 0 ? (cur / prev - 1) * 100 : null;
}

/** 今天 across the portfolio; null when no asset has a previous close (R1). */
export function portfolioDayChange(assets: Asset[], netWorth: number): { change: number; pct: number } | null {
    const moves = assets.map(assetDayChange).filter((m): m is number => m !== null);
    if (moves.length === 0) return null;
    const change = moves.reduce((s, m) => s + m, 0);
    const base = netWorth - change;
    return { change, pct: base > 0 ? (change / base) * 100 : 0 };
}

/** 現金夠撐 N 個月: cash over monthly 必要 spending; null when 必要 is 0 (R4). */
export function cashRunwayMonths(assets: Asset[], categories: BudgetCategory[], charges: RecurringCharge[]): number | null {
    const { fluidAssetsTotal, survivalMonthlyCost } = computeEmergencyFund(categories, assets, 1, monthlyInGroups(charges, ['Needs']));
    return survivalMonthlyCost > 0 ? fluidAssetsTotal / survivalMonthlyCost : null;
}

/** The `allocation_targets` setting: category → %, empty when unset or malformed (goals.md Revision 1). */
export function parseAllocationTargets(raw: string | undefined | null): Record<string, number> {
    try {
        const parsed = JSON.parse(raw || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
        return Object.fromEntries(Object.entries(parsed).filter(([, v]) => typeof v === 'number' && v > 0)) as Record<string, number>;
    } catch {
        return {};
    }
}

/** The `market_indices` setting (R3). */
export function parseIndexSymbols(raw: string | undefined | null): string[] {
    try {
        const parsed = JSON.parse(raw ?? '[]');
        return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
    } catch {
        return [];
    }
}

export const INDEX_OPTIONS = [
    { symbol: '^TWII', label: '台股' }, { symbol: '^GSPC', label: 'S&P 500' }, { symbol: '^IXIC', label: '那斯達克' },
    { symbol: '^DJI', label: '道瓊' }, { symbol: 'BTC', label: '比特幣' }, { symbol: 'ETH', label: '以太幣' },
] as const;
