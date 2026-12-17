'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { computeReports, type Reports } from '@/lib/engine';
import { DEFAULT_SETTINGS, sampleTransactions } from '@/lib/seed';
import type { InsightSection, Settings, Transaction } from '@/lib/types';

export interface WorkspaceData {
  settings: Settings;
  transactions: Transaction[];
  insights: InsightSection | null;
  demo: boolean;
  updatedAt: string;
}

interface WorkspaceContextValue {
  data: WorkspaceData | null;
  reports: Reports | null;
  loading: boolean;
  error: string | null;
  staticMode: boolean;
  refresh: () => Promise<void>;
  saveSettings: (settings: Settings) => Promise<void>;
  addTransaction: (input: Partial<Transaction> & Pick<Transaction, 'date' | 'description' | 'amount' | 'category'>) => Promise<Transaction | null>;
  updateTransaction: (id: string, patch: Partial<Transaction>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  resetWorkspace: (mode: 'empty' | 'sample') => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const LS_KEY = 'finsight-db-v1';

function sanitizeSettings(input: Partial<Settings>, current: Settings): Settings {
  const opening = { ...current.opening, ...(input.opening ?? {}) };
  for (const key of Object.keys(opening) as (keyof Settings['opening'])[]) {
    opening[key] = Number(opening[key]) || 0;
  }
  return {
    ...current,
    ...input,
    taxRate: Number(input.taxRate ?? current.taxRate) || 0,
    fx: { ...current.fx, ...(input.fx ?? {}) },
    opening,
  };
}

function loadLocal(): WorkspaceData | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const db = JSON.parse(raw) as WorkspaceData;
    if (!db?.settings || !Array.isArray(db.transactions)) return null;
    return db;
  } catch {
    return null;
  }
}

function persistLocal(db: WorkspaceData) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(db));
  } catch {
    // Penyimpanan penuh atau diblokir: data tetap berjalan di memori sesi ini.
  }
}

function freshLocal(demo: boolean): WorkspaceData {
  return {
    settings: structuredClone(DEFAULT_SETTINGS),
    transactions: demo ? sampleTransactions() : [],
    insights: null,
    demo,
    updatedAt: new Date().toISOString(),
  };
}

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    return body?.error ?? 'Terjadi kesalahan.';
  } catch {
    return 'Terjadi kesalahan jaringan.';
  }
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [staticMode, setStaticMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Deteksi mode: coba server (route /api/workspace); jika tidak tersedia
  // (hosting statis seperti GitHub Pages), jatuh ke penyimpanan lokal browser.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/workspace', { cache: 'no-store', headers: { Accept: 'application/json' } });
        const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
        if (res.ok && isJson) {
          const body = await res.json();
          if (cancelled) return;
          setData({
            settings: body.settings,
            transactions: body.transactions,
            insights: body.insights,
            demo: body.demo,
            updatedAt: body.updatedAt,
          });
          setStaticMode(false);
          setLoading(false);
          return;
        }
        throw new Error('api-tidak-tersedia');
      } catch {
        if (cancelled) return;
        const local = loadLocal() ?? freshLocal(true);
        persistLocal(local);
        setData(local);
        setStaticMode(true);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const applyLocal = useCallback((mutate: (db: WorkspaceData) => void): Promise<WorkspaceData | null> => {
    return new Promise((resolve) => {
      setData((prev) => {
        if (!prev) { resolve(null); return prev; }
        const next = structuredClone(prev);
        mutate(next);
        next.updatedAt = new Date().toISOString();
        persistLocal(next);
        resolve(next);
        return next;
      });
    });
  }, []);

  const refresh = useCallback(async () => {
    if (staticMode) {
      const local = loadLocal();
      if (local) setData(local);
      return;
    }
    try {
      const res = await fetch('/api/workspace', { cache: 'no-store' });
      if (!res.ok) throw new Error(await readError(res));
      const body = await res.json();
      setData({
        settings: body.settings,
        transactions: body.transactions,
        insights: body.insights,
        demo: body.demo,
        updatedAt: body.updatedAt,
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data.');
    }
  }, [staticMode]);

  const saveSettings = useCallback(async (settings: Settings) => {
    if (staticMode) {
      await applyLocal((db) => { db.settings = sanitizeSettings(settings, db.settings); });
      return;
    }
    const res = await fetch('/api/workspace', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings }),
    });
    if (!res.ok) throw new Error(await readError(res));
    const body = await res.json();
    setData({
      settings: body.settings,
      transactions: body.transactions,
      insights: body.insights,
      demo: body.demo,
      updatedAt: body.updatedAt,
    });
  }, [staticMode, applyLocal]);

  const addTransaction = useCallback(async (
    input: Partial<Transaction> & Pick<Transaction, 'date' | 'description' | 'amount' | 'category'>,
  ): Promise<Transaction | null> => {
    if (staticMode) {
      const tx: Transaction = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        date: input.date,
        description: input.description,
        amount: input.amount,
        currency: input.currency ?? 'IDR',
        amountBase: input.amount,
        category: input.category,
        payment: input.payment ?? 'cash',
        source: input.source ?? 'manual',
        sourceName: input.sourceName,
        confidence: input.confidence ?? 1,
        status: input.status ?? 'pending',
        note: input.note,
        createdAt: new Date().toISOString(),
      };
      await applyLocal((db) => { db.transactions.push(tx); });
      return tx;
    }
    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await readError(res));
    const body = await res.json();
    await refresh();
    return body.transaction as Transaction;
  }, [staticMode, applyLocal, refresh]);

  const updateTransaction = useCallback(async (id: string, patch: Partial<Transaction>) => {
    if (staticMode) {
      await applyLocal((db) => {
        const idx = db.transactions.findIndex((t) => t.id === id);
        if (idx >= 0) db.transactions[idx] = { ...db.transactions[idx], ...patch };
      });
      return;
    }
    const res = await fetch(`/api/transactions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error(await readError(res));
    await refresh();
  }, [staticMode, applyLocal, refresh]);

  const deleteTransaction = useCallback(async (id: string) => {
    if (staticMode) {
      await applyLocal((db) => {
        db.transactions = db.transactions.filter((t) => t.id !== id);
      });
      return;
    }
    const res = await fetch(`/api/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await readError(res));
    await refresh();
  }, [staticMode, applyLocal, refresh]);

  const resetWorkspace = useCallback(async (mode: 'empty' | 'sample') => {
    if (staticMode) {
      const fresh = freshLocal(mode === 'sample');
      persistLocal(fresh);
      setData(fresh);
      return;
    }
    const res = await fetch('/api/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
    if (!res.ok) throw new Error(await readError(res));
    const body = await res.json();
    setData({
      settings: body.settings,
      transactions: body.transactions,
      insights: body.insights,
      demo: body.demo,
      updatedAt: new Date().toISOString(),
    });
  }, [staticMode]);

  const reports = useMemo(() => (data ? computeReports(data.transactions, data.settings) : null), [data]);

  return (
    <WorkspaceContext.Provider
      value={{ data, reports, loading, error, staticMode, refresh, saveSettings, addTransaction, updateTransaction, deleteTransaction, resetWorkspace }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
