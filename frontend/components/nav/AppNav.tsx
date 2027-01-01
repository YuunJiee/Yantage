'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus, Receipt, Wallet, Target, CreditCard } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { SpendingDialog } from '@/components/budget/SpendingDialog';
import { CardPaymentDialog } from '@/components/budget/CardPaymentDialog';
import { AddAssetDialog } from '@/components/AddAssetDialog';
import { GoalDialog } from '@/components/GoalDialog';
import { useSpendingCurrent } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { TABS, activeTab, type TabId } from './navConfig';

type Dialog = 'spending' | 'payment' | 'asset' | 'goal' | null;

/** Bottom tab bar on phones, left rail on desktop, with the ＋ 記一筆 sheet (docs/specs/navigation.md). */
export function AppNav() {
    const pathname = usePathname();
    const current = activeTab(pathname);
    const [actionsOpen, setActionsOpen] = useState(false);
    const [dialog, setDialog] = useState<Dialog>(null);
    const { current: spending } = useSpendingCurrent();

    const open = (d: Dialog) => { setActionsOpen(false); setDialog(d); };

    const tabLink = (id: TabId, variant: 'bar' | 'rail') => {
        const tab = TABS.find(t => t.id === id)!;
        const Icon = tab.icon;
        const active = current === id;
        return (
            <Link
                key={id}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                    'font-medium transition-colors',
                    variant === 'bar'
                        ? 'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px]'
                        : 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm',
                    active
                        ? cn('text-foreground', variant === 'rail' && 'bg-muted')
                        : 'text-muted-foreground hover:text-foreground',
                )}
            >
                <Icon className="h-5 w-5" aria-hidden />
                {tab.label}
            </Link>
        );
    };

    const action = (d: Exclude<Dialog, null>, Icon: typeof Plus, label: string, hint?: string) => (
        <button
            type="button"
            onClick={() => open(d)}
            className="flex min-h-12 items-center gap-3 rounded-xl border border-border px-4 py-3 text-left text-sm font-medium hover:bg-muted/40 transition-colors"
        >
            <Icon className="h-5 w-5 text-muted-foreground" aria-hidden />
            {label}
            {hint && <span className="ml-auto text-xs font-normal text-muted-foreground">{hint}</span>}
        </button>
    );

    return (
        <>
            {/* Desktop rail */}
            <nav aria-label="主要導覽" className="fixed inset-y-0 left-0 z-40 hidden w-56 flex-col gap-1 border-r border-border/60 bg-background p-4 md:flex">
                <span className="mb-4 px-3 font-display italic text-[1.15rem] font-medium tracking-tight select-none">Yantage</span>
                <button
                    type="button"
                    onClick={() => setActionsOpen(true)}
                    className="mb-3 flex items-center justify-center gap-2 rounded-xl bg-foreground py-2.5 text-sm font-medium text-background hover:opacity-85 transition-opacity"
                >
                    <Plus className="h-4 w-4" aria-hidden /> 記一筆
                </button>
                {TABS.map(t => tabLink(t.id, 'rail'))}
            </nav>

            {/* Phone bottom bar */}
            <nav aria-label="主要導覽" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-end border-t border-border/60 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
                {tabLink('overview', 'bar')}
                {tabLink('assets', 'bar')}
                <div className="flex justify-center">
                    <button
                        type="button"
                        onClick={() => setActionsOpen(true)}
                        aria-label="記一筆"
                        className="-mt-5 mb-1.5 flex h-14 w-14 items-center justify-center rounded-full bg-foreground text-background shadow-lg active:scale-95 transition-transform"
                    >
                        <Plus className="h-6 w-6" aria-hidden />
                    </button>
                </div>
                {tabLink('budget', 'bar')}
                {tabLink('more', 'bar')}
            </nav>

            <Sheet isOpen={actionsOpen} onClose={() => setActionsOpen(false)} title="記一筆">
                <div className="grid gap-2 py-4">
                    {action('spending', Receipt, '更新本期支出', '最常用')}
                    {action('payment', CreditCard, '繳卡費')}
                    {action('asset', Wallet, '新增帳戶')}
                    {action('goal', Target, '新增目標')}
                </div>
            </Sheet>

            <SpendingDialog open={dialog === 'spending'} onOpenChange={(o) => !o && setDialog(null)} period={spending?.entry ?? null} isCurrent
                cardSource={spending?.card_spent_source ?? 'manual'} />
            <CardPaymentDialog open={dialog === 'payment'} onOpenChange={(o) => !o && setDialog(null)} />
            <AddAssetDialog isOpen={dialog === 'asset'} onClose={() => setDialog(null)} />
            <GoalDialog isOpen={dialog === 'goal'} onClose={() => setDialog(null)} initialGoal={null} />
        </>
    );
}
