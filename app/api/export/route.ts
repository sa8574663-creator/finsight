import { NextResponse } from 'next/server';
import { readDB } from '@/lib/db';
import { computeReports } from '@/lib/engine';
import { formatDate } from '@/lib/format';

export const dynamic = 'force-dynamic';

function csvEscape(value: unknown): string {
  const s = String(value ?? '');
  if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') ?? 'csv';
    const db = await readDB();
    const reports = computeReports(db.transactions, db.settings);
    const txMap = new Map(db.transactions.map((t) => [t.id, t]));

    if (format === 'json') {
      return new NextResponse(
        JSON.stringify({
          app: 'FinSight',
          exportedAt: new Date().toISOString(),
          settings: db.settings,
          transactions: db.transactions,
          insights: db.insights,
        }, null, 2),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="finsight-backup-${new Date().toISOString().slice(0, 10)}.json"`,
          },
        },
      );
    }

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
    const filename = `finsight-buku-besar-${db.settings.startDate}-${db.settings.endDate}.csv`;
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: 'Gagal mengekspor data.' }, { status: 500 });
  }
}
