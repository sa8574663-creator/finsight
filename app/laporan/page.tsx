'use client';

import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { Badge, Button, CardPad, Notice, Spinner } from '@/components/ui';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { ACCOUNTS, type AccountCode } from '@/lib/accounts';
import { formatDate, formatLongDate, formatNumber } from '@/lib/format';
import { exportCsv } from '@/lib/exportClient';
import type { ReportLine } from '@/lib/engine';
import type { InsightSection } from '@/lib/types';

type TabId = 'laba' | 'neraca' | 'ekuitas' | 'arus' | 'rasio' | 'neraca-saldo' | 'buku-besar' | 'analisis';

const TABS: { id: TabId; label: string; icon: 'file' | 'scale' | 'layers' | 'zap' | 'percent' | 'file-spreadsheet' | 'book' | 'sparkles' }[] = [
  { id: 'laba', label: 'Laba Rugi', icon: 'file' },
  { id: 'neraca', label: 'Neraca', icon: 'scale' },
  { id: 'ekuitas', label: 'Perubahan Ekuitas', icon: 'layers' },
  { id: 'arus', label: 'Arus Kas', icon: 'zap' },
  { id: 'rasio', label: 'Rasio', icon: 'percent' },
  { id: 'neraca-saldo', label: 'Neraca Saldo', icon: 'file-spreadsheet' },
  { id: 'buku-besar', label: 'Buku Besar', icon: 'book' },
  { id: 'analisis', label: 'Analisis AI', icon: 'sparkles' },
];

function stmtAmount(value: number): string {
  if (Math.abs(value) < 0.5) return '—';
  if (value < 0) return `(${formatNumber(Math.abs(value))})`;
  return formatNumber(value);
}

function ReportHeader({ title, titleEn, subtitle, note }: { title: string; titleEn: string; subtitle: string; note: string }) {
  const { data } = useWorkspace();
  return (
    <div className="report-head">
      <div className="report-company">{data?.settings.companyName}</div>
      <div className="report-title">{title}</div>
      <div className="report-title-en">{titleEn}</div>
      <div className="report-meta">
        {subtitle}
        <br />
        Dinyatakan dalam Rupiah, kecuali dinyatakan lain · {note}
      </div>
    </div>
  );
}

function Statement({ lines, showPercent = false, revenue = 0 }: { lines: ReportLine[]; showPercent?: boolean; revenue?: number }) {
  return (
    <div className="statement">
      {lines.map((line) => {
        const percent = showPercent && revenue && Math.abs(line.amount) > 0.5 ? (line.amount / revenue) * 100 : null;
        return (
          <div
            key={line.key}
            className={`statement-row level-${line.level} ${line.kind ?? ''} ${line.rule ? `rule-${line.rule}` : ''}`}
            style={showPercent ? { gridTemplateColumns: 'minmax(0, 1fr) 74px 150px' } : undefined}
          >
            <div className="statement-label">
              {line.label}
              {line.labelEn && <span className="en">{line.labelEn}</span>}
            </div>
            {showPercent && <span className="statement-percent">{percent === null ? '' : `${percent.toFixed(1)}%`}</span>}
            <span className={`statement-amount ${Math.abs(line.amount) < 0.5 ? 'zero' : ''}`}>{stmtAmount(line.amount)}</span>
          </div>
        );
      })}
    </div>
  );
}

function ReportSheet({ children }: { children: React.ReactNode }) {
  return <div className="report-sheet">{children}</div>;
}

function Signature() {
  const { data } = useWorkspace();
  return (
    <div className="signature">
      <div className="signature-block">
        <div>{data?.settings.address}</div>
        <div style={{ marginTop: 4 }}>{formatLongDate(new Date().toISOString().slice(0, 10))}</div>
        <div style={{ marginTop: 10 }}>Disusun oleh,</div>
        <div className="signature-line">Manajemen Keuangan</div>
      </div>
      <div className="signature-block">
        <div>&nbsp;</div>
        <div style={{ marginTop: 10 }}>Diperiksa oleh,</div>
        <div className="signature-line">Pengawas Akuntansi</div>
      </div>
      <div className="signature-block">
        <div>&nbsp;</div>
        <div style={{ marginTop: 10 }}>Disetujui oleh,</div>
        <div className="signature-line">Direktur Keuangan</div>
      </div>
    </div>
  );
}

const RATIO_GROUPS: { title: string; en: string; keys: string[] }[] = [
  { title: 'Likuiditas', en: 'LIQUIDITY', keys: ['current', 'quick', 'cash', 'working_capital'] },
  { title: 'Solvabilitas', en: 'SOLVENCY', keys: ['debt_equity', 'debt_ratio'] },
  { title: 'Profitabilitas', en: 'PROFITABILITY', keys: ['gross_margin', 'operating_margin', 'net_margin', 'roe', 'roa'] },
  { title: 'Efisiensi & Arus Kas', en: 'EFFICIENCY', keys: ['asset_turn', 'ar_turn', 'inv_turn', 'runway'] },
];

export default function ReportsPage() {
  const { data, reports, loading, refresh, staticMode } = useWorkspace();
  const [tab, setTab] = useState<TabId>('laba');
  const [account, setAccount] = useState<AccountCode>('cash');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search).get('tab');
    const allowed: TabId[] = ['laba', 'neraca', 'ekuitas', 'arus', 'rasio', 'neraca-saldo', 'buku-besar', 'analisis'];
    if (query && allowed.includes(query as TabId)) setTab(query as TabId);
  }, []);

  const ledgerOptions = useMemo(() => reports?.ledger.map((a) => ({ code: a.code, name: a.name, entries: a.entries.length })) ?? [], [reports]);
  const selectedLedger = reports?.ledger.find((a) => a.code === account) ?? reports?.ledger[0];

  async function generate() {
    setGenerating(true);
    setGenError(null);
    try {
      const res = await fetch('/api/insights', { method: 'POST' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'Gagal membuat analisis.');
      await refresh();
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Gagal membuat analisis.');
    } finally {
      setGenerating(false);
    }
  }

  if (loading || !data || !reports) {
    return <div className="page-loading"><span className="spinner lg" />Menyusun laporan keuangan…</div>;
  }

  const settings = data.settings;
  const periodText = `Untuk periode yang berakhir ${formatLongDate(settings.endDate)}`;
  const insights = data.insights as InsightSection | null;
  const openingDiff = Math.abs(reports.trial.totalOpeningDebit - reports.trial.totalOpeningCredit) > 0.5;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Laporan Keuangan</div>
          <h1 className="page-title">Laporan IFRS, rapi dan siap cetak.</h1>
          <p className="page-sub">
            Laporan dihitung otomatis dari buku besar dengan basis akrual. Cetak atau simpan sebagai PDF kapan saja —
            tanpa menyalin angka ke spreadsheet lain.
          </p>
        </div>
        <div className="page-actions no-print">
          <Button variant="secondary" icon="download" onClick={() => exportCsv(data.settings, reports, data.transactions)}>Ekspor CSV</Button>
          <Button onClick={() => window.print()} icon="printer">Cetak / Simpan PDF</Button>
        </div>
      </div>

      <div className="tabs no-print" style={{ width: '100%', marginBottom: 20 }}>
        {TABS.map((item) => (
          <button key={item.id} className={`tab ${tab === item.id ? 'active' : ''}`} onClick={() => setTab(item.id)}>
            <Icon name={item.icon} size={15} />
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'laba' && (
        <ReportSheet>
          <ReportHeader
            title="Laporan Laba Rugi"
            titleEn="STATEMENT OF PROFIT OR LOSS"
            subtitle={periodText}
            note="Disusun sesuai IAS 1 dan IAS 16."
          />
          <Statement lines={reports.income.lines} showPercent revenue={reports.income.revenue} />
          <div className="report-note">
            <strong>Catatan kebijakan akuntansi.</strong> Pendapatan diakui saat barang atau jasa diserahkan (IAS 18/IFRS 15).
            Beban diakui secara akrual pada periode terjadinya. Harga pokok penjualan dihitung dari persediaan yang terpakai
            (IAS 2), dan penyusutan aset tetap memakai metode garis lurus (IAS 16). Laba per saham tidak disajikan karena
            perusahaan tidak mencatat sahamnya di bursa.
          </div>
          <Signature />
        </ReportSheet>
      )}

      {tab === 'neraca' && (
        <ReportSheet>
          <ReportHeader
            title="Laporan Posisi Keuangan"
            titleEn="STATEMENT OF FINANCIAL POSITION"
            subtitle={`Per ${formatLongDate(settings.endDate)}`}
            note="Disusun sesuai IAS 1."
          />
          <Statement lines={reports.balance} />
          <div className="report-note">
            <strong>Catatan.</strong> Aset dan liabilitas diklasifikasikan sebagai lancar bila direalisasikan atau dilunasi
            dalam dua belas bulan. Persediaan diukur pada harga perolehan atau nilai realisasi bersih, mana yang lebih rendah
            (IAS 2). Aset tetap disajikan pada biaya perolehan dikurangi akumulasi penyusutan (IAS 16). Selisih neraca
            otomatis disesuaikan melalui akun penyesuaian saldo awal agar pos Aset = Liabilitas + Ekuitas.
          </div>
          <Signature />
        </ReportSheet>
      )}

      {tab === 'ekuitas' && (
        <ReportSheet>
          <ReportHeader
            title="Laporan Perubahan Ekuitas"
            titleEn="STATEMENT OF CHANGES IN EQUITY"
            subtitle={periodText}
            note="Disusun sesuai IAS 1."
          />
          <Statement lines={reports.equity} />
          <div className="report-note">
            <strong>Catatan.</strong> Perubahan ekuitas memuat saldo awal, setoran modal, laba bersih periode
            berjalan, dan dividen atau prive yang dibagikan. Saldo akhir ekuitas harus sama dengan jumlah ekuitas
            pada laporan posisi keuangan. Transaksi ekuitas lain tidak tercatat pada periode ini.
          </div>
          <Signature />
        </ReportSheet>
      )}

      {tab === 'arus' && (
        <ReportSheet>
          <ReportHeader
            title="Laporan Arus Kas"
            titleEn="STATEMENT OF CASH FLOWS — DIRECT METHOD"
            subtitle={periodText}
            note="Disusun sesuai IAS 7."
          />
          <Statement lines={reports.cashFlow.lines} />
          {!reports.cashFlow.reconciled && (
            <div style={{ marginTop: 16 }}><Notice tone="red" icon="alert">Kas akhir per laporan tidak cocok dengan buku besar kas. Periksa transaksi kas manual.</Notice></div>
          )}
          <div className="report-note">
            <strong>Catatan.</strong> Arus kas disajikan dengan metode langsung: penerimaan dan pembayaran kas diklasifikasikan
            ke aktivitas operasi, investasi, dan pendanaan. Transaksi non-kas seperti penyusutan dan penjualan/pembelian
            secara kredit tidak memengaruhi arus kas periode berjalan. Kas setara terdiri atas kas dan saldo bank.
          </div>
          <Signature />
        </ReportSheet>
      )}

      {tab === 'rasio' && (
        <ReportSheet>
          <ReportHeader
            title="Analisis Rasio Keuangan"
            titleEn="FINANCIAL RATIOS AND PERFORMANCE INDICATORS"
            subtitle={`${periodText} · ${reports.period.months} bulan`}
            note="Dihitung dari laporan keuangan periode berjalan."
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24, marginTop: 8 }}>
            {RATIO_GROUPS.map((group) => {
              const items = group.keys.map((key) => reports.ratios.find((r) => r.key === key)).filter(Boolean);
              return (
                <div key={group.title}>
                  <div className="eyebrow" style={{ marginBottom: 10 }}>{group.title} <span style={{ color: 'var(--muted-2)', fontWeight: 500 }}>{group.en}</span></div>
                  <div className="ratio-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
                    {items.map((ratio) => (
                      <div key={ratio!.key} className="ratio-card">
                        <div className="ratio-top">
                          <div>
                            <div className="ratio-label">{ratio!.label}</div>
                            <div className="ratio-en">{ratio!.labelEn}</div>
                          </div>
                          <Icon name="chart" size={16} style={{ color: 'var(--gold)' }} />
                        </div>
                        <div className="ratio-value">{ratio!.display}</div>
                        <div className="ratio-note">{ratio!.note}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="report-note">
            <strong>Cara membaca.</strong> Rasio dihitung dari saldo akhir periode dan laba periode berjalan; tidak
            menggunakan rata-rata tertimbang. Bandingkan dengan rata-rata industri dan periode sebelumnya sebelum menarik
            kesimpulan. Rasio ideal berbeda antar sektor.
          </div>
          <Signature />
        </ReportSheet>
      )}

      {tab === 'neraca-saldo' && (
        <ReportSheet>
          <ReportHeader
            title="Neraca Saldo"
            titleEn="TRIAL BALANCE"
            subtitle={`Per ${formatLongDate(settings.endDate)}`}
            note="Dihasilkan otomatis dari jurnal beregu."
          />
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Akun</th>
                  <th className="num">Saldo Awal D</th>
                  <th className="num">Saldo Awal K</th>
                  <th className="num">Mutasi D</th>
                  <th className="num">Mutasi K</th>
                  <th className="num">Saldo Akhir D</th>
                  <th className="num">Saldo Akhir K</th>
                </tr>
              </thead>
              <tbody>
                {reports.trial.rows.map((row) => (
                  <tr key={row.code}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{row.name}</div>
                      <div style={{ fontSize: 9.5, color: 'var(--muted-2)' }}>{row.nameEn}</div>
                    </td>
                    <td className="num">{row.openingDebit ? formatNumber(row.openingDebit) : '—'}</td>
                    <td className="num">{row.openingCredit ? formatNumber(row.openingCredit) : '—'}</td>
                    <td className="num">{row.movementDebit ? formatNumber(row.movementDebit) : '—'}</td>
                    <td className="num">{row.movementCredit ? formatNumber(row.movementCredit) : '—'}</td>
                    <td className="num" style={{ fontWeight: 600 }}>{row.closingDebit ? formatNumber(row.closingDebit) : '—'}</td>
                    <td className="num" style={{ fontWeight: 600 }}>{row.closingCredit ? formatNumber(row.closingCredit) : '—'}</td>
                  </tr>
                ))}
                <tr style={{ background: '#fbfaf5' }}>
                  <td style={{ fontWeight: 700 }}>TOTAL</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatNumber(reports.trial.totalOpeningDebit)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatNumber(reports.trial.totalOpeningCredit)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatNumber(reports.trial.totalMovementDebit)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatNumber(reports.trial.totalMovementCredit)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatNumber(reports.trial.totalClosingDebit)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatNumber(reports.trial.totalClosingCredit)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="inline" style={{ marginTop: 16, justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div className="inline">
              {reports.trial.balanced ? <Badge tone="green" dot>Debit = Kredit — seimbang</Badge> : <Badge tone="red" dot>Neraca saldo tidak seimbang</Badge>}
              {openingDiff && <Badge tone="gold">Saldo awal belum seimbang</Badge>}
            </div>
            <span className="small muted">Total saldo akhir debit dan kredit harus identik.</span>
          </div>
          <div className="report-note">
            <strong>Catatan.</strong> Neraca saldo memuat saldo awal, mutasi debit dan kredit, serta saldo akhir setiap akun.
            Jurnal beregu memastikan setiap transaksi mencatat debit dan kredit dengan nilai yang sama, sehingga total
            saldo akhir selalu seimbang.
          </div>
          <Signature />
        </ReportSheet>
      )}

      {tab === 'buku-besar' && (
        <div>
          <div className="no-print" style={{ marginBottom: 14, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="small" style={{ fontWeight: 600 }}>Pilih akun:</span>
            <select className="select" style={{ width: 'auto', minWidth: 240 }} value={account} onChange={(e) => setAccount(e.target.value as AccountCode)}>
              {ledgerOptions.map((option) => (
                <option key={option.code} value={option.code}>{option.name} ({option.entries})</option>
              ))}
            </select>
            {selectedLedger && (
              <span className="small muted">
                Saldo awal {formatNumber(selectedLedger.opening)} · saldo akhir <strong>{formatNumber(selectedLedger.closing)}</strong>
              </span>
            )}
          </div>
          <ReportSheet>
            <ReportHeader
              title="Buku Besar"
              titleEn="GENERAL LEDGER"
              subtitle={`Per ${formatLongDate(settings.endDate)}`}
              note="Rincian jurnal per akun."
            />
            <div style={{ marginTop: 10, fontSize: 15, fontFamily: 'var(--font-display)', fontWeight: 600 }}>
              {selectedLedger?.name ?? '—'}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--muted-2)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: 2 }}>
              {ACCOUNTS[account]?.nameEn ?? ''}
            </div>
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Uraian</th>
                    <th>Kategori</th>
                    <th className="num">Debit</th>
                    <th className="num">Kredit</th>
                    <th className="num">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ background: '#fbfaf5' }}>
                    <td colSpan={5} style={{ fontWeight: 600 }}>Saldo awal</td>
                    <td className="num" style={{ fontWeight: 600 }}>{formatNumber(selectedLedger?.opening ?? 0)}</td>
                  </tr>
                  {(selectedLedger?.entries ?? []).map((entry, index) => (
                    <tr key={`${entry.txId}-${index}`}>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(entry.date)}</td>
                      <td className="desc"><span className="desc-text">{entry.description}</span></td>
                      <td><Badge tone="outline">{entry.category.replace(/_/g, ' ')}</Badge></td>
                      <td className="num">{entry.debit ? formatNumber(entry.debit) : '—'}</td>
                      <td className="num">{entry.credit ? formatNumber(entry.credit) : '—'}</td>
                      <td className="num" style={{ fontWeight: 600 }}>{formatNumber(entry.balance)}</td>
                    </tr>
                  ))}
                  <tr style={{ background: '#fbfaf5' }}>
                    <td colSpan={5} style={{ fontWeight: 700 }}>Saldo akhir</td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatNumber(selectedLedger?.closing ?? 0)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="report-note">
              <strong>Catatan.</strong> Buku besar menampilkan seluruh jurnal yang memengaruhi akun terpilih, diurutkan
              berdasarkan tanggal. Saldo berjalan dihitung secara kumulatif dari saldo awal.
            </div>
            <Signature />
          </ReportSheet>
        </div>
      )}

      {tab === 'analisis' && (
        <div>
          {staticMode ? (
            <CardPad className="no-print" style={{ maxWidth: 760, margin: '0 auto', textAlign: 'center', padding: '40px 30px' }}>
              <div className="kpi-icon" style={{ width: 52, height: 52, margin: '0 auto 14px', borderRadius: 14 }}><Icon name="lock" size={24} /></div>
              <h2 style={{ fontSize: 21 }}>Analisis AI tidak tersedia di mode statis</h2>
              <p className="small muted" style={{ maxWidth: 540, margin: '10px auto 0', lineHeight: 1.65 }}>
                Ikhtisar manajemen ditulis oleh model bahasa yang berjalan di server. Di hosting statis GitHub Pages,
                server tidak tersedia — seluruh laporan angka tetap dapat dihitung dan dicetak, tetapi narasi AI hanya
                aktif pada versi yang dijalankan dari server.
              </p>
              <p className="hint" style={{ marginTop: 12 }}>Buka tab lain untuk laporan lengkap, atau jalankan repositori ini secara lokal.</p>
            </CardPad>
          ) : insights ? (
            <ReportSheet>
              <ReportHeader
                title="Ikhtisar Manajemen"
                titleEn="MANAGEMENT DISCUSSION & ANALYSIS"
                subtitle={`${periodText} · disusun oleh AI`}
                note="Berdasarkan laporan keuangan periode berjalan."
              />
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, lineHeight: 1.3, marginTop: 6 }}>{insights.headline}</div>
              <p style={{ marginTop: 12, fontSize: 13.5, lineHeight: 1.65, color: 'var(--ink-2)' }}>{insights.summary}</p>

              <div className="grid-3" style={{ marginTop: 22, gap: 14 }}>
                <div>
                  <div className="eyebrow" style={{ color: 'var(--success)' }}>Kekuatan</div>
                  <ul className="analysis-list">
                    {insights.strengths.map((item, i) => <li key={i}><Icon name="check" size={14} />{item}</li>)}
                  </ul>
                </div>
                <div>
                  <div className="eyebrow" style={{ color: 'var(--danger)' }}>Risiko</div>
                  <ul className="analysis-list">
                    {insights.risks.map((item, i) => <li key={i}><Icon name="alert" size={14} />{item}</li>)}
                  </ul>
                </div>
                <div>
                  <div className="eyebrow" style={{ color: 'var(--gold)' }}>Rekomendasi</div>
                  <ul className="analysis-list">
                    {insights.recommendations.map((item, i) => <li key={i}><Icon name="arrow-right" size={14} />{item}</li>)}
                  </ul>
                </div>
              </div>

              <div className="report-note">
                <strong>Catatan standar.</strong> {insights.notes}
                <br /><br />
                <strong>Batasan.</strong> Ikhtisar ini dihasilkan oleh model bahasa dari angka laporan dan bukan opini audit,
                nasihat investasi, atau rekomendasi hukum/ pajak. Verifikasi dengan akuntan berlisensi sebelum dipakai
                untuk keputusan material. Dibuat {formatDate(insights.generatedAt.slice(0, 10))}.
              </div>
              <Signature />
            </ReportSheet>
          ) : (
            <CardPad className="no-print" style={{ maxWidth: 780, margin: '0 auto', textAlign: 'center', padding: '40px 30px' }}>
              <div className="kpi-icon" style={{ width: 52, height: 52, margin: '0 auto 14px', borderRadius: 14 }}><Icon name="sparkles" size={24} /></div>
              <h2 style={{ fontSize: 22 }}>Hasilkan Ikhtisar Manajemen</h2>
              <p className="small muted" style={{ maxWidth: 560, margin: '10px auto 18px', lineHeight: 1.65 }}>
                AI akan membaca laba rugi, neraca, arus kas, rasio, dan komposisi beban — lalu menulis analisis ala CFO:
                kekuatan, risiko, dan rekomendasi konkret. Gateway gratis, tanpa API key.
              </p>
              <Button onClick={generate} disabled={generating} icon="sparkles" size="lg">
                {generating ? <><Spinner size="sm" /> Menganalisis…</> : 'Hasilkan Analisis AI'}
              </Button>
              {genError && <div style={{ marginTop: 14 }}><Notice tone="red" icon="alert">{genError}</Notice></div>}
              <p className="hint" style={{ marginTop: 14 }}>Analisis bukan opini audit atau nasihat keuangan. Verifikasi dengan akuntan berlisensi.</p>
            </CardPad>
          )}
        </div>
      )}
    </div>
  );
}
