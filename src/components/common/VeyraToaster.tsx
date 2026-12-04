import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { toastManager, type ToastRecord, type ToastType } from '../../lib/toast';

const ACCENT_BY_TYPE: Record<ToastType, string> = {
  success: '#10B981',
  error: '#E11D48',
  warning: '#F59E0B',
  info: 'var(--accent-primary, #2DD4BF)',
  loading: 'var(--accent-primary, #2DD4BF)',
  default: 'var(--accent-primary, #2DD4BF)',
};

function ToastTypeIcon({ type, customIcon }: { type: ToastType; customIcon?: React.ReactNode }) {
  if (customIcon) return <>{customIcon}</>;

  switch (type) {
    case 'success':
      return <CheckCircle2 className="w-4 h-4" />;
    case 'error':
      return <AlertOctagon className="w-4 h-4" />;
    case 'warning':
      return <AlertTriangle className="w-4 h-4" />;
    case 'info':
      return <Info className="w-4 h-4" />;
    case 'loading':
      return <Loader2 className="w-4 h-4 animate-spin" />;
    default:
      return <Sparkles className="w-4 h-4" />;
  }
}

interface ToastCardProps {
  item: ToastRecord;
  index: number;
  offsetY: number;
  frontmostHeight: number;
  expanded: boolean;
  onMeasure: (id: string, height: number) => void;
}

const ToastCard: React.FC<ToastCardProps> = ({
  item,
  index,
  offsetY,
  frontmostHeight,
  expanded,
  onMeasure,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isSwiping, setIsSwiping] = useState(false);
  const [swipeOffset, setSwipeOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isTabHidden, setIsTabHidden] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0 });

  const remainingRef = useRef<number>(item.duration);
  const startedAtRef = useRef<number>(0);

  const isPaused = expanded || isSwiping || isTabHidden || item.duration === Infinity;

  // Medir altura real del toast para apilamiento preciso (estilo Base UI / Animate UI)
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const measure = () => {
      onMeasure(item.id, el.offsetHeight);
    };
    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [item.id, item.title, item.description, item.action, item.repeatCount, onMeasure]);

  // Pausar temporizador si el usuario cambia de pestaña
  useEffect(() => {
    const onVisibility = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Reiniciar duración cuando se actualiza o deduplica el toast
  useEffect(() => {
    remainingRef.current = item.duration;
    startedAtRef.current = Date.now();
  }, [item.id, item.updatedAt, item.duration]);

  // Auto-cierre pausable al hacer hover/swipe/ocultar pestaña
  useEffect(() => {
    if (item.state === 'closing' || isPaused) return;

    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      toastManager.dismiss(item.id, 'auto');
    }, Math.max(0, remainingRef.current));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [item.id, item.updatedAt, item.state, isPaused]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!item.dismissible || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [data-swipe-ignore]')) return;

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsSwiping(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    // Permitir deslizar hacia la derecha (con ligera resistencia a la izquierda) y hacia abajo
    const clampedX = dx < 0 ? dx * 0.2 : dx;
    const clampedY = dy < 0 ? dy * 0.2 : dy;
    setSwipeOffset({ x: clampedX, y: clampedY });
  };

  const endSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.active = false;
    setIsSwiping(false);

    if (swipeOffset.x > 76 || swipeOffset.y > 46) {
      toastManager.dismiss(item.id, 'user');
    } else {
      setSwipeOffset({ x: 0, y: 0 });
    }
  };

  const accent = ACCENT_BY_TYPE[item.type];
  const isError = item.type === 'error';

  const cssVars = {
    '--toast-index': index,
    '--toast-offset-y': `${offsetY}px`,
    '--toast-frontmost-height': `${frontmostHeight}px`,
    '--toast-swipe-x': `${swipeOffset.x}px`,
    '--toast-swipe-y': `${swipeOffset.y}px`,
    '--toast-accent': accent,
  } as React.CSSProperties;

  return (
    <div
      ref={cardRef}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      data-slot="toast"
      data-type={item.type}
      data-expanded={expanded ? 'true' : 'false'}
      data-swiping={isSwiping ? 'true' : 'false'}
      data-starting-style={item.state === 'entering' ? 'true' : 'false'}
      data-ending-style={item.state === 'closing' ? 'true' : 'false'}
      style={cssVars}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endSwipe}
      onPointerCancel={endSwipe}
      className={cn(
        'veyra-toast-root group/toast pointer-events-auto absolute right-0 bottom-0 w-full origin-bottom select-none outline-none',
        'rounded-2xl bg-veyra-card/95 backdrop-blur-md border border-veyra-border shadow-2xl overflow-hidden',
        item.className
      )}
    >
      {item.customRender ? (
        <div className="p-3.5">{item.customRender(item.id)}</div>
      ) : (
        <div className="relative px-3.5 py-3 flex items-start gap-3">
          {/* Icono en badge semántico con color-mix */}
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border mt-0.5 transition-colors"
            style={{
              backgroundColor: `color-mix(in srgb, ${accent} 14%, transparent)`,
              borderColor: `color-mix(in srgb, ${accent} 32%, transparent)`,
              color: accent,
            }}
          >
            <ToastTypeIcon type={item.type} customIcon={item.icon} />
          </div>

          {/* Contenido */}
          <div className="flex-1 min-w-0 pr-5">
            <div className="flex items-center gap-2">
              <div className="text-[13px] font-medium leading-snug text-veyra-text break-words">
                {item.title}
              </div>
              {item.repeatCount > 1 && (
                <span
                  title={`Repetido ${item.repeatCount} veces`}
                  className="shrink-0 inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums border"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${accent} 14%, transparent)`,
                    borderColor: `color-mix(in srgb, ${accent} 30%, transparent)`,
                    color: accent,
                  }}
                >
                  ×{item.repeatCount}
                </span>
              )}
            </div>

            {item.description && (
              <div className="mt-1 text-xs leading-relaxed text-veyra-muted break-words">
                {item.description}
              </div>
            )}

            {(item.action || item.cancel) && (
              <div className="mt-2.5 flex items-center gap-2" data-swipe-ignore>
                {item.action && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      item.action?.onClick(e);
                      toastManager.dismiss(item.id, 'user');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer border"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${accent} 15%, transparent)`,
                      borderColor: `color-mix(in srgb, ${accent} 35%, transparent)`,
                      color: accent,
                    }}
                  >
                    {item.action.label}
                  </button>
                )}
                {item.cancel && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      item.cancel?.onClick(e);
                      toastManager.dismiss(item.id, 'user');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover transition-colors cursor-pointer"
                  >
                    {item.cancel.label}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Botón cerrar */}
          {item.dismissible && (
            <button
              type="button"
              aria-label="Cerrar notificación"
              data-swipe-ignore
              onClick={(e) => {
                e.stopPropagation();
                toastManager.dismiss(item.id, 'user');
              }}
              className={cn(
                'absolute top-2.5 right-2.5 p-1 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover transition-all cursor-pointer',
                'opacity-70 sm:opacity-0 sm:group-hover/toast:opacity-100 focus:opacity-100'
              )}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Barra de progreso pausable */}
      {item.duration !== Infinity && item.duration > 0 && (
        <div className="h-[2px] w-full bg-veyra-borderSubtle/60 overflow-hidden">
          <div
            key={`${item.id}-${item.updatedAt}`}
            className="h-full w-full animate-veyra-toast-progress"
            style={{
              backgroundColor: accent,
              opacity: 0.75,
              animationDuration: `${item.duration}ms`,
              animationPlayState: isPaused ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </div>
  );
};

export const VeyraToaster: React.FC = () => {
  const [toasts, setToasts] = useState<ToastRecord[]>(() => toastManager.getToasts());
  const [expanded, setExpanded] = useState(false);
  const [heights, setHeights] = useState<Record<string, number>>({});

  useEffect(() => {
    return toastManager.subscribe(setToasts);
  }, []);

  const isExpanded = expanded && toasts.length > 1;

  const handleMeasure = useCallback((id: string, height: number) => {
    setHeights((prev) => (prev[id] === height ? prev : { ...prev, [id]: height }));
  }, []);

  const layout = useMemo(() => {
    const gap = 10;
    let runningOffset = 0;
    const offsets: number[] = [];

    for (let i = 0; i < toasts.length; i++) {
      offsets.push(runningOffset);
      const h = heights[toasts[i].id] ?? 64;
      runningOffset += h + gap;
    }

    const frontmostHeight = toasts.length > 0 ? (heights[toasts[0].id] ?? 64) : 0;
    return { offsets, frontmostHeight };
  }, [toasts, heights]);

  if (toasts.length === 0) return null;

  return (
    <div
      data-slot="toast-portal"
      aria-label="Notificaciones"
      className="pointer-events-none fixed inset-x-3 bottom-3 z-[90] mx-auto w-auto max-w-[390px] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-full"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <div
        data-slot="toast-viewport"
        data-expanded={isExpanded ? 'true' : 'false'}
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocusCapture={() => setExpanded(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setExpanded(false);
          }
        }}
        className="relative w-full outline-none"
        style={{
          height: isExpanded
            ? `${Math.max(
                layout.frontmostHeight,
                layout.offsets[toasts.length - 1] +
                  (heights[toasts[toasts.length - 1]?.id] ?? 64)
              )}px`
            : `${layout.frontmostHeight}px`,
          transition: 'height 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {toasts.map((item, idx) => (
          <ToastCard
            key={item.id}
            item={item}
            index={idx}
            offsetY={layout.offsets[idx] ?? 0}
            frontmostHeight={layout.frontmostHeight}
            expanded={isExpanded}
            onMeasure={handleMeasure}
          />
        ))}
      </div>
    </div>
  );
};
