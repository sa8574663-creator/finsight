import { NextResponse } from 'next/server';
import { CATEGORIES } from '@/lib/accounts';
import { readDB, updateDB } from '@/lib/db';
import { isValidISODate } from '@/lib/parse';
import type { Transaction } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const db = await readDB();
    const tx = db.transactions.find((t) => t.id === id);
    if (!tx) return NextResponse.json({ error: 'Transaksi tidak ditemukan.' }, { status: 404 });

    if (body.date !== undefined) {
      if (!isValidISODate(String(body.date))) return NextResponse.json({ error: 'Tanggal tidak valid.' }, { status: 400 });
      tx.date = String(body.date);
    }
    if (body.amount !== undefined) {
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: 'Jumlah harus positif.' }, { status: 400 });
      tx.amount = amount;
      tx.amountBase = amount;
    }
    if (body.category !== undefined) {
      if (!CATEGORIES[String(body.category)]) return NextResponse.json({ error: 'Kategori tidak dikenal.' }, { status: 400 });
      tx.category = String(body.category);
    }
    if (body.payment !== undefined) tx.payment = body.payment === 'credit' ? 'credit' : 'cash';
    if (body.status !== undefined) tx.status = body.status === 'approved' ? 'approved' : 'pending';
    if (body.description !== undefined) tx.description = String(body.description).trim().slice(0, 140) || tx.description;
    if (body.note !== undefined) tx.note = String(body.note).slice(0, 200) || undefined;

    await updateDB((current) => {
      const idx = current.transactions.findIndex((t) => t.id === id);
      if (idx >= 0) current.transactions[idx] = tx as Transaction;
    });
    return NextResponse.json({ transaction: tx });
  } catch (err) {
    return NextResponse.json({ error: 'Gagal memperbarui transaksi.' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { db } = await updateDB((current) => {
      current.transactions = current.transactions.filter((t) => t.id !== id);
    });
    return NextResponse.json({ ok: true, count: db.transactions.length });
  } catch {
    return NextResponse.json({ error: 'Gagal menghapus transaksi.' }, { status: 500 });
  }
}
