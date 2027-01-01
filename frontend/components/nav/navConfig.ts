import { Home, Wallet, PiggyBank, MoreHorizontal } from 'lucide-react';

// docs/specs/navigation.md — the four routed tabs; ＋ sits between 資產 and 預算 and has no route.
export type TabId = 'overview' | 'assets' | 'budget' | 'more';

export const TABS: { id: TabId; href: string; label: string; icon: typeof Home }[] = [
    { id: 'overview', href: '/', label: '總覽', icon: Home },
    { id: 'assets', href: '/assets', label: '資產', icon: Wallet },
    { id: 'budget', href: '/budget', label: '預算', icon: PiggyBank },
    { id: 'more', href: '/more', label: '更多', icon: MoreHorizontal },
];

/** Sub-pages keep their parent tab highlighted and link back to it. */
const SUB_PAGES: Record<string, TabId> = {
    '/history': 'assets',
    '/subscriptions': 'more',
    '/settings': 'more',
};

export function activeTab(pathname: string): TabId | null {
    const tab = TABS.find(t => t.href === pathname);
    if (tab) return tab.id;
    return SUB_PAGES[pathname] ?? null;
}

export function parentOf(pathname: string): { href: string; label: string } | null {
    const parent = SUB_PAGES[pathname];
    if (!parent) return null;
    const tab = TABS.find(t => t.id === parent)!;
    return { href: tab.href, label: tab.label };
}
