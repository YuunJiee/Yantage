import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/lib/api', () => ({ sendTestNotification: vi.fn(), fetchVapidPublicKey: vi.fn(), savePushSubscription: vi.fn(), deletePushSubscription: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { NotificationSettings } from './NotificationSettings';

describe('NotificationSettings (docs/specs/notifications.md)', () => {
    it('explains and disables the switch where push is unavailable', async () => {
        // jsdom has no PushManager / service worker.
        render(<NotificationSettings />);
        expect(await screen.findByText(/不支援通知|https 網址/)).toBeInTheDocument();
        expect(screen.getByRole('switch', { name: '在這支手機收通知' })).toBeDisabled();
    });
});
