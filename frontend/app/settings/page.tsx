'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import { Download, Trash2, History, PieChart, ChevronRight, SquareSplitHorizontal, Link as LinkIcon } from 'lucide-react';
import { CategoryVisibility } from "@/components/CategoryVisibility";
import { IntegrationDialog } from "@/components/IntegrationDialog";
import { SectionLabel } from "@/components/ui/section-label";
import { PageError } from "@/components/ui/skeleton";
import { updateSetting, fetchDashboardData, apiFetch, API_URL } from '@/lib/api';
import { toLocalIso } from '@/lib/utils';
import { useSetting } from '@/lib/hooks';

export default function SettingsPage() {
    const { value: budgetStartDaySetting, isError: budgetStartDayError, refresh: refreshBudgetStartDay } = useSetting('budget_start_day');
    const { value: updateIntervalSetting, isError: updateIntervalError, refresh: refreshUpdateInterval } = useSetting('price_update_interval_minutes');
    const { value: emergencyMonthsSetting, refresh: refreshEmergencyMonths } = useSetting('emergency_fund_target_months');
    const [emergencyMonthsDraft, setEmergencyMonths] = useState<string | null>(null);
    const emergencyMonths = emergencyMonthsDraft ?? emergencyMonthsSetting ?? '6';
    // Local edits win over the fetched value until the next save.
    const [budgetDayDraft, setBudgetStartDay] = useState<string | null>(null);
    const [intervalDraft, setUpdateInterval] = useState<string | null>(null);
    const budgetStartDay = budgetDayDraft ?? budgetStartDaySetting ?? '1';
    const updateInterval = intervalDraft ?? updateIntervalSetting ?? '60';
    const [resetStep, setResetStep] = useState(0);
    const [isIntegrationOpen, setIsIntegrationOpen] = useState(false);

    const handleSaveUpdateInterval = async (val: string) => {
        setUpdateInterval(val);
        await updateSetting('price_update_interval_minutes', val);
        refreshUpdateInterval();
    };

    const handleSaveBudgetDay = async (val: string) => {
        setBudgetStartDay(val);
        await updateSetting('budget_start_day', val);
        refreshBudgetStartDay();
    };

    const handleSaveEmergencyMonths = async (val: string) => {
        setEmergencyMonths(val);
        await updateSetting('emergency_fund_target_months', val);
        refreshEmergencyMonths();
    };

    const handleExport = async () => {
        try {
            const data = await fetchDashboardData();
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `asset_dashboard_export_${toLocalIso().slice(0, 10)}.json`;
            a.click();
        } catch (e) {
            console.error("Export failed:", e);
        }
    };

    const handleReset = async () => {
        try {
            await apiFetch('/system/reset', { method: 'DELETE' });
            window.location.href = '/';
        } catch (e) {
            console.error(e);
            setResetStep(0);
        }
    };

    if (budgetStartDayError || updateIntervalError) {
        return <PageError onRetry={() => { refreshBudgetStartDay(); refreshUpdateInterval(); }} />;
    }

    return (
        <div className="mx-auto max-w-2xl px-4 py-8 space-y-8 pb-24">

            <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Yantage</p>
                <h1 className="font-display text-2xl font-medium tracking-tight">設定</h1>
            </div>

            {/* Quick links */}
            <section className="space-y-2">
                <SectionLabel>頁面</SectionLabel>
                <div className="rounded-2xl border border-border bg-card divide-y divide-border/50 overflow-hidden">
                    <Link href="/budget" className="flex items-center justify-between px-4 py-3 hover:bg-muted/40 transition-colors">
                        <div className="flex items-center gap-3">
                            <PieChart className="w-4 h-4 text-muted-foreground" />
                            <span className="text-sm font-medium">預算規劃</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                    </Link>
                    <Link href="/history" className="flex items-center justify-between px-4 py-3 hover:bg-muted/40 transition-colors">
                        <div className="flex items-center gap-3">
                            <History className="w-4 h-4 text-muted-foreground" />
                            <span className="text-sm font-medium">歷史紀錄</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                    </Link>
                    <Link href="/subscriptions" className="flex items-center justify-between px-4 py-3 hover:bg-muted/40 transition-colors">
                        <div className="flex items-center gap-3">
                            <SquareSplitHorizontal className="w-4 h-4 text-muted-foreground" />
                            <span className="text-sm font-medium">分帳訂閱</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                    </Link>
                    <button
                        type="button"
                        onClick={() => setIsIntegrationOpen(true)}
                        className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/40 transition-colors"
                    >
                        <div className="flex items-center gap-3">
                            <LinkIcon className="w-4 h-4 text-muted-foreground" />
                            <span className="text-sm font-medium">串接整合</span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                    </button>
                </div>
            </section>

            {/* Preferences */}
            <section className="space-y-3">
                <SectionLabel>偏好設定</SectionLabel>
                <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                    <div className="flex items-center justify-between px-4 py-3">
                        <div>
                            <p className="text-sm font-medium">價格更新頻率</p>
                            <p className="text-xs text-muted-foreground mt-0.5">自動抓取股票和加密貨幣最新價格的間隔</p>
                        </div>
                        <div className="w-[160px] shrink-0">
                            <CustomSelect
                                value={updateInterval}
                                onChange={handleSaveUpdateInterval}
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
            </section>

            {/* Budget cycle */}
            <section className="space-y-3">
                <SectionLabel>預算週期</SectionLabel>
                <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                    <div className="flex items-center justify-between px-4 py-3">
                        <div>
                            <p className="text-sm font-medium">每月結算日</p>
                            <p className="text-xs text-muted-foreground mt-0.5">{`每月 ${budgetStartDay} 號開始新一期（信用卡帳單日的隔天）`}</p>
                        </div>
                        <Input
                            type="number"
                            min="1"
                            max="31"
                            className="w-20 bg-muted/50 border border-border text-center shrink-0"
                            value={budgetStartDay}
                            onChange={(e) => {
                                const val = parseInt(e.target.value);
                                if (val >= 1 && val <= 31) handleSaveBudgetDay(e.target.value);
                                else if (e.target.value === '') setBudgetStartDay('');
                            }}
                            onBlur={(e) => {
                                if (!e.target.value || parseInt(e.target.value) < 1) handleSaveBudgetDay('1');
                                if (parseInt(e.target.value) > 31) handleSaveBudgetDay('31');
                            }}
                        />
                    </div>
                    <div className="flex items-center justify-between px-4 py-3">
                        <div>
                            <label htmlFor="emergency-months" className="text-sm font-medium">緊急預備金目標</label>
                            <p className="text-xs text-muted-foreground mt-0.5">{`存到 ${emergencyMonths} 個月的固定與生活支出`}</p>
                        </div>
                        <Input
                            id="emergency-months"
                            type="number"
                            min="1"
                            max="24"
                            className="w-20 bg-muted/50 border border-border text-center shrink-0"
                            value={emergencyMonths}
                            onChange={(e) => {
                                const val = parseInt(e.target.value);
                                if (val >= 1 && val <= 24) handleSaveEmergencyMonths(e.target.value);
                                else if (e.target.value === '') setEmergencyMonths('');
                            }}
                            onBlur={(e) => {
                                if (!e.target.value || parseInt(e.target.value) < 1) handleSaveEmergencyMonths('6');
                                if (parseInt(e.target.value) > 24) handleSaveEmergencyMonths('24');
                            }}
                        />
                    </div>
                </div>
            </section>

            {/* Category visibility */}
            <section className="space-y-3">
                <SectionLabel>資產顯示設定</SectionLabel>
                <div className="rounded-2xl border border-border bg-card px-4 py-3">
                    <CategoryVisibility />
                </div>
            </section>

            {/* Data management */}
            <section className="space-y-3">
                <SectionLabel>資料管理</SectionLabel>
                <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
                    <div className="flex items-center justify-between px-4 py-3">
                        <p className="text-sm font-medium">匯出資產</p>
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={handleExport}>
                                <Download className="w-3.5 h-3.5 mr-1.5" /> JSON
                            </Button>
                            <Button variant="outline" onClick={() => window.open(`${API_URL}/system/export/csv`, '_blank')}>
                                <Download className="w-3.5 h-3.5 mr-1.5" /> CSV
                            </Button>
                        </div>
                    </div>
                    <div className="flex items-center justify-between px-4 py-3">
                        <div>
                            <p className="text-sm font-medium text-red-700">系統重置</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {resetStep === 0 && '刪除所有資產、交易紀錄和目標'}
                                {resetStep === 1 && '確定要刪除所有資料？此操作無法復原。'}
                                {resetStep === 2 && '最後確認：所有資料將永久消失。'}
                            </p>
                        </div>
                        {resetStep === 0 && (
                            <Button variant="destructive" onClick={() => setResetStep(1)}>
                                <Trash2 className="w-3.5 h-3.5 mr-1.5" /> 重置
                            </Button>
                        )}
                        {resetStep === 1 && (
                            <div className="flex gap-2">
                                <Button variant="outline" onClick={() => setResetStep(0)}>取消</Button>
                                <Button variant="destructive" onClick={() => setResetStep(2)}>確定</Button>
                            </div>
                        )}
                        {resetStep === 2 && (
                            <div className="flex gap-2">
                                <Button variant="outline" onClick={() => setResetStep(0)}>取消</Button>
                                <Button variant="destructive" onClick={handleReset}>確定清除</Button>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            <IntegrationDialog
                isOpen={isIntegrationOpen}
                onClose={() => setIsIntegrationOpen(false)}
            />
        </div>
    );
}
