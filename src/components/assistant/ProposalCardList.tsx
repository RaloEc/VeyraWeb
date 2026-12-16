import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Loader2,
  Pencil,
  Tag,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { detectEventConflicts } from '../../core/assistant/freeSlots';
import type { AssistantEventInput, QuickAddProposalItem } from '../../core/assistant/types';
import {
  parseLocalDateTimeMs,
  plainTextToHtml,
  type EditableProposalEntry,
} from '../../services/commands/assistantCommands';

const WEEKDAY_SHORT_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function getWeekdayShortLabel(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return WEEKDAY_SHORT_ES[new Date(y, m - 1, d).getDay()] || '';
}

function formatConflictTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export interface ProposalCardListProps {
  entries: EditableProposalEntry[];
  onChangeEntries: React.Dispatch<React.SetStateAction<EditableProposalEntry[]>>;
  onConfirm: () => void | Promise<void>;
  onDiscard: () => void;
  isConfirming?: boolean;
  existingEvents?: AssistantEventInput[];
  variant?: 'modal' | 'sidebar';
  status?: 'pending' | 'confirmed' | 'discarded';
}

export const ProposalCardList: React.FC<ProposalCardListProps> = ({
  entries,
  onChangeEntries,
  onConfirm,
  onDiscard,
  isConfirming = false,
  existingEvents = [],
  variant = 'sidebar',
  status = 'pending',
}) => {
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(
    entries.length === 1 && status === 'pending' ? entries[0].id : null
  );
  const [collapsedGroupKeys, setCollapsedGroupKeys] = useState<Record<string, boolean>>({});
  const [tagDraftById, setTagDraftById] = useState<Record<string, string>>({});

  const isReadOnly = status !== 'pending';
  const selectedEntries = entries.filter((e) => e.selected);

  const conflictsByEntryId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof detectEventConflicts>>();
    if (existingEvents.length === 0 || isReadOnly) return map;

    for (const entry of entries) {
      if (entry.item.action !== 'create_event' || entry.item.data.isAllDay) continue;
      const startMs = parseLocalDateTimeMs(
        entry.item.data.startDate,
        entry.item.data.startTime || '09:00'
      );
      const endMs = Math.max(
        startMs + 30 * 60_000,
        parseLocalDateTimeMs(
          entry.item.data.endDate || entry.item.data.startDate,
          entry.item.data.endTime || '10:00'
        )
      );
      const conflicts = detectEventConflicts(startMs, endMs, existingEvents);
      if (conflicts.length > 0) {
        map.set(entry.id, conflicts);
      }
    }
    return map;
  }, [entries, existingEvents, isReadOnly]);

  const groupedProposals = useMemo(() => {
    type DisplayBlock =
      | { kind: 'single'; entry: EditableProposalEntry }
      | { kind: 'group'; key: string; title: string; entries: EditableProposalEntry[] };

    const eventBuckets = new Map<string, EditableProposalEntry[]>();
    for (const entry of entries) {
      if (entry.item.action === 'create_event') {
        const normKey = `event:${entry.item.data.title.trim().toLowerCase()}`;
        const list = eventBuckets.get(normKey) || [];
        list.push(entry);
        eventBuckets.set(normKey, list);
      }
    }

    const blocks: DisplayBlock[] = [];
    const emittedGroups = new Set<string>();

    for (const entry of entries) {
      if (entry.item.action === 'create_event') {
        const normKey = `event:${entry.item.data.title.trim().toLowerCase()}`;
        const bucket = eventBuckets.get(normKey) || [];
        if (bucket.length > 1) {
          if (!emittedGroups.has(normKey)) {
            emittedGroups.add(normKey);
            blocks.push({
              kind: 'group',
              key: normKey,
              title: entry.item.data.title.trim(),
              entries: bucket,
            });
          }
          continue;
        }
      }
      blocks.push({ kind: 'single', entry });
    }

    return blocks;
  }, [entries]);

  const toggleEntrySelection = (id: string) => {
    if (isReadOnly) return;
    onChangeEntries((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, selected: !entry.selected } : entry))
    );
  };

  const toggleAllEntries = () => {
    if (isReadOnly) return;
    const allSelected = entries.every((e) => e.selected);
    onChangeEntries((prev) => prev.map((e) => ({ ...e, selected: !allSelected })));
  };

  const toggleGroupSelection = (entryIds: string[]) => {
    if (isReadOnly) return;
    const idSet = new Set(entryIds);
    const allSelected = entries.filter((e) => idSet.has(e.id)).every((e) => e.selected);
    onChangeEntries((prev) =>
      prev.map((e) => (idSet.has(e.id) ? { ...e, selected: !allSelected } : e))
    );
  };

  const toggleGroupCollapse = (groupKey: string) => {
    setCollapsedGroupKeys((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const updateEntryItem = (
    id: string,
    updater: (item: QuickAddProposalItem) => QuickAddProposalItem,
    notePlainText?: string
  ) => {
    if (isReadOnly) return;
    onChangeEntries((prev) =>
      prev.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              item: updater(entry.item),
              ...(notePlainText !== undefined ? { notePlainText } : {}),
            }
          : entry
      )
    );
  };

  const addTagToEventEntry = (id: string, rawValue: string) => {
    const candidates = rawValue
      .split(',')
      .map((part) => part.trim().replace(/^#+/, ''))
      .filter(Boolean);

    setTagDraftById((prev) => ({ ...prev, [id]: '' }));
    if (candidates.length === 0) return;

    updateEntryItem(id, (curr) => {
      if (curr.action !== 'create_event') return curr;
      const existing = Array.isArray(curr.data.tags) ? curr.data.tags : [];
      const nextTags = [...existing];
      for (const candidate of candidates) {
        if (!nextTags.some((t) => t.toLowerCase() === candidate.toLowerCase())) {
          nextTags.push(candidate);
        }
      }
      return { ...curr, data: { ...curr.data, tags: nextTags } };
    });
  };

  const removeTagFromEventEntry = (id: string, tagToRemove: string) => {
    updateEntryItem(id, (curr) => {
      if (curr.action !== 'create_event') return curr;
      const existing = Array.isArray(curr.data.tags) ? curr.data.tags : [];
      return { ...curr, data: { ...curr.data, tags: existing.filter((t) => t !== tagToRemove) } };
    });
  };

  const renderEntryCard = (entry: EditableProposalEntry, idx: number, nestedInGroup = false) => {
    const { id, selected, item } = entry;
    const isExpanded = !isReadOnly && expandedEntryId === id;
    const entryConflicts = conflictsByEntryId.get(id) || [];

    const typeBadge =
      item.action === 'create_reminder'
        ? { label: 'Recordatorio', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' }
        : item.action === 'create_event'
          ? { label: 'Evento', cls: 'bg-blue-500/15 text-blue-300 border-blue-500/30' }
          : { label: 'Nota', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };

    const recurrenceLabel =
      (item.action === 'create_event' || item.action === 'create_reminder') &&
      item.data.recurrence &&
      item.data.recurrence !== 'none'
        ? item.data.recurrence === 'weekly'
          ? 'Semanal'
          : item.data.recurrence === 'weekdays'
            ? 'Lun-Vie'
            : item.data.recurrence === 'daily'
              ? 'Diario'
              : item.data.recurrence === 'monthly'
                ? 'Mensual'
                : 'Anual'
        : null;

    const weekdayShort =
      item.action === 'create_event' ? getWeekdayShortLabel(item.data.startDate) : '';

    const summaryMeta =
      item.action === 'create_reminder'
        ? `${item.data.date} • ${item.data.time || '09:00'}`
        : item.action === 'create_event'
          ? `${item.data.startDate} • ${
              item.data.isAllDay
                ? 'Todo el día'
                : `${item.data.startTime || '09:00'} - ${item.data.endTime || '10:00'}`
            }${recurrenceLabel ? ` • ${recurrenceLabel}` : ''}`
          : 'Nota';

    return (
      <div
        key={id}
        style={nestedInGroup ? undefined : { animationDelay: `${Math.min(idx * 45, 360)}ms` }}
        className={cn(
          'rounded-xl border transition-all duration-200',
          nestedInGroup
            ? selected
              ? 'bg-veyra-canvas/55 border-veyra-border/70 hover:border-accent/40'
              : 'bg-veyra-canvas/25 border-veyra-border/40 opacity-55'
            : selected
              ? 'bg-veyra-card border-veyra-border hover:border-accent/40'
              : 'bg-veyra-card/40 border-veyra-border/50 opacity-55'
        )}
      >
        <div className="px-2.5 py-2 flex items-center gap-2">
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => toggleEntrySelection(id)}
              aria-label={selected ? 'Deseleccionar elemento' : 'Seleccionar elemento'}
              className={cn(
                'w-4.5 h-4.5 min-w-[18px] min-h-[18px] rounded-md border flex items-center justify-center transition-colors cursor-pointer shrink-0',
                selected
                  ? 'bg-accent border-accent text-white'
                  : 'border-veyra-border bg-veyra-canvas/60 hover:border-veyra-muted'
              )}
            >
              {selected && <Check className="w-3 h-3" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => !isReadOnly && setExpandedEntryId(isExpanded ? null : id)}
            className={cn('flex-1 min-w-0 text-left', !isReadOnly && 'cursor-pointer')}
          >
            {nestedInGroup ? (
              <div className="flex items-center gap-1.5 min-w-0">
                {weekdayShort && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-accent/15 text-accent border border-accent/25 shrink-0">
                    {weekdayShort}
                  </span>
                )}
                <span className="text-[11px] text-veyra-text font-medium truncate">
                  {summaryMeta}
                  {item.action === 'create_event' && item.data.location
                    ? ` • ${item.data.location}`
                    : ''}
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={cn(
                      'text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0',
                      typeBadge.cls
                    )}
                  >
                    {typeBadge.label}
                  </span>
                  <span className="text-xs font-semibold text-veyra-text truncate">
                    {item.data.title || 'Sin título'}
                  </span>
                </div>
                <div className="text-[11px] text-veyra-muted truncate mt-0.5">
                  {summaryMeta}
                  {item.action === 'create_event' && item.data.location
                    ? ` • ${item.data.location}`
                    : ''}
                </div>
              </>
            )}

            {entryConflicts.length > 0 && (
              <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] text-amber-300">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  Choca con {entryConflicts[0].title} ({formatConflictTime(entryConflicts[0].startTimeMs)} -{' '}
                  {formatConflictTime(entryConflicts[0].endTimeMs)})
                </span>
              </div>
            )}
          </button>

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setExpandedEntryId(isExpanded ? null : id)}
              title={isExpanded ? 'Ocultar edición' : 'Editar'}
              className={cn(
                'w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0',
                isExpanded
                  ? 'bg-accent/20 text-accent'
                  : 'text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated'
              )}
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 transition-transform duration-200" />
              ) : (
                <Pencil className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>

        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          )}
        >
          <div className="overflow-hidden">
            <div className="px-2.5 pb-2.5 pt-1.5 border-t border-veyra-border/60 space-y-2 text-xs">
              <div className={cn(item.action === 'create_event' && 'grid grid-cols-1 sm:grid-cols-12 gap-2')}>
                <div className={cn(item.action === 'create_event' && 'sm:col-span-7')}>
                  <label className="block text-[10px] text-veyra-muted mb-0.5">Título</label>
                  <input
                    type="text"
                    value={item.data.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateEntryItem(id, (curr) => ({
                        ...curr,
                        data: { ...curr.data, title: val },
                      } as QuickAddProposalItem));
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60"
                  />
                </div>

                {item.action === 'create_event' && (
                  <div className="sm:col-span-5">
                    <label className="flex items-center gap-1 text-[10px] text-veyra-muted mb-0.5">
                      <Tag className="w-2.5 h-2.5" />
                      <span>Etiquetas (#)</span>
                    </label>
                    <div className="min-h-[30px] px-2 py-1 rounded-lg bg-veyra-canvas/80 border border-veyra-border focus-within:border-accent/60 flex flex-wrap items-center gap-1">
                      {(item.data.tags || []).map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-veyra-elevated border border-accent/30 text-[10.5px] font-mono text-veyra-text/90"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() => removeTagFromEventEntry(id, tag)}
                            aria-label={`Quitar etiqueta ${tag}`}
                            className="text-veyra-muted hover:text-rose-400 cursor-pointer transition-colors"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={tagDraftById[id] || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.includes(',')) {
                            addTagToEventEntry(id, val);
                          } else {
                            setTagDraftById((prev) => ({ ...prev, [id]: val }));
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTagToEventEntry(id, tagDraftById[id] || '');
                          } else if (
                            e.key === 'Backspace' &&
                            !(tagDraftById[id] || '') &&
                            item.data.tags &&
                            item.data.tags.length > 0
                          ) {
                            removeTagFromEventEntry(id, item.data.tags[item.data.tags.length - 1]);
                          }
                        }}
                        onBlur={() => {
                          if ((tagDraftById[id] || '').trim()) {
                            addTagToEventEntry(id, tagDraftById[id] || '');
                          }
                        }}
                        placeholder={item.data.tags?.length ? '+ tag' : 'clase, examen...'}
                        className="flex-1 min-w-[60px] bg-transparent text-[11px] text-veyra-text placeholder:text-veyra-subtle focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {item.action === 'create_reminder' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-veyra-muted mb-0.5">Fecha</label>
                      <input
                        type="date"
                        value={item.data.date}
                        onChange={(e) =>
                          updateEntryItem(id, (curr) =>
                            curr.action === 'create_reminder'
                              ? { ...curr, data: { ...curr.data, date: e.target.value } }
                              : curr
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-veyra-muted mb-0.5">Hora</label>
                      <input
                        type="time"
                        value={item.data.time || '09:00'}
                        onChange={(e) =>
                          updateEntryItem(id, (curr) =>
                            curr.action === 'create_reminder'
                              ? { ...curr, data: { ...curr.data, time: e.target.value } }
                              : curr
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-veyra-muted mb-0.5">Prioridad</label>
                      <select
                        value={item.data.priority === 'critical' ? 'critical' : 'normal'}
                        onChange={(e) =>
                          updateEntryItem(id, (curr) =>
                            curr.action === 'create_reminder'
                              ? {
                                  ...curr,
                                  data: {
                                    ...curr.data,
                                    priority: e.target.value === 'critical' ? 'critical' : 'normal',
                                  },
                                }
                              : curr
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60"
                      >
                        <option value="normal">Normal</option>
                        <option value="critical">Crítico</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-veyra-muted mb-0.5">Repetición</label>
                      <select
                        value={item.data.recurrence || 'none'}
                        onChange={(e) =>
                          updateEntryItem(id, (curr) =>
                            curr.action === 'create_reminder'
                              ? {
                                  ...curr,
                                  data: {
                                    ...curr.data,
                                    recurrence: e.target.value as any,
                                  },
                                }
                              : curr
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60"
                      >
                        <option value="none">No repetir</option>
                        <option value="daily">Diario</option>
                        <option value="weekly">Semanal</option>
                        <option value="monthly">Mensual</option>
                        <option value="yearly">Anual</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {item.action === 'create_event' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-veyra-muted mb-0.5">Fecha</label>
                      <input
                        type="date"
                        value={item.data.startDate}
                        onChange={(e) =>
                          updateEntryItem(id, (curr) =>
                            curr.action === 'create_event'
                              ? {
                                  ...curr,
                                  data: {
                                    ...curr.data,
                                    startDate: e.target.value,
                                    endDate: e.target.value,
                                  },
                                }
                              : curr
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-veyra-muted mb-0.5">Inicio</label>
                      <input
                        type="time"
                        disabled={Boolean(item.data.isAllDay)}
                        value={item.data.startTime || '09:00'}
                        onChange={(e) =>
                          updateEntryItem(id, (curr) =>
                            curr.action === 'create_event'
                              ? { ...curr, data: { ...curr.data, startTime: e.target.value } }
                              : curr
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-veyra-muted mb-0.5">Fin</label>
                      <input
                        type="time"
                        disabled={Boolean(item.data.isAllDay)}
                        value={item.data.endTime || '10:00'}
                        onChange={(e) =>
                          updateEntryItem(id, (curr) =>
                            curr.action === 'create_event'
                              ? { ...curr, data: { ...curr.data, endTime: e.target.value } }
                              : curr
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60 disabled:opacity-50"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-veyra-muted mb-0.5">Ubicación / Aula</label>
                      <input
                        type="text"
                        value={item.data.location || ''}
                        onChange={(e) =>
                          updateEntryItem(id, (curr) =>
                            curr.action === 'create_event'
                              ? { ...curr, data: { ...curr.data, location: e.target.value } }
                              : curr
                          )
                        }
                        placeholder="Opcional"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-veyra-muted mb-0.5">Descripción</label>
                      <input
                        type="text"
                        value={item.data.description || ''}
                        onChange={(e) =>
                          updateEntryItem(id, (curr) =>
                            curr.action === 'create_event'
                              ? { ...curr, data: { ...curr.data, description: e.target.value } }
                              : curr
                          )
                        }
                        placeholder="Opcional"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60"
                      />
                    </div>
                  </div>
                </>
              )}

              {item.action === 'create_note' && (
                <div>
                  <label className="block text-[10px] text-veyra-muted mb-0.5">Contenido</label>
                  <textarea
                    rows={4}
                    value={entry.notePlainText ?? ''}
                    onChange={(e) => {
                      const plain = e.target.value;
                      updateEntryItem(
                        id,
                        (curr) =>
                          curr.action === 'create_note'
                            ? { ...curr, data: { ...curr.data, contentHtml: plainTextToHtml(plain) } }
                            : curr,
                        plain
                      );
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-veyra-canvas/80 border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent/60 resize-y"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (entries.length === 0) return null;

  return (
    <div className="p-3 rounded-2xl bg-veyra-elevated/90 border border-accent/30 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-accent">
          {status === 'confirmed'
            ? 'Propuesta confirmada'
            : status === 'discarded'
              ? 'Propuesta descartada'
              : entries.length > 1
                ? `${entries.length} elementos detectados`
                : 'Propuesta lista para confirmar'}
        </div>
        {!isReadOnly && entries.length > 1 && (
          <button
            type="button"
            onClick={toggleAllEntries}
            className="text-[11px] font-medium text-veyra-muted hover:text-veyra-text cursor-pointer transition-colors"
          >
            {selectedEntries.length === entries.length ? 'Deseleccionar todo' : 'Seleccionar todo'}
          </button>
        )}
      </div>

      <div className="space-y-2">
        {groupedProposals.map((block, idx) => {
          if (block.kind === 'single') {
            return renderEntryCard(block.entry, idx, false);
          }

          const groupIds = block.entries.map((e) => e.id);
          const selectedInGroup = block.entries.filter((e) => e.selected).length;
          const allGroupSelected = selectedInGroup === block.entries.length;
          const someGroupSelected = selectedInGroup > 0 && !allGroupSelected;
          const isGroupCollapsed = Boolean(collapsedGroupKeys[block.key]);
          const weekdayChips = block.entries
            .map((e) =>
              e.item.action === 'create_event' ? getWeekdayShortLabel(e.item.data.startDate) : ''
            )
            .filter(Boolean);

          return (
            <div
              key={block.key}
              className="rounded-xl border border-veyra-border bg-veyra-card transition-all duration-200"
            >
              <div className="px-2.5 py-2 flex items-center gap-2">
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => toggleGroupSelection(groupIds)}
                    aria-label={allGroupSelected ? 'Deseleccionar grupo' : 'Seleccionar grupo'}
                    className={cn(
                      'w-4.5 h-4.5 min-w-[18px] min-h-[18px] rounded-md border flex items-center justify-center transition-colors cursor-pointer shrink-0',
                      allGroupSelected
                        ? 'bg-accent border-accent text-white'
                        : someGroupSelected
                          ? 'bg-accent/25 border-accent text-accent'
                          : 'border-veyra-border bg-veyra-canvas/60 hover:border-veyra-muted'
                    )}
                  >
                    {(allGroupSelected || someGroupSelected) && <Check className="w-3 h-3" />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleGroupCollapse(block.key)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0 bg-blue-500/15 text-blue-300 border-blue-500/30">
                      {block.entries.length} días/sem
                    </span>
                    <span className="text-xs font-semibold text-veyra-text truncate">
                      {block.title || 'Sin título'}
                    </span>
                  </div>
                  <div className="text-[11px] text-veyra-muted truncate mt-0.5">
                    {weekdayChips.join(', ')} • {selectedInGroup}/{block.entries.length} seleccionados
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleGroupCollapse(block.key)}
                  title={isGroupCollapsed ? 'Expandir sesiones' : 'Contraer sesiones'}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer shrink-0"
                >
                  <ChevronDown
                    className={cn(
                      'w-3.5 h-3.5 transition-transform duration-200',
                      isGroupCollapsed && '-rotate-90'
                    )}
                  />
                </button>
              </div>

              <div
                className={cn(
                  'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
                  !isGroupCollapsed ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                )}
              >
                <div className="overflow-hidden">
                  <div className="px-2 pb-2 pt-0.5 space-y-1.5 border-t border-veyra-border/50">
                    {block.entries.map((subEntry, subIdx) => renderEntryCard(subEntry, subIdx, true))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {!isReadOnly && (
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onDiscard}
            className={cn(
              'px-3 py-1.5 text-xs font-medium text-veyra-muted hover:text-veyra-text cursor-pointer transition-colors',
              variant === 'sidebar' ? 'rounded-lg' : 'rounded-full'
            )}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isConfirming || selectedEntries.length === 0}
            onClick={onConfirm}
            className={cn(
              'flex items-center gap-1.5 px-3.5 py-1.5 bg-accent text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50 transition-opacity',
              variant === 'sidebar' ? 'rounded-lg' : 'rounded-full'
            )}
          >
            {isConfirming ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>
              {entries.length > 1 ? `Confirmar (${selectedEntries.length})` : 'Confirmar'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
