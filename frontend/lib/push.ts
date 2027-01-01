import { deletePushSubscription, fetchVapidPublicKey, savePushSubscription } from '@/lib/api';

/** Web push needs a secure context (the ts.net HTTPS URL or localhost), a service worker
 *  and the Push API (docs/specs/notifications.md). */
export function pushSupport(): 'ok' | 'insecure' | 'unsupported' {
    if (typeof window === 'undefined') return 'unsupported';
    if (!window.isSecureContext) return 'insecure';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
    return 'ok';
}

export function registerServiceWorker(): Promise<ServiceWorkerRegistration> | null {
    if (pushSupport() !== 'ok') return null;
    return navigator.serviceWorker.register('/sw.js');
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
    const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(padded);
    const out = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
    if (pushSupport() !== 'ok') return null;
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? reg.pushManager.getSubscription() : null;
}

/** Asks permission, subscribes this device and tells the backend. */
export async function enablePush(): Promise<'granted' | 'denied'> {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return 'denied';
    const reg = await (registerServiceWorker() ?? Promise.reject(new Error('unsupported')));
    await navigator.serviceWorker.ready;
    const { key } = await fetchVapidPublicKey();
    const sub = (await reg.pushManager.getSubscription())
        ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
    const json = sub.toJSON();
    await savePushSubscription({ endpoint: sub.endpoint, keys: { p256dh: json.keys!.p256dh, auth: json.keys!.auth } });
    return 'granted';
}

export async function disablePush(): Promise<void> {
    const sub = await currentSubscription();
    if (!sub) return;
    await deletePushSubscription(sub.endpoint);
    await sub.unsubscribe();
}
