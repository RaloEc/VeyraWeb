import React, { useState, useRef, useEffect } from 'react';
import { Timer, Play, Pause, RotateCcw, ChevronDown, HelpCircle } from 'lucide-react';
import { usePomodoro, type PomodoroMode } from '../../context/PomodoroContext';
import { cn } from '../../lib/utils';

const MODE_OPTIONS: Array<{ id: PomodoroMode; label: string; tip: string; microCopy: string }> = [
  {
    id: 'work',
    label: 'Enfoque',
    tip: '25 min',
    microCopy: 'Concéntrate en una sola tarea sin distracciones.',
  },
  {
    id: 'shortBreak',
    label: 'Pausa',
    tip: '5 min',
    microCopy: 'Descansa unos minutos y despeja la vista.',
  },
  {
    id: 'longBreak',
    label: 'Pausa larga',
    tip: '15 min',
    microCopy: 'Tómate un respiro largo para recargar energía.',
  },
];

export const PomodoroHeaderPill: React.FC = () => {
  const {
    mode,
    timeLeft,
    isRunning,
    isActive,
    durations,
    formattedTime,
    progressPercent,
    toggleRunning,
    switchMode,
    reset,
    setModeDuration,
  } = usePomodoro();

  const [isOpen, setIsOpen] = useState(false);
  const [isEditingMinutes, setIsEditingMinutes] = useState(false);
  const [minutesDraft, setMinutesDraft] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const minutesInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setIsEditingMinutes(false);
      return;
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isEditingMinutes) {
          setIsEditingMinutes(false);
        } else {
          setIsOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isEditingMinutes]);

  useEffect(() => {
    if (isRunning && isEditingMinutes) {
      setIsEditingMinutes(false);
    }
  }, [isRunning, isEditingMinutes]);

  useEffect(() => {
    if (isEditingMinutes && minutesInputRef.current) {
      minutesInputRef.current.focus();
      minutesInputRef.current.select();
    }
  }, [isEditingMinutes]);

  const startEditingMinutes = () => {
    if (isRunning) return;
    const currentMins = Math.min(120, Math.max(1, Math.round(timeLeft / 60)));
    setMinutesDraft(String(currentMins));
    setIsEditingMinutes(true);
  };

  const commitMinutesEdit = () => {
    if (!isEditingMinutes) return;
    const parsed = parseInt(minutesDraft.trim(), 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 120) {
      setModeDuration(mode, parsed);
    }
    setIsEditingMinutes(false);
  };

  const cancelMinutesEdit = () => {
    setIsEditingMinutes(false);
  };

  const isWork = mode === 'work';
  const currentModeOption = MODE_OPTIONS.find((opt) => opt.id === mode) ?? MODE_OPTIONS[0];
  const primaryIdleLabel = isWork ? 'Iniciar enfoque' : 'Tomar descanso';

  return (
    <div ref={containerRef} className="relative shrink-0">
      {/* Compact Interactive Pill */}
      <div
        className={cn(
          'flex items-center rounded-full border transition-colors text-xs select-none',
          isActive
            ? isWork
              ? 'bg-accent/10 border-accent/30 text-veyra-text'
              : 'bg-emerald-500/10 border-emerald-500/30 text-veyra-text'
            : 'bg-veyra-elevated/60 border-veyra-border text-veyra-muted hover:text-veyra-text hover:border-veyra-muted/40'
        )}
      >
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          title="Abrir controles de Modo Enfoque"
          className="flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-l-full cursor-pointer"
        >
          <Timer
            className={cn(
              'w-3.5 h-3.5 shrink-0',
              isActive
                ? isWork
                  ? 'text-accent'
                  : 'text-emerald-500'
                : 'text-veyra-muted',
              isRunning && 'animate-pulse'
            )}
          />
          <span className="font-mono font-semibold tabular-nums text-[12px] text-veyra-text">
            {formattedTime}
          </span>
          <ChevronDown
            className={cn(
              'w-3 h-3 text-veyra-subtle transition-transform',
              isOpen && 'rotate-180'
            )}
          />
        </button>

        <div className="w-px h-3.5 bg-veyra-border/80" />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleRunning();
          }}
          title={isRunning ? 'Pausar' : primaryIdleLabel}
          className={cn(
            'p-1.5 pr-2 rounded-r-full transition-colors cursor-pointer flex items-center justify-center',
            isRunning
              ? 'text-accent hover:bg-accent/10'
              : 'text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover'
          )}
        >
          {isRunning ? (
            <Pause className="w-3 h-3 fill-current" />
          ) : (
            <Play className="w-3 h-3 fill-current" />
          )}
        </button>
      </div>

      {/* Popover with Full Controls */}
      <div
        aria-hidden={!isOpen}
        className={cn(
          'absolute right-0 mt-2 w-72 p-4 rounded-2xl bg-veyra-card border border-veyra-border shadow-elevated z-50 origin-top-right will-change-[transform,opacity,filter]',
          isOpen
            ? 'opacity-100 scale-100 translate-y-0 blur-0 visible transition-[opacity,transform,filter,visibility] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
            : 'opacity-0 scale-[0.9] -translate-y-2.5 blur-[4px] invisible pointer-events-none transition-[opacity,transform,filter,visibility] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)]'
        )}
      >
        <div
          className={cn(
            'transition-all',
            isOpen
              ? 'opacity-100 translate-y-0 duration-300 delay-75 ease-[cubic-bezier(0.16,1,0.3,1)]'
              : 'opacity-0 -translate-y-1 duration-150 delay-0 ease-out'
          )}
        >
          {/* Header */}
          <div className="relative flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <Timer className="w-4 h-4 text-veyra-muted" />
              <span className="text-xs font-semibold text-veyra-text">Modo Enfoque</span>
              <div className="relative group flex items-center">
                <button
                  type="button"
                  aria-label="Cómo funciona el Modo Enfoque"
                  className="p-0.5 rounded-full text-veyra-subtle hover:text-veyra-text focus-visible:text-veyra-text focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
                <div
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-2 w-60 p-3 rounded-xl bg-veyra-card border border-veyra-border shadow-elevated z-[60] text-[11px] leading-relaxed text-veyra-muted"
                >
                  <p className="font-medium text-veyra-text mb-1.5">
                    Alterna bloques de concentración y descanso para rendir mejor:
                  </p>
                  <ul className="space-y-1">
                    <li>• Enfócate en una sola tarea sin distracciones.</li>
                    <li>• Toma una pausa breve al terminar.</li>
                    <li>• Después de varias rondas, toma una pausa larga.</li>
                  </ul>
                  <p className="mt-2 pt-2 border-t border-veyra-border text-[10.5px] text-veyra-subtle">
                    Tip: Haz clic en el tiempo para ajustar los minutos.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Mode Selector */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-veyra-elevated/70 border border-veyra-border mb-4">
            {MODE_OPTIONS.map((opt) => {
              const active = mode === opt.id;
              const modeMinutes = Math.round(durations[opt.id] / 60);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setIsEditingMinutes(false);
                    switchMode(opt.id);
                  }}
                  title={`${modeMinutes} min`}
                  className={cn(
                    'py-1.5 px-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-veyra-card text-veyra-text shadow-xs border border-veyra-border font-semibold'
                      : 'text-veyra-muted hover:text-veyra-text'
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Large Timer Display + Direct Minute Edit + Dynamic Micro-copy + Subtle Progress */}
          <div className="flex flex-col items-center mb-4">
            {isEditingMinutes ? (
              <div className="flex items-center justify-center gap-1">
                <input
                  ref={minutesInputRef}
                  type="text"
                  inputMode="numeric"
                  aria-label="Minutos para el modo actual"
                  value={minutesDraft}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 3);
                    setMinutesDraft(digitsOnly);
                  }}
                  onBlur={commitMinutesEdit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitMinutesEdit();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      cancelMinutesEdit();
                    }
                  }}
                  className="w-24 text-center text-4xl font-mono font-bold tabular-nums tracking-tight text-veyra-text leading-none bg-veyra-elevated/70 border border-accent/60 rounded-xl py-0.5 outline-none"
                />
                <span className="text-xs font-medium text-veyra-muted">min</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={isRunning}
                onClick={startEditingMinutes}
                title={isRunning ? undefined : 'Haz clic para ajustar los minutos (1-120)'}
                className={cn(
                  'text-4xl font-mono font-bold tabular-nums tracking-tight text-veyra-text leading-none px-2.5 py-0.5 rounded-xl transition-colors',
                  isRunning
                    ? 'cursor-default'
                    : 'cursor-pointer hover:bg-veyra-elevated/70 underline decoration-veyra-border/70 decoration-dotted underline-offset-4'
                )}
              >
                {formattedTime}
              </button>
            )}
            <p className="text-[11px] text-veyra-muted text-center mt-2 leading-snug">
              {currentModeOption.microCopy}
            </p>
            <div className="w-full h-1 rounded-full bg-veyra-elevated mt-3 overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  isWork ? 'bg-accent' : 'bg-emerald-500'
                )}
                style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleRunning}
              className={cn(
                'flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer',
                isRunning
                  ? 'bg-veyra-elevated border border-veyra-border text-veyra-text hover:bg-veyra-hover'
                  : 'bg-accent text-white hover:brightness-110'
              )}
            >
              {isRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{primaryIdleLabel}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={reset}
              title="Reiniciar temporizador"
              className="p-2 rounded-xl bg-veyra-elevated border border-veyra-border text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
