import { NextResponse } from 'next/server';
import { GatewayError, extractFromText } from '@/lib/ai';
import { readDB, updateDB } from '@/lib/db';
import { fallbackExtract, isValidISODate } from '@/lib/parse';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const text = String(body.text ?? '').trim();
    if (text.length < 5) return NextResponse.json({ error: 'Cerita terlalu pendek.' }, { status: 400 });
    if (text.length > 30000) return NextResponse.json({ error: 'Teks terlalu panjang (maksimal 30.000 karakter).' }, { status: 400 });
    const referenceDate = String(body.referenceDate ?? '');
    const date = isValidISODate(referenceDate) ? referenceDate : new Date().toISOString().slice(0, 10);

    let result;
    let fallback = false;
    try {
      result = await extractFromText(text, { referenceDate: date, source: 'story', sourceName: 'Cerita pengguna' });
    } catch (err) {
      const entries = fallbackExtract(text, { referenceDate: date, source: 'story', sourceName: 'Cerita pengguna' });
      if (entries.length === 0) throw err;
      result = {
        entries,
        narrative: 'Gateway AI tidak tersedia; transaksi diekstrak dengan pembaca aturan cadangan. Periksa kembali jumlah dan kategori.',
        documentDate: undefined,
        raw: '',
        mode: 'fallback' as const,
      };
      fallback = true;
    }

    if (result.entries.length > 0) {
      await updateDB((current) => {
        current.transactions.push(...result.entries);
      });
    }
    return NextResponse.json({
      ok: true,
      entries: result.entries,
      narrative: result.narrative,
      mode: fallback ? 'fallback' : 'ai',
    });
  } catch (err) {
    const message = err instanceof GatewayError ? err.userMessage : 'Gagal membaca cerita. Coba lagi.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function GET() {
  const db = await readDB();
  return NextResponse.json({ count: db.transactions.length });
}
