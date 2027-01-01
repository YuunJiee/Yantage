'use client';

import { useState } from 'react';
import { SheetFooter } from '@/components/ui/sheet';
import { Button } from "@/components/ui/button";
import { cn, toLocalIso } from "@/lib/utils";
import { createTransaction } from '@/lib/api';
import { useFormSubmit } from '@/lib/useFormSubmit';
import { mutate } from 'swr';
import { SWR_KEYS } from '@/lib/hooks';
import { MoneyInput } from '@/components/ui/MoneyInput';
import type { Asset } from '@/lib/types';

interface QuickAdjustViewProps {
    asset: Asset;
    onClose: () => void;
    onBack?: () => void;
}

export function QuickAdjustView({ asset, onClose, onBack }: QuickAdjustViewProps) {
    const [mode, setMode] = useState<'set' | 'adjust'>('set');
    const [value, setValue] = useState('');
    const [price, setPrice] = useState(String(asset.current_price || ''));

    const [date, setDate] = useState(() => toLocalIso());

    const currentBalance = asset.transactions?.reduce((acc, t) => acc + t.amount, 0) ?? 0;
    const needsPrice = asset.category === 'Stock' || asset.category === 'Crypto';
    // Only Taiwan stocks are quoted in TWD; US stocks, funds and coins in USD.
    const priceCurrency = asset.sub_category === 'TW Stock' ? 'TWD' : 'USD';
    const unit = asset.category === 'Stock' ? ' 股' : asset.category === 'Crypto' ? ` ${(asset.ticker ?? '').replace(/-USD$/, '')}` : '';
    const showBalance = (n: number) => needsPrice ? `${n.toLocaleString()}${unit}` : `$${n.toLocaleString()}`;

    const { submit: submitAdjust, loading } = useFormSubmit(async () => {
        const amount = parseFloat(value);
        if (isNaN(amount)) return;
        const diff = mode === 'set' ? amount - currentBalance : amount;
        if (diff !== 0) {
            await createTransaction(asset.id, {
                amount: diff,
                buy_price: parseFloat(price) || asset.current_price || 1,
                date,
            });
        }
        mutate(SWR_KEYS.dashboard);
        onClose();
        setValue('');
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitAdjust();
    };

    const parsedValue = parseFloat(value);
    const resultBalance = !isNaN(parsedValue)
        ? (mode === 'set' ? parsedValue : currentBalance + parsedValue)
        : null;
    const diff = !isNaN(parsedValue)
        ? (mode === 'set' ? parsedValue - currentBalance : parsedValue)
        : null;

    return (
        <form onSubmit={handleSubmit} className="space-y-0">

            {/* ── 目前餘額 ────────────────────────────── */}
            <div className="pb-5 text-center">
                <p className="text-sm font-medium text-foreground mb-2">{needsPrice ? '目前持有' : '目前餘額'}</p>
                <p className="font-display text-4xl font-medium tabular-nums">
                    {showBalance(currentBalance)}
                </p>
            </div>

            {/* ── 調整方式 ────────────────────────────── */}
            <div className="border-t border-border/20 py-5 space-y-4">
                <div className="flex gap-1 rounded-xl border border-border/60 bg-muted/40 p-1 w-fit mx-auto">
                    {(['set', 'adjust'] as const).map(m => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => { setMode(m); setValue(''); }}
                            className={cn(
                                'rounded-lg px-4 py-1.5 text-xs font-medium transition-all duration-200',
                                mode === m
                                    ? 'bg-background text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            {m === 'set' ? '設定為' : '增減'}
                        </button>
                    ))}
                </div>

                <div className="space-y-1.5">
                    <label htmlFor="adjust-amount" className="block text-sm font-medium">
                        {mode === 'set' ? (needsPrice ? '新的持有數量' : '新餘額') : (needsPrice ? '買進或賣出數量' : '增減金額')}
                    </label>
                    <div className="flex gap-2">
                        {mode === 'adjust' && (
                            // iOS number keypads have no minus key, so the sign is a button.
                            <button type="button" onClick={() => setValue(v => v.startsWith('-') ? v.slice(1) : `-${v}`)}
                                aria-label={value.startsWith('-') ? '改成增加' : '改成減少'}
                                className={cn('h-12 w-14 shrink-0 rounded-xl border text-sm font-medium transition-colors',
                                    value.startsWith('-') ? 'border-trend-down/40 text-trend-down' : 'border-trend-up/40 text-trend-up')}>
                                {value.startsWith('-') ? (needsPrice ? '賣出' : '減少') : (needsPrice ? '買進' : '增加')}
                            </button>
                        )}
                        <MoneyInput id="adjust-amount"
                            autoFocus
                            placeholder={mode === 'set' ? '例如：5,000' : '例如：200'}
                            className="tabular-nums text-xl h-12 flex-1"
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                        />
                    </div>
                    {diff !== null ? (
                        <p className="text-xs text-muted-foreground text-right tabular-nums">
                            {mode === 'set'
                                ? `調整 ${diff >= 0 ? '+' : ''}${diff.toLocaleString()}`
                                : `新的${needsPrice ? '持有' : '餘額'} ${showBalance(resultBalance ?? 0)}`}
                        </p>
                    ) : value !== '' ? (
                        <p className="text-xs text-destructive text-right">請輸入有效數字</p>
                    ) : null}
                </div>

                {/* ── 成交價（股票 / 加密） ─────────────────── */}
                {needsPrice && (
                    <div className="space-y-1.5">
                        <label htmlFor="adjust-price" className="block text-sm font-medium">
                            成交價（{priceCurrency}）
                        </label>
                        <MoneyInput id="adjust-price"
                            value={price}
                            onChange={e => setPrice(e.target.value)}
                            placeholder="例如：150.00"
                            className="tabular-nums"
                        />
                    </div>
                )}
                {/* ── 日期 ────────────────────────────────── */}
                <div className="space-y-1.5">
                    <label htmlFor="adjust-date" className="block text-sm font-medium">日期</label>
                    <input id="adjust-date"
                        type="datetime-local"
                        value={date}
                        onChange={e => setDate(e.target.value)}
                        className="w-full h-10 rounded-xl border border-border bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                </div>

            </div>

            {/* ── 操作 ─────────────────────────────────── */}
            <SheetFooter>
                {onBack && (
                    <Button type="button" variant="ghost" onClick={onBack} className="text-muted-foreground">
                        ← 返回
                    </Button>
                )}
                <Button type="submit" disabled={loading || !value || !date || isNaN(parsedValue)} className="ml-auto">
                    {loading ? '儲存中…' : '儲存'}
                </Button>
            </SheetFooter>
        </form>
    );
}
