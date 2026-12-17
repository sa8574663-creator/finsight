'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { Badge, Button, CardPad, Field, Notice, Spinner } from '@/components/ui';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { formatCompact, formatDate, formatMoney } from '@/lib/format';
import { exportCsv, exportJson } from '@/lib/exportClient';
import type { Settings } from '@/lib/types';

interface Health {
  ok: boolean;
  message: string;
  latencyMs?: number;
  checkedAt?: string;
}

export default function SettingsPage() {
  const { data, reports, loading, saveSettings, resetWorkspace, staticMode } = useWorkspace();
  const [form, setForm] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (data) setForm(structuredClone(data.settings));
  }, [data?.updatedAt]);

  const openingCheck = useMemo(() => {
    if (!form) return { assets: 0, liabilities: 0, equity: 0, diff: 0 };
    const o = form.opening;
    const assets = o.cash + o.receivable + o.inventory + o.equipment + o.vehicle - o.accum_depr;
    const liabilities = o.payables + o.loan;
    const equity = o.share_capital + o.retained;
    return { assets, liabilities, equity, diff: assets - liabilities - equity };
  }, [form]);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  }

  function updateOpening(key: keyof Settings['opening'], value: number) {
    setForm((current) => (current ? { ...current, opening: { ...current.opening, [key]: value } } : current));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    if (form.startDate > form.endDate) {
      setError('Tanggal mulai harus sebelum tanggal akhir periode.');
      return;
    }
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await saveSettings(form);
      setMessage('Pengaturan tersimpan. Seluruh laporan sudah dihitung ulang.');
      setTimeout(() => setMessage(null), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  }

  async function testGateway(deep: boolean) {
    setTesting(true);
    setHealth(null);
    try {
      const res = await fetch(`/api/health${deep ? '?deep=1' : ''}`, { cache: 'no-store' });
      const body = await res.json();
      setHealth(body as Health);
    } catch {
      setHealth({ ok: false, message: 'Tidak dapat menghubungi gateway.' });
    } finally {
      setTesting(false);
    }
  }

  if (loading || !data || !form) {
    return <div className="page-loading"><span className="spinner lg" />Memuat pengaturan…</div>;
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Pengaturan</div>
          <h1 className="page-title">Satu profil perusahaan, seluruh laporan mengikuti.</h1>
          <p className="page-sub">
            Ubah identitas, periode pelaporan, saldo awal, dan kurs. Semua angka di laporan dihitung ulang otomatis
            dari pengaturan ini.
          </p>
        </div>
        <div className="page-actions no-print">
          <Button onClick={save} disabled={saving} icon="check">
            {saving ? 'Menyimpan…' : 'Simpan Pengaturan'}
          </Button>
        </div>
      </div>

      <form onSubmit={save}>
        <div className="grid settings-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <CardPad>
              <SectionTitle title="Profil Perusahaan" sub="Muncul di kepala setiap laporan keuangan." />
              <div className="form-grid">
                <Field label="Nama badan usaha" className="form-span-2">
                  <input className="input" value={form.companyName} onChange={(e) => update('companyName', e.target.value)} required />
                </Field>
                <Field label="Tagline / merek">
                  <input className="input" value={form.tagline} onChange={(e) => update('tagline', e.target.value)} />
                </Field>
                <Field label="Bidang usaha">
                  <input className="input" value={form.industry} onChange={(e) => update('industry', e.target.value)} />
                </Field>
                <Field label="Alamat" className="form-span-2">
                  <input className="input" value={form.address} onChange={(e) => update('address', e.target.value)} />
                </Field>
                <Field label="Nomor pokok pajak (NPWP)">
                  <input className="input" value={form.taxId} onChange={(e) => update('taxId', e.target.value)} />
                </Field>
                <Field label="Mata uang pelaporan" hint="Rupiah (IDR). Transaksi non-IDR dikonversi memakai kurs di bawah.">
                  <input className="input" value="IDR — Rupiah" readOnly />
                </Field>
              </div>
            </CardPad>

            <CardPad>
              <SectionTitle title="Periode & Kebijakan" sub="Laporan hanya menghitung transaksi di dalam periode ini." />
              <div className="form-grid-3">
                <Field label="Tanggal mulai">
                  <input className="input" type="date" value={form.startDate} onChange={(e) => update('startDate', e.target.value)} />
                </Field>
                <Field label="Tanggal akhir">
                  <input className="input" type="date" value={form.endDate} onChange={(e) => update('endDate', e.target.value)} />
                </Field>
                <Field label="Tarif pajak (%)">
                  <input className="input input-num" type="number" min={0} max={60} value={form.taxRate} onChange={(e) => update('taxRate', Number(e.target.value) || 0)} />
                </Field>
              </div>
              <p className="hint" style={{ marginTop: 12 }}>
                Tarif pajak dipakai sebagai referensi analisis; beban pajak tetap berasal dari transaksi yang tercatat.
                Periode {formatDate(form.startDate)} – {formatDate(form.endDate)} ({Math.max(0, Math.round((new Date(form.endDate).getTime() - new Date(form.startDate).getTime()) / 30.44 / 86400000) + 1)} bulan).
              </p>
            </CardPad>

            <CardPad>
              <SectionTitle
                title="Saldo Awal"
                sub="Posisi keuangan pada awal periode, sebelum transaksi dicatat."
              />
              <div className="form-grid-3">
                <Field label="Kas & Bank" hint="Saldo rekening dan kas kecil.">
                  <input className="input input-num" type="number" min={0} value={form.opening.cash} onChange={(e) => updateOpening('cash', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Piutang Usaha">
                  <input className="input input-num" type="number" min={0} value={form.opening.receivable} onChange={(e) => updateOpening('receivable', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Persediaan">
                  <input className="input input-num" type="number" min={0} value={form.opening.inventory} onChange={(e) => updateOpening('inventory', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Peralatan & Mesin">
                  <input className="input input-num" type="number" min={0} value={form.opening.equipment} onChange={(e) => updateOpening('equipment', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Kendaraan">
                  <input className="input input-num" type="number" min={0} value={form.opening.vehicle} onChange={(e) => updateOpening('vehicle', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Akumulasi Penyusutan">
                  <input className="input input-num" type="number" min={0} value={form.opening.accum_depr} onChange={(e) => updateOpening('accum_depr', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Utang Usaha">
                  <input className="input input-num" type="number" min={0} value={form.opening.payables} onChange={(e) => updateOpening('payables', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Utang Bank">
                  <input className="input input-num" type="number" min={0} value={form.opening.loan} onChange={(e) => updateOpening('loan', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Modal Disetor">
                  <input className="input input-num" type="number" min={0} value={form.opening.share_capital} onChange={(e) => updateOpening('share_capital', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Laba Ditahan" className="form-span-2">
                  <input className="input input-num" type="number" min={0} value={form.opening.retained} onChange={(e) => updateOpening('retained', Number(e.target.value) || 0)} />
                </Field>
              </div>

              <div className="inline" style={{ marginTop: 16, flexWrap: 'wrap', gap: 10 }}>
                <span className="small muted">Aset {formatMoney(openingCheck.assets)} · Liabilitas {formatMoney(openingCheck.liabilities)} · Ekuitas {formatMoney(openingCheck.equity)}</span>
                {Math.abs(openingCheck.diff) < 0.5
                  ? <Badge tone="green" dot>Saldo awal seimbang</Badge>
                  : <Badge tone="gold">Selisih {formatMoney(openingCheck.diff)}</Badge>}
              </div>
              {Math.abs(openingCheck.diff) >= 0.5 && (
                <p className="hint" style={{ marginTop: 8 }}>
                  Selisih akan dicatat otomatis sebagai akun Penyesuaian Saldo Awal pada ekuitas agar neraca seimbang.
                </p>
              )}
            </CardPad>

            <CardPad>
              <SectionTitle title="Kurs Mata Uang" sub="Dipakai untuk mengonversi transaksi non-IDR ke mata uang pelaporan." />
              <div className="form-grid-3">
                {Object.keys(form.fx).map((code) => (
                  <Field key={code} label={`1 ${code} = `} hint="Nilai dalam mata uang pelaporan.">
                    <input
                      className="input input-num"
                      type="number"
                      min={0}
                      step="0.0001"
                      value={form.fx[code]}
                      onChange={(e) => update('fx', { ...form.fx, [code]: Number(e.target.value) || 0 })}
                    />
                  </Field>
                ))}
              </div>
              <p className="hint" style={{ marginTop: 10 }}>
                Kurs bersifat indikatif. Ubah sesuai kurs transaksi atau kurs tengah BI pada tanggal transaksi. Transaksi
                IDR tidak dipengaruhi kurs.
              </p>
            </CardPad>

            <CardPad>
              <SectionTitle title="Data & Cadangan" sub="Data tersimpan lokal di sandbox ini." />
              <div className="grid-2" style={{ gap: 10 }}>
                <Button variant="secondary" icon="download" onClick={() => exportJson(data)}>Ekspor JSON</Button>
                <Button variant="secondary" icon="download" onClick={() => reports && exportCsv(data.settings, reports, data.transactions)}>Ekspor CSV</Button>
                <Button variant="secondary" icon="sparkles" onClick={() => { if (confirm('Ganti seluruh data dengan data contoh? Transaksi saat ini akan hilang.')) resetWorkspace('sample'); }}>
                  Muat data contoh
                </Button>
                <Button variant="danger" icon="trash" onClick={() => { if (confirm('Hapus seluruh transaksi dan mulai dari buku besar kosong?')) resetWorkspace('empty'); }}>
                  Mulai dari nol
                </Button>
              </div>
              <p className="hint" style={{ marginTop: 12 }}>
                Ekspor JSON berisi pengaturan, seluruh transaksi, dan analisis AI. Simpan secara berkala karena data
                sandbox tidak otomatis tersinkron ke layanan lain.
              </p>
            </CardPad>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <CardPad>
              <SectionTitle title="Status Simpan" sub="Perubahan pengaturan." />
              {message && <Notice tone="green" icon="check-circle">{message}</Notice>}
              {error && <Notice tone="red" icon="alert">{error}</Notice>}
              {!message && !error && (
                <p className="small muted" style={{ lineHeight: 1.6 }}>
                  Tekan <strong>Simpan Pengaturan</strong> untuk menerapkan perubahan. Laporan di halaman lain akan
                  memakai pengaturan terbaru setelah disimpan.
                </p>
              )}
              <Button type="submit" block disabled={saving} icon="check" style={{ marginTop: 14 }}>
                {saving ? 'Menyimpan…' : 'Simpan Pengaturan'}
              </Button>
            </CardPad>

            <CardPad style={{ background: 'linear-gradient(150deg, #0b2237, #0f3049)', borderColor: '#173f5e' }}>
              <div className="inline" style={{ color: '#f2f5f8' }}>
                {staticMode ? (
                  <span className="dot" style={{ background: '#d9bc62', boxShadow: '0 0 0 4px rgba(217, 188, 98, 0.16)' }} />
                ) : (
                  <span className="dot" />
                )}
                {staticMode ? 'Mode Statis — GitHub Pages' : 'Gateway AI'}
              </div>
              <p className="small" style={{ color: 'rgba(231,237,242,0.7)', marginTop: 10, lineHeight: 1.6 }}>
                {staticMode ? (
                  <>
                    Situs publik ini berjalan tanpa server. Pencatatan manual, data contoh, seluruh laporan, dan ekspor
                    CSV/JSON tetap berfungsi; data tersimpan di penyimpanan lokal browser Anda. Fitur baca
                    foto/suara/dokumen/cerita oleh AI hanya aktif saat aplikasi dijalankan dari server dengan gateway{' '}
                    <strong style={{ color: '#e9cf8f' }}>z-ai-web-dev-sdk</strong>.
                  </>
                ) : (
                  <>
                    <strong style={{ color: '#e9cf8f' }}>z-ai-web-dev-sdk</strong> adalah gateway bawaan yang gratis,
                    tanpa API key dan tanpa kartu kredit. Semua panggilan AI — visi, suara, dan bahasa — dilakukan dari server
                    Next.js, bukan dari browser.
                  </>
                )}
              </p>
              {staticMode ? (
                <Link href="/buku-besar" className="card-link" style={{ marginTop: 12, display: 'inline-flex', color: '#e9cf8f' }}>
                  Buka buku besar <Icon name="arrow-right" size={13} />
                </Link>
              ) : (
                <>
                  <div className="inline" style={{ marginTop: 12, flexWrap: 'wrap' }}>
                    <Badge tone="green">LLM</Badge>
                    <Badge tone="blue">Visi</Badge>
                    <Badge tone="gold">ASR</Badge>
                    <Badge tone="outline">Tanpa API key</Badge>
                  </div>
                  <div className="inline" style={{ marginTop: 14, flexWrap: 'wrap' }}>
                    <Button size="sm" variant="secondary" onClick={() => testGateway(false)} disabled={testing}>
                      {testing ? <><Spinner size="sm" /> Menguji…</> : 'Uji koneksi'}
                    </Button>
                    <Button size="sm" variant="gold" onClick={() => testGateway(true)} disabled={testing} icon="zap">
                      Uji model LLM
                    </Button>
                  </div>
                  {health && (
                    <div style={{ marginTop: 12 }}>
                      <Notice tone={health.ok ? 'green' : 'red'} icon={health.ok ? 'check-circle' : 'alert'}>
                        <div style={{ fontWeight: 600 }}>{health.message}</div>
                        {health.latencyMs !== undefined && (
                          <div className="small muted" style={{ marginTop: 2 }}>
                            Latensi {health.latencyMs} ms · {health.checkedAt ? formatDate(health.checkedAt.slice(0, 10)) : ''}
                          </div>
                        )}
                      </Notice>
                    </div>
                  )}
                  <Link href="/kumpulkan" className="card-link" style={{ marginTop: 12, display: 'inline-flex', color: '#e9cf8f' }}>
                    Mulai kumpulkan data <Icon name="arrow-right" size={13} />
                  </Link>
                </>
              )}
            </CardPad>

            <CardPad>
              <SectionTitle title="Standar yang dipakai" sub="Acuan penyusunan laporan." />
              <ul className="settings-list">
                <li><strong>IAS 1</strong> — Penyajian laporan keuangan (neraca, laba rugi).</li>
                <li><strong>IAS 7</strong> — Laporan arus kas, metode langsung.</li>
                <li><strong>IAS 2</strong> — Persediaan dan harga pokok penjualan.</li>
                <li><strong>IAS 16</strong> — Aset tetap dan penyusutan garis lurus.</li>
                <li><strong>IFRS 15</strong> — Pengakuan pendapatan (basis akrual).</li>
              </ul>
              <p className="hint" style={{ marginTop: 10 }}>
                Laporan ini adalah alat bantu, bukan opini audit. Sesuaikan kebijakan akuntansi dengan akuntan Anda.
              </p>
            </CardPad>

            <CardPad>
              <SectionTitle title="Ringkasan Data" sub="Kondisi buku besar saat ini." />
              <div className="grid-2" style={{ gap: 12 }}>
                <div>
                  <div className="kpi-label">Transaksi</div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 21 }}>{data.transactions.length}</div>
                </div>
                <div>
                  <div className="kpi-label">Periode</div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 21 }}>{formatDate(form.startDate)} →</div>
                  <div className="small muted">{formatDate(form.endDate)}</div>
                </div>
                <div>
                  <div className="kpi-label">Total aset</div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 21 }}>{formatCompact(reports?.kpis.totalAssets ?? 0)}</div>
                </div>
                <div>
                  <div className="kpi-label">Status data</div>
                  <div style={{ marginTop: 4 }}>{data.demo ? <Badge tone="gold">Data contoh</Badge> : <Badge tone="green">Data Anda</Badge>}</div>
                </div>
              </div>
            </CardPad>
          </div>
        </div>
      </form>

      <p className="hint" style={{ marginTop: 18, textAlign: 'center' }}>
        FinSight menyimpan {data.transactions.length} transaksi secara lokal di sandbox. Ekspor JSON/CSV untuk cadangan.
      </p>
    </div>
  );
}

function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <h2 className="section-title">{title}</h2>
      {sub && <p className="section-sub">{sub}</p>}
    </div>
  );
}
