'use client';

import { useRouter } from 'next/navigation';
import { PageError } from '@/components/ui/skeleton';

/** The dashboard is fetched on the server, so retrying means re-running that render. */
export function DashboardLoadError() {
    const router = useRouter();
    return (
        <PageError
            title="無法連接後端"
            description="請確認 FastAPI 伺服器已啟動於 127.0.0.1:8000，或 INTERNAL_API_URL 設定正確。"
            onRetry={() => router.refresh()}
        />
    );
}
