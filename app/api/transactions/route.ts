import { NextResponse } from 'next/server';
import { CATEGORIES } from '@/lib/accounts';
import { newTransaction, readDB, updateDB } from '@/lib/db';
import { isValidISODate } from '@/lib/parse';
import type { Transaction } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await readDB();
    return NextResponse.json({ transactions: db.transactions });
  } catch (err) {
    return NextResponse.json({ error: 'Gagal membaca transaksi.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const date = String(body.date ?? '');
    const amount = Number(body.amount);
    const category = String(body.category ?? '');
    const description = String(body.description ?? '').trim();

    if (!isValidISODate(date)) return NextResponse.json({ error: 'Tanggal tidak valid.' }, { status: 400 });
    if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: 'Jumlah harus berupa angka positif.' }, { status: 400 });
    if (!CATEGORIES[category]) return NextResponse.json({ error: 'Kategori tidak dikenal.' }, { status: 400 });
    if (!description) return NextResponse.json({ error: 'Deskripsi wajib diisi.' }, { status: 400 });

    const tx = newTransaction({
      date,
      description: description.slice(0, 140),
      amount,
      category,
      currency: String(body.currency ?? 'IDR').toUpperCase(),
      payment: body.payment === 'credit' ? 'credit' : 'cash',
      source: body.source === 'sample' ? 'sample' : 'manual',
      status: body.status === 'approved' ? 'approved' : 'pending',
      note: body.note ? String(body.note).slice(0, 200) : undefined,
    });
    tx.amountBase = tx.amount;

    const { db } = await updateDB((current) => {
      current.transactions.push(tx);
    });
    return NextResponse.json({ transaction: tx, count: db.transactions.length });
  } catch (err) {
    return NextResponse.json({ error: 'Gagal menambah transaksi: ' + (err instanceof Error ? err.message : 'kesalahan') }, { status: 500 });
  }
}
