"use client";

import { Sheet, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from '@/components/ui/MoneyInput';
import { useState, useEffect } from "react";
import { IncomeItem } from "@/lib/types";
import { Trash2 } from "lucide-react";
import { createIncomeItem, updateIncomeItem, deleteIncomeItem } from "@/lib/api";
import { useFormSubmit } from "@/lib/useFormSubmit";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { useToast } from "@/components/ui/toast";

interface IncomeItemDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSave: () => void;
    editingItem?: IncomeItem | null;
}

export function IncomeItemDialog({ open, onOpenChange, onSave, editingItem }: IncomeItemDialogProps) {
    const { toast } = useToast();
    const [name, setName] = useState("");
    const [amount, setAmount] = useState("");
    const [confirmDelete, setConfirmDelete] = useState(false);

    useEffect(() => {
        if (open && editingItem) {
            // Reset each time the sheet opens; it stays mounted while closed.
            setName(editingItem.name);
            setAmount(editingItem.amount.toString());
        } else if (open) {
            setName("");
            setAmount("");
        }
    }, [open, editingItem]);

    const { submit: handleSave, loading: saving, error: saveError } = useFormSubmit(async () => {
        if (!name || !amount) return;
        if (editingItem) {
            await updateIncomeItem(editingItem.id, {
                name,
                amount: parseFloat(amount)
            });
        } else {
            await createIncomeItem({
                name,
                amount: parseFloat(amount)
            });
        }
        onSave();
        onOpenChange(false);
    });

    const { submit: handleDelete, loading: deleting, error: deleteError } = useFormSubmit(async () => {
        if (!editingItem) return;
        await deleteIncomeItem(editingItem.id);
        onSave();
        onOpenChange(false);
    });

    const loading = saving || deleting;

    useEffect(() => {
        if (saveError) toast(editingItem ? '更新收入項目失敗' : '新增收入項目失敗', 'error');
    // Toast once per new error; the edited item only picks the wording.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saveError, toast]);

    useEffect(() => {
        if (deleteError) toast('刪除收入項目失敗', 'error');
    }, [deleteError, toast]);

    const canSave = name.trim() !== '' && !!amount && parseFloat(amount) > 0;

    return (
        <Sheet
            isOpen={open}
            onClose={() => onOpenChange(false)}
            title={editingItem ? '編輯收入' : '新增收入'}
        >
            <form onSubmit={(e) => { e.preventDefault(); if (canSave) handleSave(); }}>
            <div className="grid gap-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="income-name">名稱</Label>
                    <Input
                        id="income-name"
                        placeholder="例如：薪水、助教"
                        value={name}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                    />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="income-amount">每月金額</Label>
                    <MoneyInput
                        id="income-amount"
                        value={amount}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmount(e.target.value)}
                        placeholder="0"
                    />
                </div>
            </div>
            <SheetFooter className="justify-between">
                {editingItem ? (
                    confirmDelete ? (
                        <ConfirmDelete
                            onConfirm={() => handleDelete()}
                            onCancel={() => setConfirmDelete(false)}
                            loading={deleting}
                        />
                    ) : (
                        <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)} disabled={loading} aria-label="刪除此收入"
                            className="px-3 text-destructive/70 hover:text-destructive hover:bg-transparent">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    )
                ) : <div></div>}
                <div className="space-x-2">
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                        取消
                    </Button>
                    <Button type="submit" disabled={loading || !canSave}>
                        {loading ? (editingItem ? '儲存中…' : '新增中…') : (editingItem ? '儲存' : '新增')}
                    </Button>
                </div>
            </SheetFooter>
            </form>
        </Sheet>
    );
}
