import { useState, useEffect, useCallback } from 'react';
import { localDB, type UserTemplateRecord } from '../../../lib/db/local-db';
import { syncEngine } from '../../../lib/sync/syncEngine';
import { trackUsage } from '../../../services/telemetryService';
import {
  NOTE_TEMPLATES,
  parseTemplateContentPayload,
  serializeTemplateContentPayload,
  type NoteTemplate,
  type TemplateType,
  type TemplateCategory,
} from './templatesData';
import {
  type A4HeaderFooterConfig,
  type A4ZoneSlots,
  ensureConfigImagesUploaded,
  hasMeaningfulA4HeaderFooter,
} from '../components/A4HeaderFooterTypes';

function escapePreviewHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildZonePreviewBar(
  slots: A4ZoneSlots | undefined,
  label: string
): string {
  if (!slots) return '';
  const hasImg = Boolean(slots.logoUrl) || (Array.isArray(slots.images) && slots.images.length > 0);
  const left = slots.left?.trim() ? escapePreviewHtml(slots.left.trim()) : hasImg && slots.logoAlign !== 'center' && slots.logoAlign !== 'right' ? '[Imagen]' : '';
  const center = slots.center?.trim() ? escapePreviewHtml(slots.center.trim()) : hasImg && slots.logoAlign === 'center' ? '[Imagen]' : '';
  const right = slots.right?.trim() ? escapePreviewHtml(slots.right.trim()) : hasImg && slots.logoAlign === 'right' ? '[Imagen]' : '';
  if (!left && !center && !right && !hasImg) return '';
  return `<div class="grid grid-cols-3 gap-1 text-[9px] text-slate-500 dark:text-zinc-400 px-1.5 py-1 bg-slate-50 dark:bg-zinc-800/70 rounded" title="${label}">
    <div class="truncate text-left">${left || '&nbsp;'}</div>
    <div class="truncate text-center">${center || '&nbsp;'}</div>
    <div class="truncate text-right">${right || '&nbsp;'}</div>
  </div>`;
}

export const CATEGORY_LABELS: Record<TemplateCategory, string> = {
  academico: 'Académico',
  analisis: 'Análisis',
  organizacion: 'Organización',
  gestion: 'Gestión',
  trabajo: 'Trabajo',
  personal: 'Personal',
};

function formatCustomTemplate(record: UserTemplateRecord): NoteTemplate {
  const categoryKey = (record.category as TemplateCategory) || 'personal';
  const categoryLabel = CATEGORY_LABELS[categoryKey] || 'Personal';
  const parsed = parseTemplateContentPayload(record.content || '');
  const html = parsed.html;
  const a4HeaderFooterConfig =
    record.type === 'page' && hasMeaningfulA4HeaderFooter(parsed.a4HeaderFooterConfig)
      ? parsed.a4HeaderFooterConfig
      : undefined;

  const headerBar = a4HeaderFooterConfig
    ? buildZonePreviewBar(a4HeaderFooterConfig.headerSlots, 'Encabezado') ||
      buildZonePreviewBar(a4HeaderFooterConfig.firstPageHeaderSlots, 'Encabezado') ||
      (a4HeaderFooterConfig.headerPreset !== 'none'
        ? `<div class="text-[9px] text-slate-500 dark:text-zinc-400 px-1.5 py-0.5 bg-slate-50 dark:bg-zinc-800/70 rounded">Encabezado configurado</div>`
        : '')
    : '';
  const footerBar = a4HeaderFooterConfig
    ? buildZonePreviewBar(a4HeaderFooterConfig.footerSlots, 'Pie de página') ||
      buildZonePreviewBar(a4HeaderFooterConfig.firstPageFooterSlots, 'Pie de página') ||
      (a4HeaderFooterConfig.footerPreset !== 'none'
        ? `<div class="text-[9px] text-slate-500 dark:text-zinc-400 px-1.5 py-0.5 bg-slate-50 dark:bg-zinc-800/70 rounded">Pie de página configurado</div>`
        : '')
    : '';

  return {
    id: record.id,
    title: record.title,
    category: categoryKey,
    categoryLabel,
    type: record.type,
    description: record.description || 'Plantilla personalizada guardada por el usuario.',
    iconName: (record.icon_name as any) || (record.type === 'page' ? 'file-text' : 'table'),
    previewHtml: `
      <div class="border border-slate-300 dark:border-zinc-700 rounded p-3 text-[11px] bg-white dark:bg-zinc-900 overflow-hidden max-h-48 overflow-y-auto space-y-2">
        ${headerBar ? `<div class="border-b border-dashed border-slate-200 dark:border-zinc-700 pb-1.5">${headerBar}</div>` : ''}
        <div>
          <div class="font-semibold text-slate-800 dark:text-zinc-200 mb-1">${escapePreviewHtml(record.title)}</div>
          <div class="text-slate-600 dark:text-zinc-400 prose prose-sm dark:prose-invert">
            ${html}
          </div>
        </div>
        ${footerBar ? `<div class="border-t border-dashed border-slate-200 dark:border-zinc-700 pt-1.5">${footerBar}</div>` : ''}
      </div>
    `,
    getContent: () => html,
    a4HeaderFooterConfig,
    isCustom: true,
  };
}

export function useTemplates(currentUserId?: string) {
  const [customTemplates, setCustomTemplates] = useState<NoteTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadTemplates = useCallback(async () => {
    try {
      if (!currentUserId) {
        setCustomTemplates([]);
        setIsLoading(false);
        return;
      }

      const records = await localDB.note_templates
        .where('user_id')
        .equals(currentUserId)
        .filter((t) => !t.deleted)
        .reverse()
        .sortBy('last_modified_ms');

      const formatted = records.map(formatCustomTemplate);
      setCustomTemplates(formatted);
    } catch (err) {
      console.error('[useTemplates] Error cargando plantillas:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    let isMounted = true;
    if (!currentUserId) {
      return;
    }

    localDB.note_templates
      .where('user_id')
      .equals(currentUserId)
      .filter((t) => !t.deleted)
      .reverse()
      .sortBy('last_modified_ms')
      .then((records) => {
        if (isMounted) {
          setCustomTemplates(records.map(formatCustomTemplate));
          setIsLoading(false);
        }
      })
      .catch((err) => {
        console.error('[useTemplates] Error cargando plantillas:', err);
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [currentUserId]);

  const saveCustomTemplate = useCallback(
    async (params: {
      title: string;
      description?: string;
      category?: TemplateCategory;
      type: TemplateType;
      content: string;
      iconName?: string;
      a4HeaderFooterConfig?: A4HeaderFooterConfig | null;
      sourceNoteId?: string;
    }) => {
      if (!currentUserId) throw new Error('Usuario no autenticado');

      let serializedContent = params.content;
      if (params.type === 'page' && hasMeaningfulA4HeaderFooter(params.a4HeaderFooterConfig)) {
        const uploadedHfConfig = await ensureConfigImagesUploaded(
          params.a4HeaderFooterConfig!,
          params.sourceNoteId
        );
        serializedContent = serializeTemplateContentPayload(params.content, uploadedHfConfig);
      }

      const now = Date.now();
      const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `tpl_${now}_${Math.random().toString(36).substring(2, 9)}`;

      const newRecord: UserTemplateRecord = {
        id,
        user_id: currentUserId,
        title: params.title.trim() || 'Plantilla sin título',
        description: params.description?.trim() || '',
        category: params.category || 'personal',
        type: params.type,
        content: serializedContent,
        icon_name: params.iconName || (params.type === 'page' ? 'file-text' : 'table'),
        created_at: new Date(now).toISOString(),
        updated_at: new Date(now).toISOString(),
        last_modified_ms: now,
        deleted: 0,
      };

      await localDB.note_templates.put(newRecord);
      await syncEngine.enqueue('note_templates', 'upsert', id, newRecord, now);

      await loadTemplates();
      trackUsage('templates', 'create');
      return newRecord;
    },
    [currentUserId, loadTemplates]
  );

  const deleteCustomTemplate = useCallback(
    async (templateId: string) => {
      const now = Date.now();
      const existing = await localDB.note_templates.get(templateId);
      if (!existing) return;

      const updated = {
        ...existing,
        deleted: 1,
        last_modified_ms: now,
        updated_at: new Date(now).toISOString(),
      };

      await localDB.note_templates.put(updated);
      await syncEngine.enqueue('note_templates', 'delete', templateId, null, now);

      await loadTemplates();
    },
    [loadTemplates]
  );

  const allTemplates: NoteTemplate[] = [
    ...NOTE_TEMPLATES,
    ...customTemplates,
  ];

  return {
    allTemplates,
    systemTemplates: NOTE_TEMPLATES,
    customTemplates,
    isLoading,
    saveCustomTemplate,
    deleteCustomTemplate,
    reloadTemplates: loadTemplates,
  };
}
