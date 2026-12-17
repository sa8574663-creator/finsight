import { NextResponse } from 'next/server';
import { readDB, resetDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const mode = body.mode === 'sample' ? 'sample' : 'empty';
    const db = await resetDB(mode === 'sample');
    return NextResponse.json({
      ok: true,
      mode,
      settings: db.settings,
      transactions: db.transactions,
      insights: db.insights,
      demo: db.demo,
    });
  } catch (err) {
    return NextResponse.json({ error: 'Gagal mengatur ulang data.' }, { status: 500 });
  }
}

export async function GET() {
  const db = await readDB();
  return NextResponse.json({ demo: db.demo, count: db.transactions.length });
}
