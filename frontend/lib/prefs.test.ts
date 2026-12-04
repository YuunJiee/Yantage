import { describe, it, expect, beforeEach } from 'vitest';
import { PREF_COOKIES, parseStringList, readCookie, setCategoryCollapsed, writeCookie } from './prefs';

beforeEach(() => {
    for (const c of document.cookie.split('; ')) {
        const name = c.split('=')[0];
        if (name) document.cookie = `${name}=; path=/; max-age=0`;
    }
});

describe('prefs cookies', () => {
    it('round-trips values that need encoding', () => {
        writeCookie(PREF_COOKIES.sectionOrder, '["chart","goals"]');
        expect(parseStringList(readCookie(PREF_COOKIES.sectionOrder))).toEqual(['chart', 'goals']);
    });

    it('treats missing or malformed values as not set', () => {
        expect(parseStringList(undefined)).toBeUndefined();
        expect(parseStringList('not json')).toBeUndefined();
        expect(parseStringList('[1,2]')).toBeUndefined();
    });

    it('adds and removes collapsed categories without touching the others', () => {
        setCategoryCollapsed('Fluid', true);
        setCategoryCollapsed('Stock', true);
        setCategoryCollapsed('Fluid', false);
        expect(parseStringList(readCookie(PREF_COOKIES.collapsed))).toEqual(['Stock']);
    });
});
