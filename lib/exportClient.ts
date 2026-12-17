import type { Reports } from './engine';
import type { InsightSection, Settings, Transaction } from './types';

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(value: unknown): string {
  const s = String(value ?? '');
  if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Unduh buku besar lengkap sebagai CSV (BOM UTF-8 agar Excel membaca dengan benar). */
export function exportCsv(settings: Settings, reports: Reports, transactions: Transaction[]) {
  const txMap = new Map(transactions.map((t) => [t.id, t]));
  const rows: string[] = [];
  rows.push(['Tanggal', 'Uraian', 'Akun', 'Debit', 'Kredit', 'Saldo', 'Kategori', 'Sumber', 'Status'].map(csvEscape).join(','));
  for (const account of reports.ledger) {
    for (const entry of account.entries) {
      const tx = txMap.get(entry.txId);
      rows.push([
        entry.date,
        entry.description,
        account.name,
        entry.debit || '',
        entry.credit || '',
        entry.balance,
        entry.category,
        tx?.source ?? '',
        tx?.status ?? '',
      ].map(csvEscape).join(','));
    }
  }
  const csv = `\uFEFF${rows.join('\n')}`;
  download(`finsight-buku-besar-${settings.startDate}-${settings.endDate}.csv`, csv, 'text/csv; charset=utf-8');
}

/** Unduh cadangan lengkap (pengaturan + transaksi + analisis) sebagai JSON. */
export function exportJson(data: { settings: Settings; transactions: Transaction[]; insights: InsightSection | null }) {
  const payload = JSON.stringify({
    app: 'FinSight',
    exportedAt: new Date().toISOString(),
    settings: data.settings,
    transactions: data.transactions,
    insights: data.insights,
  }, null, 2);
  download(`finsight-backup-${new Date().toISOString().slice(0, 10)}.json`, payload, 'application/json');
}
