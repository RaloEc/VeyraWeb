import { useState, useEffect, useCallback } from 'react';
import {
  localDB,
  type AssistantMessageRecord,
  type AssistantThreadRecord,
} from '../lib/db/local-db';
import { syncEngine } from '../lib/sync/syncEngine';
import { supabase } from '../lib/supabase';
import { sendAssistantMessage } from '../lib/ai/assistant-service';
import { QuickAddAiError, type QuickAddAttachment } from '../lib/ai/ai-quick-add-service';
import { useSubscription } from '../context/SubscriptionContext';
import { toast } from '../lib/toast';
import {
  buildProposalEntries,
  executeConfirmedProposals,
  type AssistantDomainCommands,
  type EditableProposalEntry,
} from '../services/commands/assistantCommands';
import type {
  AssistantEventInput,
  AssistantFolderInput,
  AssistantHistoryMessage,
  AssistantNoteInput,
  AssistantReminderInput,
  QuickAddProposal,
} from '../core/assistant/types';

export interface UseAssistantChatParams {
  userId?: string;
  events: AssistantEventInput[];
  reminders: AssistantReminderInput[];
  notes: AssistantNoteInput[];
  folders?: AssistantFolderInput[];
  commands: AssistantDomainCommands;
}

export interface FailedAssistantMessage {
  text: string;
  attachment?: {
    name: string;
    kind: 'image' | 'audio' | 'file';
    attachment: QuickAddAttachment;
  } | null;
  error: string;
}

const RETENTION_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

function proposalToItems(proposal: QuickAddProposal | null): EditableProposalEntry[] {
  if (!proposal || proposal.action === 'clarify' || proposal.action === 'unknown') return [];
  const items = proposal.action === 'create_batch' ? proposal.items : [proposal];
  return buildProposalEntries(items);
}

export function useAssistantChat({
  userId,
  events,
  reminders,
  notes,
  folders,
  commands,
}: UseAssistantChatParams) {
  const { refresh: refreshSubscription, openUpgradeModal } = useSubscription();
  const [threads, setThreads] = useState<AssistantThreadRecord[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AssistantMessageRecord[]>([]);
  const [pendingEntriesByMsgId, setPendingEntriesByMsgId] = useState<
    Record<string, EditableProposalEntry[]>
  >({});
  const [isSending, setIsSending] = useState(false);
  const [confirmingMsgId, setConfirmingMsgId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedByMsgId, setFailedByMsgId] = useState<Record<string, FailedAssistantMessage>>({});

  // Cargar hilos locales (y último hilo activo)
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const cutoff = Date.now() - RETENTION_DAYS_MS;

    localDB.assistant_threads
      .where('user_id')
      .equals(userId)
      .filter((t) => t.deleted === 0 && t.updated_at_ms >= cutoff)
      .toArray()
      .then((list) => {
        if (!active) return;
        const sorted = list.sort((a, b) => b.updated_at_ms - a.updated_at_ms);
        setThreads(sorted);
        setActiveThreadId((prev) => prev || sorted[0]?.id || null);
      })
      .catch((err) => {
        console.warn('[useAssistantChat] Error cargando hilos:', err);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  // Cargar mensajes del hilo activo
  useEffect(() => {
    if (!userId || !activeThreadId) {
      setMessages([]);
      setPendingEntriesByMsgId({});
      return;
    }
    let active = true;

    localDB.assistant_messages
      .where('thread_id')
      .equals(activeThreadId)
      .filter((m) => m.deleted === 0)
      .toArray()
      .then((list) => {
        if (!active) return;
        const sorted = list.sort((a, b) => a.created_at_ms - b.created_at_ms).slice(-500);
        setMessages(sorted);

        const initialEntries: Record<string, EditableProposalEntry[]> = {};
        for (const msg of sorted) {
          if (msg.proposal_json && (msg.proposal_status === 'pending' || msg.proposal_status)) {
            const entries = proposalToItems(msg.proposal_json as QuickAddProposal);
            if (entries.length > 0) {
              initialEntries[msg.id] = entries;
            }
          }
        }
        setPendingEntriesByMsgId(initialEntries);
      })
      .catch((err) => {
        console.warn('[useAssistantChat] Error cargando mensajes:', err);
      });

    return () => {
      active = false;
    };
  }, [userId, activeThreadId]);

  const startNewThread = useCallback(() => {
    setActiveThreadId(null);
    setMessages([]);
    setPendingEntriesByMsgId({});
    setFailedByMsgId({});
    setErrorMsg(null);
  }, []);

  const deleteAllHistory = useCallback(async () => {
    if (!userId) return;
    try {
      await Promise.all([
        localDB.assistant_messages.where('user_id').equals(userId).delete(),
        localDB.assistant_threads.where('user_id').equals(userId).delete(),
      ]);
      if (syncEngine.isOnline()) {
        await supabase.rpc('delete_assistant_history');
      }
      setThreads([]);
      setActiveThreadId(null);
      setMessages([]);
      setPendingEntriesByMsgId({});
      setFailedByMsgId({});
      setErrorMsg(null);
      toast.success('Historial del asistente eliminado.');
    } catch (err) {
      console.warn('[useAssistantChat] Error borrando historial:', err);
      toast.error('No se pudo eliminar todo el historial.');
    }
  }, [userId]);

  const executeModelTurn = useCallback(
    async (params: {
      userMsgId: string;
      threadId: string;
      cleanText: string;
      att: FailedAssistantMessage['attachment'];
      historyForModel: AssistantHistoryMessage[];
    }) => {
      if (!userId) return false;
      const { userMsgId, threadId, cleanText, att, historyForModel } = params;
      try {
        const result = await sendAssistantMessage({
          userId,
          text: cleanText,
          attachments: att ? [att.attachment] : undefined,
          history: historyForModel,
          events,
          reminders,
          notes,
          folders,
        });
        void refreshSubscription();

        setFailedByMsgId((prev) => {
          if (!(userMsgId in prev)) return prev;
          const next = { ...prev };
          delete next[userMsgId];
          return next;
        });

        const replyMs = Date.now();
        const assistantMsgId = crypto.randomUUID();

        const persistedRefs = result.envelope.references
          .filter((r) => Boolean(r.id))
          .map((r) => ({
            type: r.type,
            id: r.id!,
            ...(r.title ? { title: r.title } : {}),
          }));

        const proposal =
          result.envelope.action &&
          result.envelope.action.action !== 'clarify' &&
          result.envelope.action.action !== 'unknown'
            ? result.envelope.action
            : null;

        const assistantMsg: AssistantMessageRecord = {
          id: assistantMsgId,
          thread_id: threadId,
          user_id: userId,
          role: 'assistant',
          content: result.envelope.reply,
          references_json: persistedRefs,
          proposal_json: proposal,
          proposal_status: proposal ? 'pending' : null,
          attachment_meta: null,
          input_tokens: result.inputTokens,
          output_tokens: result.outputTokens,
          created_at_ms: replyMs,
          last_modified_ms: replyMs,
          deleted: 0,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        if (proposal) {
          const entries = proposalToItems(proposal);
          if (entries.length > 0) {
            setPendingEntriesByMsgId((prev) => ({ ...prev, [assistantMsgId]: entries }));
          }
        }

        await localDB.assistant_messages.put(assistantMsg);
        await syncEngine.enqueue('assistant_messages', 'upsert', assistantMsgId, assistantMsg, replyMs);

        await localDB.assistant_threads.update(threadId, {
          updated_at_ms: replyMs,
          last_modified_ms: replyMs,
        });
        const updatedThread = await localDB.assistant_threads.get(threadId);
        if (updatedThread) {
          setThreads((prev) =>
            [updatedThread, ...prev.filter((t) => t.id !== threadId)].sort(
              (a, b) => b.updated_at_ms - a.updated_at_ms
            )
          );
          await syncEngine.enqueue('assistant_threads', 'upsert', threadId, updatedThread, replyMs);
        }

        return true;
      } catch (err: any) {
        if (err instanceof QuickAddAiError) {
          void refreshSubscription();
          const usageLabel =
            err.code === 'AI_MULTIMODAL_LIMIT' && err.usage
              ? `${err.usage.multimodal_used ?? 0} / ${err.usage.multimodal_limit ?? 3} análisis multimodales este mes`
              : err.usage?.daily_limit
                ? `${err.usage.daily_used ?? 0} / ${err.usage.daily_limit} créditos hoy`
                : undefined;
          openUpgradeModal({
            feature: err.code === 'AI_MULTIMODAL_LIMIT' ? 'ai_multimodal' : 'ai_credits',
            title:
              err.code === 'AI_MULTIMODAL_LIMIT'
                ? 'Pruebas multimodales agotadas este mes'
                : 'Límite de créditos de IA alcanzado',
            description: err.message,
            usageLabel,
          });
        }
        const message = err?.message || 'Error al procesar con Index IA.';
        setErrorMsg(message);
        setFailedByMsgId((prev) => ({
          ...prev,
          [userMsgId]: { text: cleanText, attachment: att, error: message },
        }));
        return false;
      }
    },
    [
      userId,
      events,
      reminders,
      notes,
      folders,
      refreshSubscription,
      openUpgradeModal,
    ]
  );

  const sendMessage = useCallback(
    async (params: {
      text?: string;
      attachment?: {
        name: string;
        kind: 'image' | 'audio' | 'file';
        attachment: QuickAddAttachment;
      } | null;
    }) => {
      if (!userId) return false;
      const cleanText = (params.text || '').trim();
      const att = params.attachment || null;
      if (!cleanText && !att) return false;

      setIsSending(true);
      setErrorMsg(null);
      const nowMs = Date.now();

      let threadId = activeThreadId;
      let createdThread: AssistantThreadRecord | null = null;

      if (!threadId) {
        threadId = crypto.randomUUID();
        const titleSource = cleanText || att?.name || 'Nueva conversación';
        createdThread = {
          id: threadId,
          user_id: userId,
          title: titleSource.slice(0, 60),
          created_at_ms: nowMs,
          updated_at_ms: nowMs,
          last_modified_ms: nowMs,
          deleted: 0,
        };
        setThreads((prev) => [createdThread!, ...prev]);
        setActiveThreadId(threadId);
        await localDB.assistant_threads.put(createdThread);
        await syncEngine.enqueue('assistant_threads', 'upsert', threadId, createdThread, nowMs);
      }

      const userMsgId = crypto.randomUUID();
      const userMsg: AssistantMessageRecord = {
        id: userMsgId,
        thread_id: threadId,
        user_id: userId,
        role: 'user',
        content: cleanText || (att?.kind === 'audio' ? 'Audio de voz' : `Adjunto: ${att?.name}`),
        references_json: [],
        proposal_json: null,
        proposal_status: null,
        attachment_meta: att ? { kind: att.kind, name: att.name } : null,
        input_tokens: null,
        output_tokens: null,
        created_at_ms: nowMs,
        last_modified_ms: nowMs,
        deleted: 0,
      };

      const historyForModel: AssistantHistoryMessage[] = messages.slice(-8).map((m) => ({
        role: m.role,
        text: m.content,
        references: m.references_json,
      }));

      setMessages((prev) => [...prev, userMsg]);
      await localDB.assistant_messages.put(userMsg);
      await syncEngine.enqueue('assistant_messages', 'upsert', userMsgId, userMsg, nowMs);

      try {
        return await executeModelTurn({
          userMsgId,
          threadId,
          cleanText,
          att,
          historyForModel,
        });
      } finally {
        setIsSending(false);
      }
    },
    [userId, activeThreadId, messages, executeModelTurn]
  );

  const retryMessage = useCallback(
    async (userMsgId: string) => {
      if (!userId || isSending) return false;
      const failed = failedByMsgId[userMsgId];
      const msgIdx = messages.findIndex((m) => m.id === userMsgId);
      const targetMsg = msgIdx >= 0 ? messages[msgIdx] : null;
      if (!targetMsg) return false;

      const historyForModel: AssistantHistoryMessage[] = messages
        .slice(Math.max(0, msgIdx - 8), msgIdx)
        .map((m) => ({
          role: m.role,
          text: m.content,
          references: m.references_json,
        }));

      setIsSending(true);
      setErrorMsg(null);
      try {
        return await executeModelTurn({
          userMsgId,
          threadId: targetMsg.thread_id,
          cleanText: failed ? failed.text : targetMsg.content,
          att: failed?.attachment ?? null,
          historyForModel,
        });
      } finally {
        setIsSending(false);
      }
    },
    [userId, isSending, failedByMsgId, messages, executeModelTurn]
  );

  const updateProposalEntries = useCallback(
    (msgId: string, updater: React.SetStateAction<EditableProposalEntry[]>) => {
      setPendingEntriesByMsgId((prev) => {
        const current = prev[msgId] || [];
        const next = typeof updater === 'function' ? updater(current) : updater;
        return { ...prev, [msgId]: next };
      });
    },
    []
  );

  const confirmMessageProposal = useCallback(
    async (msgId: string) => {
      const entries = (pendingEntriesByMsgId[msgId] || []).filter((e) => e.selected);
      if (entries.length === 0) return;
      setConfirmingMsgId(msgId);
      try {
        const { summaryLabel } = await executeConfirmedProposals(entries, commands);
        const nowMs = Date.now();
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, proposal_status: 'confirmed', last_modified_ms: nowMs } : m))
        );
        await localDB.assistant_messages.update(msgId, {
          proposal_status: 'confirmed',
          last_modified_ms: nowMs,
        });
        const updated = await localDB.assistant_messages.get(msgId);
        if (updated) {
          await syncEngine.enqueue('assistant_messages', 'upsert', msgId, updated, nowMs);
        }
        toast.success(summaryLabel);
      } catch (err: any) {
        toast.error(err?.message || 'Error al guardar la propuesta.');
      } finally {
        setConfirmingMsgId(null);
      }
    },
    [pendingEntriesByMsgId, commands]
  );

  const discardMessageProposal = useCallback(async (msgId: string) => {
    const nowMs = Date.now();
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, proposal_status: 'discarded', last_modified_ms: nowMs } : m))
    );
    await localDB.assistant_messages.update(msgId, {
      proposal_status: 'discarded',
      last_modified_ms: nowMs,
    });
    const updated = await localDB.assistant_messages.get(msgId);
    if (updated) {
      await syncEngine.enqueue('assistant_messages', 'upsert', msgId, updated, nowMs);
    }
  }, []);

  return {
    threads,
    activeThreadId,
    setActiveThreadId,
    messages,
    pendingEntriesByMsgId,
    updateProposalEntries,
    isSending,
    confirmingMsgId,
    errorMsg,
    failedByMsgId,
    startNewThread,
    deleteAllHistory,
    sendMessage,
    retryMessage,
    confirmMessageProposal,
    discardMessageProposal,
  };
}
