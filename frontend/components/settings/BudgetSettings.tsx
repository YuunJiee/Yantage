'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { updateSetting } from '@/lib/api';
import { useSetting } from '@/lib/hooks';

/** 預算 page gear: period start day and emergency-fund months (docs/specs/navigation.md). */
export function BudgetSettings() {
    const { value: startDaySetting, isError: startDayError, refresh: refreshStartDay } = useSetting('budget_start_day');
    const { value: monthsSetting, refresh: refreshMonths } = useSetting('emergency_fund_target_months');
    // Local edits win over the fetched value until the next save.
    const [startDayDraft, setStartDay] = useState<string | null>(null);
    const [monthsDraft, setMonths] = useState<string | null>(null);
    const startDay = startDayDraft ?? startDaySetting ?? '1';
    const months = monthsDraft ?? monthsSetting ?? '6';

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
        </div>
    );
}
