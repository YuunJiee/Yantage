import { useState, useEffect, useCallback } from 'react';
import { lookupTicker } from './api';
import { toTwTicker } from './utils';

interface UseTickerLookupResult {
    fetchedPrice: number | null;
    clearPrice: () => void;
}

/**
 * Debounced ticker lookup for Stock / Crypto categories.
 * Calls onNameFetched / onPriceFetched once when the API returns data.
 */
export function useTickerLookup(
    ticker: string,
    category: string,
    market: string,
    onNameFetched: (name: string) => void,
    onPriceFetched: (price: number) => void,
): UseTickerLookupResult {
    const [fetchedPrice, setFetchedPrice] = useState<number | null>(null);

    useEffect(() => {
        setFetchedPrice(null);
        if (!ticker || ticker.trim().length < 2) return;
        if (category !== 'Stock' && category !== 'Crypto') return;

        let tickerToLookup = ticker;
        if (category === 'Stock' && market === 'TW') {
            tickerToLookup = toTwTicker(tickerToLookup);
        }
        if (category === 'Crypto' && !tickerToLookup.includes('-')) {
            tickerToLookup = `${tickerToLookup}-USD`;
        }

        let cancelled = false;
        const id = setTimeout(async () => {
            try {
                const result = await lookupTicker(tickerToLookup);
                if (cancelled) return;
                if (result.name && !result.error) onNameFetched(result.name);
                if (result.price) {
                    setFetchedPrice(result.price);
                    onPriceFetched(result.price);
                } else {
                    setFetchedPrice(null);
                }
            } catch {
                if (!cancelled) setFetchedPrice(null);
            }
        }, 500);

        return () => { cancelled = true; clearTimeout(id); };
    // onNameFetched / onPriceFetched are inline callbacks — exclude from deps to avoid loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ticker, category, market]);

    const clearPrice = useCallback(() => setFetchedPrice(null), []);
    return { fetchedPrice, clearPrice };
}
