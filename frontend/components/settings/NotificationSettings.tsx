'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { sendTestNotification } from '@/lib/api';
import { currentSubscription, disablePush, enablePush, pushSupport } from '@/lib/push';

/** 更多 → 設定 → 手機通知 (docs/specs/notifications.md). */
export function NotificationSettings() {
    const { toast } = useToast();
    const [support, setSupport] = useState<ReturnType<typeof pushSupport> | null>(null);
    const [enabled, setEnabled] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        // Only known in the browser; rendering it on the server would mismatch.
        const s = pushSupport();
        setSupport(s);
        if (s === 'ok') currentSubscription().then(sub => setEnabled(!!sub)).catch(() => {});
    }, []);

    const toggle = async (on: boolean) => {
        setBusy(true);
        try {
            if (on) {
                const result = await enablePush();
                if (result === 'denied') toast('通知權限被封鎖了，請到瀏覽器的網站設定裡開啟', 'error');
                setEnabled(result === 'granted');
            } else {
                await disablePush();
                setEnabled(false);
            }
        } catch {
            toast(on ? '開啟通知失敗' : '關閉通知失敗', 'error');
        } finally {
            setBusy(false);
        }
    };

    const test = async () => {
        setBusy(true);
        try {
            const { sent } = await sendTestNotification();
            toast(sent > 0 ? '已送出測試通知' : '沒有送到任何裝置，請重新開啟通知', sent > 0 ? 'success' : 'error');
        } catch {
            toast('送出測試通知失敗', 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="rounded-2xl border border-border bg-card divide-y divide-border/50">
            <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                    <label htmlFor="push-enabled" className="text-sm font-medium">在這支手機收通知</label>
                    <p className="text-xs text-muted-foreground">每天早上 9 點：繳卡費、明天的固定扣款、新的一期、太久沒更新支出</p>
                </div>
                <Switch id="push-enabled" checked={enabled} onCheckedChange={toggle} disabled={busy || support !== 'ok'} />
            </div>
            {support === 'insecure' && (
                <p className="px-4 py-3 text-xs text-amber-700">要用 https 網址開（Tailscale 的 …ts.net），瀏覽器才允許通知。</p>
            )}
            {support === 'unsupported' && (
                <p className="px-4 py-3 text-xs text-amber-700">這個瀏覽器不支援通知。Android 請用 Chrome 開啟。</p>
            )}
            {enabled && (
                <div className="flex items-center justify-between px-4 py-3">
                    <p className="text-sm">送一則測試通知</p>
                    <Button variant="outline" onClick={test} disabled={busy}>測試</Button>
                </div>
            )}
        </div>
    );
}
