'use client';

import { useState } from 'react';
import { mutate } from 'swr';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { SpendingDialog } from '@/components/budget/SpendingDialog';
import { localToday } from '@/components/budget/spendingMetrics';
import { updateSetting } from '@/lib/api';
import { SWR_KEYS, useSetting, useSpendingCurrent } from '@/lib/hooks';

/** 預算 page gear: period start day and emergency-fund months (docs/specs/navigation.md). */
export function BudgetSettings() {
    const { value: startDaySetting, isError: startDayError, refresh: refreshStartDay } = useSetting('budget_start_day');
    const { value: monthsSetting, refresh: refreshMonths } = useSetting('emergency_fund_target_months');
    // Local edits win over the fetched value until the next save.
    const [startDayDraft, setStartDay] = useState<string | null>(null);
    const [monthsDraft, setMonths] = useState<string | null>(null);
    const startDay = startDayDraft ?? startDaySetting ?? '1';
    const months = monthsDraft ?? monthsSetting ?? '6';
    const { value: trackingSince, refresh: refreshTracking } = useSetting('card_tracking_since');
    const { current } = useSpendingCurrent();
    const [reenterCards, setReenterCards] = useState(false);

    const toggleTracking = async (on: boolean) => {
        // Stamping today is the cut-over: periods before it keep their typed numbers (monthly-review.md Revision 2).
        await updateSetting('card_tracking_since', on ? localToday() : '');
        await Promise.all([refreshTracking(), mutate(SWR_KEYS.spendingCurrent), mutate(SWR_KEYS.spendingPeriods)]);
        if (on) setReenterCards(true);
    };

    const saveStartDay = async (val: string) => {
        setStartDay(val);
        await updateSetting('budget_start_day', val);
        refreshStartDay();
    };
    const saveMonths = async (val: string) => {
        setMonths(val);
        await updateSetting('emergency_fund_target_months', val);
        refreshMonths();
    };

    if (startDayError) {
        return (
            <p className="text-sm text-muted-foreground">
                設定暫時無法載入 · <button type="button" onClick={() => refreshStartDay()} className="font-medium text-foreground underline-offset-4 hover:underline">重試</button>
            </p>
        );
    }

    return (
        <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
            <div className="px-4 py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-4">
                    <label htmlFor="card-tracking" className="text-sm font-medium">以信用卡欠款計算本期支出</label>
                    <Switch id="card-tracking" checked={!!trackingSince} onCheckedChange={toggleTracking} />
                </div>
                <p className="text-xs text-muted-foreground">
                    {trackingSince
                        ? `自 ${trackingSince} 起。信用卡餘額請填總欠款，繳卡費用 ＋ → 繳卡費。`
                        : '開啟後不用再填本期已刷：信用卡餘額改填總欠款（已用額度），繳卡費用 ＋ → 繳卡費。'}
                </p>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                    <label htmlFor="budget-start-day" className="text-sm font-medium">每月結算日</label>
                    <p className="text-xs text-muted-foreground mt-0.5">{`每月 ${startDay} 號開始新一期（信用卡帳單日的隔天）`}</p>
                </div>
                <Input
                    id="budget-start-day"
                    type="number"
                    min="1"
                    max="31"
                    className="w-20 bg-muted/50 border border-border text-center shrink-0"
                    value={startDay}
                    onChange={(e) => {
                        const val = parseInt(e.target.value);
                        if (val >= 1 && val <= 31) saveStartDay(e.target.value);
                        else if (e.target.value === '') setStartDay('');
                    }}
                    onBlur={(e) => {
                        if (!e.target.value || parseInt(e.target.value) < 1) saveStartDay('1');
                        if (parseInt(e.target.value) > 31) saveStartDay('31');
                    }}
                />
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                    <label htmlFor="emergency-months" className="text-sm font-medium">緊急預備金目標</label>
                    <p className="text-xs text-muted-foreground mt-0.5">{`存到 ${months} 個月的固定與生活支出`}</p>
                </div>
                <Input
                    id="emergency-months"
                    type="number"
                    min="1"
                    max="24"
                    className="w-20 bg-muted/50 border border-border text-center shrink-0"
                    value={months}
                    onChange={(e) => {
                        const val = parseInt(e.target.value);
                        if (val >= 1 && val <= 24) saveMonths(e.target.value);
                        else if (e.target.value === '') setMonths('');
                    }}
                    onBlur={(e) => {
                        if (!e.target.value || parseInt(e.target.value) < 1) saveMonths('6');
                        if (parseInt(e.target.value) > 24) saveMonths('24');
                    }}
                />
            </div>
            <SpendingDialog
                open={reenterCards}
                onOpenChange={setReenterCards}
                period={current?.entry ?? null}
                isCurrent
                cardSource="cards"
            />
        </div>
    );
}
