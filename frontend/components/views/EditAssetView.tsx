import { useState, useEffect } from 'react';
import { SheetFooter } from '@/components/ui/sheet';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CustomSelect } from "@/components/ui/custom-select";
import { updateAsset, deleteAsset } from '@/lib/api';
import type { Asset } from '@/lib/types';
import { mutate } from 'swr';
import { Trash2, ArrowLeft } from 'lucide-react';
import { IconPicker, getDefaultIcon } from '../IconPicker';
import { ConfirmDelete } from '@/components/ui/confirm-delete';
import { SUB_CATEGORIES, getSubCategoryLabel, DASHBOARD_CATEGORY_ORDER, CATEGORY_ZH } from '@/lib/constants';
import { SWR_KEYS } from '@/lib/hooks';
import { isProviderManaged } from '@/lib/providerRules';
import { useToast } from '@/components/ui/toast';

const CATEGORY_OPTIONS = DASHBOARD_CATEGORY_ORDER.map(cat => ({ value: cat, label: CATEGORY_ZH[cat] ?? cat }));

interface EditAssetViewProps {
    asset: Asset | null;
    onClose: () => void;
    onBack?: () => void;
}

export function EditAssetView({ asset, onClose, onBack }: EditAssetViewProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);

    const [formData, setFormData] = useState<{
        name: string;
        ticker: string;
        category: Asset['category'];
        subCategory: string;
        includeInNetWorth: boolean;
        icon: string;
        paymentDueDay: string | number;
        statementDay: string | number;
    }>({
        name: '',
        ticker: '',
        category: 'Fluid',
        subCategory: '',
        includeInNetWorth: true,
        icon: '',
        paymentDueDay: '',
        statementDay: ''
    });

    useEffect(() => {
        if (asset) {
            setFormData({
                name: asset.name,
                ticker: asset.ticker || '',
                category: asset.category,
                subCategory: asset.sub_category || '',
                includeInNetWorth: asset.include_in_net_worth !== undefined ? asset.include_in_net_worth : true,
                icon: asset.icon || '',
                paymentDueDay: asset.payment_due_day || '',
                statementDay: asset.statement_day || ''
            });
        }
    }, [asset]);

    const isManaged = isProviderManaged(asset?.source);

    const handleDelete = async () => {
        if (!asset) return;
        setLoading(true);
        try {
            await deleteAsset(asset.id);
            mutate(SWR_KEYS.dashboard);
            onClose();
        } catch {
            toast('刪除資產失敗', 'error');
        } finally {
            setLoading(false);
        }
    };



    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!asset) return;
        setLoading(true);
        try {
            // Determine Name and Icon defaults
            const finalName = formData.name || formData.subCategory || "Asset";
            const finalIcon = formData.icon || getDefaultIcon(formData.category, formData.subCategory);

            await updateAsset(asset.id, {
                name: finalName,
                ticker: formData.ticker || null,
                category: formData.category,
                sub_category: formData.subCategory || null,
                include_in_net_worth: formData.includeInNetWorth,
                icon: finalIcon,
                payment_due_day: formData.category === 'Liabilities' && formData.paymentDueDay ? parseInt(formData.paymentDueDay as string) : null,
                statement_day: formData.subCategory === 'Credit Card' && formData.statementDay ? parseInt(formData.statementDay as string) : null
            });

            mutate(SWR_KEYS.dashboard);
            onClose();
        } catch (error) {
            console.error("Failed to update asset", error);
            toast('更新資產失敗', 'error');
        } finally {
            setLoading(false);
        }
    };

    if (!asset) return null;

    return (
        <div className="px-1">
            <form onSubmit={handleSubmit} className="space-y-6">

                {isManaged && (
                    <div className="bg-blue-500/10 text-blue-600 px-4 py-3 rounded-xl text-sm font-medium mb-4 flex items-center gap-2">
                        🔒 這個資產由串接自動同步，不能手動修改。
                    </div>
                )}

                <fieldset disabled={isManaged} className="space-y-6 opacity-100 disabled:opacity-80">
                    {/* Name & Icon */}
                    <div className="flex gap-4 items-end">
                        <div className="space-y-2">
                            <Label>圖示</Label>
                            <IconPicker
                                value={formData.icon}
                                onChange={(icon) => setFormData({ ...formData, icon })}
                                defaultIcon={getDefaultIcon(formData.category, formData.subCategory)}
                            />
                        </div>
                        <div className="flex-1 space-y-2">
                            <Label htmlFor="edit-asset-name">名稱</Label>
                            <Input id="edit-asset-name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="edit-asset-category">分類</Label>
                        <CustomSelect id="edit-asset-category"
                            value={formData.category}
                            onChange={(val) => setFormData({
                                ...formData,
                                category: val as Asset['category'],
                                subCategory: SUB_CATEGORIES[val]?.[0] || '',
                            })}
                            options={CATEGORY_OPTIONS}
                        />
                    </div>

                    {formData.category !== 'Receivables' && (
                        <div className="space-y-2">
                            <Label htmlFor="edit-asset-subcategory">子類別</Label>
                            <CustomSelect id="edit-asset-subcategory"
                                value={formData.subCategory}
                                onChange={(val) => setFormData({ ...formData, subCategory: val })}
                                options={(SUB_CATEGORIES[formData.category] || []).map(sub => ({ value: sub, label: getSubCategoryLabel(sub) }))}
                            />
                        </div>
                    )}

                    {(formData.category === 'Stock' || formData.category === 'Crypto') && (
                        <div className="space-y-2">
                            <Label htmlFor="edit-asset-ticker">{formData.category === 'Crypto' ? '代號' : '股票代號'}</Label>
                            <Input id="edit-asset-ticker"
                                className="h-11 rounded-xl"
                                value={formData.ticker}
                                autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off"
                                onChange={(e) => setFormData({ ...formData, ticker: e.target.value })}
                            />
                        </div>
                    )}

                    {formData.category === 'Liabilities' && (
                        <div className="grid grid-cols-2 gap-3">
                        {formData.subCategory === 'Credit Card' && (
                            <div className="space-y-2">
                                <Label htmlFor="edit-asset-statement-day">每月結帳日</Label>
                                <Input id="edit-asset-statement-day"
                                    type="text"
                                    inputMode="numeric"
                                    value={formData.statementDay}
                                    onChange={(e) => setFormData({ ...formData, statementDay: e.target.value })}
                                    placeholder="1-31"
                                    className="tabular-nums h-11 rounded-xl"
                                />
                            </div>
                        )}
                        <div className="space-y-2">
                            <Label htmlFor="edit-asset-due-day">每月繳款日</Label>
                            <Input id="edit-asset-due-day"
                                type="text"
                                inputMode="numeric"
                                value={formData.paymentDueDay}
                                onChange={(e) => setFormData({ ...formData, paymentDueDay: e.target.value })}
                                placeholder="1-31"
                                className="tabular-nums h-11 rounded-xl"
                            />
                        </div>
                        </div>
                    )}



                    <div className="pt-2 border-t border-border">
                        <div className="flex items-center space-x-3 py-2">
                            <input
                                type="checkbox"
                                id="editIncludeInNetWorth"
                                className="w-5 h-5 rounded-md border-gray-300 text-primary focus:ring-primary accent-primary"
                                checked={formData.includeInNetWorth}
                                onChange={(e) => setFormData({ ...formData, includeInNetWorth: e.target.checked })}
                            />
                            <label htmlFor="editIncludeInNetWorth" className="text-sm font-medium leading-none cursor-pointer">
                                計入淨值計算
                            </label>
                        </div>
                    </div>
                </fieldset>

                <SheetFooter className="justify-between">
                    <div className="flex gap-2">
                        {onBack && (
                            <Button type="button" variant="ghost" onClick={onBack}>
                                <ArrowLeft className="w-4 h-4 mr-1" /> 返回
                            </Button>
                        )}
                        {!isManaged && (
                            confirmDelete ? (
                                <ConfirmDelete
                                    onConfirm={handleDelete}
                                    onCancel={() => setConfirmDelete(false)}
                                    loading={loading}
                                />
                            ) : (
                                <Button type="button" variant="ghost" className="text-red-500 hover:bg-red-50 hover:text-red-600" onClick={() => setConfirmDelete(true)}>
                                    <Trash2 className="w-4 h-4 mr-1" /> 刪除
                                </Button>
                            )
                        )}
                    </div>
                    <div className="flex gap-2">
                        {!isManaged && (
                            <Button type="submit" disabled={loading}>
                                {loading ? '儲存中…' : '儲存'}
                            </Button>
                        )}
                    </div>
                </SheetFooter>
            </form>
        </div>
    );
}
