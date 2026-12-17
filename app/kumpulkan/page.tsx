'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon, type IconName } from '@/components/icons';
import { Badge, Button, ButtonLink, Card, CardPad, ConfidenceBadge, Field, Notice, SourceBadge, Spinner } from '@/components/ui';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { categoryLabel } from '@/lib/accounts';
import { formatMoney, todayISO } from '@/lib/format';
import type { Transaction } from '@/lib/types';

type TabId = 'foto' | 'dokumen' | 'suara' | 'cerita';
type Kind = 'image' | 'document' | 'audio';

interface IngestResult {
  ok: boolean;
  entries: Transaction[];
  narrative: string;
  documentDate?: string;
  mode?: string;
  transcript?: string;
  error?: string;
}

interface UploadItem {
  id: string;
  name: string;
  size: number;
  kind: Kind;
  status: 'uploading' | 'processing' | 'done' | 'error';
  progress: number;
  result?: IngestResult;
  transcript?: string;
  error?: string;
}

const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'foto', label: 'Foto & Struk', icon: 'camera' },
  { id: 'dokumen', label: 'Dokumen', icon: 'document' },
  { id: 'suara', label: 'Suara', icon: 'mic' },
  { id: 'cerita', label: 'Cerita', icon: 'message' },
];

const STORY_EXAMPLES = [
  'Hari ini toko menerima pembayaran dari Toko Sejahtera Rp 95.000.000 untuk faktur Maret. Kemarin bayar gaji karyawan Rp 56.000.000 dan sewa ruko Rp 25.000.000.',
  'Minggu ini beli biji kopi Toraja Rp 84.000.000 secara kredit, bayar listrik Rp 5.500.000, dan terima penjualan retail Rp 110.000.000.',
  'Kemarin setoran modal pemilik Rp 50.000.000, bayar angsuran bank Rp 40.000.000, dan beli mesin grinder Rp 12.500.000.',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function CollectPage() {
  const { data, refresh, staticMode } = useWorkspace();
  const [tab, setTab] = useState<TabId>('foto');
  const [items, setItems] = useState<UploadItem[]>([]);
  const [drag, setDrag] = useState(false);
  const [story, setStory] = useState('');
  const [storyLoading, setStoryLoading] = useState(false);
  const [storyResult, setStoryResult] = useState<IngestResult | null>(null);
  const [storyError, setStoryError] = useState<string | null>(null);

  const fileInput = useRef<HTMLInputElement>(null);
  const [accept, setAccept] = useState('image/*');

  const updateItem = useCallback((id: string, patch: Partial<UploadItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const uploadFile = useCallback((file: File, kind: Kind) => {
    if (file.size > 20 * 1024 * 1024) {
      setItems((prev) => [{
        id: `err-${Date.now()}`, name: file.name, size: file.size, kind, status: 'error', progress: 0, error: 'Berkas melebihi 20 MB.',
      }, ...prev]);
      return;
    }
    const id = `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => [{ id, name: file.name, size: file.size, kind, status: 'uploading', progress: 0 }, ...prev]);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/ingest');
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const progress = Math.round((event.loaded / event.total) * 100);
      updateItem(id, { progress, status: progress >= 100 ? 'processing' : 'uploading' });
    };
    xhr.onload = () => {
      let body: IngestResult | null = null;
      try { body = JSON.parse(xhr.responseText); } catch { body = null; }
      if (xhr.status >= 200 && xhr.status < 300 && body?.ok) {
        updateItem(id, { status: 'done', result: body, transcript: body.transcript });
        refresh();
      } else {
        updateItem(id, { status: 'error', error: body?.error ?? 'Gateway AI tidak dapat memproses berkas ini.' });
      }
    };
    xhr.onerror = () => updateItem(id, { status: 'error', error: 'Koneksi terputus saat mengunggah. Coba lagi.' });
    const form = new FormData();
    form.append('file', file);
    form.append('kind', kind);
    form.append('referenceDate', todayISO());
    form.append('sourceName', file.name);
    xhr.send(form);
  }, [refresh, updateItem]);

  const handleFiles = useCallback((files: FileList | File[], kind: Kind) => {
    const list = Array.from(files);
    list.forEach((file) => uploadFile(file, kind));
  }, [uploadFile]);

  const onDrop = useCallback((event: React.DragEvent, kind: Kind) => {
    event.preventDefault();
    setDrag(false);
    if (event.dataTransfer.files?.length) handleFiles(event.dataTransfer.files, kind);
  }, [handleFiles]);

  const openPicker = useCallback((kind: Kind) => {
    setAccept(kind === 'image' ? 'image/*' : kind === 'audio' ? 'audio/*' : '.pdf,.docx,.txt,.md,.csv,.json,.xml');
    setTimeout(() => fileInput.current?.click(), 10);
  }, []);

  // ---------- recorder ----------
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    setRecording(false);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const startRecording = useCallback(async () => {
    setRecordError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const file = new File([blob], `rekaman-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`, { type: mimeType });
        uploadFile(file, 'audio');
      };
      recorder.start(250);
      recorderRef.current = recorder;
      setRecording(true);
      setElapsed(0);
      timerRef.current = setInterval(() => setElapsed((value) => value + 1), 1000);
    } catch {
      setRecordError('Izin mikrofon ditolak atau tidak tersedia. Gunakan tombol unggah berkas audio sebagai gantinya.');
    }
  }, [uploadFile]);

  useEffect(() => () => {
    stopRecording();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
  }, [stopRecording]);

  async function submitStory() {
    if (story.trim().length < 5) return;
    setStoryLoading(true);
    setStoryError(null);
    setStoryResult(null);
    try {
      const res = await fetch('/api/story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: story, referenceDate: todayISO() }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'Gagal membaca cerita.');
      setStoryResult(body);
      refresh();
    } catch (err) {
      setStoryError(err instanceof Error ? err.message : 'Gagal membaca cerita.');
    } finally {
      setStoryLoading(false);
    }
  }

  if (staticMode) {
    return (
      <div>
        <div className="page-head">
          <div>
            <div className="eyebrow">Kumpulkan Data</div>
            <h1 className="page-title">Mode publik statis: unggahan AI tidak aktif.</h1>
            <p className="page-sub">
              Situs ini dihosting di GitHub Pages yang hanya menyajikan berkas statis, sehingga gateway AI tidak dapat
              dipanggil dari browser. Anda tetap bisa mencatat transaksi manual dan menghasilkan seluruh laporan IFRS.
            </p>
          </div>
          <div className="page-actions">
            <ButtonLink href="/buku-besar" variant="primary" icon="plus">Catat Transaksi Manual</ButtonLink>
          </div>
        </div>

        <CardPad>
          <Notice tone="gold" icon="info">
            <strong>Mengapa demikian?</strong> Membaca foto, suara, dokumen, dan cerita memerlukan model AI yang berjalan
            di sisi server. Hosting statis tidak memiliki server, jadi fitur tersebut otomatis dinonaktifkan — bukan
            karena berbayar, melainkan karena batasan teknis GitHub Pages.
          </Notice>
          <div className="pipeline" style={{ marginTop: 16 }}>
            <div className="pipeline-step">
              <div className="pipeline-num">1</div>
              <div>
                <div className="pipeline-title">Yang tetap berfungsi di situs publik ini</div>
                <div className="pipeline-text">
                  Pencatatan manual, data contoh, buku besar, seluruh laporan IFRS, rasio, ekspor CSV/JSON — data tersimpan
                  di penyimpanan lokal (localStorage) browser Anda.
                </div>
              </div>
            </div>
            <div className="pipeline-step">
              <div className="pipeline-num">2</div>
              <div>
                <div className="pipeline-title">Versi lengkap dengan AI</div>
                <div className="pipeline-text">
                  Kloning repositori ini, jalankan <code>npm install</code> lalu <code>npm run dev</code> di lingkungan
                  yang menyediakan gateway z-ai-web-dev-sdk (mis. sandbox Z.ai) — fitur baca foto, suara, dokumen, dan
                  cerita akan aktif kembali secara otomatis.
                </div>
              </div>
            </div>
          </div>
        </CardPad>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">Kumpulkan Data</div>
          <h1 className="page-title">Dari bukti apa pun, jadi laporan IFRS.</h1>
          <p className="page-sub">
            Unggah foto struk, dokumen, rekaman suara, atau tulis cerita transaksi. Gateway AI gratis membaca dan
            mengklasifikasikan ke akun berbasis akrual, lalu menyimpannya ke buku besar.
          </p>
        </div>
        <div className="page-actions">
          <ButtonLink href="/buku-besar" variant="secondary" icon="book">Buka Buku Besar</ButtonLink>
        </div>
      </div>

      <div className="grid collect-grid">
        <Card className="card-pad">
          <div className="tabs tabs-wrap" style={{ width: '100%' }}>
            {TABS.map((item) => (
              <button key={item.id} className={`tab ${tab === item.id ? 'active' : ''}`} onClick={() => setTab(item.id)}>
                <Icon name={item.icon} size={15} />
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ marginTop: 20 }}>
            {tab === 'foto' && (
              <div>
                <div
                  className={`dropzone ${drag ? 'dropzone-active' : ''}`}
                  onClick={() => openPicker('image')}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => onDrop(e, 'image')}
                >
                  <div className="dropzone-icon"><Icon name="camera" /></div>
                  <div className="dropzone-title">Tarik foto struk atau faktur ke sini</div>
                  <div className="dropzone-text">atau klik untuk memilih berkas. Model visi membaca teks, angka, pajak, dan total — lalu mencatat transaksinya.</div>
                  <div className="dropzone-or">JPG, PNG, WebP · maks 20 MB · bisa banyak berkas sekaligus</div>
                </div>
                <input
                  ref={fileInput}
                  className="file-input"
                  type="file"
                  accept={accept}
                  multiple
                  onChange={(e) => { if (e.target.files) handleFiles(e.target.files, 'image'); e.target.value = ''; }}
                />
                <p className="hint" style={{ marginTop: 10 }}>
                  Tips: pastikan struk terlihat utuh, cahaya cukup, dan angka total tidak terpotong. AI akan menyimpan
                  hasilnya sebagai transaksi <em>tertunda</em> agar bisa Anda periksa di buku besar.
                </p>
              </div>
            )}

            {tab === 'dokumen' && (
              <div>
                <div
                  className={`dropzone ${drag ? 'dropzone-active' : ''}`}
                  onClick={() => openPicker('document')}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => onDrop(e, 'document')}
                >
                  <div className="dropzone-icon"><Icon name="document" /></div>
                  <div className="dropzone-title">Unggah dokumen keuangan</div>
                  <div className="dropzone-text">Rekening koran, faktur, buku besar, kontrak, atau laporan keuangan lama. Teks biasa (TXT/CSV/MD) dibaca langsung; PDF/DOCX dibaca oleh model dokumen.</div>
                  <div className="dropzone-or">PDF, DOCX, TXT, CSV, JSON · maks 20 MB</div>
                </div>
                <input
                  ref={fileInput}
                  className="file-input"
                  type="file"
                  accept={accept}
                  multiple
                  onChange={(e) => { if (e.target.files) handleFiles(e.target.files, 'document'); e.target.value = ''; }}
                />
                <p className="hint" style={{ marginTop: 10 }}>
                  Untuk rekening koran, AI mengeluarkan setiap baris mutasi sebagai transaksi terpisah. Periksa kembali
                  kategori dan tanggal di buku besar.
                </p>
              </div>
            )}

            {tab === 'suara' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="recorder">
                  <button
                    className={`rec-btn ${recording ? 'recording' : ''}`}
                    onClick={() => (recording ? stopRecording() : startRecording())}
                    aria-label={recording ? 'Henti merekam' : 'Mulai merekam'}
                  >
                    <Icon name={recording ? 'check' : 'mic'} />
                  </button>
                  <div>
                    <div className="rec-timer">
                      {String(Math.floor(elapsed / 60)).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}
                    </div>
                    <div className="rec-hint">
                      {recording ? 'Merekam… tekan tombol untuk berhenti' : 'Tekan untuk mulai merekam suara'}
                    </div>
                  </div>
                  {recording && (
                    <div className="wave">
                      {Array.from({ length: 18 }).map((_, i) => <span key={i} style={{ animationDelay: `${i * 0.06}s` }} />)}
                    </div>
                  )}
                </div>
                {recordError && <Notice tone="red" icon="mic">{recordError}</Notice>}

                <div
                  className={`dropzone ${drag ? 'dropzone-active' : ''}`}
                  style={{ minHeight: 150 }}
                  onClick={() => openPicker('audio')}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => onDrop(e, 'audio')}
                >
                  <div className="dropzone-icon"><Icon name="upload" /></div>
                  <div className="dropzone-title">Atau unggah rekaman</div>
                  <div className="dropzone-text">WAV, MP3, M4A, WebM · maks 20 MB. ASR menyalakan suara menjadi teks, lalu AI mengekstrak transaksinya.</div>
                </div>
                <input
                  ref={fileInput}
                  className="file-input"
                  type="file"
                  accept={accept}
                  onChange={(e) => { if (e.target.files) handleFiles(e.target.files, 'audio'); e.target.value = ''; }}
                />
                <p className="hint">
                  Ucapkan jumlah, tanggal, dan jenis transaksi dengan jelas. Contoh: “Kemarin beli biji kopi delapan puluh
                  juta rupiah, tanggal lima belas Maret.” Hasil ASR bisa salah dengar — periksa transkrip dan koreksi jumlah di buku besar.
                </p>
              </div>
            )}

            {tab === 'cerita' && (
              <div>
                <Field label="Ceritakan transaksi Anda" hint="Bebas — paragraf, poin, atau catatan harian. Sebutkan jumlah, tanggal, dan keperluan agar klasifikasi lebih akurat.">
                  <textarea
                    className="textarea"
                    rows={7}
                    value={story}
                    onChange={(e) => setStory(e.target.value)}
                    placeholder="Contoh: Hari ini terima pembayaran dari Toko Sejahtera Rp 95.000.000, bayar gaji Rp 56.000.000, dan beli persediaan Rp 28.000.000 secara kredit…"
                  />
                </Field>
                <div className="wrap" style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <span className="small muted" style={{ alignSelf: 'center' }}>Coba contoh:</span>
                  {STORY_EXAMPLES.map((example, i) => (
                    <button key={i} className="chip chip-outline" style={{ cursor: 'pointer' }} onClick={() => setStory(example)}>
                      Contoh {i + 1}
                    </button>
                  ))}
                </div>
                <div className="inline" style={{ marginTop: 16, gap: 10 }}>
                  <Button onClick={submitStory} disabled={storyLoading || story.trim().length < 5} icon="sparkles">
                    {storyLoading ? 'Membaca cerita…' : 'Ekstrak dengan AI'}
                  </Button>
                  {storyLoading && <span className="small muted">Model membaca dan mengklasifikasi transaksi…</span>}
                </div>
                {storyError && <div style={{ marginTop: 12 }}><Notice tone="red" icon="alert">{storyError}</Notice></div>}
                {storyResult && (
                  <div style={{ marginTop: 18 }}>
                    <Notice tone={storyResult.mode === 'fallback' ? 'gold' : 'green'} icon="sparkles">
                      <div style={{ fontWeight: 600 }}>{storyResult.entries.length} transaksi ditemukan</div>
                      <div className="small" style={{ marginTop: 3 }}>{storyResult.narrative}</div>
                    </Notice>
                    <div className="queue">
                      {storyResult.entries.map((tx) => (
                        <div key={tx.id} className="upload-item">
                          <div className="extract-row">
                            <SourceBadge source="story" />
                            <span className="extract-desc">{tx.description}</span>
                            <Badge tone="outline">{categoryLabel(tx.category)}</Badge>
                            <span className="num" style={{ fontWeight: 600 }}>{formatMoney(tx.amount)}</span>
                            <ConfidenceBadge value={tx.confidence ?? 0.5} />
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="hint" style={{ marginTop: 10 }}>Semua transaksi tersimpan sebagai <strong>tertunda</strong>. Periksa dan setujui di buku besar.</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {items.length > 0 && (
            <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--line)' }}>
              <div className="between">
                <div className="section-title">Hasil Pemrosesan</div>
                <Button size="sm" variant="ghost" icon="x" onClick={() => setItems([])}>Bersihkan</Button>
              </div>
              <div className="queue">
                {items.map((item) => (
                  <div key={item.id} className="upload-item">
                    <div className="upload-top">
                      <span className={`upload-icon ${item.kind === 'audio' ? 'audio' : item.kind === 'document' ? 'doc' : ''}`}>
                        <Icon name={item.kind === 'audio' ? 'mic' : item.kind === 'document' ? 'document' : 'camera'} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="upload-name">{item.name}</div>
                        <div className="upload-meta">{formatBytes(item.size)} · {item.kind === 'audio' ? 'suara' : item.kind === 'document' ? 'dokumen' : 'gambar'}</div>
                      </div>
                      <div className="upload-state">
                        {item.status === 'uploading' && <Badge tone="blue"><Spinner size="sm" /> Mengunggah {item.progress}%</Badge>}
                        {item.status === 'processing' && <Badge tone="gold"><Spinner size="sm" tone="gold" /> AI membaca…</Badge>}
                        {item.status === 'done' && <Badge tone="green" dot>Selesai</Badge>}
                        {item.status === 'error' && <Badge tone="red" dot>Gagal</Badge>}
                      </div>
                    </div>
                    {item.status !== 'error' && (
                      <div className="progress">
                        <div className={`progress-bar ${item.status === 'processing' ? 'gold' : ''}`} style={{ width: `${item.status === 'processing' ? 100 : item.progress}%` }} />
                      </div>
                    )}
                    {item.error && <div className="upload-error">{item.error}</div>}
                    {item.status === 'processing' && (
                      <div className="small muted" style={{ marginTop: 8 }}>
                        {item.kind === 'audio' ? 'Menyalakan suara menjadi teks, lalu membaca transaksi…' : 'Membaca teks, angka, dan mengklasifikasikan akun…'}
                      </div>
                    )}
                    {item.status === 'done' && item.result && (
                      <div className="extracted">
                        <div className="small" style={{ color: 'var(--ink-2)' }}>{item.result.narrative}</div>
                        {item.result.transcript && (
                          <details className="small muted">
                            <summary style={{ cursor: 'pointer' }}>Lihat transkrip suara</summary>
                            <div style={{ marginTop: 6, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{item.result.transcript}</div>
                          </details>
                        )}
                        {item.result.entries.length === 0 && (
                          <div className="small" style={{ color: 'var(--danger)' }}>Tidak ada transaksi yang dapat dibaca. Coba foto yang lebih jelas atau tambahkan cerita.</div>
                        )}
                        {item.result.entries.slice(0, 3).map((tx) => (
                          <div key={tx.id} className="extract-row">
                            <SourceBadge source={item.kind === 'image' ? 'image' : item.kind === 'audio' ? 'audio' : 'document'} />
                            <span className="extract-desc">{tx.description}</span>
                            <Badge tone="outline">{categoryLabel(tx.category)}</Badge>
                            <span className="num" style={{ fontWeight: 600 }}>{formatMoney(tx.amount)}</span>
                            <ConfidenceBadge value={tx.confidence ?? 0.5} />
                          </div>
                        ))}
                        {item.result.entries.length > 3 && (
                          <div className="small muted">+{item.result.entries.length - 3} transaksi lainnya tersimpan di buku besar.</div>
                        )}
                        <div className="small muted">
                          {item.result.entries.length} transaksi tersimpan sebagai tertunda.{' '}
                          <Link href="/buku-besar" className="card-link">Tinjau sekarang</Link>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card className="card-pad">
            <div className="section-title" style={{ marginBottom: 14 }}>Alur kerja</div>
            <div className="pipeline">
              {[
                ['1', 'Unggah atau rekam', 'Foto, dokumen, suara, atau cerita — semuanya masuk ke satu pipeline.'],
                ['2', 'AI membaca', 'VLM membaca gambar, ASR menyalakan suara, LLM memahami dokumen dan narasi.'],
                ['3', 'Klasifikasi akrual', 'Setiap transaksi dipetakan ke akun IFRS: kas, piutang, utang, pendapatan, beban.'],
                ['4', 'Laporan otomatis', 'Laba rugi, neraca, arus kas, rasio, dan ikhtisar manajemen langsung diperbarui.'],
              ].map(([num, title, text]) => (
                <div key={num} className="pipeline-step">
                  <div className="pipeline-num">{num}</div>
                  <div>
                    <div className="pipeline-title">{title}</div>
                    <div className="pipeline-text">{text}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="card-pad" style={{ background: 'linear-gradient(150deg, #0b2237, #0f3049)', borderColor: '#173f5e' }}>
            <div className="gateway-top" style={{ color: '#f2f5f8' }}>
              <span className="dot" /> Gateway AI gratis
            </div>
            <p className="small" style={{ color: 'rgba(231,237,242,0.7)', marginTop: 10, lineHeight: 1.6 }}>
              FinSight memakai <strong style={{ color: '#e9cf8f' }}>z-ai-web-dev-sdk</strong>, gateway bawaan sandbox:
              tanpa API key, tanpa kartu kredit. Model visi, suara, dan bahasa dipanggil dari server — kredensial tidak
              pernah terekspos di browser.
            </p>
            <div className="inline" style={{ marginTop: 14, gap: 8, flexWrap: 'wrap' }}>
              <Badge tone="green">VLM</Badge>
              <Badge tone="gold">ASR</Badge>
              <Badge tone="blue">LLM</Badge>
              <Badge tone="outline">0 API key</Badge>
            </div>
            <Link href="/pengaturan" className="card-link" style={{ marginTop: 12, display: 'inline-flex' }}>
              Uji koneksi gateway <Icon name="arrow-right" size={13} />
            </Link>
          </Card>

          <Card className="card-pad">
            <div className="section-title" style={{ marginBottom: 10 }}>Agar hasil akurat</div>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12, color: 'var(--muted)' }}>
              <li>Foto struk dengan cahaya cukup dan sudut tegak.</li>
              <li>Sertakan halaman total dan tanggal pada dokumen.</li>
              <li>Pada cerita, sebutkan angka dan tanggal secara eksplisit.</li>
              <li>Selalu tinjau transaksi <strong>tertunda</strong> sebelum laporan dicetak.</li>
            </ul>
          </Card>
        </div>
      </div>

      {data && (
        <Card className="card-pad" style={{ marginTop: 16 }}>
          <div className="between wrap">
            <div>
              <div className="section-title">Sumber data terhubung</div>
              <div className="section-sub">Distribusi {data.transactions.length} transaksi menurut asalnya.</div>
            </div>
            <Link href="/buku-besar" className="card-link">Tinjau buku besar <Icon name="arrow-right" size={13} /></Link>
          </div>
          <div className={data.demo ? 'grid-5' : 'grid-4'} style={{ marginTop: 14 }}>
            {[
              { icon: 'camera' as const, label: 'Foto & struk', key: 'image' },
              { icon: 'document' as const, label: 'Dokumen', key: 'document' },
              { icon: 'mic' as const, label: 'Suara', key: 'audio' },
              { icon: 'message' as const, label: 'Cerita', key: 'story' },
              ...(data.demo ? [{ icon: 'copy' as const, label: 'Data contoh', key: 'sample' }] : []),
            ].map((item) => {
              const count = data.transactions.filter((t) => t.source === item.key).length;
              return (
                <div key={item.key} className="inline" style={{ gap: 12 }}>
                  <span className="kpi-icon"><Icon name={item.icon} /></span>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>{item.label}</div>
                    <div className="small muted">{count} transaksi</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <p className="hint" style={{ marginTop: 16 }}>
        Semua transaksi tersimpan lokal di sandbox ini dan dapat diekspor ke CSV/JSON dari buku besar.
      </p>
    </div>
  );
}
