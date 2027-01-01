'use client';

import { useBudgetCategories, useRecurringCharges } from '@/lib/hooks';
import type { Asset } from '@/lib/types';
import { cashRunwayMonths } from './glance';

/** 現金夠撐 N 個月 (home-glance.md R4). */
export function CashRunway({ assets }: { assets: Asset[] }) {
    const { categories } = useBudgetCategories();
    const { charges } = useRecurringCharges();
    const months = cashRunwayMonths(assets, categories, charges);
    if (months === null) return null;
    return (
        <p className="text-sm text-muted-foreground">
            現金夠撐 <span className={months < 3 ? 'font-medium text-amber-700' : 'font-medium text-foreground'}>{months.toFixed(1)} 個月</span>的必要支出
        </p>
    );
}
