"use client";

import { useState, useEffect } from "react";
import { mutate } from "swr";
import { Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { CustomSelect } from "@/components/ui/custom-select";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { useToast } from "@/components/ui/toast";
import { useFormSubmit } from "@/lib/useFormSubmit";
import { SWR_KEYS, useDashboard, useSubscriptions } from "@/lib/hooks";
import { createRecurringCharge, updateRecurringCharge, deleteRecurringCharge } from "@/lib/api";
import type { RecurringCharge, RecurringChargeInput } from "@/lib/types";
import { creditCards, paymentSources, localToday } from "./spendingMetrics";
import { INTERVAL_LABELS, GROUP_LABELS, groupOf, budgetGroupOf, DEFAULT_BUDGET_GROUP, RECURRING_BUDGET_GROUPS, type ChargeGroup, type RecurringBudgetGroup } from "./recurringMetrics";
import { GROUP_ZH } from "./constants";

/** CustomSelect needs a non-empty value for 自己繳; the API gets null (Revision 3). */
const SELF_PAID = 'self';

export { GROUP_LABELS, groupOf, type ChargeGroup };

interface RecurringChargeDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** null adds a new one. */
    charge: RecurringCharge | null;
    /** Preselected group when adding. */
    defaultGroup?: ChargeGroup;
}

const refresh = () => Promise.all([
    mutate(SWR_KEYS.recurringCharges), mutate(SWR_KEYS.spendingCurrent), mutate(SWR_KEYS.spendingPeriods),
]);

export function RecurringChargeDialog({ open, onOpenChange, charge, defaultGroup }: RecurringChargeDialogProps) {
    return (
        <Sheet isOpen={open} onClose={() => onOpenChange(false)} title={charge ? '修改固定扣款' : '新增固定扣款'}>
            <RecurringChargeForm key={String(open)} onOpenChange={onOpenChange} charge={charge} defaultGroup={defaultGroup} />
        </Sheet>
    );
}

function RecurringChargeForm({ onOpenChange, charge, defaultGroup }: Omit<RecurringChargeDialogProps, 'open'>) {
    const { toast } = useToast();
    const { assets } = useDashboard();
    const { subscriptions } = useSubscriptions();
    const sources = [...creditCards(assets), ...paymentSources(assets)];

    const [name, setName] = useState(charge?.name ?? "");
    const [amount, setAmount] = useState(charge ? String(charge.amount) : "");
    const [day, setDay] = useState(charge ? String(charge.day_of_month) : "");
    const [payFrom, setPayFrom] = useState(
        charge ? (charge.pay_from_asset_id === null ? SELF_PAID : String(charge.pay_from_asset_id)) : (sources[0] ? String(sources[0].id) : SELF_PAID),
    );
    const [interval, setIntervalMonths] = useState(String(charge?.interval_months ?? 1));
    const [subscription, setSubscription] = useState(charge?.subscription_id ? String(charge.subscription_id) : "");
    const [active, setActive] = useState(charge?.active ?? true);
    const [group, setGroup] = useState<ChargeGroup>(charge ? groupOf(charge) : (defaultGroup ?? 'bill'));
    const isInstallment = group === 'installment';
    // Follows the kind's default until the owner picks one (Revision 6).
    const [budgetGroup, setBudgetGroup] = useState<RecurringBudgetGroup | null>(charge ? budgetGroupOf(charge) : null);
    const effectiveBudgetGroup = budgetGroup ?? DEFAULT_BUDGET_GROUP[group];
    const [total, setTotal] = useState(charge?.installments_total ? String(charge.installments_total) : "");
    const [firstMonth, setFirstMonth] = useState(charge?.first_charge_date?.slice(0, 7) ?? localToday().slice(0, 7));
    const [confirmDelete, setConfirmDelete] = useState(false);

    const dayValue = parseInt(day, 10);
    const totalValue = parseInt(total, 10);
    const needsAnchor = isInstallment || interval !== '1';
    const isValid = name.trim() !== "" && parseFloat(amount) >= 0 && dayValue >= 1 && dayValue <= 31
        && (!isInstallment || totalValue >= 1) && (!needsAnchor || /^\d{4}-\d{2}$/.test(firstMonth));
    const payingCard = creditCards(assets).some(c => String(c.id) === payFrom);
    const autoPosts = payFrom !== SELF_PAID && !(payingCard && isInstallment);

    const { submit: save, loading: saving, error: saveError } = useFormSubmit(async () => {
        if (!isValid) return;
        const data: RecurringChargeInput = {
            name: name.trim(), amount: parseFloat(amount), day_of_month: dayValue,
            pay_from_asset_id: payFrom === SELF_PAID ? null : Number(payFrom), interval_months: Number(interval),
            subscription_id: group === 'subscription' && subscription ? Number(subscription) : null, active, note: charge?.note ?? null,
            kind: group === 'subscription' ? 'subscription' : 'bill',
            group_name: effectiveBudgetGroup,
            installments_total: isInstallment ? totalValue : null,
            first_charge_date: needsAnchor ? `${firstMonth}-01` : null,
        };
        if (charge) await updateRecurringCharge(charge.id, data);
        else await createRecurringCharge(data);
        await refresh();
        onOpenChange(false);
    });

    const { submit: remove, loading: deleting, error: deleteError } = useFormSubmit(async () => {
        if (!charge) return;
        await deleteRecurringCharge(charge.id);
        await refresh();
        onOpenChange(false);
    });

    useEffect(() => { if (saveError) toast('儲存固定扣款失敗', 'error'); }, [saveError, toast]);
    useEffect(() => { if (deleteError) toast('刪除失敗', 'error'); }, [deleteError, toast]);

    const loading = saving || deleting;

    return (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-4 py-4">
            <div role="radiogroup" aria-label="種類" className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
                {(Object.keys(GROUP_LABELS) as ChargeGroup[]).map(g => (
                    <button key={g} type="button" role="radio" aria-checked={group === g} onClick={() => setGroup(g)}
                        className={`rounded-lg py-1.5 text-sm transition-colors ${group === g ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                        {GROUP_LABELS[g]}
                    </button>
                ))}
            </div>
            <div className="space-y-2">
                <Label htmlFor="rc-name">名稱</Label>
                <Input id="rc-name" value={name} onChange={(e) => setName(e.target.value)}
                    placeholder={group === 'subscription' ? 'Netflix' : group === 'installment' ? '筆電分期' : '中華電信'} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="rc-budget-group">歸在哪一組</Label>
                <CustomSelect id="rc-budget-group" value={effectiveBudgetGroup} onChange={(v) => setBudgetGroup(v as RecurringBudgetGroup)}
                    options={RECURRING_BUDGET_GROUPS.map(g => ({ value: g, label: GROUP_ZH[g] }))} />
                <p className="text-xs text-muted-foreground">算進這一組的預算金額和比例；投資不算支出，所以不在這裡。</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                    <Label htmlFor="rc-amount">{isInstallment ? '每期金額' : '每次金額'}</Label>
                    <MoneyInput id="rc-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="rc-day">每月幾號扣</Label>
                    <Input id="rc-day" type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} />
                </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                    <Label htmlFor="rc-interval">多久扣一次</Label>
                    <CustomSelect id="rc-interval" value={interval} onChange={setIntervalMonths}
                        options={Object.entries(INTERVAL_LABELS).map(([value, label]) => ({ value, label }))} />
                </div>
                {interval !== '1' && !isInstallment && (
                    <div className="space-y-2">
                        <Label htmlFor="rc-anchor">下一次扣款月份</Label>
                        <Input id="rc-anchor" type="month" value={firstMonth} onChange={(e) => setFirstMonth(e.target.value)} />
                    </div>
                )}
            </div>
            <div className="space-y-2">
                <Label htmlFor="rc-from">從哪裡扣</Label>
                <CustomSelect id="rc-from" value={payFrom} onChange={setPayFrom}
                    options={[
                        ...sources.map(s => ({ value: String(s.id), label: s.category === 'Liabilities' ? `${s.name}（信用卡）` : s.name })),
                        { value: SELF_PAID, label: '自己繳（超商／臨櫃）' },
                    ]} />
                <p className="text-xs text-muted-foreground">
                    {autoPosts ? '到期會自動記在這個帳戶上；之後照常更新餘額即可，只會記差額。' : '到期不會自動記帳，只算進本期支出並提醒你。'}
                </p>
            </div>

            {isInstallment && (
                <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                            <Label htmlFor="rc-total">總期數</Label>
                            <Input id="rc-total" type="number" inputMode="numeric" min={1} value={total} onChange={(e) => setTotal(e.target.value)} placeholder="12" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="rc-first">第一期是哪個月</Label>
                            <Input id="rc-first" type="month" value={firstMonth} onChange={(e) => setFirstMonth(e.target.value)} />
                        </div>
                    </div>
                    <p className="text-xs text-muted-foreground">每期算一次支出。刷卡分期的話，請在同一期把卡片欠款更新成含這筆的總欠款。</p>
                </div>
            )}

            {group === 'subscription' && subscriptions.length > 0 && (
                <div className="space-y-2">
                    <Label htmlFor="rc-sub">連結分帳訂閱（選填）</Label>
                    <CustomSelect id="rc-sub" value={subscription} onChange={setSubscription}
                        options={[{ value: '', label: '不連結' }, ...subscriptions.map(s => ({ value: String(s.id), label: s.name }))]} />
                </div>
            )}
            {charge && (
                <div className="flex items-center justify-between">
                    <label htmlFor="rc-active" className="text-sm">啟用</label>
                    <Switch id="rc-active" checked={active} onCheckedChange={setActive} />
                </div>
            )}

            <div className="flex justify-between mt-2">
                {charge ? (
                    confirmDelete ? (
                        <ConfirmDelete onConfirm={() => remove()} onCancel={() => setConfirmDelete(false)} loading={deleting} />
                    ) : (
                        <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)} disabled={loading} aria-label="刪除這筆固定扣款"
                            className="px-3 text-destructive/70 hover:text-destructive hover:bg-transparent">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    )
                ) : <div />}
                <div className="space-x-2">
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>取消</Button>
                    <Button type="submit" disabled={loading || !isValid}>{saving ? '儲存中…' : '儲存'}</Button>
                </div>
            </div>
        </form>
    );
}
