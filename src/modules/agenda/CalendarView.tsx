import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar as CalendarIcon,
  CheckCircle2,
  PanelLeft,
  X,
  LayoutDashboard,
} from 'lucide-react';
import type { useEvents } from '../../hooks/useEvents';
import type { useReminders } from '../../hooks/useReminders';
import type { Note } from '../../types/notes';
import { expandOccurrences } from '../../services/recurrence/recurrenceEngine';
import { useUserSettings } from '../../context/UserSettingsContext';
import { cn, toLocalYmd } from '../../lib/utils';
import { EventModal } from './EventModal';
import { ReminderModal } from '../reminders/ReminderModal';

export type CalendarViewMode = 'month' | 'week';

export interface CalendarViewProps {
  eventsHook?: ReturnType<typeof useEvents>;
  remindersHook?: ReturnType<typeof useReminders>;
  allNotes: Note[];
  onSelectEvent?: (eventId: string) => void;
  onSelectReminder?: (reminderId: string) => void;
  onRequestCreateEvent?: (dateYmd: string, timeStr?: string) => void;
  onRequestCreateReminder?: (dateYmd: string, timeStr?: string) => void;
  onClose?: () => void;
  onOpenDashboard?: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  hideViewSwitcher?: boolean;
}

interface CalendarOccurrenceItem {
  kind: 'event' | 'reminder';
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  isAllDay: boolean;
  color: string;
  completed?: boolean;
  dateYmd: string;
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const WEEK_HOUR_HEIGHT = 48;

interface PositionedWeekItem {
  item: CalendarOccurrenceItem;
  topPx: number;
  heightPx: number;
  col: number;
  totalCols: number;
}

function layoutWeekDayItems(
  items: CalendarOccurrenceItem[],
  dayStartMs: number
): PositionedWeekItem[] {
  const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;
  const normalized = items
    .map((item) => {
      const clampedStart = Math.max(item.startMs, dayStartMs);
      const rawEnd = item.endMs > item.startMs ? item.endMs : item.startMs + 30 * 60 * 1000;
      const clampedEnd = Math.min(Math.max(rawEnd, clampedStart + 15 * 60 * 1000), dayEndMs);
      const startMin = (clampedStart - dayStartMs) / 60_000;
      const endMin = Math.max(startMin + 15, (clampedEnd - dayStartMs) / 60_000);
      return {
        item,
        startMin,
        endMin,
        topPx: (startMin / 60) * WEEK_HOUR_HEIGHT,
        heightPx: Math.max(20, ((endMin - startMin) / 60) * WEEK_HOUR_HEIGHT - 2),
      };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const result: PositionedWeekItem[] = [];
  let cluster: Array<(typeof normalized)[number] & { col: number }> = [];
  let clusterEnd = -1;
  let colEnds: number[] = [];

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const totalCols = Math.max(...cluster.map((c) => c.col)) + 1;
    for (const c of cluster) {
      result.push({
        item: c.item,
        topPx: c.topPx,
        heightPx: c.heightPx,
        col: c.col,
        totalCols,
      });
    }
    cluster = [];
    clusterEnd = -1;
    colEnds = [];
  };

  for (const entry of normalized) {
    if (cluster.length > 0 && entry.startMin >= clusterEnd) {
      flushCluster();
    }
    let col = colEnds.findIndex((end) => end <= entry.startMin);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(entry.endMin);
    } else {
      colEnds[col] = entry.endMin;
    }
    cluster.push({ ...entry, col });
    clusterEnd = Math.max(clusterEnd, entry.endMin);
  }
  flushCluster();

  return result;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function formatHour(hour: number, timeFormat24h: boolean): string {
  if (timeFormat24h) return `${String(hour).padStart(2, '0')}:00`;
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 || 12;
  return `${h12} ${ampm}`;
}

function formatTimeMs(ms: number, timeFormat24h: boolean): string {
  const d = new Date(ms);
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !timeFormat24h,
  });
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  eventsHook,
  remindersHook,
  allNotes,
  onSelectEvent,
  onSelectReminder,
  onRequestCreateEvent,
  onRequestCreateReminder,
  onClose,
  onOpenDashboard,
  isSidebarOpen,
  onToggleSidebar,
  hideViewSwitcher = false,
}) => {
  const { settings } = useUserSettings();
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => startOfDay(new Date()));
  const [now, setNow] = useState<Date>(() => new Date());
  const weekScrollRef = useRef<HTMLDivElement | null>(null);

  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [modalInitialDate, setModalInitialDate] = useState<string | undefined>(undefined);
  const [modalInitialTime, setModalInitialTime] = useState<string | undefined>(undefined);
  const [quickCreateMenu, setQuickCreateMenu] = useState<{
    x: number;
    y: number;
    dateYmd: string;
    hour?: number;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (viewMode === 'week' && weekScrollRef.current) {
      const targetHour = Math.max(0, new Date().getHours() - 2);
      weekScrollRef.current.scrollTop = targetHour * 48;
    }
  }, [viewMode]);

  useEffect(() => {
    if (!quickCreateMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickCreateMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickCreateMenu]);

  const events = eventsHook?.events || [];
  const reminders = remindersHook?.reminders || [];
  const todayYmd = toLocalYmd(now);
  const currentHour = now.getHours();

  const weekdayHeaders = useMemo(() => {
    const sunFirst = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const monFirst = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    return settings.firstDayMonday ? monFirst : sunFirst;
  }, [settings.firstDayMonday]);

  // Compute visible grid days and range
  const { gridDays, rangeStart, rangeEnd, headerLabel } = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();

    if (viewMode === 'month') {
      const firstOfMonth = new Date(year, month, 1);
      const dayOfWeek = firstOfMonth.getDay();
      const offset = settings.firstDayMonday ? (dayOfWeek + 6) % 7 : dayOfWeek;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const totalCells = offset + daysInMonth > 35 ? 42 : 35;
      const start = addDays(firstOfMonth, -offset);
      const days: Date[] = [];
      for (let i = 0; i < totalCells; i++) {
        days.push(addDays(start, i));
      }
      return {
        gridDays: days,
        rangeStart: startOfDay(days[0]),
        rangeEnd: endOfDay(days[totalCells - 1]),
        headerLabel: `${MONTH_NAMES[month]} ${year}`,
      };
    }

    const dow = cursorDate.getDay();
    const offset = settings.firstDayMonday ? (dow + 6) % 7 : dow;
    const weekStart = addDays(cursorDate, -offset);
    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      days.push(addDays(weekStart, i));
    }
    const firstLabel = `${days[0].getDate()} ${MONTH_NAMES[days[0].getMonth()].slice(0, 3)}`;
    const lastLabel = `${days[6].getDate()} ${MONTH_NAMES[days[6].getMonth()].slice(0, 3)} ${days[6].getFullYear()}`;
    return {
      gridDays: days,
      rangeStart: startOfDay(days[0]),
      rangeEnd: endOfDay(days[6]),
      headerLabel: `${firstLabel} – ${lastLabel}`,
    };
  }, [cursorDate, viewMode, settings.firstDayMonday]);

  // Project events (via expandOccurrences) and reminders into visible range
  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarOccurrenceItem[]>();

    const pushItem = (item: CalendarOccurrenceItem) => {
      const list = map.get(item.dateYmd) || [];
      list.push(item);
      map.set(item.dateYmd, list);
    };

    for (const ev of events) {
      if (ev.deleted === 1) continue;
      const occs = expandOccurrences(
        {
          id: ev.id,
          start_time_ms: Number(ev.start_time_ms),
          end_time_ms: Number(ev.end_time_ms),
          repeat_rule: ev.repeat_rule,
          recurrence_rule: ev.recurrence_rule,
          timezone: ev.timezone,
          is_all_day: ev.is_all_day,
          all_day_date: ev.all_day_date,
        },
        rangeStart,
        rangeEnd
      );
      for (const occ of occs) {
        pushItem({
          kind: 'event',
          id: ev.id,
          title: ev.title,
          startMs: occ.startTimeMs,
          endMs: occ.endTimeMs,
          isAllDay: occ.isAllDay,
          color: ev.color || '#3B82F6',
          dateYmd: occ.occurrenceDate || toLocalYmd(new Date(occ.startTimeMs)),
        });
      }
    }

    const rStartMs = rangeStart.getTime();
    const rEndMs = rangeEnd.getTime();
    for (const rem of reminders) {
      if (rem.deleted === 1) continue;
      const ms = rem.snooze_until_ms && rem.snooze_until_ms > 0 ? rem.snooze_until_ms : rem.due_date_ms;
      if (!ms || ms < rStartMs || ms > rEndMs) continue;
      const color =
        rem.control_level === 'critical' || rem.priority === 3
          ? '#EF4444'
          : '#10B981';

      pushItem({
        kind: 'reminder',
        id: rem.id,
        title: rem.title,
        startMs: ms,
        endMs: ms + 30 * 60 * 1000,
        isAllDay: false,
        color,
        completed: rem.status === 'completed',
        dateYmd: toLocalYmd(new Date(ms)),
      });
    }

    for (const [k, list] of map.entries()) {
      list.sort((a, b) => a.startMs - b.startMs);
      map.set(k, list);
    }

    return map;
  }, [events, reminders, rangeStart, rangeEnd]);

  const handlePrev = () => {
    if (viewMode === 'month') {
      setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() - 1, 1));
    } else {
      setCursorDate(addDays(cursorDate, -7));
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 1));
    } else {
      setCursorDate(addDays(cursorDate, 7));
    }
  };

  const openNewEventAt = (dateYmd: string, hour?: number) => {
    const timeStr = hour !== undefined ? `${String(hour).padStart(2, '0')}:00` : '09:00';
    if (onRequestCreateEvent) {
      onRequestCreateEvent(dateYmd, timeStr);
      return;
    }
    setModalInitialDate(dateYmd);
    setModalInitialTime(timeStr);
    setIsEventModalOpen(true);
  };

  const openNewReminderAt = (dateYmd: string, hour?: number) => {
    const timeStr = hour !== undefined ? `${String(hour).padStart(2, '0')}:00` : '12:00';
    if (onRequestCreateReminder) {
      onRequestCreateReminder(dateYmd, timeStr);
      return;
    }
    setModalInitialDate(dateYmd);
    setModalInitialTime(timeStr);
    setIsReminderModalOpen(true);
  };

  const openQuickCreateMenu = (e: React.MouseEvent, dateYmd: string, hour?: number) => {
    const menuWidth = 200;
    const menuHeight = 130;
    const x = Math.max(8, Math.min(e.clientX, window.innerWidth - menuWidth - 8));
    const y = Math.max(8, Math.min(e.clientY, window.innerHeight - menuHeight - 8));
    setQuickCreateMenu({ x, y, dateYmd, hour });
  };

  const hours = Array.from({ length: 24 }, (_, i) => i);

  return (
    <div className="flex-1 flex flex-col h-full bg-veyra-canvas overflow-hidden select-none text-xs">
      {/* Top Toolbar */}
      <div className="min-h-12 py-2 border-b border-veyra-border px-3 sm:px-4 flex flex-wrap items-center justify-between gap-2 bg-veyra-card/70 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {!isSidebarOpen && onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              title="Mostrar barra lateral (Ctrl+\)"
              className="p-1.5 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer shrink-0"
            >
              <PanelLeft className="w-4 h-4 text-accent" />
            </button>
          )}

          {/* View switcher: Dashboard vs Calendario Completo (Consistente en ambas vistas) */}
          {!hideViewSwitcher && (
            <>
              <div className="flex items-center p-0.5 rounded-lg bg-veyra-elevated border border-veyra-border text-xs shrink-0">
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  title="Volver al Dashboard dinámico"
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md font-medium text-veyra-muted hover:text-veyra-text transition-colors cursor-pointer"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline sm:inline">Dashboard</span>
                </button>

                <button
                  type="button"
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md font-semibold bg-accent/15 text-accent shadow-xs cursor-default"
                >
                  <CalendarIcon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Calendario Completo</span>
                  <span className="sm:hidden">Calendario</span>
                </button>
              </div>

              <div className="h-4 w-px bg-veyra-border shrink-0 hidden md:block" />
            </>
          )}

          {/* Date navigation */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-veyra-text capitalize truncate hidden sm:block">{headerLabel}</h2>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handlePrev}
                className="p-1 rounded bg-veyra-elevated hover:bg-veyra-border text-veyra-muted hover:text-veyra-text cursor-pointer"
                title="Anterior"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCursorDate(startOfDay(new Date()))}
                className="px-2 py-0.5 rounded bg-veyra-elevated hover:bg-veyra-border text-veyra-text font-medium text-[11px] cursor-pointer"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="p-1 rounded bg-veyra-elevated hover:bg-veyra-border text-veyra-muted hover:text-veyra-text cursor-pointer"
                title="Siguiente"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0">
          <h2 className="text-xs font-bold text-veyra-text capitalize truncate sm:hidden">{headerLabel}</h2>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto sm:ml-0">
            {/* View mode switcher (Mes / Semana) */}
            <div className="flex items-center p-0.5 rounded-lg bg-veyra-elevated border border-veyra-border">
              {(
                [
                  { id: 'month', label: 'Mes' },
                  { id: 'week', label: 'Semana' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={cn(
                    'px-2 sm:px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer text-[11px] sm:text-xs',
                    viewMode === m.id
                      ? 'bg-accent/15 text-accent font-semibold'
                      : 'text-veyra-muted hover:text-veyra-text'
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => openNewEventAt(toLocalYmd(cursorDate))}
              title="Nuevo evento"
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-md bg-accent text-white font-semibold hover:opacity-90 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Evento</span>
            </button>

            <button
              type="button"
              onClick={() => openNewReminderAt(toLocalYmd(cursorDate))}
              title="Nuevo recordatorio"
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-veyra-elevated border border-veyra-border text-veyra-text font-medium hover:border-accent/50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-accent" />
              <span>Recordatorio</span>
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                title="Cerrar calendario"
                className="p-1.5 rounded text-veyra-muted hover:text-veyra-text hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MONTH VIEW */}
      {viewMode === 'month' && (
        <div className="flex-1 flex flex-col overflow-hidden p-2 sm:p-3.5">
          <div className="flex-1 flex flex-col overflow-hidden rounded-xl border border-veyra-border/80 bg-veyra-card/25 shadow-sm">
            <div className="grid grid-cols-7 border-b border-veyra-border/80 bg-veyra-card/60 shrink-0">
              {weekdayHeaders.map((label) => (
                <div
                  key={label}
                  className="py-2 px-2 text-center text-[10.5px] font-semibold uppercase tracking-wider text-veyra-muted border-r last:border-r-0 border-veyra-border/50"
                >
                  {label}
                </div>
              ))}
            </div>

            <div
              className={cn(
                'flex-1 grid grid-cols-7 overflow-y-auto',
                gridDays.length / 7 === 5 ? 'grid-rows-5' : 'grid-rows-6'
              )}
            >
              {gridDays.map((day, idx) => {
                const ymd = toLocalYmd(day);
                const isCurrentMonth = day.getMonth() === cursorDate.getMonth();
                const isToday = ymd === todayYmd;
                const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                const isLastRow = idx >= gridDays.length - 7;
                const dayItems = itemsByDate.get(ymd) || [];
                const visibleItems = dayItems.slice(0, 3);
                const overflowCount = dayItems.length - visibleItems.length;

                return (
                  <div
                    key={ymd}
                    onClick={(e) => openQuickCreateMenu(e, ymd)}
                    className={cn(
                      'group border-r [&:nth-child(7n)]:border-r-0 border-veyra-border/50 p-1.5 sm:p-2 flex flex-col gap-1 min-h-[64px] sm:min-h-[88px] cursor-pointer hover:bg-veyra-elevated/40 transition-colors overflow-hidden',
                      !isLastRow && 'border-b',
                      isWeekend && isCurrentMonth && !isToday && 'bg-white/[0.015]',
                      !isCurrentMonth && 'opacity-35 bg-veyra-canvas/50',
                      isToday && 'bg-accent/[0.06] ring-1 ring-inset ring-accent/35'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          'w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold transition-colors',
                          isToday
                            ? 'bg-accent text-white shadow-xs'
                            : 'text-veyra-text group-hover:bg-veyra-elevated'
                        )}
                      >
                        {day.getDate()}
                      </span>
                      <Plus className="w-3 h-3 text-veyra-muted opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>

                    <div className="space-y-0.5 overflow-hidden">
                      {visibleItems.map((item) => (
                        <button
                          key={`${item.kind}-${item.id}-${item.startMs}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (item.kind === 'event') onSelectEvent?.(item.id);
                            else onSelectReminder?.(item.id);
                          }}
                          className={cn(
                            'w-full text-left px-1.5 py-0.5 rounded-[5px] text-[10.5px] truncate flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-85',
                            item.completed && 'line-through opacity-60'
                          )}
                          style={{
                            backgroundColor: `${item.color}20`,
                            color: item.color,
                            borderLeft: `2px solid ${item.color}`,
                          }}
                        >
                          {item.kind === 'reminder' && (
                            <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                          )}
                          <span className="truncate font-medium">
                            {!item.isAllDay ? `${formatTimeMs(item.startMs, settings.timeFormat24h)} ` : ''}
                            {item.title}
                          </span>
                        </button>
                      ))}
                      {overflowCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCursorDate(day);
                            setViewMode('week');
                          }}
                          className="text-[10px] text-accent font-semibold px-1 hover:underline cursor-pointer"
                        >
                          +{overflowCount} más
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {viewMode === 'week' && (() => {
        const isTodayInWeek = gridDays.some((d) => toLocalYmd(d) === todayYmd);
        const nowTopPx = ((currentHour * 60 + now.getMinutes()) / 60) * WEEK_HOUR_HEIGHT;
        const hasAllDayInWeek = gridDays.some((d) =>
          (itemsByDate.get(toLocalYmd(d)) || []).some((it) => it.isAllDay)
        );
        return (
          <div className="flex-1 flex flex-col overflow-x-auto overflow-y-hidden">
            <div className="min-w-[640px] flex-1 flex flex-col overflow-hidden">
              <div className="grid grid-cols-[60px_repeat(7,1fr)] border-b border-veyra-border bg-veyra-card/40 shrink-0">
                <div className="p-2 border-r border-veyra-border/50" />
                {gridDays.map((day) => {
                  const ymd = toLocalYmd(day);
                  const isToday = ymd === todayYmd;
                  return (
                    <div
                      key={ymd}
                      className={cn(
                        'py-2 px-1 text-center border-r last:border-r-0 border-veyra-border/50 transition-colors',
                        isToday && 'bg-accent/[0.06]'
                      )}
                    >
                      <div
                        className={cn(
                          'text-[10px] uppercase',
                          isToday ? 'text-accent font-semibold' : 'text-veyra-muted'
                        )}
                      >
                        {day.toLocaleDateString('es-ES', { weekday: 'short' })}
                      </div>
                      <div
                        className={cn(
                          'w-6 h-6 mx-auto mt-0.5 rounded-full flex items-center justify-center text-xs font-bold',
                          isToday ? 'bg-accent text-white shadow-xs' : 'text-veyra-text'
                        )}
                      >
                        {day.getDate()}
                      </div>
                    </div>
                  );
                })}
              </div>

              {hasAllDayInWeek && (
                <div className="grid grid-cols-[60px_repeat(7,1fr)] border-b border-veyra-border/70 bg-veyra-card/20 shrink-0">
                  <div className="px-1.5 py-1 text-right text-[9px] text-veyra-subtle border-r border-veyra-border/50 flex items-center justify-end">
                    Todo el día
                  </div>
                  {gridDays.map((day) => {
                    const ymd = toLocalYmd(day);
                    const isToday = ymd === todayYmd;
                    const allDayItems = (itemsByDate.get(ymd) || []).filter((it) => it.isAllDay);
                    return (
                      <div
                        key={`allday-${ymd}`}
                        className={cn(
                          'p-1 border-r last:border-r-0 border-veyra-border/40 space-y-0.5',
                          isToday && 'bg-accent/[0.025]'
                        )}
                      >
                        {allDayItems.map((item) => (
                          <button
                            key={`${item.kind}-${item.id}-${item.startMs}`}
                            type="button"
                            onClick={() => {
                              if (item.kind === 'event') onSelectEvent?.(item.id);
                              else onSelectReminder?.(item.id);
                            }}
                            className={cn(
                              'w-full text-left px-1.5 py-0.5 rounded text-[10px] font-medium truncate cursor-pointer',
                              item.completed && 'line-through opacity-60'
                            )}
                            style={{
                              backgroundColor: `${item.color}22`,
                              color: item.color,
                              borderLeft: `2px solid ${item.color}`,
                            }}
                          >
                            {item.title}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}

              <div ref={weekScrollRef} className="flex-1 overflow-y-auto">
                <div
                  className="grid grid-cols-[60px_repeat(7,1fr)] relative"
                  style={{ height: 24 * WEEK_HOUR_HEIGHT }}
                >
                  {/* Time axis */}
                  <div className="relative border-r border-veyra-border/50 select-none">
                    {hours.map((hour) => {
                      const isCurrentHourRow = isTodayInWeek && hour === currentHour;
                      return (
                        <div
                          key={hour}
                          style={{ height: WEEK_HOUR_HEIGHT }}
                          className="p-1.5 text-right text-[10px] text-veyra-subtle border-b border-veyra-border/40"
                        >
                          <span className={cn(isCurrentHourRow && 'opacity-40')}>
                            {formatHour(hour, settings.timeFormat24h)}
                          </span>
                        </div>
                      );
                    })}
                    {isTodayInWeek && (
                      <span
                        className="pointer-events-none absolute right-1 z-30 -translate-y-1/2 px-1 py-0.5 rounded bg-red-500 text-white text-[9px] font-bold leading-none shadow-sm"
                        style={{ top: nowTopPx }}
                      >
                        {formatTimeMs(now.getTime(), settings.timeFormat24h)}
                      </span>
                    )}
                  </div>

                  {/* Day columns */}
                  {gridDays.map((day) => {
                    const ymd = toLocalYmd(day);
                    const isToday = ymd === todayYmd;
                    const timedItems = (itemsByDate.get(ymd) || []).filter((it) => !it.isAllDay);
                    const positionedItems = layoutWeekDayItems(timedItems, startOfDay(day).getTime());

                    return (
                      <div
                        key={ymd}
                        className={cn(
                          'relative border-r last:border-r-0 border-veyra-border/40',
                          isToday && 'bg-accent/[0.025]'
                        )}
                      >
                        {/* Clickable hour background slots */}
                        {hours.map((hour) => (
                          <div
                            key={`${ymd}-${hour}`}
                            style={{ height: WEEK_HOUR_HEIGHT }}
                            onClick={(e) => openQuickCreateMenu(e, ymd, hour)}
                            className="border-b border-veyra-border/40 hover:bg-veyra-elevated/30 cursor-pointer"
                          />
                        ))}

                        {/* Current time indicator */}
                        {isTodayInWeek && isToday && (
                          <div
                            className="pointer-events-none absolute left-0 right-0 z-20 flex items-center -translate-y-1/2"
                            style={{ top: nowTopPx }}
                          >
                            <span className="w-2.5 h-2.5 rounded-full bg-red-500 -ml-[5px] shadow-[0_0_8px_rgba(239,68,68,0.85)] shrink-0" />
                            <span className="flex-1 h-[2px] bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.5)]" />
                          </div>
                        )}
                        {isTodayInWeek && !isToday && (
                          <div
                            className="pointer-events-none absolute left-0 right-0 z-10 h-px bg-red-500/20 -translate-y-1/2"
                            style={{ top: nowTopPx }}
                          />
                        )}

                        {/* Duration-proportioned timed items */}
                        {positionedItems.map(({ item, topPx, heightPx, col, totalCols }) => {
                          const leftPct = (col / totalCols) * 100;
                          const widthPct = (1 / totalCols) * 100;
                          const showTimeRange = heightPx >= 36 && item.kind === 'event';
                          return (
                            <button
                              key={`${item.kind}-${item.id}-${item.startMs}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (item.kind === 'event') onSelectEvent?.(item.id);
                                else onSelectReminder?.(item.id);
                              }}
                              title={`${item.title} (${formatTimeMs(item.startMs, settings.timeFormat24h)} - ${formatTimeMs(item.endMs, settings.timeFormat24h)})`}
                              className={cn(
                                'absolute z-10 text-left px-1.5 py-1 rounded text-[10.5px] overflow-hidden cursor-pointer flex flex-col justify-start transition-opacity hover:opacity-90',
                                item.completed && 'line-through opacity-60'
                              )}
                              style={{
                                top: topPx + 1,
                                height: heightPx,
                                left: `calc(${leftPct}% + 2px)`,
                                width: `calc(${widthPct}% - 4px)`,
                                backgroundColor: `${item.color}26`,
                                color: item.color,
                                borderLeft: `3px solid ${item.color}`,
                              }}
                            >
                              <span className="font-medium leading-tight truncate w-full">
                                {item.title}
                              </span>
                              {showTimeRange && (
                                <span className="text-[9.5px] opacity-80 leading-tight truncate w-full mt-0.5">
                                  {formatTimeMs(item.startMs, settings.timeFormat24h)} –{' '}
                                  {formatTimeMs(item.endMs, settings.timeFormat24h)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Quick-Create Popover (Evento vs Recordatorio) */}
      {quickCreateMenu && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setQuickCreateMenu(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ left: quickCreateMenu.x, top: quickCreateMenu.y }}
            className="fixed z-50 w-48 rounded-xl border border-veyra-border bg-veyra-card/95 backdrop-blur-md shadow-xl p-1.5 space-y-1 origin-top-left animate-[veyra-alert-scale-in_160ms_cubic-bezier(0.16,1,0.3,1)_both]"
          >
            <div className="px-2 py-1 text-[10.5px] font-semibold text-veyra-muted border-b border-veyra-border/60 flex items-center justify-between">
              <span className="capitalize">
                {new Date(`${quickCreateMenu.dateYmd}T12:00:00`).toLocaleDateString('es-ES', {
                  day: 'numeric',
                  month: 'short',
                })}
                {quickCreateMenu.hour !== undefined
                  ? ` · ${formatHour(quickCreateMenu.hour, settings.timeFormat24h)}`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const { dateYmd, hour } = quickCreateMenu;
                setQuickCreateMenu(null);
                openNewEventAt(dateYmd, hour);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-veyra-text hover:bg-accent/15 hover:text-accent transition-colors cursor-pointer"
            >
              <CalendarIcon className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>Nuevo evento</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const { dateYmd, hour } = quickCreateMenu;
                setQuickCreateMenu(null);
                openNewReminderAt(dateYmd, hour);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-veyra-text hover:bg-emerald-500/15 hover:text-emerald-400 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Nuevo recordatorio</span>
            </button>
          </div>
        </div>
      )}

      {/* Creation Modals */}
      <EventModal
        isOpen={isEventModalOpen}
        onClose={() => setIsEventModalOpen(false)}
        allNotes={allNotes}
        initialDateStr={modalInitialDate}
        initialTimeStr={modalInitialTime}
        onSave={async (payload) => {
          return await eventsHook?.createEvent(payload);
        }}
      />

      <ReminderModal
        isOpen={isReminderModalOpen}
        onClose={() => setIsReminderModalOpen(false)}
        events={eventsHook?.events}
        initialDateStr={modalInitialDate}
        initialTimeStr={modalInitialTime}
        onSave={async (payload) => {
          return await remindersHook?.createReminder(payload);
        }}
      />
    </div>
  );
};
