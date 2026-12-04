// UI prefs live in cookies, not localStorage, so the server can render the saved
// layout / privacy state directly and nothing shifts (or flashes real numbers) after hydration.
export const PREF_COOKIES = {
    sectionOrder: 'dashboard_section_order',
    collapsed: 'dashboard_collapsed',
    privacy: 'privacy_mode',
} as const;

const ONE_YEAR = 60 * 60 * 24 * 365;

export function writeCookie(name: string, value: string) {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}

export function readCookie(name: string): string | undefined {
    const hit = document.cookie.split('; ').find(c => c.startsWith(`${name}=`));
    return hit === undefined ? undefined : decodeURIComponent(hit.slice(name.length + 1));
}

/** Parses a cookie holding a JSON string array; anything else counts as "not set". */
export function parseStringList(raw: string | null | undefined): string[] | undefined {
    if (!raw) return undefined;
    try {
        const v = JSON.parse(raw);
        return Array.isArray(v) && v.every(x => typeof x === 'string') ? v : undefined;
    } catch {
        return undefined;
    }
}

export function setCategoryCollapsed(category: string, collapsed: boolean) {
    const list = new Set(parseStringList(readCookie(PREF_COOKIES.collapsed)) ?? []);
    if (collapsed) list.add(category); else list.delete(category);
    writeCookie(PREF_COOKIES.collapsed, JSON.stringify([...list]));
}
