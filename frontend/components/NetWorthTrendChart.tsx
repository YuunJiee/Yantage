'use client';

import { useState, useEffect, useMemo } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { cn } from "@/lib/utils";
import { usePrivateMoney } from '@/lib/usePrivateMoney';
import { useNetWorthHistory } from '@/lib/hooks';
import { CHART_RANGES } from '@/lib/constants';

interface NetWorthTrendChartProps {
    className?: string;
}

export function NetWorthTrendChart({ className }: NetWorthTrendChartProps) {
    const privateMoney = usePrivateMoney();
    const [range, setRange] = useState<string>('30d');
    const [mounted, setMounted] = useState(false);

    // Recharts measures the DOM, so render it only after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { setMounted(true); }, []);

    const { history: data, isLoading, isError, refresh } = useNetWorthHistory(range);

    // Compute tick positions: snap to the closest data point on/after the 1st of each month.
    // For 30d use weekly ticks; longer ranges skip months based on span.
    const ticks = useMemo(() => {
        if (!data || data.length === 0) return [];
        const dates = data.map(d => d.date);

        if (range === '30d') {
            // ~4 weekly ticks
            const result: string[] = [];
            for (let i = 0; i < dates.length; i += Math.max(1, Math.floor(dates.length / 4))) {
                result.push(dates[i]);
            }
            return [...new Set(result)];
        }

        const monthStep = range === 'all' ? 3 : range === '1y' ? 2 : 1;
        const first = new Date(dates[0] + 'T12:00:00');
        const last  = new Date(dates[dates.length - 1] + 'T12:00:00');
        const seen  = new Set<string>();
        const result: string[] = [];

        let y = first.getFullYear();
        let m = first.getMonth();

        while (true) {
            if (new Date(y, m, 1) > last) break;
            const pad = (n: number) => String(n).padStart(2, '0');
            const target = `${y}-${pad(m + 1)}-01`;
            const closest = dates.find(d => d >= target);
            if (closest && !seen.has(closest)) { seen.add(closest); result.push(closest); }
            m += monthStep;
            if (m >= 12) { m -= 12; y++; }
        }
        return result;
    }, [data, range]);

    return (
        <div className={className}>
            <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold text-muted-foreground">
                    淨值趨勢
                </h2>
                <div className="flex gap-3">
                    {CHART_RANGES.map(({ key, label }) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setRange(key)}
                            aria-pressed={range === key}
                            className={cn(
                                '-m-1 p-1 text-xs font-medium transition-colors duration-200',
                                range === key
                                    ? 'text-foreground underline underline-offset-4 decoration-foreground/50'
                                    : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="h-[300px] w-full min-w-0 overflow-hidden">
                {/* Chart body waits for mount (recharts measures the DOM); header renders immediately so height stays fixed */}
                {!mounted || isLoading ? (
                    <div className="h-full w-full flex items-center justify-center text-muted-foreground text-sm">載入中…</div>
                ) : isError ? (
                    <div className="h-full w-full flex flex-col items-center justify-center text-muted-foreground gap-1.5">
                        <p className="text-sm">無法載入趨勢</p>
                        <button type="button" onClick={() => refresh()} className="text-xs underline underline-offset-2 hover:text-foreground">重試</button>
                    </div>
                ) : data.length === 0 ? (
                    <div className="h-full w-full flex flex-col items-center justify-center text-muted-foreground gap-1.5">
                        <p className="text-sm">尚無資料</p>
                        <p className="text-xs opacity-60">新增資產後就會有趨勢</p>
                    </div>
                ) : (
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
                        <AreaChart data={data}>
                            <defs>
                                <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#8ABF9E" stopOpacity={0.18} />
                                    <stop offset="100%" stopColor="#8ABF9E" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} strokeDasharray="2 4" stroke="var(--border)" strokeOpacity={0.6} />
                            <XAxis
                                dataKey="date"
                                tickLine={false}
                                axisLine={false}
                                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                                ticks={ticks}
                                tickFormatter={(str: string) => {
                                    const parts = str.split('-');
                                    if (range === '30d') {
                                        return `${parseInt(parts[1])}/${parseInt(parts[2])}`;
                                    }
                                    // Show as M/1 regardless of actual day — tick is snapped to near-1st
                                    return `${parseInt(parts[1])}/1`;
                                }}
                            />
                            <YAxis
                                tickLine={false}
                                axisLine={false}
                                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                                tickFormatter={(val) => privateMoney(val, '••••', { notation: 'compact', maximumFractionDigits: 2 })}
                                domain={['auto', 'auto']}
                            />
                            <Tooltip
                                contentStyle={{ borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--foreground)', fontSize: '11px', boxShadow: '0 4px 16px rgba(0,0,0,0.06)' }}
                                formatter={(value: number | undefined) => privateMoney(value ?? 0)}
                            />
                            <Area
                                type="monotone"
                                dataKey="value"
                                stroke="#8ABF9E"
                                strokeWidth={2}
                                fillOpacity={1}
                                fill="url(#colorValue)"
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                )}
            </div>
        </div>
    );
}
