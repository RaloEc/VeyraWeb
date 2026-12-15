import React, { useState } from 'react';

export interface TrendPoint {
  label: string;
  value: number;
  secondary?: number;
}

export const AreaTrendChart: React.FC<{
  title: string;
  subtitle?: string;
  data: TrendPoint[];
  color?: string;
  valueSuffix?: string;
  info?: React.ReactNode;
}> = ({ title, subtitle, data, color = '#0D9488', valueSuffix = '', info }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 560;
  const height = 160;
  const padX = 12;
  const padY = 16;

  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((acc, d) => acc + d.value, 0);

  const coords = data.map((d, i) => {
    const x =
      data.length <= 1
        ? width / 2
        : padX + (i / (data.length - 1)) * (width - padX * 2);
    const y = height - padY - (d.value / maxVal) * (height - padY * 2);
    return { x, y, ...d };
  });

  const linePath =
    coords.length > 0
      ? coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`
      : '';

  const activePoint = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold text-veyra-text">{title}</h3>
            {info}
          </div>
          {subtitle && <p className="text-xs text-veyra-muted">{subtitle}</p>}
        </div>
        <div className="text-right">
          <p className="text-lg font-bold text-veyra-text font-mono">
            {(activePoint?.value ?? 0).toLocaleString('es-ES')}
            {valueSuffix}
          </p>
          <p className="text-[11px] text-veyra-muted">
            {activePoint ? activePoint.label : `Total: ${total.toLocaleString('es-ES')}`}
          </p>
        </div>
      </div>

      {coords.length === 0 ? (
        <div className="h-36 flex items-center justify-center text-xs text-veyra-subtle">
          Sin datos en este período
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-36 overflow-visible select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`grad-${title.replace(/\W+/g, '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.32" />
              <stop offset="100%" stopColor={color} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <line
            x1={padX}
            y1={height - padY}
            x2={width - padX}
            y2={height - padY}
            stroke="currentColor"
            className="text-veyra-border"
            strokeWidth="1"
          />

          <path d={areaPath} fill={`url(#grad-${title.replace(/\W+/g, '')})`} />
          <path d={linePath} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />

          {coords.map((p, idx) => (
            <g key={p.label}>
              <rect
                x={p.x - (width / Math.max(coords.length, 1)) / 2}
                y={0}
                width={width / Math.max(coords.length, 1)}
                height={height}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
              />
              {hoverIdx === idx && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={4.5}
                  fill={color}
                  stroke="#0E0F11"
                  strokeWidth="2"
                />
              )}
            </g>
          ))}
        </svg>
      )}
    </div>
  );
};

export const HorizontalBarList: React.FC<{
  title: string;
  subtitle?: string;
  items: Array<{ label: string; value: number; hint?: string; color?: string }>;
  emptyText?: string;
  info?: React.ReactNode;
}> = ({ title, subtitle, items, emptyText = 'Sin registros aún', info }) => {
  const max = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-3">
      <div>
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold text-veyra-text">{title}</h3>
          {info}
        </div>
        {subtitle && <p className="text-xs text-veyra-muted">{subtitle}</p>}
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-veyra-subtle py-6 text-center">{emptyText}</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const pct = Math.max(3, Math.round((item.value / max) * 100));
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="text-veyra-text font-medium truncate">{item.label}</span>
                  <span className="text-veyra-muted font-mono shrink-0">
                    {item.value.toLocaleString('es-ES')}
                    {item.hint ? ` · ${item.hint}` : ''}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-veyra-elevated overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: item.color || 'var(--accent-primary, #0D9488)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const DonutBreakdown: React.FC<{
  title: string;
  segments: Array<{ label: string; value: number; color: string }>;
  info?: React.ReactNode;
}> = ({ title, segments, info }) => {
  const total = segments.reduce((acc, s) => acc + s.value, 0);
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-semibold text-veyra-text">{title}</h3>
        {info}
      </div>
      <div className="flex items-center gap-5">
        <svg width="104" height="104" viewBox="0 0 104 104" className="shrink-0">
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="12"
          />
          {total > 0 &&
            segments.map((seg) => {
              const frac = seg.value / total;
              const dash = frac * circumference;
              const el = (
                <circle
                  key={seg.label}
                  cx="52"
                  cy="52"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 52 52)"
                />
              );
              offset += dash;
              return el;
            })}
          <text
            x="52"
            y="55"
            textAnchor="middle"
            className="fill-veyra-text text-sm font-bold font-mono"
          >
            {total}
          </text>
        </svg>

        <div className="flex-1 space-y-1.5">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
            return (
              <div key={seg.label} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-veyra-muted">{seg.label}</span>
                </div>
                <span className="font-mono text-veyra-text font-medium">
                  {seg.value} ({pct}%)
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
