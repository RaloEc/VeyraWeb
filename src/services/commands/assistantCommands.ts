import type { QuickAddProposalItem } from '../../core/assistant/types';

export interface SaveReminderCommandInput {
  title: string;
  due_date_ms: number;
  priority?: 1 | 3;
  control_level?: 'normal' | 'critical';
  description?: string;
  repeat_rule?: string | null;
}

export interface SaveEventCommandInput {
  title: string;
  start_time_ms: number;
  end_time_ms: number;
  is_all_day?: boolean;
  all_day_date?: string | null;
  location?: string;
  description?: string;
  tags?: string[] | null;
  repeat_rule?: string | null;
  recurrence_rule?: string | null;
}

export interface AssistantDomainCommands {
  createReminder: (payload: SaveReminderCommandInput) => Promise<unknown>;
  createEvent: (payload: SaveEventCommandInput) => Promise<unknown>;
  createNote: (title: string, contentHtml?: string) => Promise<unknown>;
}

export interface EditableProposalEntry {
  id: string;
  selected: boolean;
  item: QuickAddProposalItem;
  notePlainText?: string;
}

export function parseLocalDateTimeMs(dateStr: string, timeStr: string, fallbackOffsetHours = 1): number {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = /^\d{1,2}:\d{2}$/.test(timeStr) ? timeStr.split(':').map(Number) : [9, 0];
    return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0).getTime();
  }
  return Date.now() + fallbackOffsetHours * 3600000;
}

export function htmlToPlainText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function plainTextToHtml(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const lines = escaped.split(/\r?\n/);
  return lines.map((line) => (line.trim() ? `<p>${line}</p>` : '<p></p>')).join('');
}

export function addWeeksToYmd(dateStr: string, weeks: number): string {
  const baseMs = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? parseLocalDateTimeMs(dateStr, '12:00')
    : Date.now();
  const target = new Date(baseMs + weeks * 7 * 86400000);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildEventRecurrenceRuleJson(
  recurrence: string | undefined,
  startMs: number,
  until?: string,
  weekdaysOverride?: number[]
): string | null {
  if (!recurrence || recurrence === 'none') return null;
  const cleanUntil = until && /^\d{4}-\d{2}-\d{2}$/.test(until.trim()) ? until.trim() : undefined;
  const weekday = new Date(startMs).getDay();
  const byWeekday =
    weekdaysOverride && weekdaysOverride.length > 0
      ? Array.from(new Set(weekdaysOverride)).sort((a, b) => a - b)
      : [weekday];

  const ruleObj: Record<string, unknown> =
    recurrence === 'weekly'
      ? { type: 'weekly', interval: 1, by_weekday: byWeekday }
      : recurrence === 'weekdays'
        ? { type: 'weekdays' }
        : { type: recurrence, interval: 1 };

  if (cleanUntil) {
    ruleObj.until = cleanUntil;
  }
  return JSON.stringify(ruleObj);
}

export function normalizeProposalItemForUI(item: QuickAddProposalItem): QuickAddProposalItem {
  if (item.action !== 'create_event') return item;
  const isClassTag =
    Array.isArray(item.data.tags) &&
    item.data.tags.some((t) => String(t).toLowerCase().includes('clase'));
  if (!isClassTag) return item;

  const recurrence = item.data.recurrence || 'weekly';
  const recurrenceEndDate =
    item.data.recurrenceEndDate ||
    (recurrence !== 'none' ? addWeeksToYmd(item.data.startDate, 16) : undefined);

  return {
    ...item,
    data: {
      ...item.data,
      recurrence,
      recurrenceEndDate,
    },
  };
}

export function buildProposalEntries(items: QuickAddProposalItem[]): EditableProposalEntry[] {
  return items.map(normalizeProposalItemForUI).map((item, idx) => ({
    id: `proposal-${Date.now()}-${idx}`,
    selected: true,
    item,
    notePlainText: item.action === 'create_note' ? htmlToPlainText(item.data.contentHtml) : undefined,
  }));
}

async function executeSingleItem(
  item: QuickAddProposalItem,
  commands: AssistantDomainCommands,
  weekdaysOverride?: number[]
): Promise<void> {
  if (item.action === 'create_reminder') {
    const dueMs = parseLocalDateTimeMs(item.data.date, item.data.time || '09:00');
    const isCrit = item.data.priority === 'critical';
    const reminderRepeatRule =
      item.data.recurrence && item.data.recurrence !== 'none'
        ? JSON.stringify({ type: item.data.recurrence, interval: 1 })
        : null;
    await commands.createReminder({
      title: item.data.title,
      due_date_ms: dueMs,
      priority: isCrit ? 3 : 1,
      control_level: isCrit ? 'critical' : 'normal',
      description: item.data.description,
      repeat_rule: reminderRepeatRule,
    });
    return;
  }

  if (item.action === 'create_event') {
    const startMs = parseLocalDateTimeMs(
      item.data.startDate,
      item.data.isAllDay ? '00:00' : item.data.startTime || '09:00'
    );
    const endMs = item.data.isAllDay
      ? parseLocalDateTimeMs(item.data.endDate || item.data.startDate, '23:59')
      : Math.max(
          startMs + 30 * 60000,
          parseLocalDateTimeMs(
            item.data.endDate || item.data.startDate,
            item.data.endTime || '10:00'
          )
        );
    const recurrenceRule = buildEventRecurrenceRuleJson(
      item.data.recurrence,
      startMs,
      item.data.recurrenceEndDate,
      weekdaysOverride
    );
    await commands.createEvent({
      title: item.data.title,
      start_time_ms: startMs,
      end_time_ms: endMs,
      is_all_day: Boolean(item.data.isAllDay),
      all_day_date: item.data.isAllDay ? item.data.startDate : null,
      location: item.data.location,
      description: item.data.description,
      tags: item.data.tags && item.data.tags.length > 0 ? item.data.tags : null,
      repeat_rule: recurrenceRule,
      recurrence_rule: recurrenceRule,
    });
    return;
  }

  if (item.action === 'create_note') {
    await commands.createNote(item.data.title, item.data.contentHtml);
  }
}

/**
 * Ejecuta las propuestas seleccionadas a través de los comandos de dominio,
 * fusionando eventos semanales idénticos (mismo título, horario, ubicación y descripción) en un evento multi-día.
 */
export async function executeConfirmedProposals(
  selectedEntries: EditableProposalEntry[],
  commands: AssistantDomainCommands
): Promise<{ savedCount: number; summaryLabel: string }> {
  const weeklyMergeBuckets = new Map<string, EditableProposalEntry[]>();
  const passthroughEntries: EditableProposalEntry[] = [];

  for (const entry of selectedEntries) {
    if (entry.item.action === 'create_event' && entry.item.data.recurrence === 'weekly') {
      const d = entry.item.data;
      const mergeKey = [
        d.title.trim().toLowerCase(),
        d.isAllDay ? 'allday' : `${d.startTime || '09:00'}-${d.endTime || '10:00'}`,
        (d.location || '').trim().toLowerCase(),
        (d.description || '').trim().toLowerCase(),
      ].join('|');
      const list = weeklyMergeBuckets.get(mergeKey) || [];
      list.push(entry);
      weeklyMergeBuckets.set(mergeKey, list);
    } else {
      passthroughEntries.push(entry);
    }
  }

  let savedCount = 0;

  for (const bucket of weeklyMergeBuckets.values()) {
    if (bucket.length === 1) {
      await executeSingleItem(bucket[0].item, commands);
      savedCount++;
    } else {
      const sorted = [...bucket].sort((a, b) => {
        const aDate = a.item.action === 'create_event' ? a.item.data.startDate : '';
        const bDate = b.item.action === 'create_event' ? b.item.data.startDate : '';
        return aDate.localeCompare(bDate);
      });
      const weekdays = sorted.map((e) => {
        const dStr = e.item.action === 'create_event' ? e.item.data.startDate : '';
        const ms = parseLocalDateTimeMs(dStr, '12:00');
        return new Date(ms).getDay();
      });
      const maxEndDate = sorted.reduce<string | undefined>((acc, e) => {
        const end = e.item.action === 'create_event' ? e.item.data.recurrenceEndDate : undefined;
        if (!end) return acc;
        return !acc || end > acc ? end : acc;
      }, undefined);
      const mergedItem: QuickAddProposalItem =
        sorted[0].item.action === 'create_event'
          ? {
              ...sorted[0].item,
              data: {
                ...sorted[0].item.data,
                ...(maxEndDate ? { recurrenceEndDate: maxEndDate } : {}),
              },
            }
          : sorted[0].item;
      await executeSingleItem(mergedItem, commands, weekdays);
      savedCount++;
    }
  }

  for (const entry of passthroughEntries) {
    await executeSingleItem(entry.item, commands);
    savedCount++;
  }

  let summaryLabel = `${savedCount} elementos creados con Index`;
  if (savedCount === 1 && selectedEntries[0]) {
    const only = selectedEntries[0].item;
    summaryLabel =
      only.action === 'create_reminder'
        ? 'Recordatorio creado'
        : only.action === 'create_event'
          ? 'Evento creado'
          : 'Nota creada';
  }

  return { savedCount, summaryLabel };
}
