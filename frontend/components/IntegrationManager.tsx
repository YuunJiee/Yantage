"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetFooter } from "@/components/ui/sheet";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { Trash2, Plus, Wallet, RefreshCw, CheckCircle2, XCircle } from "lucide-react";
import { mutate } from 'swr';
import { createConnection, deleteConnection, syncProvider } from '@/lib/api';
import { PROVIDERS, getProviderInfo } from '@/lib/providers';
import { SWR_KEYS, useIntegrations } from '@/lib/hooks';
import { cn } from "@/lib/utils";

export function IntegrationManager() {
    const { connections, refresh: refreshConnections } = useIntegrations();
    const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [addError, setAddError] = useState('');
    const [syncStatus, setSyncStatus] = useState<Record<string, 'syncing' | 'ok' | 'error'>>({});

    // New Connection State
    const [newType, setNewType] = useState<string>("pionex");
    const [newName, setNewName] = useState("");
    const [apiKey, setApiKey] = useState("");
    const [apiSecret, setApiSecret] = useState("");
    const [address, setAddress] = useState("");

    const handleAdd = async (e?: React.FormEvent) => {
        e?.preventDefault();
        // Check before calling the exchange, so a blank field isn't reported as a wrong key.
        if (newType === 'wallet' ? !/^0x[0-9a-fA-F]{40}$/.test(address.trim()) : !apiKey.trim() || !apiSecret.trim()) {
            setAddError(newType === 'wallet' ? '錢包地址要是 0x 開頭的 42 個字元' : '請填 API Key 和 Secret');
            return;
        }
        setLoading(true);
        setAddError('');
        try {
            const defaultName = getProviderInfo(newType)?.defaultName ?? `${newType} Connection`;

            const payload = {
                name: newName || defaultName,
                provider: newType,
                api_key: newType === 'wallet' ? null : apiKey,
                api_secret: newType === 'wallet' ? null : apiSecret,
                address: newType === 'wallet' ? address : null
            };

            await createConnection(payload);
            setIsOpen(false);
            refreshConnections();
            setNewName("");
            setApiKey("");
            setApiSecret("");
            setAddress("");
        } catch (err) {
            if (err instanceof Error && err.message.startsWith('API ')) {
                setAddError("新增失敗，請確認 API Key 正確");
            } else {
                setAddError("連線錯誤，請稍後再試");
            }
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id: number) => {
        setDeleting(true);
        try {
            await deleteConnection(id);
            setPendingDeleteId(null);
            // A deleted connection cascades to delete every asset (and its
            // transaction history) synced from it — refresh both lists so
            // stale assets don't linger until the next periodic revalidation.
            refreshConnections();
            mutate(SWR_KEYS.dashboard);
        } catch (e) {
            console.error(e);
        } finally {
            setDeleting(false);
        }
    };

    const handleSync = async (provider: string) => {
        setSyncStatus(prev => ({ ...prev, [provider]: 'syncing' }));
        try {
            await syncProvider(provider);
            setSyncStatus(prev => ({ ...prev, [provider]: 'ok' }));
            mutate(SWR_KEYS.dashboard);
        } catch {
            setSyncStatus(prev => ({ ...prev, [provider]: 'error' }));
        }
        // Clear status after 3s
        setTimeout(() => setSyncStatus(prev => {
            const next = { ...prev };
            delete next[provider];
            return next;
        }), 3000);
    };

    return (
        <div className="space-y-4">
            <div className="flex justify-end">
                <Button onClick={() => setIsOpen(true)}>
                    <Plus className="w-4 h-4 mr-2" /> 新增串接
                </Button>
            </div>

            <div className="flex flex-col gap-4">
                {connections.map(conn => {
                    const status = syncStatus[conn.provider];
                    const providerInfo = getProviderInfo(conn.provider);
                    const ProviderIcon = providerInfo?.icon ?? Wallet;
                    return (
                        <div key={conn.id} className="bg-card border border-border rounded-xl p-3 flex items-center justify-between shadow-sm">
                            <div className="flex items-center gap-3 overflow-hidden">
                                <div className="p-2 bg-muted rounded-lg shrink-0">
                                    <ProviderIcon className={cn("w-5 h-5", providerInfo?.iconColor ?? 'text-purple-500')} />
                                </div>
                                <div className="min-w-0">
                                    <div className="font-semibold text-sm truncate">{conn.name}</div>
                                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                                        <span className="capitalize">{conn.provider}</span>
                                        <span aria-hidden="true" className="opacity-40">•</span>
                                        <span className="font-mono opacity-70 truncate max-w-[150px]">
                                            {conn.provider === 'wallet' ? conn.address : conn.api_key_masked}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {status === 'ok' && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                                {status === 'error' && <XCircle className="w-4 h-4 text-destructive" />}
                                <Button
                                    variant="outline"
                                    className={cn("h-8 px-3 text-xs", status === 'syncing' && "opacity-60")}
                                    onClick={() => handleSync(conn.provider)}
                                    disabled={status === 'syncing'}
                                >
                                    <RefreshCw className={cn("w-3.5 h-3.5 md:mr-1.5", status === 'syncing' && "animate-spin")} />
                                    <span className="hidden md:inline">同步</span>
                                </Button>
                                {conn.provider === 'wallet' && (
                                    <span className="text-[10px] text-muted-foreground ml-1 hidden md:inline">含自動掃描</span>
                                )}
                                {pendingDeleteId === conn.id ? (
                                    <ConfirmDelete
                                        label="將一併刪除此連線同步的所有資產與交易紀錄，且無法復原"
                                        onConfirm={() => handleDelete(conn.id)}
                                        onCancel={() => setPendingDeleteId(null)}
                                        loading={deleting}
                                        className="flex items-center gap-1.5"
                                        textClassName="text-[11px] text-destructive max-w-[160px] leading-tight"
                                        confirmClassName="text-xs font-medium text-destructive hover:text-destructive/80 transition-colors disabled:opacity-50 shrink-0"
                                        cancelClassName="text-xs text-muted-foreground hover:text-foreground transition-colors shrink-0"
                                    />
                                ) : (
                                    <Button variant="ghost" onClick={() => setPendingDeleteId(conn.id)} aria-label={`刪除 ${conn.name}`} className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive">
                                        <Trash2 className="w-4 h-4" />
                                    </Button>
                                )}
                            </div>
                        </div>
                    );
                })}

                {connections.length === 0 && (
                    <div className="py-8 text-center text-muted-foreground text-sm border border-dashed border-border rounded-xl">
                        還沒有串接。串接交易所或錢包，餘額會自動同步。
                    </div>
                )}
            </div>

            <Sheet isOpen={isOpen} onClose={() => { setIsOpen(false); setAddError(''); }} title="新增串接">
                <form onSubmit={handleAdd} className="space-y-4 py-2">
                    <div className="space-y-2">
                        <p className="text-sm font-medium" id="integration-type">交易所／錢包</p>
                        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="integration-type">
                            {PROVIDERS.map(p => (
                                <button key={p.id} type="button" role="radio" aria-checked={newType === p.id}
                                    onClick={() => { setNewType(p.id); setAddError(''); }}
                                    className={cn('flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm transition-colors',
                                        newType === p.id ? 'border-foreground bg-muted/60 font-medium' : 'border-border text-muted-foreground hover:text-foreground')}>
                                    <p.icon className={cn('h-4 w-4', p.iconColor)} /> {p.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {newType === 'wallet' ? (
                        <div className="space-y-2">
                            <Label htmlFor="integration-address">錢包地址</Label>
                            <Input id="integration-address" placeholder="0x..." value={address} onChange={e => setAddress(e.target.value)} className="font-mono" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                        </div>
                    ) : (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="integration-key">API Key</Label>
                                <Input id="integration-key" placeholder="輸入 API Key..." value={apiKey} onChange={e => setApiKey(e.target.value)} className="font-mono" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="integration-secret">API Secret</Label>
                                <Input id="integration-secret" type="password" placeholder="輸入 Secret..." value={apiSecret} onChange={e => setApiSecret(e.target.value)} className="font-mono" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                                <p className="text-xs text-muted-foreground">請建立只有讀取權限的 API Key</p>
                            </div>
                        </>
                    )}

                    <div className="space-y-2">
                        <Label htmlFor="integration-name">名稱（選填）</Label>
                        <Input id="integration-name" placeholder="例如：主要帳戶" value={newName} onChange={e => setNewName(e.target.value)} />
                    </div>

                    {addError && (
                        <p className="text-sm text-destructive" role="alert">{addError}</p>
                    )}

                    <SheetFooter className="justify-end">
                        <Button type="button" variant="outline" onClick={() => { setIsOpen(false); setAddError(''); }}>取消</Button>
                        <Button type="submit" disabled={loading}>
                            {loading ? '新增中…' : '新增'}
                        </Button>
                    </SheetFooter>
                </form>
            </Sheet>
        </div>
    );
}
