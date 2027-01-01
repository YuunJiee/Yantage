'use client';

import { useState } from 'react';
import { ChevronRight, Link as LinkIcon } from 'lucide-react';
import { CustomSelect } from '@/components/ui/custom-select';
import { CategoryVisibility } from '@/components/CategoryVisibility';
import { IntegrationDialog } from '@/components/IntegrationDialog';
import { SectionLabel } from '@/components/ui/section-label';
import { updateSetting } from '@/lib/api';
import { useSetting } from '@/lib/hooks';

/** 資產 page gear: integrations, price refresh interval, hidden categories (docs/specs/navigation.md). */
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
