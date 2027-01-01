/**
 * SWR-based data-fetching hooks.
 *
 * Why SWR?
 * - Automatic deduplication: multiple components calling `useDashboard()` at the
 *   same render cycle share ONE in-flight request.
 * - Stale-while-revalidate: returns cached data immediately (no loading flash),
 *   then silently refreshes in the background.
 * - Built-in error / loading states — no manual `try/catch` boilerplate per page.
 *
 * Cache keys follow the pattern: the actual API URL string so SWR can
 * automatically invalidate when you call `mutate(key)`.
 */

import { useState, useEffect } from 'react';
import useSWR from 'swr';
import {
    fetchDashboardData,
    fetchHistory,
    fetchBudgetCategories,
    fetchIncomeItems,
    fetchSpendingCurrent,
    fetchSpendingPeriods,
    fetchRecurringCharges,
    fetchLastEndedPeriod,
    fetchSetting,
    updateSetting,
    fetchSubscriptions,
    fetchGoals,
    fetchForecast,
    fetchPeriodChange,
    fetchMarketIndices,
    fetchIntegrations,
    type IntegrationConnectionResponse,
    API_URL,
} from './api';
import type { DashboardData, BudgetCategory, IncomeItem, SpendingCurrent, SpendingPeriod, PeriodReview, RecurringCharge, HistoryPoint, Subscription, Goal } from './types';
import { DASHBOARD_CATEGORY_ORDER } from './constants';

export type { HistoryPoint };

// ── SWR key factories (stable strings used as cache keys) ────────────────────
export const SWR_KEYS = {
    dashboard:    `${API_URL}/dashboard/`,
    history:      (range: string) => `${API_URL}/stats/history?range=${range}`,
    budgets:      `${API_URL}/budgets/categories`,
    income:       `${API_URL}/income/items`,
    spendingCurrent: `${API_URL}/spending/periods/current`,
    spendingPeriods: `${API_URL}/spending/periods?limit=7`,
    recurringCharges: `${API_URL}/recurring-charges/`,
    lastEndedPeriod: `${API_URL}/spending/periods/last-ended`,
    setting:      (key: string) => `${API_URL}/settings/${key}`,
    subscriptions: `${API_URL}/subscriptions/`,
    goals:        `${API_URL}/goals/`,
    forecast:     `${API_URL}/stats/forecast`,
    periodChange: `${API_URL}/stats/period-change`,
    marketIndices: `${API_URL}/market/indices`,
    integrations: `${API_URL}/integrations/`,
} as const;

// ── Hooks ─────────────────────────────────────────────────────────────────────

/**
 * Primary dashboard data (net worth, asset list, FX rate, etc.).
 * All components that display any asset data can call this — SWR deduplicates
 * them into a single network request per revalidation window.
 */
export function useDashboard(fallbackData?: DashboardData) {
    const { data, error, isLoading, mutate } = useSWR<DashboardData>(
        SWR_KEYS.dashboard,
        fetchDashboardData,
        { refreshInterval: 60 * 60 * 1000, fallbackData },
    );
    return {
        dashboard: data,
        assets: data?.assets ?? [],
        isLoading,
        isError: !!error,
        refresh: mutate,
    };
}

/**
 * Net-worth history for a given time range.
 * Each range is cached independently (e.g. '30d', '1y', 'all').
 */
export function useNetWorthHistory(range: string) {
    const { data, error, isLoading, mutate } = useSWR<HistoryPoint[]>(
        SWR_KEYS.history(range),
        () => fetchHistory(range),
        {
            // History data changes only after the nightly snapshot job →
            // revalidate at most once per 5 minutes to avoid hammering the DB.
            dedupingInterval: 5 * 60 * 1000,
        },
    );
    return {
        history: data ?? [],
        isLoading,
        isError: !!error,
        refresh: mutate,
    };
}

/**
 * Budget categories list.
 */
export function useBudgetCategories() {
    const { data, error, isLoading, mutate } = useSWR<BudgetCategory[]>(
        SWR_KEYS.budgets,
        fetchBudgetCategories,
    );
    return {
        categories: data ?? [],
        isLoading,
        isError: !!error,
        refresh: mutate,
    };
}

/**
 * Income items list.
 */
export function useIncomeItems() {
    const { data, error, isLoading, mutate } = useSWR<IncomeItem[]>(
        SWR_KEYS.income,
        fetchIncomeItems,
    );
    return {
        incomeItems: data ?? [],
        isLoading,
        isError: !!error,
        refresh: mutate,
    };
}

/**
 * Subscription split-tracking list.
 */
/** Current budget period's bounds and its hand-entered spending (docs/specs/monthly-review.md). */
export function useSpendingCurrent() {
    const { data, error, isLoading, mutate } = useSWR<SpendingCurrent>(
        SWR_KEYS.spendingCurrent,
        fetchSpendingCurrent,
    );
    return { current: data, isLoading, isError: !!error, refresh: mutate };
}

/** Stored periods, newest first — the current one plus up to 6 closed ones. */
export function useSpendingPeriods() {
    const { data, error, isLoading, mutate } = useSWR<SpendingPeriod[]>(
        SWR_KEYS.spendingPeriods,
        () => fetchSpendingPeriods(7),
    );
    return { periods: data ?? [], isLoading, isError: !!error, refresh: mutate };
}

export function useLastEndedPeriod() {
    const { data, error, isLoading, mutate } = useSWR<PeriodReview>(SWR_KEYS.lastEndedPeriod, fetchLastEndedPeriod);
    return { review: data, isLoading, isError: !!error, refresh: mutate };
}

export function useRecurringCharges() {
    const { data, error, isLoading, mutate } = useSWR<RecurringCharge[]>(SWR_KEYS.recurringCharges, fetchRecurringCharges);
    return { charges: data ?? [], isLoading, isError: !!error, refresh: mutate };
}

export function useSubscriptions() {
    const { data, error, isLoading, mutate } = useSWR<Subscription[]>(
        SWR_KEYS.subscriptions,
        fetchSubscriptions,
        { revalidateOnFocus: false },
    );
    return {
        subscriptions: data ?? [],
        isLoading,
        isError: !!error,
        refresh: mutate,
    };
}

/**
 * Financial goals list.
 */
export function useGoals() {
    const { data, error, isLoading, mutate } = useSWR<Goal[]>(SWR_KEYS.goals, fetchGoals);
    return {
        goals: data ?? [],
        isLoading,
        isError: !!error,
        refresh: mutate,
    };
}

/** The 淨值目標 forecast; null when no target is set (home-glance.md R6). */
export function useNetWorthForecast() {
    const { data } = useSWR(SWR_KEYS.forecast, fetchForecast);
    return data ?? null;
}

/** Net worth since this spending period began (home-glance.md R5). */
export function usePeriodChange() {
    const { data } = useSWR(SWR_KEYS.periodChange, fetchPeriodChange);
    return data ?? null;
}

/** 大盤 (home-glance.md R3); the backend caches for 10 minutes. */
export function useMarketIndices() {
    const { data } = useSWR(SWR_KEYS.marketIndices, fetchMarketIndices, { refreshInterval: 10 * 60 * 1000 });
    return data ?? [];
}

/**
 * Exchange/wallet integration connections. Replaces the raw useEffect+fetch
 * that AddAssetDialog and IntegrationManager each used to do independently
 * (docs/specs/assets-transactions.md Decision 16) — the only two call sites
 * in the app that bypassed SWR for data fetching.
 */
export function useIntegrations() {
    const { data, error, isLoading, mutate } = useSWR<IntegrationConnectionResponse[]>(
        SWR_KEYS.integrations,
        fetchIntegrations,
    );
    return {
        connections: data ?? [],
        isLoading,
        isError: !!error,
        refresh: mutate,
    };
}

/**
 * A single persisted application setting.
 */
export function useSetting(key: string) {
    const { data, error, isLoading, mutate } = useSWR<{ key: string; value: string }>(
        SWR_KEYS.setting(key),
        () => fetchSetting(key),
    );
    return {
        setting: data,
        value: data?.value,
        isLoading,
        isError: !!error,
        refresh: mutate,
    };
}

/**
 * Which asset categories show on the dashboard (the 'visible_categories' setting).
 * Caches the last known value in localStorage so the dashboard can paint
 * instantly on load instead of waiting for the settings fetch to resolve.
 */
export function useCategoryVisibility() {
    const { value: visibleCatsRaw, refresh } = useSetting('visible_categories');
    // Seeded from SWR fallback (server-fetched on the dashboard) so hidden categories never paint first.
    const [visibility, setVisibility] = useState<Record<string, boolean>>(() => {
        try { return visibleCatsRaw ? JSON.parse(visibleCatsRaw) : {}; } catch { return {}; }
    });

    // The setting is mirrored from SWR plus a localStorage fallback that only exists after hydration.
    /* eslint-disable react-hooks/set-state-in-effect */
    useEffect(() => {
        if (!visibleCatsRaw) {
            const cached = localStorage.getItem('setting_visible_categories');
            if (cached) {
                try { setVisibility(JSON.parse(cached)); } catch { /* ignore */ }
            } else {
                const defaults: Record<string, boolean> = {};
                DASHBOARD_CATEGORY_ORDER.forEach(c => defaults[c] = true);
                setVisibility(defaults);
            }
            return;
        }
        try {
            const parsed = JSON.parse(visibleCatsRaw);
            setVisibility(parsed);
            localStorage.setItem('setting_visible_categories', JSON.stringify(parsed));
        } catch { /* ignore malformed JSON */ }
    }, [visibleCatsRaw]);
    /* eslint-enable react-hooks/set-state-in-effect */

    const toggle = async (cat: string) => {
        const next = { ...visibility, [cat]: visibility[cat] === false };
        setVisibility(next);
        try {
            await updateSetting('visible_categories', JSON.stringify(next));
            refresh();
        } catch (e) {
            console.error(e);
        }
    };

    return { visibility, toggle, isLoading: visibleCatsRaw === undefined };
}

