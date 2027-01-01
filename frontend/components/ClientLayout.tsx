'use client';

import { useEffect } from 'react';
import { SWRConfig } from 'swr';
import { registerServiceWorker } from '@/lib/push';
import { PrivacyProvider } from '@/components/PrivacyProvider';
import { AppHeader } from '@/components/nav/AppHeader';
import { AppNav } from '@/components/nav/AppNav';
import { ToastProvider } from '@/components/ui/toast';

export function ClientLayout({ children, initialPrivacy }: { children: React.ReactNode; initialPrivacy?: boolean }) {
    // Keeps the push worker installed so notifications arrive with the page closed.
    useEffect(() => { registerServiceWorker()?.catch(() => {}); }, []);
    return (
        <SWRConfig value={{
            revalidateOnFocus: false,
            revalidateOnReconnect: true,
            dedupingInterval: 30000,
            errorRetryCount: 2,
        }}>
                    <PrivacyProvider initialPrivacy={initialPrivacy}>
                        <ToastProvider>
                            <div className="min-h-screen bg-background text-foreground md:pl-56">
                                <AppHeader />
                                {/* Bottom padding clears the phone tab bar (3.5rem + the raised ＋) and the home indicator. */}
                                <main className="min-h-[calc(100vh-3.5rem)] pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
                                    {children}
                                </main>
                                <AppNav />
                            </div>
                        </ToastProvider>
                    </PrivacyProvider>
        </SWRConfig>
    );
}
