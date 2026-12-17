import { NextResponse } from 'next/server';
import { GatewayError, generateInsights } from '@/lib/ai';
import { readDB, updateDB } from '@/lib/db';
import { computeReports } from '@/lib/engine';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await readDB();
    return NextResponse.json({ insights: db.insights });
  } catch {
    return NextResponse.json({ error: 'Gagal membaca analisis.' }, { status: 500 });
  }
}

export async function POST() {
  try {
    const db = await readDB();
    const reports = computeReports(db.transactions, db.settings);
    const juta = (value: number) => Math.round((value / 1_000_000) * 10) / 10;
    const payload = {
      satuan: 'JUTA RUPIAH — setiap angka di bawah sudah dibagi 1.000.000',
      perusahaan: db.settings.companyName,
      periode: reports.period,
      ringkasan: {
        pendapatan: juta(reports.kpis.revenue),
        labaKotor: juta(reports.kpis.grossProfit),
        ebitda: juta(reports.kpis.ebitda),
        labaBersih: juta(reports.kpis.netProfit),
        asetTotal: juta(reports.kpis.totalAssets),
        liabilitasTotal: juta(reports.kpis.totalLiabilities),
        ekuitas: juta(reports.kpis.totalEquity),
        kasAkhir: juta(reports.kpis.cash),
        arusKasOperasi: juta(reports.kpis.cfo),
        arusKasInvestasi: juta(reports.kpis.cfi),
        arusKasPendanaan: juta(reports.kpis.cff),
        freeCashFlow: juta(reports.kpis.freeCashFlow),
      },
      rasio: reports.ratios.map((r) => ({ label: r.label, nilai: r.display })),
      bulanan: reports.monthly.slice(-12).map((m) => ({
        label: m.label,
        pendapatan: juta(m.revenue),
        beban: juta(m.expense),
        laba: juta(m.net),
      })),
      bebanTerbesar: reports.topExpenses.slice(0, 6).map((e) => ({
        kategori: e.label,
        jumlah: juta(e.amount),
        persen: `${e.percent.toFixed(1)}%`,
      })),
      pendapatanPerKategori: reports.revenueBreakdown.map((e) => ({
        kategori: e.label,
        jumlah: juta(e.amount),
        persen: `${e.percent.toFixed(1)}%`,
      })),
      jumlahTransaksi: reports.counts.transactions,
      catatan: 'Laba rugi memakai basis akrual; arus kas memakai metode langsung. Arus kas bebas = arus kas operasi + arus kas investasi.',
    };
    const insights = await generateInsights(payload);
    await updateDB((current) => {
      current.insights = insights;
    });
    return NextResponse.json({ insights });
  } catch (err) {
    const message = err instanceof GatewayError ? err.userMessage : 'Gagal membuat analisis AI. Coba lagi.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
