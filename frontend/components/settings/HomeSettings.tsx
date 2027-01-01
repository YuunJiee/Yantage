'use client';

import { useState } from 'react';
import { mutate } from 'swr';
import { Input } from '@/components/ui/input';
import { SectionLabel } from '@/components/ui/section-label';
import { updateSetting } from '@/lib/api';
import { SWR_KEYS, useSetting } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { INDEX_OPTIONS, parseIndexSymbols } from '@/components/dashboard/glance';

/** 總覽 gear: 淨值目標 and the 大盤 row (docs/specs/home-glance.md R3, R6; goals.md Revision 1). */
export function HomeSettings() {
    const { value: targetRaw, refresh: refreshTarget } = useSetting('net_worth_target');
    const { value: indicesRaw, refresh: refreshIndices } = useSetting('market_indices');
    const [targetDraft, setTargetDraft] = useState<string | null>(null);
    const target = targetDraft ?? (targetRaw && Number(targetRaw) > 0 ? String(Number(targetRaw)) : '');
    const symbols = parseIndexSymbols(indicesRaw ?? '["^TWII","^GSPC","BTC"]');

    const saveTarget = async () => {
        if (targetDraft === null) return;
        const n = Number(targetDraft.replace(/,/g, ''));
        await updateSetting('net_worth_target', String(Number.isFinite(n) && n > 0 ? n : 0));
        setTargetDraft(null);
        refreshTarget();
        mutate(SWR_KEYS.forecast);
    };

    const toggleIndex = async (symbol: string) => {
        const next = symbols.includes(symbol) ? symbols.filter(s => s !== symbol) : [...symbols, symbol];
        await updateSetting('market_indices', JSON.stringify(next));
        refreshIndices();
        mutate(SWR_KEYS.marketIndices);
    };

    return (
        <div className="space-y-6">
            <section className="space-y-3">
                <SectionLabel>淨值目標</SectionLabel>
                <div className="rounded-2xl border border-border bg-card px-4 py-3">
                    <label htmlFor="net-worth-target" className="sr-only">淨值目標</label>
                    <Input id="net-worth-target" inputMode="numeric" placeholder="例如：30000000，留空就不顯示"
                        value={target} onChange={e => setTargetDraft(e.target.value)} onBlur={saveTarget}
                        className="tabular-nums" />
                </div>
            </section>
            <section className="space-y-3">
                <SectionLabel>大盤</SectionLabel>
                <div className="flex flex-wrap gap-2" role="group" aria-label="大盤">
                    {INDEX_OPTIONS.map(o => {
                        const on = symbols.includes(o.symbol);
                        return (
                            <button key={o.symbol} type="button" aria-pressed={on} onClick={() => toggleIndex(o.symbol)}
                                className={cn('rounded-full border px-3 py-1.5 text-sm transition-colors',
                                    on ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground')}>
                                {o.label}
                            </button>
                        );
                    })}
                </div>
            </section>
        </div>
    );
}
