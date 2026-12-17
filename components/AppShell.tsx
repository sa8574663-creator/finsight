'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Sidebar } from './Sidebar';
import { Icon } from './icons';
import { useWorkspace } from './WorkspaceProvider';
import { formatDate } from '@/lib/format';

const TITLES: Record<string, { title: string; sub: string }> = {
  '/': { title: 'Ringkasan Keuangan', sub: 'Ikhtisar kinerja dan posisi keuangan' },
  '/kumpulkan': { title: 'Kumpulkan Data', sub: 'Ubah bukti apa pun menjadi pencatatan' },
  '/buku-besar': { title: 'Buku Besar', sub: 'Daftar transaksi dan jurnal' },
  '/laporan': { title: 'Laporan Keuangan', sub: 'Laporan IFRS siap cetak' },
  '/pengaturan': { title: 'Pengaturan', sub: 'Perusahaan, periode, dan gateway AI' },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { data, loading, staticMode } = useWorkspace();
  const page = TITLES[pathname] ?? { title: 'FinSight', sub: 'Laporan keuangan cerdas' };

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const period = data ? `${formatDate(data.settings.startDate)} – ${formatDate(data.settings.endDate)}` : 'Periode berjalan';

  return (
    <div className="shell">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      {open && <div className="sidebar-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-btn mobile-only" onClick={() => setOpen(true)} aria-label="Buka menu">
              <Icon name="menu" />
            </button>
            <div className="topbar-title">{page.title}</div>
            <span className="topbar-sub">· {page.sub}</span>
          </div>
          <div className="topbar-spacer" />
          <div className="topbar-actions">
            {!loading && (
              <span className="period-pill">
                <Icon name="clock" />
                {period}
              </span>
            )}
            {data?.demo && (
              <Link href="/pengaturan" className="chip chip-gold" style={{ height: 34, borderRadius: 999 }}>
                Data contoh
              </Link>
            )}
            {staticMode && <span className="chip chip-blue">Situs publik statis — AI nonaktif</span>}
            <Link href="/kumpulkan" className="btn btn-primary btn-sm">
              <Icon name="plus" />
              <span className="btn-label">Kumpulkan Data</span>
            </Link>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
