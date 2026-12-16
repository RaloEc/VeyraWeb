import { supabase, supabaseUrl, supabaseAnonKey } from '../supabase';
import { toast } from '../toast';
import { localDB } from '../db/local-db';
import { trackUsage } from '../../services/telemetryService';
import {
  buildAssistantContext,
  formatHistoryWithResolvedReferences,
} from '../../core/assistant/contextBuilder';
import { buildAssistantSystemPrompt } from '../../core/assistant/prompt';
import { parseAndValidateAssistantResponse } from '../../core/assistant/validator';
import type {
  AssistantEnvelope,
  AssistantEventInput,
  AssistantFolderInput,
  AssistantHistoryMessage,
  AssistantNoteInput,
  AssistantReminderInput,
} from '../../core/assistant/types';
import { QuickAddAiError, type QuickAddAttachment } from './ai-quick-add-service';

export interface SendAssistantMessageParams {
  userId: string;
  text?: string;
  attachments?: QuickAddAttachment[];
  history?: AssistantHistoryMessage[];
  events: AssistantEventInput[];
  reminders: AssistantReminderInput[];
  notes: AssistantNoteInput[];
  folders?: AssistantFolderInput[];
  includeSharedReminders?: boolean;
}

export interface SendAssistantMessageResult {
  envelope: AssistantEnvelope;
  inputTokens: number;
  outputTokens: number;
  usage?: any;
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 3.8));
}

export async function sendAssistantMessage(
  params: SendAssistantMessageParams
): Promise<SendAssistantMessageResult> {
  const { data: sessionData } = await supabase.auth.getSession();
  const authToken = sessionData.session?.access_token;
  if (!authToken) {
    throw new Error('Tu sesión expiró o no tienes autorización. Inicia sesión nuevamente.');
  }

  const clientTimezone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  })();

  const hasAttachments = Boolean(params.attachments && params.attachments.length > 0);
  const hasAudioAttachment = Boolean(
    params.attachments?.some((att) => att.mimeType.startsWith('audio/'))
  );

  // Cargar tags e item_tags locales para enriquecer deep context por #hashtag / clase
  const [tags, itemTags] = await Promise.all([
    localDB.tags.where('user_id').equals(params.userId).toArray().catch(() => []),
    localDB.item_tags.where('user_id').equals(params.userId).toArray().catch(() => []),
  ]);

  const nowMs = Date.now();
  const ctx = buildAssistantContext({
    userMessage: params.text || '',
    events: params.events,
    reminders: params.reminders,
    notes: params.notes,
    folders: params.folders,
    tags,
    itemTags,
    timezone: clientTimezone,
    nowMs,
    minimalForAttachment: hasAttachments,
    includeSharedReminders: params.includeSharedReminders ?? true,
  });

  const systemPrompt = buildAssistantSystemPrompt({
    snapshotBlock: ctx.snapshotBlock,
    timezone: clientTimezone,
    nowMs,
  });

  // Limitar historial a los últimos 8 mensajes con alias resueltos a títulos reales
  const recentHistory = (params.history || []).slice(-8);
  const historyLines = formatHistoryWithResolvedReferences(recentHistory);

  const currentText = (params.text || '').trim();
  const defaultAttachmentPrompt = hasAudioAttachment
    ? 'Escucha el audio adjunto, transcríbelo internamente y responde o extrae el recordatorio, evento o nota correspondiente.'
    : 'Analiza el archivo adjunto y responde o extrae el recordatorio, evento o nota correspondiente.';

  const userInputText =
    historyLines.length > 0
      ? [
          'Historial de conversación reciente:',
          ...historyLines,
          '',
          'Nuevo mensaje del usuario:',
          currentText || defaultAttachmentPrompt,
        ].join('\n')
      : currentText || defaultAttachmentPrompt;

  const estimatedInputTokens = estimateTokens(systemPrompt) + estimateTokens(userInputText);

  // Sin reintento automático en 503/timeout porque el backend descuenta créditos antes de invocar Gemini
  const timeoutMs = hasAttachments ? 65_000 : 45_000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/ai`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        action: hasAttachments ? 'generateMultimodal' : 'generateStructured',
        model: 'gemini-2.5-flash',
        systemPrompt,
        timezone: clientTimezone,
        input: {
          text: userInputText,
          attachments: (params.attachments || []).map((att) => ({
            mimeType: att.mimeType,
            base64Data: att.data,
          })),
        },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      let serverDetail = '';
      let serverCode: string | undefined;
      let serverUsage: any;
      try {
        const errJson = await response.json();
        serverDetail = typeof errJson?.error === 'string' ? errJson.error : '';
        serverCode = typeof errJson?.code === 'string' ? errJson.code : undefined;
        serverUsage = errJson?.usage;
      } catch {
        // ignore
      }

      if (response.status === 401) {
        throw new Error('Tu sesión expiró o no tienes autorización. Inicia sesión nuevamente.');
      }
      if (
        serverCode === 'AI_QUOTA_EXCEEDED' ||
        serverCode === 'AI_MULTIMODAL_LIMIT' ||
        serverCode === 'PRO_REQUIRED'
      ) {
        throw new QuickAddAiError(
          serverDetail || 'Has alcanzado el límite de uso de IA de tu plan.',
          serverCode,
          serverUsage
        );
      }
      if (response.status === 429) {
        throw new Error('Límite temporal de consultas alcanzado. Espera unos segundos.');
      }
      if (response.status === 503) {
        throw new Error('El servicio de IA está saturado temporalmente. Intenta de nuevo en unos segundos.');
      }
      throw new Error(`No se pudo procesar con IA (${response.status}).`);
    }

    const json = await response.json();

    if (json?.usage?.warning_80pct && json?.usage?.tier !== 'pro') {
      toast.info(`Has usado ${json.usage.daily_used} de ${json.usage.daily_limit} créditos de IA hoy.`);
    }

    let rawModelOutput: unknown = json;
    if (json?.structured && typeof json.structured === 'object') {
      rawModelOutput =
        typeof json.structured.rawText === 'string' ? json.structured.rawText : json.structured;
    } else if (typeof json?.text === 'string') {
      rawModelOutput = json.text;
    } else if (typeof json?.output === 'string') {
      rawModelOutput = json.output;
    } else if (typeof json?.data === 'string') {
      rawModelOutput = json.data;
    }

    const envelope = parseAndValidateAssistantResponse(rawModelOutput, ctx.aliasMap);
    const serializedOutput =
      typeof rawModelOutput === 'string' ? rawModelOutput : JSON.stringify(rawModelOutput);

    const inputTokens =
      typeof json?.usage?.input_tokens === 'number'
        ? json.usage.input_tokens
        : estimatedInputTokens;
    const outputTokens =
      typeof json?.usage?.output_tokens === 'number'
        ? json.usage.output_tokens
        : estimateTokens(serializedOutput);

    trackUsage(hasAttachments ? 'ai_multimodal' : 'ai_assistant', 'ai_request', {
      tokens: inputTokens + outputTokens,
    });

    return {
      envelope,
      inputTokens,
      outputTokens,
      usage: json?.usage,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err?.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado al conectar con Index IA.');
    }
    throw err instanceof Error ? err : new Error(String(err));
  }
}
