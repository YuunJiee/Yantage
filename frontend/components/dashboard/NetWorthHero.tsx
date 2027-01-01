'use client';

import { useMemo } from 'react';
import { usePrivacy } from '@/components/PrivacyProvider';
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { useNetWorthForecast, usePeriodChange } from '@/lib/hooks';
import { cn, formatMoney } from '@/lib/utils';
import type { DashboardData } from '@/lib/types';
import { portfolioDayChange } from './glance';

/** `+$1,234` / `−$1,234`, hidden in privacy mode. */
function useSigned() {
    const { isPrivacyMode } = usePrivacy();
    return (n: number, compact = false) => isPrivacyMode ? '••••'
        : `${n >= 0 ? '+' : '−'}${formatMoney(Math.abs(n), compact ? { notation: 'compact' } : { maximumFractionDigits: 0 })}`;
}

const tone = (n: number) => (n >= 0 ? 'text-trend-up' : 'text-trend-down');

export function NetWorthHero({ data }: { data: DashboardData }) {
    const privateMoney = usePrivateMoney();
    const signed = useSigned();
    const forecast = useNetWorthForecast();
    const period = usePeriodChange();
    const today = portfolioDayChange(data.assets, data.net_worth);

    const formattedTime = new Date(data.updated_at).toLocaleString('zh-TW', {
        timeZone: 'Asia/Taipei', hour12: false,
    });

    const { diffDays, isStale } = useMemo(() => {
        // eslint-disable-next-line react-hooks/purity
        const ms = Date.now() - new Date(data.updated_at).getTime();
        const days = Math.ceil(Math.abs(ms) / (1000 * 60 * 60 * 24));
        return { diffDays: days, isStale: days > 5 };
    }, [data.updated_at]);

    const targetProgress = forecast ? Math.max(0, Math.min(data.net_worth / forecast.target, 1)) : 0;

    return (
        <>
            <section>
                <p className="text-xs font-semibold text-muted-foreground mb-3">淨資產</p>
                <p className="font-display text-[clamp(2rem,10vw,3.25rem)] font-medium tracking-tight leading-none break-all">
                    {privateMoney(data.net_worth, '••••••')}
                </p>

                {/* 今天 first: it changes every day; 未實現 barely moves (home-glance.md R1). */}
                <dl className="mt-3 space-y-1 text-sm tabular-nums">
                    {today && (
                        <div className="flex gap-2">
                            <dt className="text-muted-foreground">今天</dt>
                            <dd className={cn('font-medium', tone(today.change))}>
                                {signed(today.change)} <span className="font-normal">({today.pct >= 0 ? '+' : ''}{today.pct.toFixed(2)}%)</span>
                            </dd>
                        </div>
                    )}
                    {period && (
                        <div className="flex gap-2">
                            <dt className="text-muted-foreground">本期</dt>
                            <dd>
                                <span className={cn('font-medium', tone(period.change))}>{signed(period.change)}</span>
                                {period.market_change !== null && (
                                    <span className="text-muted-foreground"> · 市場 {signed(period.market_change)} · 存下 {signed(period.change - period.market_change)}</span>
                                )}
                            </dd>
                        </div>
                    )}
                    <div className="flex gap-2">
                        <dt className="text-muted-foreground">未實現</dt>
                        <dd className={tone(data.total_pl)}>
                            {signed(data.total_pl)} <span className="text-muted-foreground">({data.total_roi.toFixed(1)}%)</span>
                        </dd>
                    </div>
                </dl>

                {forecast && (
                    <div className="mt-4" aria-label="淨值目標">
                        <div className="flex items-baseline justify-between text-xs tabular-nums">
                            <span className="text-muted-foreground">目標 {privateMoney(forecast.target, '••••', { notation: 'compact' })}</span>
                            <span className="text-muted-foreground">
                                {forecast.remaining <= 0 ? <span className="font-medium text-emerald-700">已達成</span>
                                    : <>還差 {privateMoney(forecast.remaining, '••••', { notation: 'compact' })}{forecast.months_to_reach < 999 && ` · 預計 ${forecast.predicted_date}`}</>}
                            </span>
                        </div>
                        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-foreground/60" style={{ width: `${targetProgress * 100}%` }} />
                        </div>
                    </div>
                )}

                <p className="text-[11px] text-muted-foreground mt-4">更新於 {formattedTime}</p>
            </section>

            {isStale && (
                <p className="border-l-2 border-amber-400 pl-3 text-sm font-medium text-amber-700">儀表板已 {diffDays} 天未更新</p>
            )}
        </>
    );
}
