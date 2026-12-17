'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './icons';
import { useWorkspace } from './WorkspaceProvider';

const NAV = [
  { href: '/', label: 'Ringkasan', icon: 'dashboard' as const },
  { href: '/kumpulkan', label: 'Kumpulkan Data', icon: 'upload' as const },
  { href: '/buku-besar', label: 'Buku Besar', icon: 'book' as const },
  { href: '/laporan', label: 'Laporan Keuangan', icon: 'file' as const },
  { href: '/pengaturan', label: 'Pengaturan', icon: 'settings' as const },
];

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const { data, staticMode } = useWorkspace();
  const initials = (data?.settings.companyName ?? 'F')
    .replace(/^(PT|CV|UD)\.?\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return (
    <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Navigasi utama">
      <div className="sidebar-brand">
        <div className="brand-mark">F</div>
        <div className="brand-text">
          <div className="brand-name">FinSight</div>
          <div className="brand-tag">IFRS Intelligence</div>
        </div>
      </div>

      <nav className="nav">
        <div className="nav-label">Laporan</div>
        {NAV.slice(0, 4).map((item) => {
          const active = pathname === item.href;
          return (
            <Link key={item.href} href={item.href} className={`nav-link ${active ? 'active' : ''}`} onClick={onClose}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.href === '/buku-besar' && data && data.transactions.length > 0 && (
                <span className="nav-badge">{data.transactions.length}</span>
              )}
            </Link>
          );
        })}
        <div className="nav-label">Sistem</div>
        <Link href="/pengaturan" className={`nav-link ${pathname === '/pengaturan' ? 'active' : ''}`} onClick={onClose}>
          <Icon name="settings" />
          <span>Pengaturan</span>
        </Link>
      </nav>

      <div className="sidebar-spacer" />

      <div className="sidebar-footer">
        <div className="gateway-card">
          <div className="gateway-top">
            {staticMode ? (
              <span className="dot" style={{ background: '#d9bc62', boxShadow: '0 0 0 4px rgba(217, 188, 98, 0.16)' }} />
            ) : (
              <span className="dot" />
            )}
            {staticMode ? 'Mode Statis — GitHub Pages' : 'Gateway AI Aktif'}
          </div>
          <div className="gateway-sub">
            {staticMode
              ? 'Situs publik ini berjalan tanpa server. Pencatatan manual, data contoh, dan seluruh laporan IFRS tetap berfungsi; fitur baca foto/suara/dokumen/cerita hanya aktif saat aplikasi dijalankan dari server.'
              : 'z-ai-web-dev-sdk · gratis, tanpa API key. Dipakai untuk membaca foto, suara, dokumen, dan cerita.'}
          </div>
        </div>
        <div className="company-mini">
          <div className="company-avatar">{initials || 'F'}</div>
          <div className="company-mini-text">
            <div className="company-mini-name">{data?.settings.companyName ?? 'Memuat…'}</div>
            <div className="company-mini-sub">
              Periode {data ? data.settings.startDate.slice(0, 4) : ''} · {data?.transactions.length ?? 0} transaksi
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
