'use client';

import { useState } from 'react';
import { ChevronRight, Link as LinkIcon } from 'lucide-react';
import { CustomSelect } from '@/components/ui/custom-select';
import { CategoryVisibility } from '@/components/CategoryVisibility';
import { IntegrationDialog } from '@/components/IntegrationDialog';
import { SectionLabel } from '@/components/ui/section-label';
import { updateSetting } from '@/lib/api';
import { useSetting } from '@/lib/hooks';
import { Input } from '@/components/ui/input';
import { CATEGORY_ZH, POSITIVE_CATEGORIES } from '@/lib/constants';
import { parseAllocationTargets } from '@/components/dashboard/glance';
import { cn } from '@/lib/utils';

/** 資產 page gear: integrations, price refresh interval, 目標配置, hidden categories (docs/specs/navigation.md, goals.md Revision 1). */
export function AssetSettings() {
    const { value: intervalSetting, refresh: refreshInterval } = useSetting('price_update_interval_minutes');
    const [intervalDraft, setInterval] = useState<string | null>(null);
    const interval = intervalDraft ?? intervalSetting ?? '60';
    const [isIntegrationOpen, setIsIntegrationOpen] = useState(false);

    const saveInterval = async (val: string) => {
        setInterval(val);
        await updateSetting('price_update_interval_minutes', val);
        refreshInterval();
    };

    return (
        <div className="space-y-6">
            <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                <button
                    type="button"
                    onClick={() => setIsIntegrationOpen(true)}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/40 transition-colors"
                >
                    <span className="flex items-center gap-3">
                        <LinkIcon className="w-4 h-4 text-muted-foreground" />
                        <span className="text-sm font-medium">串接整合</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                </button>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                    <div>
                        <p className="text-sm font-medium">價格更新頻率</p>
                        <p className="text-xs text-muted-foreground mt-0.5">自動抓取股票和加密貨幣最新價格的間隔</p>
                    </div>
                    <div className="w-[140px] shrink-0">
                        <CustomSelect
                            value={interval}
                            onChange={saveInterval}
                            aria-label="價格更新頻率"
                            options={[
                                { value: '15', label: '每 15 分鐘' },
                                { value: '30', label: '每 30 分鐘' },
                                { value: '60', label: '每小時' },
                                { value: '1440', label: '每日' },
                            ]}
                        />
                    </div>
                </div>
            </div>
            <AllocationTargets />
            <section className="space-y-3">
                <SectionLabel>顯示的資產類別</SectionLabel>
                <div className="rounded-2xl border border-border bg-card px-4 py-3">
                    <CategoryVisibility />
                </div>
            </section>
            <IntegrationDialog isOpen={isIntegrationOpen} onClose={() => setIsIntegrationOpen(false)} />
        </div>
    );
}

/** 目標配置: % per category, saved when it adds up to 100 (or all empty = no target). */
function AllocationTargets() {
    const { value: raw, refresh } = useSetting('allocation_targets');
    const [draft, setDraft] = useState<Record<string, string> | null>(null);
    const saved = parseAllocationTargets(raw);
    const values = draft ?? Object.fromEntries(POSITIVE_CATEGORIES.map(c => [c, saved[c] ? String(saved[c]) : '']));
    const total = Object.values(values).reduce((s, v) => s + (Number(v) || 0), 0);
    const valid = total === 0 || Math.abs(total - 100) < 0.01;

    const save = async () => {
        if (draft === null || !valid) return;
        const next = Object.fromEntries(Object.entries(draft).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)]));
        await updateSetting('allocation_targets', JSON.stringify(next));
        setDraft(null);
        refresh();
    };

    return (
        <section className="space-y-3">
            <div className="flex items-baseline justify-between">
                <SectionLabel>目標配置</SectionLabel>
                <span className={cn('text-xs tabular-nums', valid ? 'text-muted-foreground' : 'font-medium text-destructive')}>{total}%</span>
            </div>
            <div className="rounded-2xl border border-border bg-card divide-y divide-border/50" onBlur={save}>
                {POSITIVE_CATEGORIES.map(c => (
                    <label key={c} className="flex items-center justify-between gap-3 px-4 py-2">
                        <span className="text-sm">{CATEGORY_ZH[c] ?? c}</span>
                        <span className="relative w-24">
                            <Input inputMode="decimal" value={values[c]} aria-label={`${CATEGORY_ZH[c] ?? c} 目標`}
                                onChange={e => setDraft({ ...values, [c]: e.target.value })}
                                className="h-9 pr-7 text-right tabular-nums" />
                            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground/60">%</span>
                        </span>
                    </label>
                ))}
            </div>
            {!valid && <p className="text-xs text-destructive">加起來要是 100%</p>}
        </section>
    );
}
