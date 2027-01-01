'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { mutate, preload } from 'swr';
import { Eye, EyeOff, ArrowLeft, RefreshCw, Settings2 } from 'lucide-react';
import { usePrivacy } from '@/components/PrivacyProvider';
import { useToast } from '@/components/ui/toast';
import { Sheet } from '@/components/ui/sheet';
import { fetchSetting, refreshPrices } from '@/lib/api';
import { SWR_KEYS } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { TABS, activeTab, parentOf } from './navConfig';
import { PAGE_SETTINGS } from './pageSettings';

const iconButton = 'flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40';

/** Replaces the old TopBar: back link or tab name, then privacy, refresh (總覽) and the page's own settings. */
export function AppHeader() {
    const pathname = usePathname();
    const { isPrivacyMode, togglePrivacyMode } = usePrivacy();
    const { toast } = useToast();
    const [refreshing, setRefreshing] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);

    const parent = parentOf(pathname);
    const tab = TABS.find(t => t.id === activeTab(pathname));
    const settings = PAGE_SETTINGS[pathname];
    const isHome = pathname === '/';

    useEffect(() => {
        // Warm the gear's settings so its sheet doesn't open empty and then jump.
        settings?.keys.forEach(k => preload(SWR_KEYS.setting(k), () => fetchSetting(k)));
    }, [settings]);

    const handleRefresh = async () => {
        if (refreshing) return;
        setRefreshing(true);
        try {
            await refreshPrices();
            mutate(SWR_KEYS.dashboard);
        } catch {
            toast('報價更新失敗，請稍後再試', 'error');
        } finally {
            setRefreshing(false);
        }
    };

    return (
        <header className="sticky top-0 z-40 h-14 border-b border-border/60 bg-background/90 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
            <div className="flex h-full items-center justify-between pl-5 pr-2">
                {parent ? (
                    <Link href={parent.href} className="-my-2 flex items-center gap-1.5 py-3 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                        <ArrowLeft className="h-4 w-4" />
                        {parent.label}
                    </Link>
                ) : (
                    // The desktop rail already names the page.
                    <span className="text-base font-semibold md:invisible">{tab?.label ?? 'Yantage'}</span>
                )}
                <div className="flex items-center">
                    {isHome && (
                        <button type="button" onClick={handleRefresh} disabled={refreshing} className={iconButton} aria-label="重整報價">
                            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                        </button>
                    )}
                    <button type="button" onClick={togglePrivacyMode} className={iconButton} aria-label={isPrivacyMode ? '顯示數字' : '隱藏數字'}>
                        {isPrivacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                    {settings && (
                        <button type="button" onClick={() => setSettingsOpen(true)} className={iconButton} aria-label={settings.title}>
                            <Settings2 className="h-4 w-4" />
                        </button>
                    )}
                </div>
            </div>
            {settings && (
                <Sheet isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} title={settings.title}>
                    <div className="py-4"><settings.Component /></div>
                </Sheet>
            )}
        </header>
    );
}
