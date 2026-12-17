import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppShell } from '@/components/AppShell';
import { WorkspaceProvider } from '@/components/WorkspaceProvider';

export const metadata: Metadata = {
  title: 'FinSight — Laporan Keuangan IFRS dari Data Apa Pun',
  description:
    'Ubah foto struk, rekaman suara, dokumen, dan cerita menjadi laporan keuangan standar internasional (IFRS): laba rugi, neraca, arus kas, rasio, dan analisis AI.',
  applicationName: 'FinSight',
  keywords: ['laporan keuangan', 'IFRS', 'akuntansi', 'AI', 'neraca', 'arus kas'],
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b2237',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return (
    <html lang="id">
      <head>
        <link rel="stylesheet" href={`${basePath}/fonts/fonts.css`} />
      </head>
      <body>
        <WorkspaceProvider>
          <AppShell>{children}</AppShell>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
