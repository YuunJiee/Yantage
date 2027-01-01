import type { ComponentType } from 'react';
import { BudgetSettings } from '@/components/settings/BudgetSettings';
import { AssetSettings } from '@/components/settings/AssetSettings';
import { HomeSettings } from '@/components/settings/HomeSettings';

/** Pages that own settings get a gear in the header; it opens these (docs/specs/navigation.md). */
export const PAGE_SETTINGS: Record<string, { title: string; Component: ComponentType }> = {
    '/': { title: '總覽設定', Component: HomeSettings },
    '/budget': { title: '預算設定', Component: BudgetSettings },
    '/assets': { title: '資產設定', Component: AssetSettings },
};
