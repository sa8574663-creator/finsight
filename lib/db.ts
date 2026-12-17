import { promises as fs } from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS, sampleTransactions } from './seed';
import type { DB, Settings, Transaction } from './types';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function freshDB(demo: boolean): DB {
  const now = new Date().toISOString();
  return {
    version: 1,
    demo,
    createdAt: now,
    updatedAt: now,
    settings: structuredClone(DEFAULT_SETTINGS),
    transactions: demo ? sampleTransactions() : [],
    insights: null,
  };
}

export async function ensureDB(): Promise<DB> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DB;
    if (!parsed || !parsed.settings || !Array.isArray(parsed.transactions)) throw new Error('invalid db');
    return parsed;
  } catch {
    const db = freshDB(true);
    await writeDB(db);
    return db;
  }
}

let writeChain: Promise<unknown> = Promise.resolve();

export async function writeDB(db: DB): Promise<DB> {
  const run = async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    db.updatedAt = new Date().toISOString();
    const tmp = `${DB_PATH}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), 'utf8');
    await fs.rename(tmp, DB_PATH);
    return db;
  };
  const next = writeChain.then(run, run);
  writeChain = next.catch(() => undefined);
  return next as Promise<DB>;
}

export async function readDB(): Promise<DB> {
  return ensureDB();
}

export async function updateDB<T>(fn: (db: DB) => T): Promise<{ db: DB; result: T }> {
  const db = await ensureDB();
  const result = fn(db);
  const saved = await writeDB(db);
  return { db: saved, result };
}

export async function resetDB(demo = false): Promise<DB> {
  const db = freshDB(demo);
  return writeDB(db);
}

export function newTransaction(partial: Partial<Transaction> & Pick<Transaction, 'date' | 'description' | 'amount' | 'category'>): Transaction {
  const now = new Date().toISOString();
  return {
    id: `tx-${now}-${Math.random().toString(36).slice(2, 8)}`,
    currency: 'IDR',
    amountBase: partial.amount,
    payment: 'cash',
    source: 'manual',
    confidence: 1,
    status: 'pending',
    createdAt: now,
    ...partial,
  } as Transaction;
}

export function sanitizeSettings(input: Partial<Settings>, current: Settings): Settings {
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
