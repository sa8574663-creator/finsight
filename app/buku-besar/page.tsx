'use client';

import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { Badge, Button, Card, Field, Modal, Notice, SourceBadge } from '@/components/ui';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { CATEGORY_ORDER, CATEGORIES, categoryLabel, resolveEntry } from '@/lib/accounts';
import { formatDate, formatMoney } from '@/lib/format';
import { exportCsv } from '@/lib/exportClient';
import type { Transaction } from '@/lib/types';

const PAGE_SIZE = 25;

function amountCell(tx: Transaction) {
  const value = signedAmount(tx);
  if (value === 0) return <span className="muted" title="Transaksi non-kas">{formatMoney(tx.amount)}</span>;
  return <span className={value >= 0 ? 'pos' : 'neg'}>{value >= 0 ? '+' : '−'}{formatMoney(Math.abs(value))}</span>;
}

function signedAmount(tx: Transaction): number {
  const entry = resolveEntry(tx.category, tx.payment);
  if (entry?.debit === 'cash') return tx.amount;
  if (entry?.credit === 'cash') return -tx.amount;
  if (['sales', 'service', 'other_income', 'finance_income'].includes(tx.category)) return tx.amount;
  return -tx.amount;
}

interface FormState {
  date: string;
  description: string;
  amount: string;
  category: string;
  payment: 'cash' | 'credit';
  status: 'pending' | 'approved';
  currency: string;
  note: string;
}

function TxModal({ open, initial, onClose, onSave, saving, error }: {
  open: boolean;
  initial: Transaction | null;
  onClose: () => void;
  onSave: (form: FormState, id?: string) => Promise<void>;
  saving: boolean;
  error: string | null;
}) {
  const [form, setForm] = useState<FormState>({
    date: '',
    description: '',
    amount: '',
    category: 'sales',
    payment: 'cash',
    status: 'pending',
    currency: 'IDR',
    note: '',
  });

  useEffect(() => {
    if (!open) return;
    setForm(initial ? {
      date: initial.date,
      description: initial.description,
      amount: String(initial.amount),
      category: initial.category,
      payment: initial.payment,
      status: initial.status,
      currency: initial.currency,
      note: initial.note ?? '',
    } : {
      date: new Date().toISOString().slice(0, 10),
      description: '',
      amount: '',
      category: 'sales',
      payment: 'cash',
      status: 'pending',
      currency: 'IDR',
      note: '',
    });
  }, [open, initial]);

  const submit = async () => {
    await onSave(form, initial?.id);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Ubah Transaksi' : 'Tambah Transaksi'}
      subtitle={initial ? 'Perubahan langsung memperbarui buku besar dan laporan.' : 'Pencatatan manual dengan klasifikasi IFRS.'}
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button onClick={submit} disabled={saving || !form.description.trim() || !form.amount || Number(form.amount) <= 0} icon="check">
            {saving ? 'Menyimpan…' : 'Simpan'}
          </Button>
        </>
      )}
    >
      {error && <Notice tone="red" icon="alert">{error}</Notice>}
      <div className="form-grid">
        <Field label="Tanggal"><input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label="Kategori">
          <select className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORY_ORDER.map((id) => <option key={id} value={id}>{CATEGORIES[id]?.label}</option>)}
          </select>
        </Field>
        <Field label="Uraian" className="form-span-2">
          <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Contoh: Penjualan kopi ke Astra Digital" />
        </Field>
        <Field label="Jumlah (tanpa pemisah)" hint="Masukkan angka dalam mata uang transaksi.">
          <input className="input input-num" inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="150000000" />
        </Field>
        <Field label="Mata uang">
          <select className="select" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
            {['IDR', 'USD', 'EUR', 'SGD'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Cara bayar" hint="Kredit berarti belum dibayar (menambah piutang/utang).">
          <select className="select" value={form.payment} onChange={(e) => setForm({ ...form, payment: e.target.value as 'cash' | 'credit' })}>
            <option value="cash">Tunai / transfer / QRIS</option>
            <option value="credit">Kredit (belum dibayar)</option>
          </select>
        </Field>
        <Field label="Status">
          <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'pending' | 'approved' })}>
            <option value="pending">Tertunda</option>
            <option value="approved">Disetujui</option>
          </select>
        </Field>
        <Field label="Catatan (opsional)" className="form-span-2">
          <input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Referensi, nomor faktur, atau keterangan" />
        </Field>
      </div>
    </Modal>
  );
}

export default function LedgerPage() {
  const { data, reports, loading, addTransaction, updateTransaction, deleteTransaction, refresh } = useWorkspace();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [month, setMonth] = useState('all');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);

  const txs = data?.transactions ?? [];

  const months = useMemo(() => {
    const set = new Set<string>();
    txs.forEach((t) => set.add(t.date.slice(0, 7)));
    return [...set].sort().reverse();
  }, [txs]);

  const filtered = useMemo(() => {
    return txs
      .filter((t) => {
        if (category !== 'all' && t.category !== category) return false;
        if (status !== 'all' && t.status !== status) return false;
        if (month !== 'all' && t.date.slice(0, 7) !== month) return false;
        if (search && !`${t.description} ${t.category} ${t.sourceName ?? ''}`.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [txs, category, status, month, search]);

  useEffect(() => { setPage(0); }, [search, category, status, month]);

  const start = page * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  const totals = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    for (const t of filtered) {
      const s = signedAmount(t);
      if (s >= 0) masuk += s; else keluar += -s;
    }
    return { masuk, keluar };
  }, [filtered]);

  async function saveTx(form: FormState, id?: string) {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        date: form.date,
        description: form.description.trim(),
        amount: Number(form.amount),
        category: form.category,
        payment: form.payment,
        status: form.status,
        currency: form.currency,
        note: form.note || undefined,
      };
      if (id) await updateTransaction(id, payload);
      else await addTransaction({ ...payload, source: 'manual' });
      setAdding(false);
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSaving(false);
    }
  }

  async function removeTx(tx: Transaction) {
    if (!confirm(`Hapus transaksi "${tx.description}"?`)) return;
    await deleteTransaction(tx.id);
  }

  async function approveAll() {
    const pending = filtered.filter((t) => t.status === 'pending');
    if (pending.length === 0) return;
    if (!confirm(`Setujui ${pending.length} transaksi tertunda yang tampil?`)) return;
    setApproving(true);
    try {
      await Promise.all(pending.map((t) =>
        fetch(`/api/transactions/${encodeURIComponent(t.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'approved' }),
        }),
      ));
      await refresh();
    } finally {
      setApproving(false);
    }
  }

  if (loading || !data || !reports) {
    return <div className="page-loading"><span className="spinner lg" />Memuat buku besar…</div>;
  }

  const pendingFiltered = filtered.filter((t) => t.status === 'pending').length;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Buku Besar</div>
          <h1 className="page-title">Setiap rupiah punya jejak.</h1>
          <p className="page-sub">
            {data.transactions.length} transaksi tersimpan. Periksa, ubah, dan setujui sebelum laporan keuangan disusun.
            Setiap baris dipetakan ke akun IFRS dan langsung memperbarui laporan.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="secondary" icon="download" onClick={() => exportCsv(data.settings, reports, data.transactions)}>Ekspor CSV</Button>
          <Button variant="secondary" onClick={approveAll} disabled={pendingFiltered === 0 || approving} icon="check-circle">
            {approving ? 'Menyetujui…' : `Setujui Semua${pendingFiltered ? ` (${pendingFiltered})` : ''}`}
          </Button>
          <Button onClick={() => { setAdding(true); setError(null); }} icon="plus">Tambah Transaksi</Button>
        </div>
      </div>

      {reports.period.outsideCount > 0 && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="gold" icon="alert">
            {reports.period.outsideCount} transaksi berada di luar periode pelaporan ({formatDate(data.settings.startDate)} – {formatDate(data.settings.endDate)}) dan tidak ikut dihitung dalam laporan.
          </Notice>
        </div>
      )}

      <Card className="card-pad" style={{ marginBottom: 16 }}>
        <div className="grid-4">
          <div>
            <div className="kpi-label">Transaksi tampil</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, marginTop: 4 }}>{filtered.length}</div>
            <div className="small muted">dari {data.transactions.length} total</div>
          </div>
          <div>
            <div className="kpi-label">Pemasukan</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, marginTop: 4, color: 'var(--success)' }}>{formatMoney(totals.masuk)}</div>
            <div className="small muted">kas & akrual</div>
          </div>
          <div>
            <div className="kpi-label">Pengeluaran</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, marginTop: 4, color: 'var(--danger)' }}>{formatMoney(totals.keluar)}</div>
            <div className="small muted">kas & akrual</div>
          </div>
          <div>
            <div className="kpi-label">Menunggu persetujuan</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, marginTop: 4, color: pendingFiltered ? 'var(--gold)' : 'var(--ink)' }}>{pendingFiltered}</div>
            <div className="small muted">Periksa sebelum laporan dicetak</div>
          </div>
        </div>
      </Card>

      <Card>
        <div className="card-pad" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', paddingBottom: 16 }}>
          <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 200 }}>
            <span style={{ position: 'absolute', left: 12, top: 11, color: 'var(--muted-2)' }}><Icon name="search" size={16} /></span>
            <input className="input" style={{ paddingLeft: 36 }} placeholder="Cari uraian atau nomor faktur…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="select" style={{ width: 'auto', minWidth: 170 }} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">Semua kategori</option>
            {CATEGORY_ORDER.map((id) => <option key={id} value={id}>{CATEGORIES[id]?.label}</option>)}
          </select>
          <select className="select" style={{ width: 'auto', minWidth: 140 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">Semua status</option>
            <option value="pending">Tertunda</option>
            <option value="approved">Disetujui</option>
          </select>
          <select className="select" style={{ width: 'auto', minWidth: 150 }} value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="all">Semua bulan</option>
            {months.map((m) => {
              const [y, mm] = m.split('-');
              return <option key={m} value={m}>{Number(mm)} {y}</option>;
            })}
          </select>
        </div>

        {visible.length === 0 ? (
          <div className="empty" style={{ padding: 48 }}>
            <Icon name="search" size={28} />
            <div className="empty-title">Tidak ada transaksi yang cocok</div>
            <div className="small">Ubah filter atau tambahkan transaksi baru.</div>
            <Button size="sm" variant="secondary" style={{ marginTop: 10 }} onClick={() => { setSearch(''); setCategory('all'); setStatus('all'); setMonth('all'); }}>Reset filter</Button>
          </div>
        ) : (
          <div className="table-wrap ledger-desktop">
            <table className="table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Uraian</th>
                  <th>Kategori</th>
                  <th>Sumber</th>
                  <th className="num">Jumlah</th>
                  <th>Status</th>
                  <th aria-label="Aksi" />
                </tr>
              </thead>
              <tbody>
                {visible.map((tx) => (
                  <tr key={tx.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDate(tx.date)}</td>
                    <td className="desc">
                      <span className="desc-text">{tx.description}</span>
                      {tx.note && <span className="small muted" style={{ display: 'block', fontSize: 10.5 }}>{tx.note}</span>}
                    </td>
                    <td><Badge tone="outline">{categoryLabel(tx.category)}</Badge></td>
                    <td><SourceBadge source={tx.source} /></td>
                    <td className="num" style={{ fontWeight: 600 }}>{amountCell(tx)}</td>
                    <td>{tx.status === 'approved' ? <Badge tone="green" dot>Disetujui</Badge> : <Badge tone="gold" dot>Tertunda</Badge>}</td>
                    <td>
                      <div className="row-actions">
                        <button className="icon-btn" onClick={() => { setEditing(tx); setError(null); }} aria-label="Ubah"><Icon name="edit" size={15} /></button>
                        <button className="icon-btn" onClick={() => removeTx(tx)} aria-label="Hapus"><Icon name="trash" size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {visible.length > 0 && (
          <div className="ledger-mobile">
            {visible.map((tx) => (
              <div key={tx.id} className="tx-card">
                <div className="tx-card-top">
                  <span className="small muted">{formatDate(tx.date)}</span>
                  {tx.status === 'approved' ? <Badge tone="green" dot>Disetujui</Badge> : <Badge tone="gold" dot>Tertunda</Badge>}
                </div>
                <div className="tx-card-desc">{tx.description}</div>
                <div className="tx-card-bottom">
                  <Badge tone="outline">{categoryLabel(tx.category)}</Badge>
                  <SourceBadge source={tx.source} />
                  <span className="tx-card-amount">{amountCell(tx)}</span>
                </div>
                <div className="tx-card-actions">
                  <button className="icon-btn" onClick={() => { setEditing(tx); setError(null); }} aria-label="Ubah"><Icon name="edit" size={15} /></button>
                  <button className="icon-btn" onClick={() => removeTx(tx)} aria-label="Hapus"><Icon name="trash" size={15} /></button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="card-pad between" style={{ paddingTop: 14 }}>
          <span className="small muted">
            Menampilkan {filtered.length === 0 ? 0 : start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} dari {filtered.length} transaksi
          </span>
          <div className="inline">
            <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Sebelumnya</Button>
            <span className="small muted">Halaman {page + 1} / {pages}</span>
            <Button size="sm" variant="ghost" disabled={page >= pages - 1} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}>Berikutnya</Button>
          </div>
        </div>
      </Card>

      <TxModal
        open={adding || editing !== null}
        initial={editing}
        saving={saving}
        error={error}
        onClose={() => { setAdding(false); setEditing(null); setError(null); }}
        onSave={saveTx}
      />
    </div>
  );
}
