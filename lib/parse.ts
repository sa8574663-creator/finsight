import { CATEGORIES, CATEGORY_ORDER } from './accounts';
import type { Transaction } from './types';

const AMOUNT_RE = /(?:Rp\.?\s*|IDR\s*|USD\s*|EUR\s*|SGD\s*|CNY\s*|\$\s*|€\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/g;

/** Parse a numeric string using Indonesian conventions (1.234.567,89). */
export function parseNumber(input: string): number | null {
  let s = input.replace(/\s+/g, '').replace(/[^\d.,-]/g, '');
  if (!s || !/\d/.test(s)) return null;
  const negative = s.startsWith('-');
  if (negative) s = s.slice(1);
  if (!s) return null;

  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');

  if (lastDot !== -1 && lastComma !== -1) {
    const decimalSep = lastDot > lastComma ? '.' : ',';
    const thousandsSep = decimalSep === '.' ? ',' : '.';
    s = s.split(thousandsSep).join('');
    s = s.replace(decimalSep, '.');
  } else if (lastComma !== -1) {
    if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.split(',').join('');
    else s = s.replace(',', '.');
  } else if (lastDot !== -1) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.split('.').join('');
    else s = s.replace('.', '.');
  }
  const value = Number(s);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

export function parseCurrency(text: string): string {
  const t = text.toLowerCase();
  if (/(us\$|usd|\$)/.test(t)) return 'USD';
  if (/(eur|€)/.test(t)) return 'EUR';
  if (/(sgd|s\$)/.test(t)) return 'SGD';
  if (/(cny|cn¥|rmb)/.test(t)) return 'CNY';
  return 'IDR';
}

/** Pick the most likely total amount from a line of text. */
export function extractAmount(line: string): number | null {
  const matches = [...line.matchAll(AMOUNT_RE)];
  if (matches.length === 0) return null;
  const values = matches
    .map((m) => parseNumber(m[1]))
    .filter((v): v is number => v !== null && v > 0);
  if (values.length === 0) return null;
  // Prefer the last amount on the line (usually the total); guard against tiny noise.
  const last = values[values.length - 1];
  return last >= 100 ? last : Math.max(...values);
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, januari: 1, feb: 2, february: 2, februari: 2,
  mar: 3, march: 3, maret: 3, apr: 4, april: 4, mei: 5, may: 5,
  jun: 6, june: 6, juli: 7, jul: 7, july: 7, agu: 8, agt: 8, august: 8, agustus: 8,
  sep: 9, september: 9, okt: 10, oct: 10, october: 10, oktober: 10,
  nov: 11, november: 11, des: 12, dec: 12, december: 12, desember: 12,
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function isValidISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return false;
  return true;
}

export function parseDateToken(text: string, refDate: string): string {
  const t = text.toLowerCase().trim();
  if (!t) return refDate;
  if (/(hari ini|today)/.test(t)) return refDate;
  if (/(kemarin|yesterday)/.test(t)) {
    const d = new Date(`${refDate}T00:00:00`);
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;

  m = t.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;

  m = t.match(/(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})/);
  if (m && MONTHS[m[2]]) return `${m[3]}-${pad(MONTHS[m[2]])}-${pad(Number(m[1]))}`;

  m = t.match(/(\d{1,2})\s+([a-z]+)\.?\s*(\d{4})/);
  if (m && MONTHS[m[2]]) return `${m[3]}-${pad(MONTHS[m[2]])}-${pad(Number(m[1]))}`;

  m = t.match(/([a-z]+)\.?\s+(\d{4})/);
  if (m && MONTHS[m[1]]) {
    const [y, mm] = refDate.split('-').map(Number);
    const year = Number(m[2]);
    return `${year}-${pad(MONTHS[m[1]])}-01`;
  }
  return refDate;
}

type CategoryRule = [string, RegExp];
const RULES: CategoryRule[] = [
  ['receivable_receipt', /\b(pembayaran piutang|pelunasan piutang|terima piutang|piutang (diterima|dibayar)|piutang lunas)\b/i],
  ['payable_payment', /\b(pembayaran utang|bayar utang|pelunasan utang|utang (dibayar|lunas))\b/i],
  ['loan_received', /\b(pinjaman (diterima|cair)|kredit bank|loan (received|drawdown)|cairkan pinjaman|penarikan pinjaman)\b/i],
  ['loan_payment', /\b(angsuran|cicilan|pokok pinjaman|pelunasan pinjaman|loan (repayment|payment))\b/i],
  ['capital', /\b(setor modal|setoran modal|modal disetor|modal awal|capital contribution|inject capital)\b/i],
  ['dividend', /\b(dividen|dividend|prive|drawing)\b/i],
  ['depreciation', /\b(penyusutan|depreciation|amortisasi)\b/i],
  ['tax_expense', /\b(pajak|pph|ppn|pb2b|tax)\b/i],
  ['interest', /\b(bunga|interest|biaya keuangan)\b/i],
  ['equipment', /\b(peralatan|mesin|laptop|komputer|projector|furniture|perabot|alat berat|equipment|pembelian printer)\b/i],
  ['vehicle', /\b(kendaraan|mobil|motor|van|pickup|vehicle)\b/i],
  ['inventory', /\b(persediaan|stok|stok barang|pembelian barang|beli bahan|bahan baku|inventory|restock|beli kopi|pembelian kopi)\b/i],
  ['cogs', /\b(harga pokok|cogs|pokok penjualan|hpp)\b/i],
  ['salary', /\b(gaji|upah|payroll|honor|bonus|thr|tunjangan|salary|wage)\b/i],
  ['rent', /\b(sewa|rent|lease)\b/i],
  ['utilities', /\b(listrik|air bersih|token listrik|energi|gas|utilities)\b/i],
  ['marketing', /\b(iklan|marketing|promosi|advert|kampanye|advertisting|advertising)\b/i],
  ['transport', /\b(transportasi|transport|bensin|bbm|parkir|ojek|gojek|grab|tol)\b/i],
  ['office', /\b(kantor|atk|alat tulis|perlengkapan kantor|office supplies|printer kertas)\b/i],
  ['professional', /\b(hukum|notaris|konsultan|akuntan|lawyer|profesional|jasa profesional)\b/i],
  ['insurance', /\b(asuransi|premi|insurance)\b/i],
  ['communication', /\b(internet|telepon|pulsa|komunikasi|communication|telekomunikasi)\b/i],
  ['travel', /\b(perjalanan dinas|tiket|hotel|pesawat|travel|dinas)\b/i],
  ['training', /\b(pelatihan|training|kursus|seminar|workshop|sertifikasi)\b/i],
  ['donation', /\b(sumbangan|donasi|zakat|sedekah|donation)\b/i],
  ['misc', /\b(beban lain|lain-lain|other expense)\b/i],
  ['other_income', /\b(pendapatan lain|refund|diskon|other income)\b/i],
  ['finance_income', /\b(bunga deposito|pendapatan bunga|finance income)\b/i],
  ['service', /\b(pendapatan jasa|jasa|service|fee|honorarium|konsultasi|project|proyek)\b/i],
  ['sales', /\b(penjualan|sales|invoice|faktur|order|omzet|revenue|retail|grosir|penjualan kopi|penjualan barang)\b/i],
];

export function inferCategory(text: string): { id: string; confidence: number } {
  const lower = text.toLowerCase();
  for (const [id, re] of RULES) {
    if (re.test(lower)) return { id, confidence: 0.7 };
  }
  return { id: 'misc', confidence: 0.4 };
}

export function normalizeCategory(input: string | undefined | null, description: string): { id: string; confidence: number } {
  if (input && CATEGORIES[input]) return { id: input, confidence: 1 };
  const guessed = inferCategory(`${input ?? ''} ${description}`);
  if (input && CATEGORIES[input.trim().toLowerCase()]) return { id: input.trim().toLowerCase(), confidence: 0.9 };
  return guessed;
}

function cleanDescription(line: string): string {
  return line
    .replace(AMOUNT_RE, ' ')
    .replace(/\b(Rp|IDR|USD|EUR|SGD)\b\.?/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/[|•·]/g, ' ')
    .trim()
    .replace(/^[-–—:]\s*/, '')
    .slice(0, 100)
    .trim();
}

/** Deterministic fallback extractor used when the AI gateway is unavailable. */
export function fallbackExtract(text: string, opts: { referenceDate: string; source: 'story' | 'document' | 'audio'; sourceName?: string }): Transaction[] {
  const out: Transaction[] = [];
  const now = new Date().toISOString();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 3);
  let index = 0;
  for (const line of lines) {
    const amount = extractAmount(line);
    if (!amount || amount < 100) continue;
    const date = parseDateToken(line, opts.referenceDate);
    const cat = inferCategory(line);
    const payment = /(kredit|belum dibayar|piutang|tempo|net \d+|termin)/i.test(line) && ['sales', 'service', 'inventory', 'salary', 'rent', 'utilities', 'marketing', 'professional', 'communication', 'travel', 'training'].includes(cat.id)
      ? 'credit'
      : 'cash';
    const description = cleanDescription(line) || `Transaksi ${index + 1}`;
    out.push({
      id: `fb-${now}-${index}`,
      date,
      description,
      amount,
      currency: parseCurrency(line),
      amountBase: amount,
      category: cat.id,
      payment,
      source: opts.source,
      sourceName: opts.sourceName,
      confidence: 0.35,
      status: 'pending',
      createdAt: now,
    });
    index += 1;
  }
  return out;
}

export const CATEGORY_HINTS = CATEGORY_ORDER.filter((id) => id !== 'opening_adjust')
  .map((id) => `${id} (${CATEGORIES[id]?.label})`)
  .join(', ');

const UNIT_WORDS: Record<string, number> = {
  nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6,
  tujuh: 7, delapan: 8, sembilan: 9,
};

function unitValue(w: string): number | null {
  if (UNIT_WORDS[w] !== undefined) return UNIT_WORDS[w];
  if (/^du/.test(w)) return 2;
  if (/^lim/.test(w)) return 5;
  if (/^tig/.test(w)) return 3;
  if (/^emp/.test(w)) return 4;
  if (/^nam|^enam/.test(w)) return 6;
  if (/^tuj/.test(w)) return 7;
  if (/^del/.test(w)) return 8;
  if (/^semb/.test(w)) return 9;
  if (/^sat/.test(w)) return 1;
  if (/^nol/.test(w)) return 0;
  return null;
}

function isNumberWord(w: string): boolean {
  return w === 'seratus' || w === 'sepuluh' || w === 'sebelas' || w === 'ratus' || w === 'puluh' || w === 'pulau' || w === 'belas' || unitValue(w) !== null;
}

function parseGroup(words: string[]): number | null {
  let total = 0;
  let current = 0;
  let seen = false;
  for (const raw of words) {
    const w = raw.toLowerCase();
    if (w === 'seratus') { total += 100; current = 0; seen = true; }
    else if (w === 'sepuluh') { total += 10; current = 0; seen = true; }
    else if (w === 'sebelas') { total += 11; current = 0; seen = true; }
    else if (w === 'ratus') { total += (current || 1) * 100; current = 0; seen = true; }
    else if (w === 'puluh' || w === 'pulau') { total += (current || 1) * 10; current = 0; seen = true; }
    else if (w === 'belas') { total += 10 + (current || 0); current = 0; seen = true; }
    else if (unitValue(w) !== null) { current = current * 10 + (unitValue(w) as number); seen = true; }
    else return null;
  }
  if (!seen) return null;
  return total + current;
}

const SCALE_WORDS: Record<string, number> = {
  ribu: 1_000, juta: 1_000_000, miliar: 1_000_000_000, triliun: 1_000_000_000_000,
};

/**
 * Extract amounts spoken as Indonesian number words ("sembilan puluh lima juta" = 95.000.000).
 * Used to correct ASR + LLM arithmetic on recordings.
 */
export function extractAmountsFromWords(text: string): number[] {
  const words = text.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  const amounts: number[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === 'sejuta') { amounts.push(1_000_000); continue; }
    const scale = SCALE_WORDS[w];
    if (!scale) continue;
    const group: string[] = [];
    for (let j = i - 1; j >= 0 && group.length < 5; j--) {
      if (isNumberWord(words[j])) group.unshift(words[j]);
      else break;
    }
    const value = parseGroup(group);
    if (value !== null) amounts.push(value * scale);
  }
  return amounts;
}
