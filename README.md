# FinSight — Laporan Keuangan IFRS dari Data Apa Pun

Situs publik: https://sa8574663-creator.github.io/finsight/

FinSight mengubah bukti transaksi menjadi laporan keuangan standar internasional (IFRS): laba rugi,
neraca, laporan perubahan ekuitas, arus kas (metode langsung), 15 rasio keuangan, neraca saldo,
buku besar, dan ikhtisar manajemen.

Dibangun dengan Next.js (App Router), React, dan TypeScript — tanpa dependensi komersial.

## Dua mode operasi

| Kemampuan | Situs publik (GitHub Pages) | Dijalankan dari server |
| --- | --- | --- |
| Pencatatan manual & data contoh | aktif | aktif |
| Seluruh laporan IFRS, rasio, cetak/PDF | aktif | aktif |
| Ekspor CSV / JSON | aktif | aktif |
| Penyimpanan data | localStorage browser | berkas di server |
| Baca foto/struk (model visi) | nonaktif | aktif |
| Baca dokumen PDF/DOCX/TXT/CSV | nonaktif | aktif |
| Transkripsi suara (ASR) | nonaktif | aktif |
| Ekstraksi cerita naratif (LLM) | nonaktif | aktif |
| Ikhtisar manajemen AI | nonaktif | aktif |

Aplikasi mendeteksi mode secara otomatis: jika route `/api/workspace` tidak tersedia
(hosting statis), ia beralih ke penyimpanan lokal browser dan menonaktifkan fitur AI.
Gateway AI yang dipakai adalah `z-ai-web-dev-sdk` — gratis dan tanpa API key, tetapi hanya
bisa dipanggil dari sisi server, sehingga tidak tersedia di hosting statis.

## Menjalankan versi lengkap dengan AI

```bash
git clone https://github.com/sa8574663-creator/finsight.git
cd finsight
npm install
npm run dev
```

Buka http://localhost:3000. Gateway `z-ai-web-dev-sdk` memerlukan lingkungan yang menyediakan
kredensialnya (misalnya sandbox Z.ai); tanpa itu aplikasi tetap berjalan dan otomatis jatuh ke
mode statis dengan penyimpanan lokal.

## Membangun situs statis

```bash
bash scripts/build-static.sh /finsight
```

Skrip ini menyingkirkan route API sementara, menjalankan `next build` dengan `output: 'export'`,
dan menghasilkan berkas statis di `out/` (termasuk `.nojekyll`). Unggah isi `out/` ke cabang
`gh-pages` untuk GitHub Pages.

## Struktur

- `app/` — halaman (Ringkasan, Kumpulkan Data, Buku Besar, Laporan, Pengaturan) dan route API.
- `lib/accounts.ts` — bagan akun IFRS dan pemetaan kategori → jurnal beregu.
- `lib/engine.ts` — mesin laporan: laba rugi, neraca, ekuitas, arus kas, neraca saldo, rasio.
- `lib/ai.ts` — integrasi gateway AI (visi, ASR, LLM) + normalisasi hasil.
- `lib/parse.ts` — parser angka/tanggal Indonesia dan cadangan tanpa AI.
- `components/` — UI, grafik SVG, dan penyedia state (mode server / statis).

## Catatan

Laporan FinSight adalah alat bantu penyusunan laporan, bukan opini audit. Verifikasi angka
dengan akuntan berlisensi sebelum dipakai untuk keputusan material.
