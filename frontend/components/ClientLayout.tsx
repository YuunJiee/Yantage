'use client';

import { SWRConfig } from 'swr';
import { PrivacyProvider } from '@/components/PrivacyProvider';
import { TopBar } from '@/components/TopBar';
import { ToastProvider } from '@/components/ui/toast';

export function ClientLayout({ children, initialPrivacy }: { children: React.ReactNode; initialPrivacy?: boolean }) {
    return (
        <SWRConfig value={{
            revalidateOnFocus: false,
            revalidateOnReconnect: true,
            dedupingInterval: 30000,
            errorRetryCount: 2,
        }}>
                    <PrivacyProvider initialPrivacy={initialPrivacy}>
                        <ToastProvider>
                            <div className="min-h-screen bg-background text-foreground">
                                <TopBar />
                                <main className="min-h-[calc(100vh-3.5rem)]">
                                    {children}
                                </main>
                            </div>
                        </ToastProvider>
                    </PrivacyProvider>
        </SWRConfig>
    );
}
