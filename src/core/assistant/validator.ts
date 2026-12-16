import { formatYmd, getDaysInMonth } from './recurrence.ts';
import type {
  AssistantAliasEntry,
  AssistantEnvelope,
  AssistantReference,
  QuickAddEventData,
  QuickAddNoteData,
  QuickAddProposal,
  QuickAddProposalItem,
  QuickAddReminderData,
} from './types.ts';

const REMINDER_RECURRENCES = new Set(['none', 'daily', 'weekly', 'monthly', 'yearly']);
const EVENT_RECURRENCES = new Set(['none', 'daily', 'weekly', 'weekdays', 'monthly', 'yearly']);
const MODIFICATION_ACTIONS = new Set([
  'update_event',
  'update_reminder',
  'complete_reminder',
  'delete_event',
  'delete_reminder',
  'delete_note',
]);

export function isValidCalendarDate(ymd: unknown): ymd is string {
  if (typeof ymd !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) return false;
  const maxDay = getDaysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

export function isValidHHmm(hhmm: unknown): hhmm is string {
  if (typeof hhmm !== 'string') return false;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return false;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

function normalizeHHmm(hhmm: string): string {
  const [h, m] = hhmm.trim().split(':').map(Number);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function addOneHourHHmm(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const nextHour = (h + 1) % 24;
  return `${String(nextHour).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('La respuesta de la IA no contiene un JSON válido.');
  }
}

function validateReminderData(raw: unknown): QuickAddReminderData | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const title = typeof d.title === 'string' ? d.title.trim() : '';
  if (!title || !isValidCalendarDate(d.date)) return null;

  const time = isValidHHmm(d.time) ? normalizeHHmm(d.time) : '09:00';
  const priority = d.priority === 'critical' ? 'critical' : 'normal';
  const recurrence =
    typeof d.recurrence === 'string' && REMINDER_RECURRENCES.has(d.recurrence)
      ? (d.recurrence as QuickAddReminderData['recurrence'])
      : 'none';
  const description = typeof d.description === 'string' && d.description.trim() ? d.description.trim() : undefined;

  return {
    title,
    date: d.date.trim(),
    time,
    priority,
    recurrence,
    ...(description ? { description } : {}),
  };
}

function validateEventData(raw: unknown): QuickAddEventData | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const title = typeof d.title === 'string' ? d.title.trim() : '';
  if (!title || !isValidCalendarDate(d.startDate)) return null;

  const startDate = d.startDate.trim();
  const isAllDay = Boolean(d.isAllDay);
  const startTime = isAllDay
    ? '00:00'
    : isValidHHmm(d.startTime)
      ? normalizeHHmm(d.startTime)
      : '09:00';
  let endTime = isAllDay
    ? '23:59'
    : isValidHHmm(d.endTime)
      ? normalizeHHmm(d.endTime)
      : addOneHourHHmm(startTime);

  let endDate = isValidCalendarDate(d.endDate) ? d.endDate.trim() : startDate;
  if (endDate < startDate) {
    endDate = startDate;
  }

  // Si cruza medianoche en el mismo día (ej. 22:00 -> 02:00), mover endDate al día siguiente
  if (!isAllDay && endDate === startDate && endTime < startTime) {
    endDate = addDaysYmd(startDate, 1);
  }

  const recurrence =
    typeof d.recurrence === 'string' && EVENT_RECURRENCES.has(d.recurrence)
      ? (d.recurrence as QuickAddEventData['recurrence'])
      : 'none';

  let recurrenceEndDate: string | undefined;
  if (isValidCalendarDate(d.recurrenceEndDate) && d.recurrenceEndDate.trim() >= startDate) {
    recurrenceEndDate = d.recurrenceEndDate.trim();
  }

  const tags = Array.isArray(d.tags)
    ? d.tags.map((t) => String(t).trim().replace(/^#+/, '')).filter(Boolean)
    : undefined;
  const location = typeof d.location === 'string' && d.location.trim() ? d.location.trim() : undefined;
  const description = typeof d.description === 'string' && d.description.trim() ? d.description.trim() : undefined;

  return {
    title,
    startDate,
    endDate,
    startTime,
    endTime,
    isAllDay,
    ...(location ? { location } : {}),
    ...(description ? { description } : {}),
    ...(tags && tags.length > 0 ? { tags } : {}),
    recurrence,
    ...(recurrenceEndDate ? { recurrenceEndDate } : {}),
  };
}

function validateNoteData(raw: unknown): QuickAddNoteData | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const title = typeof d.title === 'string' ? d.title.trim() : '';
  const contentHtml = typeof d.contentHtml === 'string' ? d.contentHtml.trim() : '';
  if (!title || !contentHtml) return null;
  return { title, contentHtml };
}

function validateProposalItem(raw: unknown): QuickAddProposalItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (item.action === 'create_reminder') {
    const data = validateReminderData(item.data);
    return data ? { action: 'create_reminder', data } : null;
  }
  if (item.action === 'create_event') {
    const data = validateEventData(item.data);
    return data ? { action: 'create_event', data } : null;
  }
  if (item.action === 'create_note') {
    const data = validateNoteData(item.data);
    return data ? { action: 'create_note', data } : null;
  }
  return null;
}

function validateAction(raw: unknown): QuickAddProposal | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const actionName = typeof obj.action === 'string' ? obj.action : '';

  // Fase 1: bloquear acciones de modificación inesperadas
  if (MODIFICATION_ACTIONS.has(actionName)) {
    return null;
  }

  if (actionName === 'clarify') {
    const question = typeof obj.question === 'string' ? obj.question.trim() : '';
    return question ? { action: 'clarify', question } : null;
  }

  if (actionName === 'unknown') {
    const reason = typeof obj.reason === 'string' && obj.reason.trim()
      ? obj.reason.trim()
      : 'No se pudo interpretar la solicitud.';
    return { action: 'unknown', reason };
  }

  if (actionName === 'create_batch') {
    if (!Array.isArray(obj.items)) return null;
    const validItems = obj.items
      .map(validateProposalItem)
      .filter((it): it is QuickAddProposalItem => it !== null);
    if (validItems.length === 0) return null;
    return { action: 'create_batch', items: validItems };
  }

  return validateProposalItem(obj);
}

function resolveReferences(
  rawRefs: unknown,
  aliasMap?: Map<string, AssistantAliasEntry>
): AssistantReference[] {
  if (!Array.isArray(rawRefs)) return [];
  const validTypes = new Set(['event', 'reminder', 'note']);
  const seen = new Set<string>();
  const resolved: AssistantReference[] = [];

  for (const r of rawRefs) {
    if (!r || typeof r !== 'object') continue;
    const refObj = r as Record<string, unknown>;
    const type = typeof refObj.type === 'string' ? refObj.type : '';
    const alias = typeof refObj.alias === 'string' ? refObj.alias.trim().toUpperCase() : '';
    if (!validTypes.has(type) || !alias) continue;

    const entry = aliasMap?.get(alias);
    // Si tenemos aliasMap, descartar alias alucinados que no existen en el snapshot
    if (aliasMap && !entry) continue;

    const dedupKey = entry ? `${entry.type}:${entry.id}` : `${type}:${alias}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    resolved.push({
      type: (entry?.type || type) as AssistantReference['type'],
      alias,
      ...(entry ? { id: entry.id, title: entry.title } : {}),
    });
  }

  return resolved;
}

function resolveReplyInlineReferences(
  text: string,
  aliasMap?: Map<string, AssistantAliasEntry>
): string {
  const replaced = text.replace(/\[\[?((?:E|R|N)\d+)\]?\]/gi, (_full, rawAlias: string) => {
    const alias = rawAlias.toUpperCase();
    const entry = aliasMap?.get(alias);
    if (!entry) return '';
    const safeTitle = entry.title.replace(/\]\]/g, '').replace(/\|/g, ' ').trim() || entry.type;
    return `[[ref:${entry.type}:${entry.id}|${safeTitle}]]`;
  });

  return replaced
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Parsea y valida estrictamente la respuesta del modelo.
 * Soporta tanto el sobre nuevo `{ reply, references, action }` como el formato legacy `{ action, ... }`.
 */
export function parseAndValidateAssistantResponse(
  rawInput: unknown,
  aliasMap?: Map<string, AssistantAliasEntry>
): AssistantEnvelope {
  let obj: unknown = rawInput;
  if (typeof rawInput === 'string') {
    obj = extractJsonObject(rawInput);
  }

  if (!obj || typeof obj !== 'object') {
    throw new Error('Respuesta en formato inesperado de la IA.');
  }

  const record = obj as Record<string, unknown>;

  // Caso 1: Formato sobre nuevo ({ reply, references, action })
  if ('reply' in record || 'references' in record) {
    const rawActionObj = record.action;
    const rawActionName =
      rawActionObj && typeof rawActionObj === 'object'
        ? String((rawActionObj as Record<string, unknown>).action || '')
        : '';

    const validatedAction = rawActionObj === null || rawActionObj === undefined
      ? null
      : validateAction(rawActionObj);

    const references = resolveReferences(record.references, aliasMap);
    let reply =
      typeof record.reply === 'string' ? resolveReplyInlineReferences(record.reply, aliasMap) : '';

    if (MODIFICATION_ACTIONS.has(rawActionName) && !reply) {
      reply = 'Por ahora solo puedo consultar tu información o crear nuevos elementos.';
    }

    if (!reply && validatedAction?.action === 'clarify') {
      reply = validatedAction.question;
    }
    if (!reply && validatedAction?.action === 'unknown') {
      reply = validatedAction.reason;
    }
    if (!reply && validatedAction) {
      reply = 'He preparado esta propuesta para que la revises antes de guardar.';
    }
    if (!reply) {
      reply = 'Listo.';
    }

    return {
      reply,
      references,
      action: validatedAction,
    };
  }

  // Caso 2: Formato legacy directo ({ action: 'create_*' | 'clarify' | 'unknown', ... })
  const legacyAction = validateAction(record);
  if (!legacyAction) {
    return {
      reply: 'No se pudo interpretar la solicitud con el formato esperado.',
      references: [],
      action: { action: 'unknown', reason: 'Respuesta sin acción válida.' },
    };
  }

  const fallbackReply =
    legacyAction.action === 'clarify'
      ? legacyAction.question
      : legacyAction.action === 'unknown'
        ? legacyAction.reason
        : 'He preparado esta propuesta para que la revises antes de guardar.';

  return {
    reply: fallbackReply,
    references: [],
    action: legacyAction,
  };
}

/**
 * Adaptador backward-compatible para consumidores legacy que esperan QuickAddProposal.
 */
export function normalizeQuickAddProposal(
  rawInput: unknown,
  aliasMap?: Map<string, AssistantAliasEntry>
): QuickAddProposal {
  const envelope = parseAndValidateAssistantResponse(rawInput, aliasMap);
  if (envelope.action) return envelope.action;
  return {
    action: 'unknown',
    reason: envelope.reply || 'No se pudo interpretar la solicitud.',
  };
}
