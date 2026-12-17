'use client';

import Link from 'next/link';
import { DonutChart, PerformanceChart, Sparkline } from '@/components/charts';
import { Icon } from '@/components/icons';
import { Amount, Badge, Button, ButtonLink, Card, Notice, SectionHead, SourceBadge } from '@/components/ui';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { resolveEntry } from '@/lib/accounts';
import { categoryLabel } from '@/lib/accounts';
import { exportCsv } from '@/lib/exportClient';
import { formatDate, formatMoney, formatPercent, formatCompact } from '@/lib/format';

function sourceTone(source: string): 'green' | 'gold' | 'red' | 'blue' | 'ink' | 'outline' {
  const map: Record<string, 'green' | 'gold' | 'red' | 'blue' | 'ink' | 'outline'> = {
    image: 'blue', document: 'ink', audio: 'gold', story: 'green', manual: 'outline', sample: 'gold',
  };
  return map[source] ?? 'outline';
}

export default function DashboardPage() {
  const { data, reports, loading, error, resetWorkspace } = useWorkspace();

  if (loading || !data || !reports) {
    return (
      <div className="page-loading">
        <span className="spinner lg" />
        {error ? error : 'Menyiapkan laporan keuangan…'}
      </div>
    );
  }

  const { settings } = data;
  const k = reports.kpis;
  const recent = [...data.transactions]
    .filter((t) => t.date >= settings.startDate && t.date <= settings.endDate)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8);

  const ratios = reports.ratios;
  const pick = (key: string) => ratios.find((r) => r.key === key);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Ikhtisar Eksekutif</div>
          <h1 className="page-title">Kinerja keuangan, dalam satu pandangan.</h1>
          <p className="page-sub">
            {settings.companyName} · periode {formatDate(settings.startDate)} – {formatDate(settings.endDate)} · disusun
            dengan basis akrual sesuai IFRS, dihitung otomatis dari buku besar.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" icon="download" onClick={() => exportCsv(data.settings, reports, data.transactions)}>
            Ekspor CSV
          </Button>
          <ButtonLink href="/laporan" variant="primary" icon="file">Lihat Laporan</ButtonLink>
        </div>
      </div>

      {data.demo && (
        <Notice
          tone="gold"
          icon="sparkles"
          actions={
            <>
              <Button size="sm" variant="secondary" onClick={() => { if (confirm('Hapus data contoh dan mulai dengan buku besar kosong?')) resetWorkspace('empty'); }}>
                Mulai dari nol
              </Button>
              <ButtonLink size="sm" variant="ghost" href="/kumpulkan">Hubungkan data asli</ButtonLink>
            </>
          }
        >
          <strong>Anda sedang melihat data contoh.</strong> PT Nusantara Kreasi Kopi adalah perusahaan fiktif untuk
          menunjukkan bentuk laporan IFRS. Ganti dengan data Anda dari foto, suara, dokumen, atau cerita — semua buku besar
          dan laporan akan ikut menyesuaikan.
        </Notice>
      )}

      <div className="kpi-grid" style={{ marginTop: 22 }}>
        <div className="kpi">
          <div className="kpi-top">
            <span className="kpi-label">Pendapatan</span>
            <span className="kpi-icon"><Icon name="wallet" /></span>
          </div>
          <div className="kpi-value">{formatMoney(k.revenue)}</div>
          <div className="kpi-foot">Margin kotor {formatPercent(k.grossMargin)} · {reports.counts.transactions} transaksi</div>
          <div style={{ marginTop: 8 }}><Sparkline values={reports.monthly.map((m) => m.revenue)} color="#0f6b54" /></div>
        </div>

        <div className="kpi">
          <div className="kpi-top">
            <span className="kpi-label">Laba Bersih</span>
            <span className={`kpi-icon ${k.netProfit >= 0 ? '' : 'red'}`}><Icon name="trend" /></span>
          </div>
          <div className="kpi-value" style={{ color: k.netProfit >= 0 ? 'var(--ink)' : 'var(--danger)' }}>{formatMoney(k.netProfit)}</div>
          <div className="kpi-foot">Margin bersih {formatPercent(k.netMargin)} · EBITDA {formatCompact(k.ebitda)}</div>
          <div style={{ marginTop: 8 }}><Sparkline values={reports.monthly.map((m) => m.net)} color={k.netProfit >= 0 ? '#0f6b54' : '#b42318'} /></div>
        </div>

        <div className="kpi">
          <div className="kpi-top">
            <span className="kpi-label">Kas & Bank</span>
            <span className="kpi-icon blue"><Icon name="coins" /></span>
          </div>
          <div className="kpi-value">{formatMoney(k.cash)}</div>
          <div className="kpi-foot">Arus kas operasi {formatCompact(k.cfo)} · bebas {formatCompact(k.freeCashFlow)}</div>
        </div>

        <div className="kpi">
          <div className="kpi-top">
            <span className="kpi-label">Total Aset</span>
            <span className="kpi-icon gold"><Icon name="layers" /></span>
          </div>
          <div className="kpi-value">{formatMoney(k.totalAssets)}</div>
          <div className="kpi-foot">Liabilitas {formatCompact(k.totalLiabilities)} · ekuitas {formatCompact(k.totalEquity)}</div>
        </div>

        <div className="kpi">
          <div className="kpi-top">
            <span className="kpi-label">Arus Kas Bebas</span>
            <span className={`kpi-icon ${k.freeCashFlow >= 0 ? '' : 'red'}`}><Icon name="zap" /></span>
          </div>
          <div className="kpi-value" style={{ color: k.freeCashFlow >= 0 ? 'var(--ink)' : 'var(--danger)' }}>{formatMoney(k.freeCashFlow)}</div>
          <div className="kpi-foot">CapEx {formatCompact(k.cfi)} · CFO {formatCompact(k.cfo)}</div>
        </div>
      </div>

      <Card className="card-pad" style={{ marginTop: 18 }}>
        <div className="grid-4">
          {[
            { label: 'Rasio Lancar', en: 'Current ratio', value: pick('current')?.display, note: pick('current')?.note },
            { label: 'Margin Bersih', en: 'Net margin', value: pick('net_margin')?.display, note: pick('net_margin')?.note },
            { label: 'ROE', en: 'Return on equity', value: pick('roe')?.display, note: pick('roe')?.note },
            { label: 'Utang / Ekuitas', en: 'Debt-to-equity', value: pick('debt_equity')?.display, note: pick('debt_equity')?.note },
          ].map((r) => (
            <div key={r.label}>
              <div className="ratio-label">{r.label} <span className="ratio-en">{r.en}</span></div>
              <div className="ratio-value" style={{ fontSize: 23 }}>{r.value}</div>
              <div className="ratio-note">{r.note}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid dash-grid-main" style={{ marginTop: 18 }}>
        <Card>
          <div className="card-header">
            <SectionHead title="Kinerja 12 Bulan" sub="Pendapatan, beban, dan laba bersih setiap bulan" />
          </div>
          <PerformanceChart data={reports.monthly} />
        </Card>

        <Card className="card-pad">
          <SectionHead title="Komposisi Beban" sub="Ke mana uang perusahaan dipakai" />
          <DonutChart items={reports.topExpenses} centerLabel="Total beban" />
        </Card>
      </div>

      <div className="grid dash-grid-bottom" style={{ marginTop: 18 }}>
        <Card>
          <div className="card-header">
            <SectionHead
              title="Transaksi Terbaru"
              sub={`${reports.counts.pending} menunggu persetujuan`}
              actions={<Link href="/buku-besar" className="card-link">Buka buku besar <Icon name="arrow-right" size={13} /></Link>}
            />
          </div>
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Uraian</th>
                  <th className="hide-mobile">Kategori</th>
                  <th className="num">Jumlah</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((tx) => {
                  const entry = resolveEntry(tx.category, tx.payment);
                  const signed = entry?.debit === 'cash' ? tx.amount : entry?.credit === 'cash' ? -tx.amount : 0;
                  return (
                    <tr key={tx.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(tx.date)}</td>
                      <td className="desc"><span className="desc-text">{tx.description}</span></td>
                      <td className="hide-mobile"><Badge tone="outline">{categoryLabel(tx.category)}</Badge></td>
                      <td className="num">
                        {signed === 0
                          ? <span className="muted" title="Transaksi non-kas">{formatMoney(tx.amount)}</span>
                          : <Amount value={signed} signed />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="card-pad" style={{ display: 'flex', flexDirection: 'column' }}>
          <SectionHead title="Ikhtisar Manajemen" sub="Analisis AI atas angka Anda" />
          {data.insights ? (
            <>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, lineHeight: 1.3, color: 'var(--ink)' }}>{data.insights.headline}</div>
              <p className="small muted" style={{ marginTop: 8, display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{data.insights.summary}</p>
              <div style={{ marginTop: 'auto', paddingTop: 14 }}>
                <Link href="/laporan?tab=analisis" className="btn btn-secondary btn-sm">Baca analisis <Icon name="arrow-right" size={14} /></Link>
              </div>
            </>
          ) : (
            <>
              <p className="small muted">
                Gateway AI akan membaca laba rugi, neraca, arus kas, dan rasio — lalu menulis ikhtisar manajemen ala
                CFO: kekuatan, risiko, dan rekomendasi konkret.
              </p>
              <div style={{ marginTop: 'auto', paddingTop: 14, display: 'flex', gap: 8 }}>
                <Link href="/laporan?tab=analisis" className="btn btn-gold btn-sm"><Icon name="sparkles" size={14} /> Hasilkan analisis</Link>
                <Link href="/kumpulkan" className="btn btn-ghost btn-sm">Tambah data</Link>
              </div>
            </>
          )}
        </Card>
      </div>

      <Card className="card-pad" style={{ marginTop: 18 }}>
        <div className={data.demo ? 'grid-5' : 'grid-4'}>
          {[
            { icon: 'camera' as const, label: 'Foto & struk', count: reports.counts.sources.image ?? 0, hint: 'VLM membaca teks dan angka' },
            { icon: 'document' as const, label: 'Dokumen', count: reports.counts.sources.document ?? 0, hint: 'PDF, DOCX, CSV, TXT' },
            { icon: 'mic' as const, label: 'Suara', count: reports.counts.sources.audio ?? 0, hint: 'ASR menyalakan rekaman' },
            { icon: 'message' as const, label: 'Cerita', count: reports.counts.sources.story ?? 0, hint: 'Narasi bebas jadi jurnal' },
            ...(data.demo ? [{ icon: 'copy' as const, label: 'Data contoh', count: reports.counts.sources.sample ?? 0, hint: 'Perusahaan fiktif untuk demo' }] : []),
          ].map((s) => (
            <div key={s.label} className="inline" style={{ gap: 12 }}>
              <span className="kpi-icon"><Icon name={s.icon} /></span>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{s.label}</div>
                <div className="small muted">{s.count} transaksi · {s.hint}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
