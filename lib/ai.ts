import ZAI from 'z-ai-web-dev-sdk';
import sharp from 'sharp';
import { CATEGORY_ORDER, CATEGORIES } from './accounts';
import {
  CATEGORY_HINTS, extractAmountsFromWords, isValidISODate, normalizeCategory, parseCurrency,
} from './parse';
import type { InsightSection, SourceType, Transaction } from './types';

type ZaiInstance = Awaited<ReturnType<typeof ZAI.create>>;
let zaiPromise: Promise<ZaiInstance> | null = null;

export class GatewayError extends Error {
  userMessage: string;
  constructor(userMessage: string, cause?: unknown) {
    super(userMessage);
    this.name = 'GatewayError';
    this.userMessage = userMessage;
    if (cause) this.cause = cause;
  }
}

async function getZai(): Promise<ZaiInstance> {
  if (!zaiPromise) {
    zaiPromise = ZAI.create().catch((err) => {
      zaiPromise = null;
      throw err;
    });
  }
  return zaiPromise;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timeout setelah ${Math.round(ms / 1000)} detik`)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); },
    );
  });
}

async function retry<T>(fn: () => Promise<T>, attempts = 2, delayMs = 800): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < attempts) await new Promise((r) => setTimeout(r, delayMs * attempt));
    }
  }
  throw lastError;
}

function friendly(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (/timeout/i.test(message)) return 'Gateway AI tidak merespons tepat waktu. Coba lagi dengan berkas yang lebih kecil.';
  if (/rate|429|quota/i.test(message)) return 'Gateway AI sedang membatasi permintaan. Tunggu sebentar lalu coba lagi.';
  if (/(network|ECONN|fetch)/i.test(message)) return 'Gangguan koneksi ke gateway AI. Periksa koneksi lalu coba lagi.';
  return 'Gateway AI gagal memproses permintaan. Coba lagi, atau gunakan mode cerita/manual.';
}

export function parseJsonLoose(raw: string): unknown {
  let text = raw.trim();
  text = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export interface ExtractOptions {
  referenceDate: string;
  source: SourceType;
  sourceName?: string;
}

export interface ExtractResult {
  entries: Transaction[];
  narrative: string;
  documentDate?: string;
  raw: string;
  mode: 'ai' | 'fallback';
}

const SYSTEM_PROMPT = `Anda adalah akuntan profesional bersertifikat (IFRS) yang tugasnya mengekstrak transaksi keuangan dari bukti, dokumen, rekaman, atau cerita pengguna.
Balas HANYA dengan JSON valid, tanpa markdown, tanpa teks tambahan. Struktur:
{"transactions":[{"date":"YYYY-MM-DD","description":"...","amount":0,"category":"sales","currency":"IDR","payment":"cash","confidence":0.9,"note":"..."}],"narrative":"ringkasan 1-2 kalimat","documentDate":"YYYY-MM-DD","currency":"IDR"}
Aturan penting:
- amount selalu angka positif, tanpa pemisah ribuan (contoh: 1250000, bukan 1.250.000).
- category harus salah satu dari: ${CATEGORY_HINTS}.
- payment "credit" jika transaksi dilakukan secara kredit / belum dibayar / menambah piutang; selain itu "cash" (termasuk transfer, QRIS, kartu debit/kredit yang langsung terbayar).
- Jangan mengarang transaksi yang tidak ada di sumber. Hanya transaksi yang benar-benar tertera.
- Untuk struk/kwitansi/faktur: description = nama merchant + ringkasan item, amount = total yang harus dibayar (bukan per item jika hanya satu pembayaran).
- Jika tanggal transaksi tidak disebutkan, gunakan tanggal acuan yang diberikan.
- currency adalah kode ISO 4217 (IDR, USD, EUR, SGD, dll).
- confidence 0 sampai 1; gunakan di bawah 0,7 jika tidak yakin pada jumlah atau kategorinya.
- Untuk dokumen dengan banyak transaksi (mis. rekening koran), keluarkan setiap baris sebagai transaksi terpisah.
- narrative menjelaskan secara singkat apa yang berhasil dibaca.`;

function buildUserPrompt(text: string, opts: ExtractOptions): string {
  return `Tanggal acuan: ${opts.referenceDate}. Mata uang dasar: IDR.
Sumber: ${opts.source}. ${opts.sourceName ? `Nama berkas: ${opts.sourceName}.` : ''}

Konten yang harus dianalisis:
${text}`;
}

function sanitizeEntry(raw: unknown, opts: ExtractOptions, documentDate: string): Transaction | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const amount = Number(item.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  let date = typeof item.date === 'string' ? item.date : '';
  if (!isValidISODate(date)) date = isValidISODate(documentDate) ? documentDate : opts.referenceDate;

  const description = String(item.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Transaksi tanpa deskripsi';
  const category = normalizeCategory(
    typeof item.category === 'string' ? item.category : '',
    description,
  );
  const currency = parseCurrency(String(item.currency ?? 'IDR'));
  const paymentRaw = String(item.payment ?? 'cash').toLowerCase();
  const payment = paymentRaw === 'credit' || /kredit|belum|piutang|tempo/.test(paymentRaw) ? 'credit' : 'cash';
  const baseConfidence = Math.min(1, Math.max(0, Number(item.confidence ?? category.confidence) || category.confidence));
  const confidence = opts.source === 'audio' ? Math.min(baseConfidence, 0.75) : baseConfidence;
  const now = new Date().toISOString();

  return {
    id: `ai-${now}-${Math.random().toString(36).slice(2, 8)}`,
    date,
    description,
    amount,
    currency,
    amountBase: amount,
    category: category.id,
    payment,
    source: opts.source,
    sourceName: opts.sourceName,
    confidence,
    status: 'pending',
    note: typeof item.note === 'string' ? item.note.slice(0, 200) : undefined,
    createdAt: now,
  };
}

export async function extractFromText(text: string, opts: ExtractOptions): Promise<ExtractResult> {
  if (!text.trim()) throw new GatewayError('Teks kosong, tidak ada yang bisa dibaca.');
  const zai = await getZai();
  try {
    const response = await withTimeout(
      zai.chat.completions.create({
        messages: [
          { role: 'assistant', content: SYSTEM_PROMPT },
          { role: 'user', content: buildUserPrompt(text, opts) },
        ],
        thinking: { type: 'disabled' },
      }),
      90000,
      'LLM',
    );
    const raw = response?.choices?.[0]?.message?.content ?? '';
    const parsed = parseJsonLoose(raw);
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const documentDate = typeof obj?.documentDate === 'string' ? obj.documentDate : '';
    const items = Array.isArray(obj?.transactions) ? obj.transactions : [];
    let entries = items
      .map((item) => sanitizeEntry(item, opts, documentDate))
      .filter((t): t is Transaction => t !== null);
    if (opts.source === 'audio' && entries.length > 0) {
      const spoken = extractAmountsFromWords(text);
      if (spoken.length === entries.length) {
        entries = entries.map((entry, index) => ({ ...entry, amount: spoken[index], amountBase: spoken[index] }));
      }
    }
    const narrative = typeof obj?.narrative === 'string' ? obj.narrative : '';
    if (entries.length === 0) {
      return {
        entries: [],
        narrative: narrative || 'AI tidak menemukan transaksi yang dapat dibaca dari sumber ini.',
        documentDate,
        raw,
        mode: 'ai',
      };
    }
    return { entries, narrative, documentDate, raw, mode: 'ai' };
  } catch (err) {
    throw new GatewayError(friendly(err), err);
  }
}

async function compressImage(buffer: Buffer): Promise<Buffer> {
  try {
    return await sharp(buffer)
      .rotate()
      .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
  } catch {
    return buffer;
  }
}

function imageMime(buffer: Buffer, fallback: string): string {
  if (buffer.length > 12 && buffer[0] === 0x89 && buffer[1] === 0x50) return 'image/png';
  if (buffer.length > 12 && buffer[0] === 0xff && buffer[1] === 0xd8) return 'image/jpeg';
  if (buffer.length > 12 && buffer.subarray(0, 4).toString() === 'RIFF') return 'image/webp';
  return fallback || 'image/jpeg';
}

export async function extractFromImage(buffer: Buffer, mime: string, opts: ExtractOptions): Promise<ExtractResult> {
  const zai = await getZai();
  const compressed = await compressImage(buffer);
  const type = imageMime(compressed, mime);
  const dataUrl = `data:${type};base64,${compressed.toString('base64')}`;
  try {
    const response = await withTimeout(
      zai.chat.completions.createVision({
        model: 'glm-5.3-flash',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `${SYSTEM_PROMPT}\n\nSumber: foto/scan struk, faktur, kwitansi, atau dokumen keuangan. Tanggal acuan: ${opts.referenceDate}. ${opts.sourceName ? `Nama berkas: ${opts.sourceName}.` : ''}\nBaca seluruh teks pada gambar dengan teliti, termasuk angka kecil, pajak, dan total. Keluarkan transaksi utama sebagai satu entri (total), bukan per item.`,
              },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
        thinking: { type: 'disabled' },
      }),
      120000,
      'Vision',
    );
    const raw = response?.choices?.[0]?.message?.content ?? '';
    const parsed = parseJsonLoose(raw);
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const documentDate = typeof obj?.documentDate === 'string' ? obj.documentDate : '';
    const items = Array.isArray(obj?.transactions) ? obj.transactions : [];
    const entries = items.map((item) => sanitizeEntry(item, opts, documentDate)).filter((t): t is Transaction => t !== null);
    const narrative = typeof obj?.narrative === 'string' ? obj.narrative : '';
    return {
      entries,
      narrative: narrative || (entries.length ? `${entries.length} transaksi ditemukan.` : 'Tidak ada transaksi yang dapat dibaca dari gambar.'),
      documentDate,
      raw,
      mode: 'ai',
    };
  } catch (err) {
    throw new GatewayError(friendly(err), err);
  }
}

const TEXT_EXTENSIONS = /\.(txt|md|csv|tsv|json|xml)$/i;

export async function extractFromFile(buffer: Buffer, mime: string, filename: string, opts: ExtractOptions): Promise<ExtractResult> {
  if (TEXT_EXTENSIONS.test(filename) || /text\/|csv|json|xml/.test(mime)) {
    const text = buffer.toString('utf8');
    if (text.length > 40000) {
      const sliced = text.slice(0, 40000);
      const result = await extractFromText(sliced, opts);
      return { ...result, narrative: `${result.narrative} (dokumen dipotong ke 40.000 karakter pertama)`.trim() };
    }
    return extractFromText(text, opts);
  }
  const zai = await getZai();
  const dataUrl = `data:${mime || 'application/octet-stream'};base64,${buffer.toString('base64')}`;
  try {
    const response = await withTimeout(
      zai.chat.completions.createVision({
        model: 'glm-5.3-flash',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `${SYSTEM_PROMPT}\n\nSumber: dokumen keuangan (${filename}). Tanggal acuan: ${opts.referenceDate}. Baca seluruh halaman dan tabel, lalu ekstrak setiap transaksi yang tertera. Jika dokumen adalah rekening koran atau buku besar, keluarkan semua baris.`,
              },
              { type: 'file_url', file_url: { url: dataUrl } },
            ],
          },
        ],
        thinking: { type: 'disabled' },
      }),
      120000,
      'Document',
    );
    const raw = response?.choices?.[0]?.message?.content ?? '';
    const parsed = parseJsonLoose(raw);
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const documentDate = typeof obj?.documentDate === 'string' ? obj.documentDate : '';
    const items = Array.isArray(obj?.transactions) ? obj.transactions : [];
    const entries = items.map((item) => sanitizeEntry(item, opts, documentDate)).filter((t): t is Transaction => t !== null);
    const narrative = typeof obj?.narrative === 'string' ? obj.narrative : '';
    return {
      entries,
      narrative: narrative || (entries.length ? `${entries.length} transaksi ditemukan.` : 'Tidak ada transaksi yang dapat dibaca dari dokumen.'),
      documentDate,
      raw,
      mode: 'ai',
    };
  } catch (err) {
    throw new GatewayError(friendly(err), err);
  }
}

export async function transcribeAudio(buffer: Buffer): Promise<string> {
  const zai = await getZai();
  try {
    const response = await withTimeout(
      zai.audio.asr.create({ file_base64: buffer.toString('base64') }),
      120000,
      'ASR',
    );
    const text = String(response?.text ?? '').trim();
    if (!text) throw new Error('Empty transcription result');
    return text;
  } catch (err) {
    throw new GatewayError('Gagal menyalakan suara menjadi teks. Pastikan rekaman berisi suara yang jelas dan format didukung (WAV, MP3, M4A).', err);
  }
}

export async function pingGateway(deep = false): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
  const started = Date.now();
  try {
    await getZai();
    if (!deep) return { ok: true, message: 'Gateway AI siap (z-ai-web-dev-sdk).', latencyMs: Date.now() - started };
    const zai = await getZai();
    const response = await withTimeout(
      zai.chat.completions.create({
        messages: [{ role: 'assistant', content: 'Balas hanya dengan kata OK.' }, { role: 'user', content: 'Uji koneksi.' }],
        thinking: { type: 'disabled' },
      }),
      30000,
      'Ping',
    );
    const content = String(response?.choices?.[0]?.message?.content ?? '');
    return { ok: /ok/i.test(content), message: 'Gateway AI merespons normal.', latencyMs: Date.now() - started };
  } catch (err) {
    return { ok: false, message: friendly(err), latencyMs: Date.now() - started };
  }
}

function stringList(value: unknown, max = 4): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim().slice(0, 320)).slice(0, max);
}

export async function generateInsights(payload: Record<string, unknown>): Promise<InsightSection> {
  const zai = await getZai();
  try {
    const response = await withTimeout(
      zai.chat.completions.create({
        messages: [
          {
            role: 'assistant',
            content: `Anda adalah Chief Financial Officer dan analis keuangan berpengalaman yang menulis Ikhtisar Manajemen (Management Discussion & Analysis) sesuai praktik IFRS. Tulis dalam Bahasa Indonesia yang jernih, profesional, dan konkret. Angkat angka dari data, bukan sekadar basa-basi.
Balas HANYA JSON valid:
{"headline":"satu kalimat kuat","summary":"2-3 kalimat ringkasan","strengths":["maks 4 butir"],"risks":["maks 4 butir"],"recommendations":["maks 4 butir"],"notes":"catatan kebijakan akuntansi & batasan analisis"}
Setiap butir maksimal 220 karakter, spesifik, dan menyebut angka bila relevan. Jangan mengarang angka yang tidak ada. Semua angka input dalam JUTA RUPIAH: tulis "Rp 231,3 juta" (artinya Rp 231.300.000). Hanya gunakan kata "miliar" bila nilainya minimal 1.000 juta (1.000 juta = 1 miliar). Jangan menukar juta dan miliar, dan jangan mengalikan atau membagi angka dengan 1.000.`,
          },
          {
            role: 'user',
            content: `Berikut data laporan keuangan periode berjalan. Satuan seluruh angka adalah JUTA RUPIAH:
${JSON.stringify(payload, null, 2)}`,
          },
        ],
        thinking: { type: 'disabled' },
      }),
      90000,
      'Insights',
    );
    const raw = response?.choices?.[0]?.message?.content ?? '';
    const parsed = parseJsonLoose(raw);
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    if (!obj) throw new Error('Invalid insights JSON');
    return {
      headline: String(obj.headline ?? 'Analisis keuangan').slice(0, 240),
      summary: String(obj.summary ?? '').slice(0, 900),
      strengths: stringList(obj.strengths, 4),
      risks: stringList(obj.risks, 4),
      recommendations: stringList(obj.recommendations, 4),
      notes: String(obj.notes ?? '').slice(0, 500),
      generatedAt: new Date().toISOString(),
    };
  } catch (err) {
    throw new GatewayError(friendly(err), err);
  }
}

export const CATEGORY_COUNT = CATEGORY_ORDER.filter((id) => CATEGORIES[id]).length;
