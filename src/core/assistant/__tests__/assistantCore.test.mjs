import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFreeSlots,
  detectEventConflicts,
  computePendingCounts,
} from '../freeSlots.ts';
import {
  buildAssistantContext,
  formatHistoryWithResolvedReferences,
} from '../contextBuilder.ts';
import { buildAssistantSystemPrompt } from '../prompt.ts';
import {
  isValidCalendarDate,
  isValidHHmm,
  parseAndValidateAssistantResponse,
  normalizeQuickAddProposal,
} from '../validator.ts';
import { makeZonedDateMs } from '../recurrence.ts';

const TZ = 'America/Guayaquil'; // UTC-5 sin DST

test('computeFreeSlots maneja día vacío, solapamientos y eventos all-day sin bloquear horas', () => {
  const day = '2026-12-16';
  const events = [
    {
      id: 'ev-allday',
      title: 'Feriado Local',
      start_time_ms: makeZonedDateMs(2026, 12, 16, 0, 0, 0, TZ),
      end_time_ms: makeZonedDateMs(2026, 12, 16, 23, 59, 59, TZ),
      is_all_day: true,
      all_day_date: day,
      timezone: TZ,
      deleted: 0,
    },
    {
      id: 'ev-1',
      title: 'Clase A',
      start_time_ms: makeZonedDateMs(2026, 12, 16, 9, 0, 0, TZ),
      end_time_ms: makeZonedDateMs(2026, 12, 16, 11, 0, 0, TZ),
      timezone: TZ,
      deleted: 0,
    },
    {
      id: 'ev-2',
      title: 'Reunión solapada',
      start_time_ms: makeZonedDateMs(2026, 12, 16, 10, 30, 0, TZ),
      end_time_ms: makeZonedDateMs(2026, 12, 16, 12, 0, 0, TZ),
      timezone: TZ,
      deleted: 0,
    },
  ];

  const { slots, allDayTitles } = computeFreeSlots(events, day, TZ, {
    windowStartHour: 7,
    windowEndHour: 22,
    minSlotMinutes: 30,
  });

  assert.deepEqual(allDayTitles, ['Feriado Local']);
  assert.equal(slots.length, 2);
  assert.equal(slots[0].startHHmm, '07:00');
  assert.equal(slots[0].endHHmm, '09:00');
  assert.equal(slots[0].durationMinutes, 120);
  assert.equal(slots[1].startHHmm, '12:00');
  assert.equal(slots[1].endHHmm, '22:00');
  assert.equal(slots[1].durationMinutes, 600);
});

test('detectEventConflicts detecta choques con eventos recurrentes y respeta adyacentes', () => {
  const existing = [
    {
      id: 'ev-weekly',
      title: 'Base de Datos',
      start_time_ms: makeZonedDateMs(2026, 12, 7, 18, 0, 0, TZ), // Lunes
      end_time_ms: makeZonedDateMs(2026, 12, 7, 20, 0, 0, TZ),
      timezone: TZ,
      recurrence_rule: JSON.stringify({ type: 'weekly', interval: 1, by_weekday: [1] }),
      deleted: 0,
    },
  ];

  // Lunes siguiente 19:00-21:00 -> choca
  const clash = detectEventConflicts(
    makeZonedDateMs(2026, 12, 14, 19, 0, 0, TZ),
    makeZonedDateMs(2026, 12, 14, 21, 0, 0, TZ),
    existing
  );
  assert.equal(clash.length, 1);
  assert.equal(clash[0].eventId, 'ev-weekly');

  // Lunes siguiente 20:00-21:00 -> adyacente, no choca
  const adjacent = detectEventConflicts(
    makeZonedDateMs(2026, 12, 14, 20, 0, 0, TZ),
    makeZonedDateMs(2026, 12, 14, 21, 0, 0, TZ),
    existing
  );
  assert.equal(adjacent.length, 0);
});

test('computePendingCounts calcula pendientes, vencidos y hoy de forma determinista', () => {
  const nowMs = makeZonedDateMs(2026, 12, 15, 14, 0, 0, TZ);
  const reminders = [
    { id: 'r1', title: 'Vencido ayer', due_date_ms: makeZonedDateMs(2026, 12, 14, 10, 0, 0, TZ), status: 'pending', deleted: 0 },
    { id: 'r2', title: 'Hoy más tarde', due_date_ms: makeZonedDateMs(2026, 12, 15, 18, 0, 0, TZ), status: 'pending', deleted: 0 },
    { id: 'r3', title: 'Completado', due_date_ms: makeZonedDateMs(2026, 12, 15, 9, 0, 0, TZ), status: 'completed', deleted: 0 },
  ];
  const counts = computePendingCounts(reminders, nowMs, TZ);
  assert.deepEqual(counts, { pendingTotal: 2, overdueTotal: 1, dueTodayTotal: 1 });
});

test('buildAssistantContext aplica topes, marca truncado, delimitadores, shared y deep context sin tildes', () => {
  const nowMs = makeZonedDateMs(2026, 12, 15, 9, 0, 0, TZ);
  const events = Array.from({ length: 70 }, (_, i) => ({
    id: `ev-${i}`,
    title: `Evento ${i}`,
    start_time_ms: nowMs + (i + 1) * 3600_000,
    end_time_ms: nowMs + (i + 2) * 3600_000,
    timezone: TZ,
    deleted: 0,
  }));
  const reminders = [
    {
      id: 'rem-shared',
      title: 'Revisar informe',
      due_date_ms: nowMs + 7200_000,
      status: 'pending',
      deleted: 0,
      is_shared: 1,
      shared_owner_name: 'Ana',
    },
  ];
  const notes = [
    {
      id: 'note-mat',
      title: 'Apuntes de Cálculo',
      content: JSON.stringify({
        isPaginated: true,
        pages: [{ id: 'p1', content: '<p>Derivadas e integrales definidas #calculo</p>' }],
      }),
      updated_at_ms: nowMs - 1000,
      deleted: 0,
    },
  ];
  const tags = [{ id: 'tag-1', name: 'Cálculo', slug: 'calculo' }];
  const itemTags = [{ item_type: 'note', item_id: 'note-mat', tag_id: 'tag-1' }];

  const ctx = buildAssistantContext({
    userMessage: 'Resumen de calculo por favor',
    events,
    reminders,
    notes,
    tags,
    itemTags,
    timezone: TZ,
    nowMs,
  });

  assert.equal(ctx.truncated, true);
  assert.ok(ctx.snapshotBlock.includes('<<<DATOS_DEL_USUARIO_INICIO>>>'));
  assert.ok(ctx.snapshotBlock.includes('<<<DATOS_DEL_USUARIO_FIN>>>'));
  assert.ok(ctx.snapshotBlock.includes('mostrando 50 de 70 ocurrencias'));
  assert.ok(ctx.snapshotBlock.includes('[COMPARTIDO por Ana]'));
  assert.ok(ctx.snapshotBlock.includes('Derivadas e integrales definidas'));
  assert.equal(ctx.aliasMap.get('E1')?.id, 'ev-0');
  assert.equal(ctx.aliasMap.get('R1')?.id, 'rem-shared');

  const prompt = buildAssistantSystemPrompt({ snapshotBlock: ctx.snapshotBlock, timezone: TZ, nowMs });
  assert.ok(!prompt.includes('update_event'));
  assert.ok(!prompt.includes('delete_event'));
  assert.ok(prompt.includes('primera persona'));
});

test('formatHistoryWithResolvedReferences reemplaza alias viejos por títulos reales', () => {
  const lines = formatHistoryWithResolvedReferences([
    { role: 'user', text: '¿Qué tengo hoy?' },
    {
      role: 'assistant',
      text: 'Tienes [E3] a las 17:00.',
      references: [{ type: 'event', id: 'uuid-1', title: 'Marketing' }],
    },
  ]);
  assert.ok(!lines[1].includes('[E3]'));
  assert.ok(lines[1].includes('Marketing'));
});

test('validator valida fechas reales, cruce de medianoche, bloquea modificaciones Fase 1 y limpia alias alucinados', () => {
  assert.equal(isValidCalendarDate('2026-02-31'), false);
  assert.equal(isValidCalendarDate('2025-02-29'), false);
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidHHmm('25:99'), false);
  assert.equal(isValidHHmm('09:30'), true);

  const aliasMap = new Map([
    ['E1', { alias: 'E1', type: 'event', id: 'uuid-e1', title: 'Marketing' }],
  ]);

  // 1. Sobre válido con alias existente + alias alucinado
  const env1 = parseAndValidateAssistantResponse(
    {
      reply: 'Tu clase [E1] es hoy.',
      references: [
        { type: 'event', alias: 'E1' },
        { type: 'event', alias: 'E999' },
      ],
      action: null,
    },
    aliasMap
  );
  assert.equal(env1.references.length, 1);
  assert.equal(env1.references[0].id, 'uuid-e1');
  assert.equal(env1.reply, 'Tu clase [[ref:event:uuid-e1|Marketing]] es hoy.');

  // 2. Acción de modificación bloqueada en Fase 1
  const envMod = parseAndValidateAssistantResponse(
    {
      reply: 'Listo, lo borro.',
      references: [],
      action: { action: 'delete_event', alias: 'E1' },
    },
    aliasMap
  );
  assert.equal(envMod.action, null);

  // 3. Cruce de medianoche y recurrenceEndDate < startDate
  const envEvent = parseAndValidateAssistantResponse({
    reply: 'Evento nocturno preparado.',
    references: [],
    action: {
      action: 'create_event',
      data: {
        title: 'Guardia nocturna',
        startDate: '2026-12-20',
        endDate: '2026-12-20',
        startTime: '22:00',
        endTime: '02:00',
        recurrence: 'weekly',
        recurrenceEndDate: '2026-12-01',
      },
    },
  });
  assert.equal(envEvent.action?.action, 'create_event');
  if (envEvent.action?.action === 'create_event') {
    assert.equal(envEvent.action.data.endDate, '2026-12-21');
    assert.equal(envEvent.action.data.recurrenceEndDate, undefined);
  }

  // 4. Legacy backward-compatible + unknown
  const legacyUnknown = normalizeQuickAddProposal({
    action: 'unknown',
    reason: 'No entendí la fecha.',
  });
  assert.deepEqual(legacyUnknown, { action: 'unknown', reason: 'No entendí la fecha.' });
});
