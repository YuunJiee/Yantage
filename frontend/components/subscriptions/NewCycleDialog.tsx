'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetFooter } from '@/components/ui/sheet';
import { createCollectionCycle } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import type { Subscription } from '@/lib/types';
import { todayStr } from './helpers';

export function NewCycleDialog({
    sub,
    onClose,
    onSaved,
}: {
    sub: Subscription;
    onClose: () => void;
    onSaved: () => void;
}) {
    const { toast } = useToast();
    const [cycleStart, setCycleStart] = useState(todayStr());
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
        setSaving(true);
        try {
            await createCollectionCycle(sub.id, { cycle_start: cycleStart, note: note || undefined });
            onSaved();
            onClose();
        } catch {
            toast('新增週期失敗', 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Sheet isOpen onClose={onClose} title="新增收款週期">
            <form onSubmit={e => { e.preventDefault(); handleSave(); }} className="space-y-4">
                <p className="text-sm text-muted-foreground">{sub.name}</p>
                <div>
                    <label htmlFor="cycle-start" className="text-sm font-medium mb-1.5 block">週期開始日期</label>
                    <Input id="cycle-start" type="date" value={cycleStart} onChange={e => setCycleStart(e.target.value)} />
                </div>
                <div>
                    <label htmlFor="cycle-note" className="text-sm font-medium mb-1.5 block">備註（選填）</label>
                    <Input id="cycle-note" placeholder="例如：2027 上半年" value={note} onChange={e => setNote(e.target.value)} />
                </div>
                <SheetFooter className="justify-end">
                    <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>取消</Button>
                    <Button type="submit" disabled={saving}>{saving ? '新增中…' : '新增'}</Button>
                </SheetFooter>
            </form>
        </Sheet>
    );
}
