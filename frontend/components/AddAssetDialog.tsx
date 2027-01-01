import React, { useState, useEffect, useRef } from 'react';
import { useToast } from '@/components/ui/toast';
import { Sheet, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from '@/components/ui/MoneyInput';
import { CustomSelect } from "@/components/ui/custom-select";
import { createAsset, createTransaction, deleteAsset } from '@/lib/api';
import { useTickerLookup } from '@/lib/useTickerLookup';
import { toLocalIso, toTwTicker } from '@/lib/utils';
import { mutate } from 'swr';
import { SWR_KEYS, useIntegrations } from '@/lib/hooks';
import { IconPicker, getDefaultIcon } from './IconPicker';
import { SUB_CATEGORIES, getSubCategoryLabel, DASHBOARD_CATEGORY_ORDER, CATEGORY_ZH } from '@/lib/constants';
import { emptyAddAssetForm } from './AddAssetDialog/formState';
import { InvestmentDetailsFields } from './AddAssetDialog/InvestmentDetailsFields';
import { FormSectionLabel as SectionLabel } from './ui/section-label';

interface AddAssetDialogProps {
    isOpen: boolean;
    onClose: () => void;
    defaultCategory?: string;
}

export function AddAssetDialog({ isOpen, onClose, defaultCategory }: AddAssetDialogProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    const [formData, setFormData] = useState(emptyAddAssetForm(defaultCategory));
    const [market, setMarket] = useState('TW');

    // Web3 / Wallet State
    const [source, setSource] = useState('manual'); // manual, wallet
    const { connections: allConnections } = useIntegrations();
    const connections = allConnections.filter((c) => c.provider === 'wallet');
    const [selectedConnectionId, setSelectedConnectionId] = useState<string>('');
    const [network, setNetwork] = useState('Ethereum');
    const [contractAddress, setContractAddress] = useState('');
    const [decimals, setDecimals] = useState('18');

    // Matches DASHBOARD_CATEGORY_ORDER (the order used everywhere else) rather
    // than its own list — see docs/specs/assets-transactions.md Decision 9.
    const categories = DASHBOARD_CATEGORY_ORDER.map(cat => ({ value: cat, label: CATEGORY_ZH[cat] ?? cat }));

    // What the last lookup filled in, so a newer lookup may replace it but never user input.
    const autoFilled = useRef({ name: '', price: '' });

    const { fetchedPrice, clearPrice } = useTickerLookup(
        formData.ticker,
        formData.category,
        market,
        (name) => {
            const last = autoFilled.current.name;
            autoFilled.current.name = name;
            setFormData(prev => ({ ...prev, name: !prev.name || prev.name === last ? name : prev.name }));
        },
        (price) => {
            const last = autoFilled.current.price;
            const next = price.toString();
            autoFilled.current.price = next;
            setFormData(prev => ({ ...prev, manualAvgCost: !prev.manualAvgCost || prev.manualAvgCost === last ? next : prev.manualAvgCost }));
        },
    );

    // Reset form and sync category when dialog opens
    useEffect(() => {
        if (isOpen) {
            setFormData({
                ...emptyAddAssetForm(defaultCategory),
                subCategory: SUB_CATEGORIES[defaultCategory || 'Fluid']?.[0] || '',
            });
            setMarket('TW');
            autoFilled.current = { name: '', price: '' };
            clearPrice();

            // Web3 Reset
            setSource('manual');
            setSelectedConnectionId('');
            setNetwork('Ethereum');
            setContractAddress('');
            setDecimals('18');
        }
    }, [isOpen, defaultCategory, clearPrice]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            let finalTicker = formData.ticker;

            // Handle Taiwan Stocks
            if (formData.category === 'Stock' && market === 'TW') {
                if (finalTicker) finalTicker = toTwTicker(finalTicker);
            }

            // Handle Crypto (Append -USD)
            if (formData.category === 'Crypto') {
                if (finalTicker && !finalTicker.includes('-')) {
                    finalTicker = `${finalTicker}-USD`;
                }
            }


            // Determine Name and Icon defaults
            const finalName = formData.name || (formData.subCategory ? getSubCategoryLabel(formData.subCategory) : "新帳戶");
            const finalIcon = formData.icon || getDefaultIcon(formData.category, formData.subCategory);

            const assetRes = await createAsset({
                name: finalName,
                ticker: finalTicker || null,
                category: formData.category,
                sub_category: formData.subCategory || null,
                include_in_net_worth: formData.includeInNetWorth,
                icon: finalIcon,
                current_price: fetchedPrice,
                payment_due_day: formData.paymentDueDay ? parseInt(formData.paymentDueDay) : null,
                statement_day: formData.subCategory === 'Credit Card' && formData.statementDay ? parseInt(formData.statementDay) : null,

                // Web3 Fields
                source: source,
                connection_id: source === 'wallet' && selectedConnectionId ? parseInt(selectedConnectionId) : undefined,
                network: source === 'wallet' ? network : undefined,
                contract_address: source === 'wallet' ? contractAddress : undefined,
                decimals: source === 'wallet' ? parseInt(decimals) : 18
            });

            const initialBalance = parseFloat(formData.initialBalance);
            if (initialBalance && !isNaN(initialBalance) && initialBalance !== 0) {
                // Use manual avg cost if provided, otherwise fetched price, otherwise 0/1
                const buyPrice = formData.manualAvgCost ? parseFloat(formData.manualAvgCost) : (fetchedPrice || (formData.ticker ? 0 : 1.0));

                try {
                    await createTransaction(assetRes.id, {
                        amount: initialBalance,
                        buy_price: buyPrice,
                        date: toLocalIso(),
                    });
                } catch (txError) {
                    // Don't leave a zero-balance orphan asset behind if the
                    // initial transaction fails — undo the asset creation
                    // too (docs/specs/assets-transactions.md Decision 10).
                    await deleteAsset(assetRes.id).catch(() => {});
                    throw txError;
                }
            }

            mutate(SWR_KEYS.dashboard);
            onClose();
            toast('已新增資產', 'success');
            setFormData(emptyAddAssetForm());
            setMarket('TW');
        } catch (error) {
            console.error("Failed to create asset", error);
            toast('新增資產失敗', 'error');
        } finally {
            setLoading(false);
        }
    };

    // Auto-fix ticker formatting on blur
    const handleTickerBlur = () => {
        let currentTicker = formData.ticker;
        if (!currentTicker) return;

        // Auto-fix Crypto Ticker
        if (formData.category === 'Crypto' && !currentTicker.includes('-')) {
            currentTicker = `${currentTicker}-USD`;
            setFormData(prev => ({ ...prev, ticker: currentTicker }));
        }

        // Auto-fix bare TW stock/ETF codes
        if (formData.category === 'Stock' && market === 'TW' && /^\d{4,6}[A-Z]?$/i.test(currentTicker)) {
            setFormData(prev => ({ ...prev, ticker: `${currentTicker}.TW` }));
        }

        // Auto-set name if empty using Contract Address (Simple heuristic or just allow user)
    };

    // Calc default icon for preview
    const defaultIconPreview = getDefaultIcon(formData.category, formData.subCategory);

    return (
        <Sheet isOpen={isOpen} onClose={onClose} title="新增資產">
            <form onSubmit={handleSubmit} className="space-y-0">

                {/* ── 分類 ──────────────────────────────── */}
                <div className="pb-5">
                    <SectionLabel htmlFor="asset-category">分類</SectionLabel>
                    <div className="grid grid-cols-2 gap-3">
                        <CustomSelect id="asset-category"
                            value={formData.category}
                            onChange={(val) => setFormData({ ...formData, category: val, subCategory: SUB_CATEGORIES[val]?.[0] || '' })}
                            options={categories}
                        />
                        {formData.category !== 'Receivables' && (
                            <CustomSelect
                                value={formData.subCategory}
                                onChange={(val) => {
                                    setFormData({ ...formData, subCategory: val });
                                    if (val === 'TW Stock') setMarket('TW');
                                    if (val === 'US Stock' || val === 'Mutual Fund') setMarket('US');
                                }}
                                options={(SUB_CATEGORIES[formData.category] || []).map(sub => ({ value: sub, label: getSubCategoryLabel(sub) }))}
                                aria-label="子類別"
                            />
                        )}
                    </div>
                </div>

                {/* ── 投資詳情（股票/加密） ─────────────── */}
                {(formData.category === 'Stock' || formData.category === 'Crypto') && (
                    <InvestmentDetailsFields
                        formData={formData}
                        setFormData={setFormData}
                        market={market}
                        source={source}
                        setSource={setSource}
                        connections={connections}
                        selectedConnectionId={selectedConnectionId}
                        setSelectedConnectionId={setSelectedConnectionId}
                        network={network}
                        setNetwork={setNetwork}
                        contractAddress={contractAddress}
                        setContractAddress={setContractAddress}
                        decimals={decimals}
                        setDecimals={setDecimals}
                        fetchedPrice={fetchedPrice}
                        onTickerBlur={handleTickerBlur}
                    />
                )}

                {/* ── 名稱 & 圖示 ───────────────────────── */}
                <div className="border-t border-border/20 py-5">
                    <div className="flex gap-3 items-end">
                        <div className="space-y-1.5 shrink-0">
                            <SectionLabel>圖示</SectionLabel>
                            <IconPicker
                                value={formData.icon}
                                onChange={(icon) => setFormData({ ...formData, icon })}
                                defaultIcon={defaultIconPreview}
                            />
                        </div>
                        <div className="flex-1 space-y-1.5">
                            <SectionLabel htmlFor="asset-name">名稱</SectionLabel>
                            <Input id="asset-name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder={
                                    formData.category === 'Fluid' ? '例如：我的銀行帳戶' :
                                    formData.category === 'Stock' ? '例如：台積電' :
                                    formData.category === 'Crypto' ? 'Bitcoin' : '資產名稱'
                                }
                            />
                        </div>
                    </div>
                </div>

                {/* ── 持倉 & 成本 ───────────────────────── */}
                <div className="border-t border-border/20 py-5">
                    {(formData.category === 'Stock' || formData.category === 'Crypto') && <SectionLabel>{formData.category === 'Stock' ? '持股' : '持有'}</SectionLabel>}
                    <div className="grid grid-cols-2 gap-3">
                        <div className={`space-y-1.5 ${formData.category !== 'Stock' && formData.category !== 'Crypto' ? 'col-span-2' : ''}`}>
                            <label htmlFor="asset-amount" className="block text-sm font-medium">
                                {formData.category === 'Stock' ? '股數' :
                                 formData.category === 'Crypto' ? '數量' :
                                 formData.category === 'Liabilities' ? '目前欠款' : '目前金額'}
                            </label>
                            <MoneyInput id="asset-amount"
                                className="tabular-nums"
                                value={formData.initialBalance}
                                onChange={(e) => setFormData({ ...formData, initialBalance: e.target.value })}
                                placeholder={formData.category === 'Stock' ? '例如：10' : formData.category === 'Crypto' ? '例如：0.5' : '例如：10,000'}
                            />
                            {fetchedPrice !== null && formData.initialBalance && !isNaN(parseFloat(formData.initialBalance)) && (
                                <p className="text-[10px] text-muted-foreground text-right">
                                    ≈ <span className="font-medium text-foreground tabular-nums">
                                        ${(fetchedPrice * parseFloat(formData.initialBalance)).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                    </span>
                                </p>
                            )}
                        </div>

                        {(formData.category === 'Stock' || formData.category === 'Crypto') && (
                            <div className="space-y-1.5">
                                <label htmlFor="asset-avg-cost" className="block text-sm font-medium">平均成本（{market === 'TW' && formData.category === 'Stock' ? 'TWD' : 'USD'}）</label>
                                <MoneyInput id="asset-avg-cost"
                                    value={formData.manualAvgCost}
                                    onChange={(e) => setFormData({ ...formData, manualAvgCost: e.target.value })}
                                    placeholder={fetchedPrice ? `${fetchedPrice}` : '例如：100'}
                                    className="tabular-nums"
                                />
                                {fetchedPrice !== null && <p className="text-xs text-muted-foreground">留空就用目前市價</p>}
                            </div>
                        )}

                        {formData.category === 'Liabilities' && (
                            <div className="grid grid-cols-2 gap-3">
                                {formData.subCategory === 'Credit Card' && (
                                    <div className="space-y-1.5">
                                        <label htmlFor="asset-statement-day" className="block text-sm font-medium">每月結帳日</label>
                                        <Input id="asset-statement-day"
                                            type="text" inputMode="numeric"
                                            value={formData.statementDay}
                                            onChange={(e) => setFormData({ ...formData, statementDay: e.target.value })}
                                            placeholder="1–31"
                                            className="tabular-nums"
                                        />
                                    </div>
                                )}
                                <div className="space-y-1.5">
                                    <label htmlFor="asset-due-day" className="block text-sm font-medium">每月繳款日</label>
                                    <Input id="asset-due-day"
                                        type="text" inputMode="numeric"
                                        value={formData.paymentDueDay}
                                        onChange={(e) => setFormData({ ...formData, paymentDueDay: e.target.value })}
                                        placeholder="1–31"
                                        className="tabular-nums"
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* ── 設定 & 送出 ───────────────────────── */}
                <SheetFooter className="justify-between">
                    <label htmlFor="includeInNetWorth" className="flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            id="includeInNetWorth"
                            className="w-4 h-4 rounded border-border text-primary accent-primary focus:ring-0"
                            checked={formData.includeInNetWorth}
                            onChange={(e) => setFormData({ ...formData, includeInNetWorth: e.target.checked })}
                        />
                        <span className="text-sm text-muted-foreground">計入淨值計算</span>
                    </label>
                    <Button type="submit" disabled={loading}>
                        {loading ? '新增中…' : '新增'}
                    </Button>
                </SheetFooter>
            </form>
        </Sheet>
    );
}
