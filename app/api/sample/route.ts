import { NextResponse } from 'next/server';
import { resetDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const db = await resetDB(true);
    return NextResponse.json({
      ok: true,
      settings: db.settings,
      transactions: db.transactions,
      insights: db.insights,
      demo: db.demo,
    });
  } catch {
    return NextResponse.json({ error: 'Gagal memuat data contoh.' }, { status: 500 });
  }
}
