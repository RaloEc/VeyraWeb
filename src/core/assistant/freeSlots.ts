import {
  expandOccurrences,
  getZonedDateParts,
  makeZonedDateMs,
} from './recurrence.ts';
import type {
  AssistantEventInput,
  AssistantReminderInput,
  EventConflict,
  FreeSlot,
  PendingCounts,
} from './types.ts';

export interface ComputeFreeSlotsOptions {
  windowStartHour?: number;
  windowEndHour?: number;
  minSlotMinutes?: number;
  nowMs?: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseYmdParts(ymd: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
  };
}

function formatHHmmInZone(epochMs: number, timezone: string): string {
  const parts = getZonedDateParts(new Date(epochMs), timezone);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

/**
 * Calcula los huecos libres de un día específico (YYYY-MM-DD) en la zona horaria dada.
 * Los eventos de día completo (`is_all_day`) no bloquean horas y se devuelven aparte.
 */
export function computeFreeSlots(
  events: AssistantEventInput[],
  targetDateYmd: string,
  timezone: string,
  options: ComputeFreeSlotsOptions = {}
): { slots: FreeSlot[]; allDayTitles: string[] } {
  const parts = parseYmdParts(targetDateYmd);
  if (!parts) return { slots: [], allDayTitles: [] };

  const windowStartHour = options.windowStartHour ?? 7;
  const windowEndHour = options.windowEndHour ?? 22;
  const minSlotMinutes = options.minSlotMinutes ?? 30;

  const dayStartMs = makeZonedDateMs(parts.year, parts.month, parts.day, 0, 0, 0, timezone);
  const dayEndMs = makeZonedDateMs(parts.year, parts.month, parts.day, 23, 59, 59, timezone);

  let windowStartMs = makeZonedDateMs(
    parts.year,
    parts.month,
    parts.day,
    windowStartHour,
    0,
    0,
    timezone
  );
  const windowEndMs = makeZonedDateMs(
    parts.year,
    parts.month,
    parts.day,
    windowEndHour,
    0,
    0,
    timezone
  );

  if (typeof options.nowMs === 'number' && options.nowMs > windowStartMs && options.nowMs < windowEndMs) {
    // Redondear hacia arriba al siguiente bloque de 5 minutos si es hoy
    const rounded = Math.ceil(options.nowMs / (5 * 60_000)) * (5 * 60_000);
    windowStartMs = Math.max(windowStartMs, rounded);
  }

  if (windowStartMs >= windowEndMs) {
    return { slots: [], allDayTitles: [] };
  }

  const busyIntervals: Array<{ start: number; end: number }> = [];
  const allDayTitles: string[] = [];

  for (const ev of events) {
    if (ev.deleted === 1) continue;

    const occurrences = expandOccurrences(
      {
        id: ev.id,
        start_time_ms: Number(ev.start_time_ms),
        end_time_ms: Number(ev.end_time_ms),
        is_all_day: ev.is_all_day,
        all_day_date: ev.all_day_date,
        timezone: ev.timezone,
        repeat_rule: ev.repeat_rule,
        recurrence_rule: ev.recurrence_rule,
      },
      new Date(dayStartMs),
      new Date(dayEndMs)
    );

    for (const occ of occurrences) {
      if (occ.isAllDay) {
        if (occ.occurrenceDate === targetDateYmd && !allDayTitles.includes(ev.title)) {
          allDayTitles.push(ev.title);
        }
        continue;
      }

      const clampedStart = Math.max(windowStartMs, occ.startTimeMs);
      const clampedEnd = Math.min(windowEndMs, occ.endTimeMs);
      if (clampedEnd > clampedStart) {
        busyIntervals.push({ start: clampedStart, end: clampedEnd });
      }
    }
  }

  busyIntervals.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: Array<{ start: number; end: number }> = [];
  for (const interval of busyIntervals) {
    const prev = merged[merged.length - 1];
    if (!prev || interval.start > prev.end) {
      merged.push({ ...interval });
    } else if (interval.end > prev.end) {
      prev.end = interval.end;
    }
  }

  const slots: FreeSlot[] = [];
  let cursor = windowStartMs;

  for (const block of merged) {
    if (block.start > cursor) {
      const durationMinutes = Math.floor((block.start - cursor) / 60_000);
      if (durationMinutes >= minSlotMinutes) {
        slots.push({
          dateYmd: targetDateYmd,
          startTimeMs: cursor,
          endTimeMs: block.start,
          startHHmm: formatHHmmInZone(cursor, timezone),
          endHHmm: formatHHmmInZone(block.start, timezone),
          durationMinutes,
        });
      }
    }
    if (block.end > cursor) {
      cursor = block.end;
    }
  }

  if (windowEndMs > cursor) {
    const durationMinutes = Math.floor((windowEndMs - cursor) / 60_000);
    if (durationMinutes >= minSlotMinutes) {
      slots.push({
        dateYmd: targetDateYmd,
        startTimeMs: cursor,
        endTimeMs: windowEndMs,
        startHHmm: formatHHmmInZone(cursor, timezone),
        endHHmm: formatHHmmInZone(windowEndMs, timezone),
        durationMinutes,
      });
    }
  }

  return { slots, allDayTitles };
}

/**
 * Detecta choques horarios de un evento propuesto contra eventos existentes (incluyendo recurrentes).
 */
export function detectEventConflicts(
  proposedStartMs: number,
  proposedEndMs: number,
  existingEvents: AssistantEventInput[],
  options: { includeAllDay?: boolean; excludeEventId?: string } = {}
): EventConflict[] {
  if (!Number.isFinite(proposedStartMs) || !Number.isFinite(proposedEndMs) || proposedEndMs <= proposedStartMs) {
    return [];
  }

  const rangeStart = new Date(proposedStartMs - 24 * 60 * 60_000);
  const rangeEnd = new Date(proposedEndMs + 24 * 60 * 60_000);
  const conflicts: EventConflict[] = [];

  for (const ev of existingEvents) {
    if (ev.deleted === 1) continue;
    if (options.excludeEventId && ev.id === options.excludeEventId) continue;

    const occurrences = expandOccurrences(
      {
        id: ev.id,
        start_time_ms: Number(ev.start_time_ms),
        end_time_ms: Number(ev.end_time_ms),
        is_all_day: ev.is_all_day,
        all_day_date: ev.all_day_date,
        timezone: ev.timezone,
        repeat_rule: ev.repeat_rule,
        recurrence_rule: ev.recurrence_rule,
      },
      rangeStart,
      rangeEnd
    );

    for (const occ of occurrences) {
      if (occ.isAllDay && !options.includeAllDay) continue;
      if (occ.startTimeMs < proposedEndMs && occ.endTimeMs > proposedStartMs) {
        conflicts.push({
          eventId: ev.id,
          title: ev.title,
          startTimeMs: occ.startTimeMs,
          endTimeMs: occ.endTimeMs,
        });
      }
    }
  }

  return conflicts.sort((a, b) => a.startTimeMs - b.startTimeMs);
}

/**
 * Calcula conteos deterministas de recordatorios pendientes, vencidos y para hoy.
 */
export function computePendingCounts(
  reminders: AssistantReminderInput[],
  nowMs: number,
  timezone: string
): PendingCounts {
  const nowParts = getZonedDateParts(new Date(nowMs), timezone);
  const todayStartMs = makeZonedDateMs(nowParts.year, nowParts.month, nowParts.day, 0, 0, 0, timezone);
  const todayEndMs = makeZonedDateMs(nowParts.year, nowParts.month, nowParts.day, 23, 59, 59, timezone);

  let pendingTotal = 0;
  let overdueTotal = 0;
  let dueTodayTotal = 0;

  for (const r of reminders) {
    if (r.deleted === 1 || r.status === 'completed') continue;
    const effectiveMs =
      r.snooze_until_ms && r.snooze_until_ms > 0 ? Number(r.snooze_until_ms) : Number(r.due_date_ms);
    if (!Number.isFinite(effectiveMs) || effectiveMs <= 0) continue;

    pendingTotal++;
    if (effectiveMs < nowMs) {
      overdueTotal++;
    }
    if (effectiveMs >= todayStartMs && effectiveMs <= todayEndMs) {
      dueTodayTotal++;
    }
  }

  return { pendingTotal, overdueTotal, dueTodayTotal };
}
