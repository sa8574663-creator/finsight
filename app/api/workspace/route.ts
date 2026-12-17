import { NextResponse } from 'next/server';
import { readDB, sanitizeSettings, updateDB } from '@/lib/db';
import type { Settings } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await readDB();
    return NextResponse.json({
      settings: db.settings,
      transactions: db.transactions,
      insights: db.insights,
      demo: db.demo,
      updatedAt: db.updatedAt,
    });
  } catch (err) {
    return NextResponse.json({ error: 'Gagal membaca data: ' + (err instanceof Error ? err.message : 'kesalahan tak dikenal') }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { db } = await updateDB((current) => {
      if (body.settings) {
        current.settings = sanitizeSettings(body.settings as Partial<Settings>, current.settings);
      }
      if (typeof body.demo === 'boolean') current.demo = body.demo;
    });
    return NextResponse.json({
      settings: db.settings,
      transactions: db.transactions,
      insights: db.insights,
      demo: db.demo,
      updatedAt: db.updatedAt,
    });
  } catch (err) {
    return NextResponse.json({ error: 'Gagal menyimpan pengaturan: ' + (err instanceof Error ? err.message : 'kesalahan tak dikenal') }, { status: 500 });
  }
}
