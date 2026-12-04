import { describe, it, expect } from 'vitest';
import { formatMoney, toLocalIso, toTwTicker } from './utils';

describe('formatMoney', () => {
    it('formats a positive integer with $ prefix and thousands separators', () => {
        expect(formatMoney(12345)).toBe('$12,345');
    });

    it('formats zero', () => {
        expect(formatMoney(0)).toBe('$0');
    });

    it('formats negative numbers', () => {
        expect(formatMoney(-500)).toBe('$-500');
    });

    it('respects passed-through Intl.NumberFormat options', () => {
        expect(formatMoney(1234.5, { maximumFractionDigits: 1 })).toBe('$1,234.5');
    });
});

describe('toLocalIso / toTwTicker', () => {
    it('keeps local wall-clock time through a naive round trip', () => {
        expect(toLocalIso(new Date('2026-12-04T10:30:00'))).toBe('2026-12-04T10:30');
    });

    it('does not double-suffix listed or OTC tickers', () => {
        expect(toTwTicker('2330')).toBe('2330.TW');
        expect(toTwTicker('2330.TW')).toBe('2330.TW');
        expect(toTwTicker('6488.TWO')).toBe('6488.TWO');
    });
});
