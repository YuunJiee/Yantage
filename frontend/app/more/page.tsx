import Link from 'next/link';
import { ChevronRight, SquareSplitHorizontal, Settings } from 'lucide-react';

const LINKS = [
    { href: '/subscriptions', label: '分帳訂閱', hint: '跟別人分攤的訂閱與收款', icon: SquareSplitHorizontal },
    { href: '/settings', label: '設定', hint: '匯出資產、系統重置', icon: Settings },
];

/** 更多 tab: pages used too rarely to earn a tab of their own (docs/specs/navigation.md). */
export default function MorePage() {
    return (
        <div className="mx-auto max-w-2xl px-4 py-6">
            <h1 className="sr-only">更多</h1>
            <div className="rounded-2xl border border-border bg-card divide-y divide-border/50 overflow-hidden">
                {LINKS.map(({ href, label, hint, icon: Icon }) => (
                    <Link key={href} href={href} className="flex min-h-14 items-center justify-between px-4 py-3 hover:bg-muted/40 transition-colors">
                        <span className="flex items-center gap-3">
                            <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
                            <span>
                                <span className="block text-sm font-medium">{label}</span>
                                <span className="block text-xs text-muted-foreground">{hint}</span>
                            </span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground/50" aria-hidden />
                    </Link>
                ))}
            </div>
        </div>
    );
}
