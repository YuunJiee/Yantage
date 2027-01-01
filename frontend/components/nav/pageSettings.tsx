import type { ComponentType } from 'react';
import { BudgetSettings } from '@/components/settings/BudgetSettings';
import { AssetSettings } from '@/components/settings/AssetSettings';
import { HomeSettings } from '@/components/settings/HomeSettings';

/** Pages that own settings get a gear in the header; it opens these (docs/specs/navigation.md). */
export const PAGE_SETTINGS: Record<string, { title: string; Component: ComponentType; keys: string[] }> = {
    '/': { title: '總覽設定', Component: HomeSettings, keys: ['net_worth_target', 'market_indices'] },
    '/budget': { title: '預算設定', Component: BudgetSettings, keys: ['budget_start_day', 'card_tracking_since', 'emergency_fund_target_months'] },
    // Settings each gear reads, fetched with the page so the sheet opens already filled.
    '/assets': { title: '資產設定', Component: AssetSettings, keys: ['price_update_interval_minutes', 'allocation_targets', 'visible_categories'] },
};
