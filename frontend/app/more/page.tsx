'use client';

import { useEffect, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { ChevronRight, History, SquareSplitHorizontal, PiggyBank, Wallet, Bell, Database, LayoutDashboard, type LucideIcon } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { SectionLabel } from '@/components/ui/section-label';
import { BudgetSettings } from '@/components/settings/BudgetSettings';
import { AssetSettings } from '@/components/settings/AssetSettings';
import { NotificationSettings } from '@/components/settings/NotificationSettings';
import { HomeSettings } from '@/components/settings/HomeSettings';
import { parseIndexSymbols, parseAllocationTargets } from '@/components/dashboard/glance';
import { formatMoney } from '@/lib/utils';
import { useIntegrations, useSetting } from '@/lib/hooks';
import { currentSubscription, pushSupport } from '@/lib/push';

type SheetId = 'home' | 'budget' | 'assets' | 'notifications';
const SHEETS: Record<SheetId, { title: string; Component: ComponentType }> = {
    home: { title: '總覽設定', Component: HomeSettings },
    budget: { title: '預算設定', Component: BudgetSettings },
    assets: { title: '資產設定', Component: AssetSettings },
    notifications: { title: '手機通知', Component: NotificationSettings },
};

function Row({ icon: Icon, label, hint, href, onClick }: { icon: LucideIcon; label: string; hint?: string; href?: string; onClick?: () => void }) {
    const body = (
        <>
            <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted">
                    <Icon className="h-4 w-4 text-foreground/70" aria-hidden />
                </span>
                <span className="min-w-0">
                    <span className="block text-sm font-medium">{label}</span>
                    {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
                </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden />
        </>
    );
    const cls = 'flex w-full min-h-16 items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors';
    return href ? <Link href={href} className={cls}>{body}</Link> : <button type="button" onClick={onClick} className={cls}>{body}</button>;
}

/** 更多: one tap to every page and setting, each row showing its current state (docs/specs/navigation.md Revision 1). */
export default function MorePage() {
    const [open, setOpen] = useState<SheetId | null>(null);
    const { value: startDay } = useSetting('budget_start_day');
    const { value: trackingSince } = useSetting('card_tracking_since');
    const { value: months } = useSetting('emergency_fund_target_months');
    const { value: interval } = useSetting('price_update_interval_minutes');
    const { value: nwTarget } = useSetting('net_worth_target');
    const { value: indices } = useSetting('market_indices');
    const { value: allocation } = useSetting('allocation_targets');
    const { connections } = useIntegrations();
    const [push, setPush] = useState<'on' | 'off' | 'unsupported' | null>(null);

    useEffect(() => {
        // Re-read after the notification sheet closes; only the browser knows.
        if (open !== null) return;
        const check = async () => pushSupport() !== 'ok' ? 'unsupported' as const : (await currentSubscription()) ? 'on' as const : 'off' as const;
        check().then(setPush).catch(() => setPush('off'));
    }, [open]);

    const sheet = open ? SHEETS[open] : null;
    const pushHint = push === 'on' ? '已開啟：每天早上 9 點提醒' : push === 'off' ? '未開啟：繳卡費、固定扣款、結算提醒' : push === 'unsupported' ? '要用 https 網址在 Chrome 開啟' : '…';

    return (
        <div className="mx-auto max-w-2xl px-4 py-6 space-y-6">
            <h1 className="sr-only">更多</h1>

            <section className="space-y-3">
                <SectionLabel>紀錄</SectionLabel>
                <div className="rounded-2xl border border-border bg-card divide-y divide-border/50 overflow-hidden">
                    <Row icon={History} label="歷史紀錄" href="/history" />
                    <Row icon={SquareSplitHorizontal} label="分帳訂閱" href="/subscriptions" />
                </div>
            </section>

            <section className="space-y-3">
                <SectionLabel>設定</SectionLabel>
                <div className="rounded-2xl border border-border bg-card divide-y divide-border/50 overflow-hidden">
                    <Row icon={LayoutDashboard} label="總覽" onClick={() => setOpen('home')}
                        hint={`淨值目標 ${Number(nwTarget) > 0 ? formatMoney(Number(nwTarget), { notation: 'compact' }) : '未設定'} · 大盤 ${parseIndexSymbols(indices ?? '["^TWII","^GSPC","BTC"]').length} 個`} />
                    <Row icon={PiggyBank} label="預算" onClick={() => setOpen('budget')}
                        hint={`每月 ${startDay ?? '1'} 號結算 · 信用卡追蹤${trackingSince ? '開' : '關'} · 緊急預備金 ${months ?? '6'} 個月`} />
                    <Row icon={Wallet} label="資產" onClick={() => setOpen('assets')}
                        hint={`${connections.length} 個串接 · 價格每 ${interval ?? '60'} 分鐘更新 · 目標配置${Object.keys(parseAllocationTargets(allocation)).length ? '已設定' : '未設定'}`} />
                    <Row icon={Bell} label="手機通知" onClick={() => setOpen('notifications')} hint={pushHint} />
                    <Row icon={Database} label="資料" hint="匯出 JSON／CSV、清除所有資料" href="/settings" />
                </div>
            </section>

            <Sheet isOpen={sheet !== null} onClose={() => setOpen(null)} title={sheet?.title ?? ''}>
                {sheet && <sheet.Component />}
            </Sheet>
        </div>
    );
}
