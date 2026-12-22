import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Calendar,
  Clock,
  Loader2,
  MessageSquarePlus,
  Mic,
  Minus,
  Notebook,
  Paperclip,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useSubscription } from '../../context/SubscriptionContext';
import { useVoiceAndAttachments } from '../../hooks/useVoiceAndAttachments';
import { useAssistantChat } from '../../hooks/useAssistantChat';
import { ProposalCardList } from './ProposalCardList';
import { AssistantMessageContent } from './AssistantMessageContent';
import { liquidTarget } from '../liquid-cursor';
import type { AssistantDomainCommands } from '../../services/commands/assistantCommands';
import type {
  AssistantEventInput,
  AssistantFolderInput,
  AssistantNoteInput,
  AssistantReminderInput,
} from '../../core/assistant/types';

export interface AssistantChatProps {
  userId?: string;
  events: AssistantEventInput[];
  reminders: AssistantReminderInput[];
  notes: AssistantNoteInput[];
  folders?: AssistantFolderInput[];
  onClose: () => void;
  onMinimize?: () => void;
  onManualReminder: () => void;
  onManualEvent: () => void;
  onManualNote: () => void;
  onSaveReminder: AssistantDomainCommands['createReminder'];
  onSaveEvent: AssistantDomainCommands['createEvent'];
  onSaveNote: AssistantDomainCommands['createNote'];
  onSelectEvent?: (eventId: string) => void;
  onSelectReminder?: (reminderId: string) => void;
  onSelectNote?: (noteId: string) => void;
  autoFocus?: boolean;
  className?: string;
  onHasProposalChange?: (hasProposal: boolean) => void;
  variant?: 'modal' | 'sidebar';
}

const QUICK_SUGGESTIONS = [
  '¿Qué tengo hoy?',
  '¿Qué tengo pendiente?',
  '¿Cuándo estoy libre mañana?',
];

function getLocalDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDayLabel(ms: number): string {
  const target = new Date(ms);
  const now = new Date();
  const targetKey = getLocalDayKey(ms);
  const todayKey = getLocalDayKey(now.getTime());
  if (targetKey === todayKey) return 'Hoy';

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (targetKey === getLocalDayKey(yesterday.getTime())) return 'Ayer';

  const sameYear = target.getFullYear() === now.getFullYear();
  return target.toLocaleDateString('es', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

function formatMessageTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('es', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export const AssistantChat: React.FC<AssistantChatProps> = ({
  userId,
  events,
  reminders,
  notes,
  folders,
  onClose,
  onMinimize,
  onManualReminder,
  onManualEvent,
  onManualNote,
  onSaveReminder,
  onSaveEvent,
  onSaveNote,
  onSelectEvent,
  onSelectReminder,
  onSelectNote,
  autoFocus = false,
  className,
  onHasProposalChange,
  variant = 'sidebar',
}) => {
  const { usage } = useSubscription();
  const [promptText, setPromptText] = useState('');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  const promptInputRef = useRef<HTMLTextAreaElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const commands = useMemo<AssistantDomainCommands>(
    () => ({
      createReminder: onSaveReminder,
      createEvent: onSaveEvent,
      createNote: onSaveNote,
    }),
    [onSaveReminder, onSaveEvent, onSaveNote]
  );

  const {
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
  } = useAssistantChat({
    userId,
    events,
    reminders,
    notes,
    folders,
    commands,
  });

  const hasPendingProposal = useMemo(
    () =>
      messages.some(
        (m) =>
          m.proposal_status === 'pending' &&
          (pendingEntriesByMsgId[m.id]?.length ?? 0) > 0
      ),
    [messages, pendingEntriesByMsgId]
  );

  useEffect(() => {
    onHasProposalChange?.(hasPendingProposal);
  }, [hasPendingProposal, onHasProposalChange]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages.length, isSending]);

  useEffect(() => {
    const el = promptInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [promptText]);

  const {
    attachedFile,
    setAttachedFile,
    isRecording,
    fileInputRef,
    handleFileChange,
    handlePaste,
    handleToggleVoice,
  } = useVoiceAndAttachments({
    isBusy: isSending,
    onTranscriptChange: setPromptText,
    onTranscriptFocus: () => promptInputRef.current?.focus(),
    onRecordedAudioReady: async (audio) => {
      const ok = await sendMessage({ text: promptText.trim(), attachment: audio });
      if (ok) {
        setPromptText('');
      }
    },
  });

  const handleSend = async (overrideText?: string) => {
    const textToSend = (overrideText ?? promptText).trim();
    if (!textToSend && !attachedFile) return;
    const currentAttachment = attachedFile;
    if (!overrideText) setPromptText('');
    setAttachedFile(null);
    await sendMessage({ text: textToSend, attachment: currentAttachment });
  };

  const remainingCredits = Math.max(0, usage.ai.daily_limit - usage.ai.daily_used);
  const hasSendableInput = Boolean(promptText.trim() || attachedFile);

  return (
    <div
      onPaste={handlePaste}
      className={cn(
        'text-veyra-text',
        variant === 'sidebar'
          ? 'h-full flex flex-col gap-3 p-0.5 overflow-hidden'
          : 'space-y-3',
        className
      )}
    >
      {/* Header compacto que no trunca con fuentes grandes */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-veyra-border/60 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <h3 className="font-display text-sm font-bold tracking-[-0.02em] whitespace-nowrap">
            Index
          </h3>
          <span
            title={`Créditos diarios restantes: ${remainingCredits} de ${usage.ai.daily_limit}`}
            className="text-[0.6875rem] font-mono px-1.5 py-0.5 rounded-md bg-veyra-elevated border border-veyra-border text-veyra-muted whitespace-nowrap shrink-0"
          >
            {remainingCredits} cr
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={startNewThread}
              title="Nueva conversación"
              aria-label="Nueva conversación"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
            </button>
          )}
          {messages.length > 0 && !confirmClearHistory && (
            <button
              type="button"
              onClick={() => setConfirmClearHistory(true)}
              title="Borrar historial"
              aria-label="Borrar historial"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-veyra-muted hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          {onMinimize && (
            <button
              type="button"
              onClick={onMinimize}
              title="Minimizar"
              aria-label="Minimizar asistente"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar asistente"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Confirmación inline de borrado de historial */}
      {confirmClearHistory && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs shrink-0">
          <span className="text-rose-200">¿Borrar historial del chat?</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClearHistory(false)}
              className="px-2.5 py-1 rounded-lg bg-veyra-elevated text-veyra-muted hover:text-veyra-text cursor-pointer"
            >
              No
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmClearHistory(false);
                void deleteAllHistory();
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-500 text-white font-semibold hover:bg-rose-600 cursor-pointer"
            >
              Borrar
            </button>
          </div>
        </div>
      )}

      {/* Feed de mensajes o estado inicial */}
      <div
        ref={chatScrollRef}
        className={cn(
          'flex-1 overflow-y-auto space-y-3 pr-1',
          variant === 'modal' && 'max-h-[45vh]'
        )}
      >
        {messages.length === 0 ? (
          <div className="py-2 space-y-3">
            <div className="p-3 rounded-2xl bg-veyra-elevated/50 border border-veyra-border/60 space-y-2.5">
              <p className="text-xs text-veyra-muted leading-relaxed">
                Pregúntame por tu agenda, huecos libres o{' '}
                <span className="text-veyra-text font-medium">#clases</span>, o dime qué quieres crear por texto, voz o imagen.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUGGESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isSending}
                    {...liquidTarget}
                    onClick={() => void handleSend(q)}
                    className="px-2.5 py-1.5 rounded-xl bg-veyra-card hover:bg-veyra-elevated border border-veyra-border text-xs text-veyra-text text-left transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const entries = pendingEntriesByMsgId[msg.id] || [];
            const refs = Array.isArray(msg.references_json) ? msg.references_json : [];
            const unreferencedChips = refs.filter(
              (r) => !msg.content.includes(`:${r.id}|`)
            );

            const msgTs = Number(msg.created_at_ms) || 0;
            const prevTs = idx > 0 ? Number(messages[idx - 1].created_at_ms) || 0 : 0;
            const showDayDivider =
              msgTs > 0 && (idx === 0 || getLocalDayKey(msgTs) !== getLocalDayKey(prevTs));

            return (
              <React.Fragment key={msg.id}>
                {showDayDivider && (
                  <div className="flex items-center gap-2 py-1.5 select-none">
                    <div className="flex-1 h-px bg-veyra-border/60" />
                    <span className="px-2 py-0.5 rounded-full bg-veyra-elevated/70 border border-veyra-border/60 text-[0.65rem] font-medium text-veyra-muted">
                      {formatDayLabel(msgTs)}
                    </span>
                    <div className="flex-1 h-px bg-veyra-border/60" />
                  </div>
                )}
                <div
                  className={cn('flex flex-col gap-1.5', isUser ? 'items-end' : 'items-start')}
                >
                  <div
                    className={cn(
                      'text-[0.8125rem] leading-relaxed break-words',
                      isUser
                        ? failedByMsgId[msg.id]
                          ? 'max-w-[88%] px-3.5 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-veyra-text rounded-br-sm whitespace-pre-wrap'
                          : 'max-w-[88%] px-3.5 py-2.5 rounded-2xl bg-accent/15 border border-accent/35 text-veyra-text rounded-br-sm whitespace-pre-wrap'
                        : 'w-full px-1 py-0.5 text-veyra-text'
                    )}
                  >
                    {msg.attachment_meta && (
                      <div className="mb-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-veyra-canvas/50 border border-veyra-border/60 text-[0.6875rem] font-mono">
                        <span>📎 {msg.attachment_meta.name}</span>
                      </div>
                    )}
                    {isUser ? (
                      <div>{msg.content}</div>
                    ) : (
                      <AssistantMessageContent
                        content={msg.content}
                        onSelectEvent={onSelectEvent}
                        onSelectReminder={onSelectReminder}
                        onSelectNote={onSelectNote}
                      />
                    )}
                  </div>

                  {/* Hora sutil del mensaje */}
                  {msgTs > 0 && (
                    <span className="px-1 -mt-0.5 text-[0.65rem] text-veyra-muted/75 tabular-nums select-none">
                      {formatMessageTime(msgTs)}
                    </span>
                  )}

                  {/* Botón de reenvío cuando el mensaje falló */}
                  {isUser && failedByMsgId[msg.id] && (
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => void retryMessage(msg.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-medium text-rose-300 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reintentar envío</span>
                    </button>
                  )}

                  {/* Chips de referencia solo si no quedaron ya inline en el texto */}
                  {!isUser && unreferencedChips.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 max-w-full">
                      {unreferencedChips.map((refItem) => (
                        <button
                          key={`${refItem.type}-${refItem.id}`}
                          type="button"
                          onClick={() => {
                            if (refItem.type === 'event') onSelectEvent?.(refItem.id);
                            else if (refItem.type === 'reminder') onSelectReminder?.(refItem.id);
                            else if (refItem.type === 'note') onSelectNote?.(refItem.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-veyra-card border border-veyra-border hover:border-accent/50 text-xs text-veyra-text transition-colors cursor-pointer max-w-full"
                        >
                          {refItem.type === 'event' ? (
                            <Calendar className="w-3 h-3 text-blue-400 shrink-0" />
                          ) : refItem.type === 'reminder' ? (
                            <Clock className="w-3 h-3 text-rose-400 shrink-0" />
                          ) : (
                            <Notebook className="w-3 h-3 text-emerald-400 shrink-0" />
                          )}
                          <span className="truncate">{refItem.title || refItem.type}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Tarjetas de propuesta editables */}
                  {!isUser && entries.length > 0 && (
                    <div className="w-full pt-0.5">
                      <ProposalCardList
                        entries={entries}
                        onChangeEntries={(updater) => updateProposalEntries(msg.id, updater)}
                        onConfirm={() => void confirmMessageProposal(msg.id)}
                        onDiscard={() => void discardMessageProposal(msg.id)}
                        isConfirming={confirmingMsgId === msg.id}
                        existingEvents={events}
                        variant={variant}
                        status={msg.proposal_status || 'pending'}
                      />
                    </div>
                  )}
                </div>
              </React.Fragment>
            );
          })
        )}

        {isSending && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-veyra-elevated/70 border border-veyra-border w-fit text-xs text-veyra-muted">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
            <span>Index está pensando...</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 shrink-0">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="break-words">{errorMsg}</span>
        </div>
      )}

      {/* Composer compacto y adaptable a cualquier uiFontSize */}
      <div className="shrink-0 space-y-1.5 pt-0.5">
        <div className="rounded-2xl bg-veyra-elevated/75 border border-veyra-border focus-within:border-accent/60 px-3 py-1.5 transition-colors">
          {attachedFile && (
            <div className="mb-1.5 flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-veyra-card border border-veyra-border text-xs">
              <span className="truncate">📎 {attachedFile.name}</span>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                className="text-veyra-muted hover:text-veyra-text cursor-pointer shrink-0"
                aria-label="Quitar adjunto"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <textarea
            ref={promptInputRef}
            rows={1}
            autoFocus={autoFocus}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={
              isRecording
                ? 'Escuchando...'
                : 'Pregunta o crea algo (texto, voz, imagen)...'
            }
            className="w-full bg-transparent text-[0.8125rem] leading-normal text-veyra-text placeholder:text-veyra-subtle resize-none focus:outline-none max-h-28 py-0.5"
          />

          <div className="mt-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-0.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,audio/*,.pdf,.txt,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isSending}
                onClick={() => fileInputRef.current?.click()}
                title="Adjuntar imagen, audio o documento"
                aria-label="Adjuntar archivo"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer disabled:opacity-50"
              >
                <Paperclip className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={isSending}
                onClick={() => void handleToggleVoice()}
                title={isRecording ? 'Detener grabación' : 'Dictar por voz'}
                aria-label={isRecording ? 'Detener grabación' : 'Dictar por voz'}
                className={cn(
                  'w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50',
                  isRecording
                    ? 'bg-rose-500/20 text-rose-400 animate-pulse'
                    : 'text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated'
                )}
              >
                {isRecording ? <Square className="w-3 h-3 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
            </div>

            <button
              type="button"
              disabled={isSending || !hasSendableInput}
              onClick={() => void handleSend()}
              aria-label="Enviar mensaje"
              className="w-7 h-7 rounded-lg bg-accent text-white flex items-center justify-center hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer shrink-0"
            >
              {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowUp className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* 3 Accesos rápidos manuales con flex-wrap */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            {...liquidTarget}
            onClick={() => {
              onClose();
              onManualReminder();
            }}
            className="flex-1 min-w-fit flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-veyra-elevated/70 hover:bg-veyra-elevated border border-veyra-border text-xs font-semibold text-veyra-text whitespace-nowrap cursor-pointer transition-colors"
          >
            <Clock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>Recordatorio</span>
          </button>
          <button
            type="button"
            {...liquidTarget}
            onClick={() => {
              onClose();
              onManualEvent();
            }}
            className="flex-1 min-w-fit flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-veyra-elevated/70 hover:bg-veyra-elevated border border-veyra-border text-xs font-semibold text-veyra-text whitespace-nowrap cursor-pointer transition-colors"
          >
            <Calendar className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>Evento</span>
          </button>
          <button
            type="button"
            {...liquidTarget}
            onClick={() => {
              onClose();
              onManualNote();
            }}
            className="flex-1 min-w-fit flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-veyra-elevated/70 hover:bg-veyra-elevated border border-veyra-border text-xs font-semibold text-veyra-text whitespace-nowrap cursor-pointer transition-colors"
          >
            <Notebook className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Nota</span>
          </button>
        </div>
      </div>
    </div>
  );
};
