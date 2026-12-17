import { NextResponse } from 'next/server';
import { GatewayError, extractFromFile, extractFromImage, extractFromText, transcribeAudio } from '@/lib/ai';
import { readDB, updateDB } from '@/lib/db';
import { isValidISODate } from '@/lib/parse';
import type { Transaction } from '@/lib/types';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 20 * 1024 * 1024;

async function fileToBuffer(entry: unknown): Promise<{ buffer: Buffer; name: string; type: string } | null> {
  if (!entry || typeof entry !== 'object') return null;
  const file = entry as { arrayBuffer?: () => Promise<ArrayBuffer>; name?: string; type?: string; size?: number };
  if (typeof file.arrayBuffer !== 'function') return null;
  const buffer = Buffer.from(await file.arrayBuffer());
  return { buffer, name: file.name ?? 'berkas', type: file.type ?? '' };
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const kind = String(form.get('kind') ?? 'image');
    const referenceDate = String(form.get('referenceDate') ?? '');
    const date = isValidISODate(referenceDate) ? referenceDate : new Date().toISOString().slice(0, 10);
    const sourceName = String(form.get('sourceName') ?? '');
    const entry = form.get('file');
    const file = await fileToBuffer(entry);
    if (!file) return NextResponse.json({ error: 'Berkas tidak ditemukan.' }, { status: 400 });
    if (file.buffer.length === 0) return NextResponse.json({ error: 'Berkas kosong.' }, { status: 400 });
    if (file.buffer.length > MAX_BYTES) {
      return NextResponse.json({ error: 'Berkas terlalu besar (maksimal 20 MB).' }, { status: 413 });
    }

    const opts = { referenceDate: date, source: kind as 'image' | 'document' | 'audio', sourceName: sourceName || file.name };
    let result;
    let transcript: string | undefined;

    if (kind === 'image') {
      result = await extractFromImage(file.buffer, file.type, opts);
    } else if (kind === 'audio') {
      transcript = await transcribeAudio(file.buffer);
      result = await extractFromText(transcript, { ...opts, source: 'audio' });
    } else if (kind === 'document') {
      result = await extractFromFile(file.buffer, file.type, file.name, opts);
    } else {
      return NextResponse.json({ error: 'Jenis sumber tidak dikenal.' }, { status: 400 });
    }

    const entries = result.entries.slice(0, 200) as Transaction[];
    if (entries.length > 0) {
      await updateDB((current) => {
        current.transactions.push(...entries);
      });
    }

    return NextResponse.json({
      ok: true,
      kind,
      name: file.name,
      entries,
      narrative: result.narrative,
      documentDate: result.documentDate,
      mode: result.mode,
      transcript,
    });
  } catch (err) {
    const message = err instanceof GatewayError ? err.userMessage : 'Gagal memproses berkas. Coba lagi.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function GET() {
  const db = await readDB();
  return NextResponse.json({ transactions: db.transactions.length });
}
