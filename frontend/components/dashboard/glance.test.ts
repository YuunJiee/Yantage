import { describe, it, expect } from 'vitest';
import { assetDayChange, assetDayPct, portfolioDayChange, cashRunwayMonths } from './glance';
import type { Asset, BudgetCategory, RecurringCharge } from '@/lib/types';

const asset = (o: Partial<Asset>) => ({ id: 1, name: 'x', category: 'Stock', include_in_net_worth: true, transactions: [], ...o }) as Asset;

describe('day change (home-glance.md R1)', () => {
    it('is the TWD value times the price move since the previous close', () => {
        const a = asset({ current_price: 110, previous_close: 100, value_twd: 11000 });
        expect(assetDayChange(a)).toBeCloseTo(1000);
        expect(assetDayPct(a)).toBeCloseTo(10);
    });

    it('is null without a previous close, or when the asset is left out of net worth', () => {
        expect(assetDayChange(asset({ current_price: 110, value_twd: 11000 }))).toBeNull();
        expect(assetDayChange(asset({ current_price: 110, previous_close: 100, value_twd: 11000, include_in_net_worth: false }))).toBeNull();
    });

    it('sums across assets and measures % against yesterday', () => {
        const assets = [
            asset({ id: 1, current_price: 110, previous_close: 100, value_twd: 11000 }),
            asset({ id: 2, current_price: 90, previous_close: 100, value_twd: 9000 }),
            asset({ id: 3, category: 'Fluid', current_price: 1, value_twd: 5000 }),
        ];
        const r = portfolioDayChange(assets, 25000)!;
        expect(r.change).toBeCloseTo(0);
        expect(portfolioDayChange([assets[0]], 11000)!.pct).toBeCloseTo(10);
    });

    it('is null when nothing has a previous close', () => {
        expect(portfolioDayChange([asset({ category: 'Fluid', value_twd: 5 })], 5)).toBeNull();
    });
});

describe('cashRunwayMonths (R4)', () => {
    const cash = [asset({ category: 'Fluid', current_price: 1, value_twd: 30000 })];
    it('divides cash by monthly 必要, categories plus 必要 charges', () => {
        const cats = [{ id: 1, name: '吃飯', budget_amount: 5000, group_name: 'Needs' }, { id: 2, name: '玩', budget_amount: 9000, group_name: 'Wants' }] as BudgetCategory[];
        const charges = [{ id: 1, name: '房租', amount: 5000, interval_months: 1, kind: 'bill', group_name: 'Needs', active: true }] as unknown as RecurringCharge[];
        expect(cashRunwayMonths(cash, cats, charges)).toBeCloseTo(3);
    });
    it('is null when there is no 必要 spending', () => {
        expect(cashRunwayMonths(cash, [], [])).toBeNull();
    });
});

import { parseAllocationTargets, parseIndexSymbols } from './glance';

describe('setting parsers', () => {
    it('keeps only positive numeric targets and survives junk', () => {
        expect(parseAllocationTargets('{"Stock":60,"Fluid":40,"Crypto":0,"x":"a"}')).toEqual({ Stock: 60, Fluid: 40 });
        expect(parseAllocationTargets('Stock')).toEqual({});
        expect(parseAllocationTargets(undefined)).toEqual({});
    });
    it('reads the index list, empty on junk', () => {
        expect(parseIndexSymbols('["^TWII","BTC"]')).toEqual(['^TWII', 'BTC']);
        expect(parseIndexSymbols('{')).toEqual([]);
    });
});
