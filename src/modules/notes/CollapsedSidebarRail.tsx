import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  Search,
  FileText,
  Calendar,
  Star,
  Sparkles,
  PanelLeft,
  Home,
} from 'lucide-react';
import { KuralyLogo } from '../../components/common/KuralyLogo';
import { cn } from '../../lib/utils';
import { useUserSettings } from '../../context/UserSettingsContext';
import type { Note } from '../../types/notes';
import type { useReminders } from '../../hooks/useReminders';
import type { useEvents } from '../../hooks/useEvents';

type FlyoutKind = 'notes' | 'agenda' | 'favorites' | null;

export interface CollapsedSidebarRailProps {
  allNotes: Note[];
  selectedNoteId: string | null;
  selectedEventId: string | null;
  selectedReminderId: string | null;
  isCalendarOpen: boolean;
  isDashboardActive: boolean;
  isSettingsActive: boolean;
  sidebarSection: 'notes' | 'agenda';
  remindersHook?: ReturnType<typeof useReminders>;
  eventsHook?: ReturnType<typeof useEvents>;
  userName?: string;
  userEmail?: string;
  userAvatarUrl?: string;
  onExpandSidebar: (targetSection?: 'notes' | 'agenda') => void;
  onCreateNote: () => void;
  onOpenSearch: () => void;
  onOpenDashboard: () => void;
  onOpenCalendar: () => void;
  onOpenQuickAI?: () => void;
  onOpenSettings: () => void;
  onSelectNote: (noteId: string) => void;
  renderNotesFlyout?: (closeFlyout: () => void) => React.ReactNode;
  renderAgendaFlyout?: (closeFlyout: () => void) => React.ReactNode;
}

function formatCompactDate(ts?: number | null): string {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Ahora';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export const CollapsedSidebarRail: React.FC<CollapsedSidebarRailProps> = ({
  allNotes,
  selectedNoteId,
  selectedEventId,
  selectedReminderId,
  isCalendarOpen,
  isDashboardActive,
  isSettingsActive,
  sidebarSection,
  remindersHook,
  eventsHook,
  userName,
  userEmail,
  userAvatarUrl,
  onExpandSidebar,
  onCreateNote,
  onOpenSearch,
  onOpenDashboard,
  onOpenCalendar,
  onOpenQuickAI,
  onOpenSettings,
  onSelectNote,
  renderNotesFlyout,
  renderAgendaFlyout,
}) => {
  const { settings } = useUserSettings();
  const [avatarError, setAvatarError] = useState(false);
  const [activeFlyout, setActiveFlyout] = useState<FlyoutKind>(null);
  const [flyoutTop, setFlyoutTop] = useState<number>(80);
  const [isFlyoutPinned, setIsFlyoutPinned] = useState(false);

  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const closeFlyout = useCallback(() => {
    clearTimers();
    setIsFlyoutPinned(false);
    setActiveFlyout(null);
  }, [clearTimers]);

  useEffect(() => {
    if (!activeFlyout) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeFlyout();
    };
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (flyoutRef.current?.contains(target) || railRef.current?.contains(target)) {
        return;
      }
      // Keep open if clicking inside a portal menu (context menu / popover)
      const el = target instanceof Element ? target : target.parentElement;
      if (el?.closest('[data-veyra-portal], [role="menu"], .z-\\[9999\\]')) {
        return;
      }
      closeFlyout();
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [activeFlyout, closeFlyout]);

  const computeFlyoutTop = (el: HTMLElement | null, kind: Exclude<FlyoutKind, null>) => {
    if (!el || typeof window === 'undefined') return 80;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = kind === 'notes' || kind === 'agenda' ? 540 : 360;
    const maxTop = Math.max(12, window.innerHeight - estimatedHeight - 12);
    return Math.min(Math.max(12, rect.top - 12), maxTop);
  };

  const scheduleOpenFlyout = (kind: Exclude<FlyoutKind, null>, target: HTMLElement) => {
    if (isFlyoutPinned) return;
    clearTimers();
    const top = computeFlyoutTop(target, kind);
    if (activeFlyout) {
      setFlyoutTop(top);
      setActiveFlyout(kind);
      return;
    }
    openTimerRef.current = window.setTimeout(() => {
      setFlyoutTop(top);
      setActiveFlyout(kind);
    }, 110);
  };

  const scheduleCloseFlyout = () => {
    if (isFlyoutPinned) return;
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setActiveFlyout(null);
    }, 200);
  };

  const handleFlyoutTriggerClick = (kind: Exclude<FlyoutKind, null>, target: HTMLElement) => {
    clearTimers();
    if (activeFlyout === kind && isFlyoutPinned) {
      closeFlyout();
      return;
    }
    setFlyoutTop(computeFlyoutTop(target, kind));
    setActiveFlyout(kind);
    setIsFlyoutPinned(true);
  };

  const favoriteNotes = useMemo(() => {
    return allNotes
      .filter((n) => n.is_pinned === 1)
      .sort((a, b) => (b.updated_at_ms || b.created_at_ms || 0) - (a.updated_at_ms || a.created_at_ms || 0));
  }, [allNotes]);

  const todayEvents = eventsHook?.todayEvents || [];
  const todayReminders = useMemo(
    () => (remindersHook?.todayReminders || []).filter((r) => r.status !== 'completed'),
    [remindersHook?.todayReminders]
  );
  const todayAgendaCount = todayEvents.length + todayReminders.length;

  const displayName = settings.displayName?.trim() || userName?.trim() || userEmail?.split('@')[0] || 'Usuario';
  const userInitials = useMemo(() => {
    const parts = displayName.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return (parts[0]?.slice(0, 2) || 'U').toUpperCase();
  }, [displayName]);

  const renderTooltip = (label: string, shortcut?: string) => (
    <span
      role="tooltip"
      className={cn(
        'pointer-events-none absolute left-full ml-3 z-50 px-2.5 py-1.5 rounded-lg whitespace-nowrap',
        'bg-veyra-elevated [.amoled_&]:bg-[#0C0E12] border border-veyra-border shadow-xl',
        'text-[11px] font-medium text-veyra-text flex items-center gap-2',
        'opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150'
      )}
    >
      <span>{label}</span>
      {shortcut && (
        <kbd className="px-1.5 py-0.5 rounded bg-veyra-canvas border border-veyra-border text-[9.5px] font-mono text-veyra-subtle">
          {shortcut}
        </kbd>
      )}
    </span>
  );

  const isNotesActive =
    Boolean(selectedNoteId) ||
    (!isDashboardActive && !isCalendarOpen && !selectedEventId && !selectedReminderId && sidebarSection === 'notes');
  const isAgendaActive = isCalendarOpen || Boolean(selectedEventId) || Boolean(selectedReminderId);

  return (
    <aside
      ref={railRef}
      aria-label="Barra de accesos rápidos"
      className="hidden md:flex flex-col items-center justify-between w-14 h-full bg-veyra-card/90 [.amoled_&]:bg-black border-r border-veyra-border select-none shrink-0"
    >
      {/* Top: Brand Logo -> Morphs smoothly to Expand icon on hover */}
      <div className="w-full h-12 flex items-center justify-center border-b border-veyra-border shrink-0">
        <button
          type="button"
          onClick={() => {
            closeFlyout();
            onExpandSidebar();
          }}
          aria-label="Expandir barra lateral (Ctrl+\)"
          className="group relative w-9 h-9 rounded-xl flex items-center justify-center hover:bg-veyra-elevated/80 [.amoled_&]:hover:bg-white/[0.06] transition-all duration-200 cursor-pointer active:scale-95"
        >
          <KuralyLogo className="w-6 h-6 transition-all duration-200 group-hover:opacity-0 group-hover:scale-75" />
          <PanelLeft className="w-[18px] h-[18px] text-accent absolute transition-all duration-200 opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100" />
          {renderTooltip('Expandir barra', 'Ctrl \\')}
        </button>
      </div>

      {/* Middle: Minimalist Quick Actions + Hover/Click Flyout Triggers */}
      <div className="flex-1 w-full flex flex-col items-center py-3 gap-1.5">
        {/* Primary Action: New Note */}
        <button
          type="button"
          onClick={() => {
            closeFlyout();
            onCreateNote();
          }}
          aria-label="Crear nueva nota"
          className="group relative w-9 h-9 rounded-xl bg-accent/15 text-accent border border-accent/25 hover:bg-accent/25 hover:border-accent/40 flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 mb-1"
        >
          <Plus className="w-[18px] h-[18px] stroke-[2.2]" />
          {renderTooltip('Nueva nota')}
        </button>

        {/* Global Search */}
        <button
          type="button"
          onClick={() => {
            closeFlyout();
            onOpenSearch();
          }}
          aria-label="Buscar en Kuraly (Ctrl+K)"
          className="group relative w-9 h-9 rounded-xl text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated/70 [.amoled_&]:hover:bg-white/[0.06] flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95"
        >
          <Search className="w-[18px] h-[18px]" />
          {renderTooltip('Buscar', 'Ctrl K')}
        </button>

        <div className="w-5 h-px bg-veyra-border/80 my-1" />

        {/* Dashboard / Home */}
        <button
          type="button"
          onClick={() => {
            closeFlyout();
            onOpenDashboard();
          }}
          aria-label="Inicio"
          className={cn(
            'group relative w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95',
            isDashboardActive
              ? 'bg-accent/12 text-accent'
              : 'text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated/70 [.amoled_&]:hover:bg-white/[0.06]'
          )}
        >
          {isDashboardActive && (
            <span className="absolute -left-2.5 w-0.5 h-4 bg-accent rounded-r-full" />
          )}
          <Home className="w-[18px] h-[18px]" />
          {renderTooltip('Inicio')}
        </button>

        {/* Notes (Real Explorer Flyout) */}
        <button
          type="button"
          onMouseEnter={(e) => scheduleOpenFlyout('notes', e.currentTarget)}
          onMouseLeave={scheduleCloseFlyout}
          onClick={(e) => handleFlyoutTriggerClick('notes', e.currentTarget)}
          aria-label="Explorador de notas"
          className={cn(
            'group relative w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95',
            activeFlyout === 'notes' || isNotesActive
              ? 'bg-accent/12 text-accent'
              : 'text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated/70 [.amoled_&]:hover:bg-white/[0.06]'
          )}
        >
          {isNotesActive && (
            <span className="absolute -left-2.5 w-0.5 h-4 bg-accent rounded-r-full" />
          )}
          <FileText className="w-[18px] h-[18px]" />
          {activeFlyout !== 'notes' && renderTooltip('Explorador')}
        </button>

        {/* Agenda / Calendar (Hover/Click Flyout) */}
        <button
          type="button"
          onMouseEnter={(e) => scheduleOpenFlyout('agenda', e.currentTarget)}
          onMouseLeave={scheduleCloseFlyout}
          onClick={(e) => handleFlyoutTriggerClick('agenda', e.currentTarget)}
          aria-label="Agenda de hoy"
          className={cn(
            'group relative w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95',
            activeFlyout === 'agenda' || isAgendaActive
              ? 'bg-accent/12 text-accent'
              : 'text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated/70 [.amoled_&]:hover:bg-white/[0.06]'
          )}
        >
          {isAgendaActive && (
            <span className="absolute -left-2.5 w-0.5 h-4 bg-accent rounded-r-full" />
          )}
          <Calendar className="w-[18px] h-[18px]" />
          {todayAgendaCount > 0 && (
            <span
              className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-accent ring-2 ring-veyra-card [.amoled_&]:ring-black"
              aria-hidden="true"
            />
          )}
          {activeFlyout !== 'agenda' && renderTooltip('Agenda')}
        </button>

        {/* Favorites (Hover/Click Flyout) */}
        <button
          type="button"
          onMouseEnter={(e) => scheduleOpenFlyout('favorites', e.currentTarget)}
          onMouseLeave={scheduleCloseFlyout}
          onClick={(e) => handleFlyoutTriggerClick('favorites', e.currentTarget)}
          aria-label="Notas favoritas"
          className={cn(
            'group relative w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95',
            activeFlyout === 'favorites'
              ? 'bg-amber-400/15 text-amber-400'
              : 'text-veyra-muted hover:text-amber-400 hover:bg-veyra-elevated/70 [.amoled_&]:hover:bg-white/[0.06]'
          )}
        >
          <Star className={cn('w-[18px] h-[18px]', activeFlyout === 'favorites' && 'fill-amber-400')} />
          {activeFlyout !== 'favorites' && renderTooltip('Favoritas')}
        </button>

        {/* Quick AI Assistant (optional) */}
        {onOpenQuickAI && (
          <button
            type="button"
            onClick={() => {
              closeFlyout();
              onOpenQuickAI();
            }}
            aria-label="Asistente Kuraly IA"
            className="group relative w-9 h-9 rounded-xl text-veyra-muted hover:text-accent hover:bg-veyra-elevated/70 [.amoled_&]:hover:bg-white/[0.06] flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95"
          >
            <Sparkles className="w-[18px] h-[18px]" />
            {renderTooltip('Kuraly IA')}
          </button>
        )}
      </div>

      {/* Bottom: User Avatar -> Settings */}
      <div className="w-full py-2.5 flex items-center justify-center border-t border-veyra-border shrink-0">
        <button
          type="button"
          onClick={() => {
            closeFlyout();
            onOpenSettings();
          }}
          aria-label="Ajustes y cuenta"
          className={cn(
            'group relative w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95',
            isSettingsActive && 'ring-2 ring-accent/60 bg-accent/10'
          )}
        >
          {settings.userAvatar ? (
            <div className="w-7 h-7 rounded-full bg-veyra-elevated border border-veyra-border flex items-center justify-center text-sm">
              {settings.userAvatar}
            </div>
          ) : userAvatarUrl && !avatarError ? (
            <img
              src={userAvatarUrl}
              alt={displayName}
              onError={() => setAvatarError(true)}
              className="w-7 h-7 rounded-full object-cover border border-veyra-border"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-accent/15 text-accent border border-accent/25 font-semibold text-[11px] flex items-center justify-center">
              {userInitials}
            </div>
          )}
          {renderTooltip(`${displayName} · Ajustes`)}
        </button>
      </div>

      {/* Hover / Click Floating Flyout Portal */}
      {activeFlyout &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={flyoutRef}
            onMouseEnter={clearTimers}
            onMouseLeave={scheduleCloseFlyout}
            onMouseDown={() => setIsFlyoutPinned(true)}
            style={{ top: `${flyoutTop}px`, left: '62px' }}
            className={cn(
              'fixed z-[90] flex flex-col overflow-hidden',
              'rounded-2xl border border-veyra-border/90 bg-veyra-card/95 [.amoled_&]:bg-[#08090C]/95 backdrop-blur-xl shadow-2xl',
              'animate-veyra-inline-reveal',
              activeFlyout === 'notes' || activeFlyout === 'agenda'
                ? 'w-72 h-[min(560px,calc(100vh-24px))]'
                : 'w-68 max-h-[min(380px,calc(100vh-24px))]'
            )}
          >
            {activeFlyout === 'notes' && renderNotesFlyout && renderNotesFlyout(closeFlyout)}

            {activeFlyout === 'agenda' && renderAgendaFlyout && renderAgendaFlyout(closeFlyout)}

            {activeFlyout === 'favorites' && (
              <>
                <div className="px-3 py-2.5 border-b border-veyra-border flex items-center justify-between gap-2 shrink-0">
                  <span className="text-xs font-semibold text-veyra-text flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                    Favoritas
                  </span>
                  <span className="text-[10px] font-mono text-veyra-subtle">
                    {favoriteNotes.length}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                  {favoriteNotes.length === 0 ? (
                    <div className="py-7 px-3 text-center text-xs text-veyra-subtle">
                      Fija notas con ★ para verlas aquí al instante
                    </div>
                  ) : (
                    favoriteNotes.map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => {
                          closeFlyout();
                          onSelectNote(note.id);
                        }}
                        className={cn(
                          'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer',
                          selectedNoteId === note.id
                            ? 'bg-accent/15 text-accent font-medium'
                            : 'text-veyra-text hover:bg-white/[0.05]'
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                          <span className="truncate">{note.title || 'Nota sin título'}</span>
                        </div>
                        <span className="text-[10px] font-mono text-veyra-subtle shrink-0">
                          {formatCompactDate(note.updated_at_ms || note.created_at_ms)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>,
          document.body
        )}
    </aside>
  );
};
