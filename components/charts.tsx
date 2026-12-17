'use client';

import { useEffect, useState } from 'react';
import { formatCompact, formatMoney } from '@/lib/format';

const PALETTE = ['#0f6b54', '#c9a227', '#35608a', '#c05a3e', '#7c5c8a', '#7a8b99', '#94a3b8'];

interface PerformanceChartProps {
  data: { key: string; label: string; revenue: number; expense: number; net: number }[];
}

export function PerformanceChart({ data }: PerformanceChartProps) {
  const points = data.slice(-12);
  const [hover, setHover] = useState<number | null>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => { setCompact(window.innerWidth < 720); }, []);
  const active = hover ?? Math.max(0, points.length - 1);

  if (points.length === 0) {
    return <div className="empty"><div className="empty-title">Belum ada data bulanan</div><div className="small">Kumpulkan transaksi untuk melihat grafik.</div></div>;
  }

  const W = 940;
  const H = 320;
  const padL = 72;
  const padR = 18;
  const padT = 22;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = points.length;
  const groupW = plotW / n;
  const barW = Math.min(26, Math.max(9, groupW * 0.24));

  const maxVal = Math.max(1, ...points.map((d) => Math.max(d.revenue, d.expense)));
  const minVal = Math.min(0, ...points.map((d) => d.net));
  const range = maxVal - minVal || 1;
  const y = (v: number) => padT + ((maxVal - v) / range) * plotH;
  const zeroY = y(0);
  const cx = (i: number) => padL + groupW * i + groupW / 2;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => minVal + range * f);

  const activePoint = points[active];
  const netPoints = points.map((d, i) => `${cx(i)},${y(d.net)}`).join(' ');

  return (
    <div className="chart-wrap">
      <div className="chart-legend">
        <span className="legend-item"><span className="legend-dot" style={{ background: '#0f6b54' }} />Pendapatan</span>
        <span className="legend-item"><span className="legend-dot" style={{ background: '#d9bc62' }} />Beban</span>
        <span className="legend-item"><span className="legend-dot" style={{ background: '#0a1f33', width: 14, height: 2, borderRadius: 2 }} />Laba bersih</span>
        <span className="legend-item" style={{ marginLeft: 'auto' }}>
          <span className="small muted">{activePoint.label} · </span>
          <span className="small" style={{ fontWeight: 600, color: 'var(--ink)' }}>
            {formatCompact(activePoint.revenue)} / {formatCompact(activePoint.expense)} / <span style={{ color: activePoint.net >= 0 ? 'var(--success)' : 'var(--danger)' }}>{formatCompact(activePoint.net)}</span>
          </span>
        </span>
      </div>

      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grafik pendapatan dan beban bulanan">
        <defs>
          <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14805f" />
            <stop offset="100%" stopColor="#0b5a45" />
          </linearGradient>
          <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e3c877" />
            <stop offset="100%" stopColor="#c9a227" />
          </linearGradient>
        </defs>

        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#eee8dc" strokeDasharray={i === 0 ? '0' : '4 5'} />
            <text x={padL - 12} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="#98a2b3" fontFamily="Inter, sans-serif">
              {t === 0 ? '0' : formatCompact(t)}
            </text>
          </g>
        ))}

        {points.map((d, i) => (
          <g key={d.key}>
            <rect
              x={cx(i) - barW - 2}
              y={y(Math.min(d.revenue, maxVal))}
              width={barW}
              height={Math.max(1, zeroY - y(d.revenue))}
              rx={3}
              fill="url(#revGrad)"
              opacity={hover === null || hover === i ? 1 : 0.55}
            />
            <rect
              x={cx(i) + 2}
              y={y(Math.min(d.expense, maxVal))}
              width={barW}
              height={Math.max(1, zeroY - y(d.expense))}
              rx={3}
              fill="url(#expGrad)"
              opacity={hover === null || hover === i ? 1 : 0.55}
            />
          </g>
        ))}

        <polyline points={netPoints} fill="none" stroke="#0a1f33" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((d, i) => (
          <circle
            key={d.key}
            cx={cx(i)}
            cy={y(d.net)}
            r={hover === null || hover === i ? 3.2 : 2.4}
            fill="#0a1f33"
            stroke="#fff"
            strokeWidth={1.4}
          />
        ))}

        {points.map((d, i) => (
          <g key={`x-${d.key}`}>
            {(i % (compact ? 2 : 1) === 0 || i === points.length - 1) && (
              <text x={cx(i)} y={H - 14} textAnchor="middle" fontSize="10" fill="#98a2b3" fontFamily="Inter, sans-serif">
                {d.label.split(' ')[0]}
              </text>
            )}
            <rect
              x={padL + groupW * i}
              y={padT}
              width={groupW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

interface DonutItem { key: string; label: string; amount: number; percent: number }

export function DonutChart({ items, centerLabel }: { items: DonutItem[]; centerLabel: string }) {
  const total = items.reduce((s, i) => s + i.amount, 0);
  if (!items.length || total === 0) {
    return <div className="empty"><div className="empty-title">Belum ada beban</div><div className="small">Data beban akan muncul di sini.</div></div>;
  }
  const top = items.slice(0, 5);
  const rest = items.slice(5);
  const merged = rest.length
    ? [...top, { key: 'other', label: 'Lainnya', amount: rest.reduce((s, i) => s + i.amount, 0), percent: rest.reduce((s, i) => s + i.percent, 0) }]
    : top;
  const radius = 74;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="donut-layout">
      <svg className="donut-svg" width={188} height={188} viewBox="0 0 188 188" role="img" aria-label="Komposisi beban usaha">
        <circle cx="94" cy="94" r={radius} fill="none" stroke="#f1ede3" strokeWidth={22} />
        {merged.map((item, i) => {
          const dash = (item.amount / total) * circumference;
          const offset = -cumulative * circumference;
          cumulative += item.amount / total;
          return (
            <circle
              key={item.key}
              cx="94"
              cy="94"
              r={radius}
              fill="none"
              stroke={PALETTE[i % PALETTE.length]}
              strokeWidth={22}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={offset}
              transform="rotate(-90 94 94)"
              strokeLinecap="butt"
            />
          );
        })}
        <text x="94" y="86" textAnchor="middle" className="donut-center-label">{centerLabel}</text>
        <text x="94" y="108" textAnchor="middle" className="donut-center-value">{formatCompact(total)}</text>
      </svg>
      <div className="donut-legend">
        {merged.map((item, i) => (
          <div key={item.key} className="donut-legend-row">
            <span className="legend-dot" style={{ background: PALETTE[i % PALETTE.length], width: 8, height: 8 }} />
            <span className="donut-legend-label">{item.label}</span>
            <span className="donut-legend-value">{Math.round(item.percent)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Sparkline({ values, color = '#0f6b54', width = 96, height = 32 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (!values.length) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const points = values.map((v, i) => `${(step * i).toFixed(1)},${(height - 4 - ((v - min) / range) * (height - 8)).toFixed(1)}`).join(' ');
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />
    </svg>
  );
}
