'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './icons';
import { formatMoney } from '@/lib/format';

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & Record<string, unknown>) {
  return (
    <section className={`card ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function CardPad({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`card card-pad ${className}`} {...rest}>{children}</div>;
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  block?: boolean;
}

export function Button({ variant = 'primary', size = 'md', icon, block, className = '', children, type = 'button', ...props }: ButtonProps) {
  const classes = ['btn', `btn-${variant}`, size === 'sm' ? 'btn-sm' : '', size === 'lg' ? 'btn-lg' : '', block ? 'btn-block' : '', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={classes} {...props}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

interface ButtonLinkProps {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  block?: boolean;
  className?: string;
  children: ReactNode;
}

export function ButtonLink({ href, variant = 'secondary', size = 'md', icon, block, className = '', children }: ButtonLinkProps) {
  const classes = ['btn', `btn-${variant}`, size === 'sm' ? 'btn-sm' : '', size === 'lg' ? 'btn-lg' : '', block ? 'btn-block' : '', className].filter(Boolean).join(' ');
  return (
    <Link href={href} className={classes}>
      {icon && <Icon name={icon} />}
      {children}
    </Link>
  );
}

export function Badge({ tone = 'ink', children, dot = false }: { tone?: 'green' | 'gold' | 'red' | 'blue' | 'ink' | 'outline'; children: ReactNode; dot?: boolean }) {
  return <span className={`chip chip-${tone}`}>{dot && <span className="chip-dot" />}{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  return status === 'approved'
    ? <Badge tone="green" dot>Disetujui</Badge>
    : <Badge tone="gold" dot>Tertunda</Badge>;
}

export function SourceBadge({ source }: { source: string }) {
  const map: Record<string, { tone: 'green' | 'gold' | 'red' | 'blue' | 'ink' | 'outline'; label: string }> = {
    image: { tone: 'blue', label: 'Foto' },
    document: { tone: 'ink', label: 'Dokumen' },
    audio: { tone: 'gold', label: 'Suara' },
    story: { tone: 'green', label: 'Cerita' },
    manual: { tone: 'outline', label: 'Manual' },
    sample: { tone: 'gold', label: 'Contoh' },
  };
  const item = map[source] ?? { tone: 'outline' as const, label: source };
  return <Badge tone={item.tone}>{item.label}</Badge>;
}

export function ConfidenceBadge({ value }: { value: number }) {
  const percent = Math.round((value ?? 0) * 100);
  const tone = percent >= 85 ? 'green' : percent >= 60 ? 'gold' : 'red';
  return <Badge tone={tone}>{percent}% yakin</Badge>;
}

export function Amount({ value, currency = 'IDR', signed = false, className = '' }: { value: number; currency?: string; signed?: boolean; className?: string }) {
  if (!Number.isFinite(value)) return <span className={className}>—</span>;
  const negative = value < 0;
  const sign = signed && !negative && value !== 0 ? '+' : negative ? '−' : '';
  return (
    <span className={`num ${negative ? 'neg' : 'pos'} ${className}`}>
      {sign}{formatMoney(Math.abs(value), currency)}
    </span>
  );
}

export function Notice({ tone = 'gold', icon, children, actions }: { tone?: 'gold' | 'red' | 'green'; icon?: IconName; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className={`notice notice-${tone}`}>
      <Icon name={icon ?? (tone === 'red' ? 'alert' : tone === 'green' ? 'check-circle' : 'info')} />
      <div style={{ flex: 1 }}>{children}</div>
      {actions && <div className="notice-actions">{actions}</div>}
    </div>
  );
}

export function SectionHead({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="section-head">
      <div>
        <h2 className="section-title">{title}</h2>
        {sub && <p className="section-sub">{sub}</p>}
      </div>
      {actions}
    </div>
  );
}

export function EmptyState({ icon = 'file', title, text, action }: { icon?: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={30} />
      <div className="empty-title">{title}</div>
      {text && <div className="small">{text}</div>}
      {action}
    </div>
  );
}

export function Spinner({ size = 'md', tone = 'green' }: { size?: 'sm' | 'md' | 'lg'; tone?: 'green' | 'gold' }) {
  return <span className={`spinner ${size === 'lg' ? 'lg' : ''} ${tone === 'gold' ? 'gold' : ''}`} aria-label="memuat" />;
}

export function Field({ label, hint, error, children, className = '' }: { label?: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`field ${className}`}>
      {label && <span className="label label-plain">{label}</span>}
      {children}
      {error ? <span className="error-text">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <div className="modal-title">{title}</div>
            {subtitle && <div className="modal-sub">{subtitle}</div>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Tutup"><Icon name="x" /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
