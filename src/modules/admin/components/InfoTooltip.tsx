import React, { useState, useRef, useEffect } from 'react';
import { Info } from 'lucide-react';

export type DiagnosticLevel = 'good' | 'attention' | 'warning' | 'neutral';

export interface InfoTooltipProps {
  title: string;
  whatItMeans: string;
  status: DiagnosticLevel;
  statusLabel: string;
  insight: string;
}

const STATUS_STYLES: Record<DiagnosticLevel, string> = {
  good: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  attention: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  warning: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  neutral: 'bg-veyra-elevated text-veyra-muted border-veyra-border',
};

export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  title,
  whatItMeans,
  status,
  statusLabel,
  insight,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={`Información sobre ${title}`}
        className="p-0.5 rounded-full text-veyra-subtle hover:text-accent hover:bg-accent/10 transition-colors focus:outline-none"
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-72 sm:w-80 z-50 rounded-xl bg-veyra-card border border-veyra-border shadow-elevated p-3.5 text-left space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-veyra-text truncate">{title}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${STATUS_STYLES[status]}`}
            >
              {statusLabel}
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-veyra-muted">{whatItMeans}</p>

          <div className="pt-2 border-t border-veyra-border">
            <p className="text-[10px] uppercase tracking-wider text-veyra-subtle font-semibold mb-0.5">
              Lectura actual
            </p>
            <p className="text-[11px] leading-relaxed text-veyra-text">{insight}</p>
          </div>
        </div>
      )}
    </div>
  );
};
