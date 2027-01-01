'use client';

import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Download, Trash2 } from 'lucide-react';
import { SectionLabel } from "@/components/ui/section-label";
import { fetchDashboardData, apiFetch, API_URL } from '@/lib/api';
import { toLocalIso } from '@/lib/utils';
import { NotificationSettings } from '@/components/settings/NotificationSettings';

/** Global settings only; page-specific ones live behind each page's gear (docs/specs/navigation.md). */
export default function SettingsPage() {
    const [resetStep, setResetStep] = useState(0);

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

    return (
        <div className="mx-auto max-w-2xl px-4 py-8 space-y-8">

            <h1 className="font-display text-2xl font-medium tracking-tight">設定</h1>

            <section className="space-y-3">
                <SectionLabel>手機通知</SectionLabel>
                <NotificationSettings />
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

        </div>
    );
}
