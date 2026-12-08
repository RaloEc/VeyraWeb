import React, { useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Calendar,
  AlertTriangle,
  FileText,
  Plus,
  Trash2,
  X,
  PanelLeft,
  ArrowRight,
  Repeat,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Check,
  Paperclip,
  ExternalLink,
  Share2,
  Upload,
  Loader2,
  Maximize2,
  Download,
} from 'lucide-react';
import { toast } from '../../lib/toast';
import { normalizeReminderControlLevel, type Reminder, type Subtask, type ReminderControlLevel } from '../../types/reminders';
import type { CalendarEvent } from '../../hooks/useEvents';
import type { Note } from '../../types/notes';
import type { useReminders } from '../../hooks/useReminders';
import type { useEvents } from '../../hooks/useEvents';
import { useTheme } from '../../theme/ThemeProvider';
import { cn, isDateToday, isDateOverdue, parseSubtasks, isImageAttachment, parseAttachments, toLocalYmd, type AttachmentItem } from '../../lib/utils';
import {
  prepareAttachmentFile,
  uploadEntityAttachment,
} from '../../lib/storage/entityAttachments';
import {
  isVeyraAttachmentUri,
  prefetchAttachmentUris,
  resolveAttachmentUri,
  useResolvedAttachmentSrc,
} from '../../lib/storage';
import { isSafeOpenUrl } from '../../lib/sanitizeHtml';
import { ConfirmTooltip } from '../../components/common/ConfirmTooltip';
import { SharePanel } from '../../components/common/SharePanel';

interface AttachmentEntry {
  att: AttachmentItem;
  idx: number;
}

const ReminderImageThumbnail: React.FC<{
  att: AttachmentItem;
  onOpen: () => void;
  onRemove?: () => void;
}> = ({ att, onOpen, onRemove }) => {
  const { resolvedSrc, isLoading } = useResolvedAttachmentSrc(att.uri);
  const [hasError, setHasError] = useState(false);

  return (
    <div className="group relative rounded-lg overflow-hidden border border-veyra-border hover:border-accent/60 bg-black/10 transition-all">
      <button
        type="button"
        onClick={onOpen}
        title={`Ampliar ${att.name}`}
        className="w-full block cursor-pointer text-left"
      >
        {isLoading || !resolvedSrc ? (
          <div className="w-full h-28 flex items-center justify-center bg-veyra-elevated/60">
            <Loader2 className="w-4 h-4 animate-spin text-veyra-subtle" />
          </div>
        ) : hasError ? (
          <div className="w-full h-28 flex flex-col items-center justify-center gap-1 bg-veyra-elevated/60 text-veyra-subtle px-2">
            <Paperclip className="w-4 h-4 opacity-60" />
            <span className="text-[10px] truncate max-w-full">{att.name}</span>
          </div>
        ) : (
          <img
            src={resolvedSrc}
            alt={att.name}
            loading="lazy"
            decoding="async"
            onError={() => setHasError(true)}
            className="w-full h-28 object-cover group-hover:scale-105 transition-transform duration-200"
          />
        )}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
          <span className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full bg-black/60 text-white">
            <Maximize2 className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/75 via-black/40 to-transparent">
          <p className="text-[10px] text-white/95 truncate font-medium">
            {att.name}
          </p>
        </div>
      </button>

      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          title="Quitar imagen"
          className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 p-1 rounded-full bg-black/65 hover:bg-red-500 text-white transition-all cursor-pointer z-10"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};

const ReminderFileAttachmentRow: React.FC<{
  att: AttachmentItem;
  onRemove?: () => void;
}> = ({ att, onRemove }) => {
  const { resolvedSrc } = useResolvedAttachmentSrc(att.uri);

  const handleOpen = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isVeyraAttachmentUri(att.uri)) return;
    if (resolvedSrc && resolvedSrc !== att.uri) return;
    e.preventDefault();
    try {
      const signedUrl = await resolveAttachmentUri(att.uri);
      if (!isSafeOpenUrl(signedUrl)) return;
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      console.warn('[ReminderFileAttachmentRow] Error opening attachment:', err);
    }
  };

  const resolvedHref =
    resolvedSrc && !isVeyraAttachmentUri(resolvedSrc) ? resolvedSrc : '#';

  return (
    <div className="group flex items-center gap-2.5 p-2 rounded-lg bg-veyra-card/70 border border-veyra-border hover:border-accent/40 transition-all text-xs">
      <a
        href={resolvedHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleOpen}
        className="flex items-center gap-2.5 flex-1 min-w-0"
      >
        <div className="w-9 h-9 rounded-md bg-accent/10 border border-accent/20 flex items-center justify-center shrink-0 text-accent">
          <FileText className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="truncate text-veyra-text font-medium text-xs group-hover:text-accent transition-colors">
            {att.name}
          </div>
          <div className="text-[10px] text-veyra-subtle flex items-center gap-1">
            <span>Documento / Enlace</span>
            <ExternalLink className="w-2.5 h-2.5 opacity-60" />
          </div>
        </div>
      </a>

      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          title="Quitar adjunto"
          className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-veyra-subtle hover:text-red-400 hover:bg-red-500/10 transition-all cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

const ReminderImageLightbox: React.FC<{
  images: AttachmentEntry[];
  currentIndex: number;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
}> = ({ images, currentIndex, onClose, onChangeIndex }) => {
  const current = images[currentIndex];
  const { resolvedSrc, isLoading } = useResolvedAttachmentSrc(current?.att.uri);

  if (!current || typeof document === 'undefined') return null;

  const safeHref =
    resolvedSrc && !isVeyraAttachmentUri(resolvedSrc) ? resolvedSrc : '#';

  const handleOpenExternal = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isVeyraAttachmentUri(current.att.uri)) return;
    if (resolvedSrc && resolvedSrc !== current.att.uri) return;
    e.preventDefault();
    try {
      const signedUrl = await resolveAttachmentUri(current.att.uri);
      if (isSafeOpenUrl(signedUrl)) {
        window.open(signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      console.warn('[ReminderImageLightbox] Error opening attachment:', err);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 select-none animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl flex items-center justify-between gap-3 mb-3 text-white"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs sm:text-sm font-medium truncate">
            {current.att.name}
          </span>
          {images.length > 1 && (
            <span className="text-[11px] font-mono text-white/60 shrink-0">
              ({currentIndex + 1} / {images.length})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {resolvedSrc && !isVeyraAttachmentUri(resolvedSrc) && (
            <a
              href={safeHref}
              download={current.att.name}
              title="Descargar imagen"
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Descargar</span>
            </a>
          )}
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOpenExternal}
            title="Abrir en nueva pestaña"
            className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            title="Cerrar (Esc)"
            className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex items-center justify-center max-w-[92vw] max-h-[82vh]"
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={() =>
              onChangeIndex((currentIndex - 1 + images.length) % images.length)
            }
            title="Anterior (←)"
            className="absolute -left-3 sm:-left-12 p-2 rounded-full bg-black/70 hover:bg-black/90 border border-white/15 text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {isLoading || !resolvedSrc ? (
          <div className="w-64 h-48 rounded-xl border border-white/10 bg-black/40 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-white/70" />
          </div>
        ) : (
          <img
            src={resolvedSrc}
            alt={current.att.name}
            className="max-w-[90vw] max-h-[80vh] object-contain rounded-xl shadow-2xl border border-white/10 bg-black/40"
          />
        )}

        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((currentIndex + 1) % images.length)}
            title="Siguiente (→)"
            className="absolute -right-3 sm:-right-12 p-2 rounded-full bg-black/70 hover:bg-black/90 border border-white/15 text-white transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>,
    document.body
  );
};

export interface ReminderDetailViewProps {
  reminder: Reminder;
  allNotes: Note[];
  eventsHook?: ReturnType<typeof useEvents>;
  remindersHook?: ReturnType<typeof useReminders>;
  onSelectNote: (noteId: string) => void;
  onSelectEvent?: (eventId: string) => void;
  onClose: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  currentUserId?: string;
}

export const ReminderDetailView: React.FC<ReminderDetailViewProps> = ({
  reminder,
  allNotes,
  eventsHook,
  remindersHook,
  onSelectNote,
  onSelectEvent,
  onClose,
  isSidebarOpen,
  onToggleSidebar,
  currentUserId,
}) => {
  const { palette } = useTheme();
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(reminder.title || '');
  const [description, setDescription] = useState(reminder.description || '');
  const [dateVal, setDateVal] = useState('');
  const [timeVal, setTimeVal] = useState('12:00');
  const [controlLevel, setControlLevel] = useState<ReminderControlLevel>('normal');
  const [selectedEventId, setSelectedEventId] = useState<string>(reminder.event_id || '');
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [isAddingSubtask, setIsAddingSubtask] = useState(false);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [isDragOverAttachment, setIsDragOverAttachment] = useState(false);
  const [previewImageIndex, setPreviewImageIndex] = useState<number | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);

  const initDraftState = () => {
    setTitle(reminder.title || '');
    setDescription(reminder.description || '');
    setSelectedEventId(reminder.event_id || '');
    setControlLevel(
      reminder.control_level
        ? normalizeReminderControlLevel(reminder.control_level)
        : (reminder.priority === 3 ? 'critical' : 'normal')
    );
    if (reminder.due_date_ms) {
      const d = new Date(reminder.due_date_ms);
      setDateVal(toLocalYmd(d));
      setTimeVal(d.toTimeString().substring(0, 5));
    } else {
      const d = new Date();
      setDateVal(toLocalYmd(d));
      setTimeVal(d.toTimeString().substring(0, 5));
    }
  };

  // Sync internal state when reminder changes, only if not currently editing
  useEffect(() => {
    if (!isEditing) {
      initDraftState();
    }
  }, [
    reminder.id,
    reminder.title,
    reminder.description,
    reminder.due_date_ms,
    reminder.control_level,
    reminder.priority,
    isEditing,
  ]);

  const handleStartEdit = () => {
    initDraftState();
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    initDraftState();
    setIsEditing(false);
  };

  const handleSaveEdit = async () => {
    if (!remindersHook?.updateReminder) {
      setIsEditing(false);
      return;
    }
    const [y, m, d] = dateVal.split('-').map(Number);
    const [h, min] = timeVal.split(':').map(Number);
    const updatedDue = new Date(y, m - 1, d, h || 0, min || 0).getTime();
    const priorityNum = controlLevel === 'critical' ? 3 : 1;

    await remindersHook.updateReminder(reminder.id, {
      title: title.trim() || reminder.title,
      description: description.trim() || null,
      due_date_ms: updatedDue,
      control_level: controlLevel,
      priority: priorityNum,
      event_id: selectedEventId || null,
    });
    setIsEditing(false);
  };

  const isCompleted = reminder.status === 'completed';
  const isOverdue = !isCompleted && isDateOverdue(reminder.due_date_ms);
  const isToday = isDateToday(reminder.due_date_ms);
  const isShared = reminder.is_shared === 1 || Boolean(reminder.shared_owner_id);
  const isViewerOnly = isShared && reminder.shared_role === 'viewer';
  const canEdit = Boolean(remindersHook?.updateReminder) && !isViewerOnly;
  const canComplete = Boolean(remindersHook?.toggleReminder) && !isViewerOnly;
  const canDelete = Boolean(remindersHook?.deleteReminder) && !isViewerOnly;
  const canSnooze = Boolean(remindersHook?.snoozeReminder || remindersHook?.updateReminder) && !isViewerOnly;

  // Priority classification
  const isCritical = reminder.control_level === 'critical' || reminder.priority === 3;

  const priorityColor = isCritical
    ? '#FB7185'
    : palette.primary || '#3B82F6';

  // Subtasks
  const subtasksList: Subtask[] = useMemo(() => {
    return parseSubtasks(reminder.subtasks);
  }, [reminder.subtasks]);

  const attachmentsList = useMemo(() => {
    return parseAttachments(reminder.attachments);
  }, [reminder.attachments]);

  useLayoutEffect(() => {
    if (attachmentsList.length > 1) {
      void prefetchAttachmentUris(attachmentsList.map((a) => a.uri));
    }
  }, [attachmentsList]);

  const imageAttachments = useMemo(
    () =>
      attachmentsList
        .map((att, idx) => ({ att, idx }))
        .filter(({ att }) => isImageAttachment(att.uri) || isImageAttachment(att.name)),
    [attachmentsList]
  );

  const fileAttachments = useMemo(
    () =>
      attachmentsList
        .map((att, idx) => ({ att, idx }))
        .filter(({ att }) => !(isImageAttachment(att.uri) || isImageAttachment(att.name))),
    [attachmentsList]
  );

  useEffect(() => {
    if (previewImageIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewImageIndex(null);
      } else if (e.key === 'ArrowLeft' && imageAttachments.length > 1) {
        setPreviewImageIndex((prev) =>
          prev === null ? null : (prev - 1 + imageAttachments.length) % imageAttachments.length
        );
      } else if (e.key === 'ArrowRight' && imageAttachments.length > 1) {
        setPreviewImageIndex((prev) =>
          prev === null ? null : (prev + 1) % imageAttachments.length
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewImageIndex, imageAttachments.length]);

  const handleUploadAttachments = async (files: (File | Blob)[]) => {
    if (!files || files.length === 0 || !remindersHook?.updateReminder) return;
    setIsUploadingAttachment(true);
    try {
      const uploaded: AttachmentItem[] = [];
      for (const rawFile of files) {
        const prepared = await prepareAttachmentFile(rawFile);
        const item = await uploadEntityAttachment(
          prepared.file,
          prepared.name,
          'reminder',
          reminder.id
        );
        if (item) {
          uploaded.push(item);
        }
      }
      if (uploaded.length > 0) {
        const nextList = [...attachmentsList, ...uploaded];
        await remindersHook.updateReminder(reminder.id, {
          attachments: JSON.stringify(nextList),
        });
        toast.success(
          uploaded.length === 1
            ? 'Archivo adjuntado al recordatorio'
            : `${uploaded.length} archivos adjuntados`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al subir archivo adjunto');
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const handleRemoveAttachment = async (indexToRemove: number) => {
    if (!remindersHook?.updateReminder) return;
    const nextList = attachmentsList.filter((_, i) => i !== indexToRemove);
    await remindersHook.updateReminder(reminder.id, {
      attachments: nextList.length > 0 ? JSON.stringify(nextList) : null,
    });
  };

  const handlePasteAttachment = (e: React.ClipboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].kind === 'file') {
        const file = items[i].getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void handleUploadAttachments(files);
    }
  };

  const completedSubtasksCount = useMemo(() => {
    return subtasksList.filter((s) => s.completed).length;
  }, [subtasksList]);

  const subtasksProgressPercent = useMemo(() => {
    if (subtasksList.length === 0) return 0;
    return Math.round((completedSubtasksCount / subtasksList.length) * 100);
  }, [subtasksList, completedSubtasksCount]);

  // Associated event
  const linkedEvent: CalendarEvent | null = useMemo(() => {
    if (!reminder.event_id || !eventsHook?.events) return null;
    return eventsHook.events.find((e) => e.id === reminder.event_id) || null;
  }, [reminder.event_id, eventsHook?.events]);

  // Associated note
  const linkedNote: Note | null = useMemo(() => {
    if (linkedEvent?.note_id) {
      const found = allNotes.find((n) => n.id === linkedEvent.note_id && n.deleted === 0);
      if (found) return found;
    }
    if (reminder.event_id) {
      const found = allNotes.find((n) => n.event_id === reminder.event_id && n.deleted === 0);
      if (found) return found;
    }
    return null;
  }, [linkedEvent, reminder.event_id, allNotes]);

  // Toggle main reminder completion
  const handleToggleReminder = () => {
    if (!canComplete) return;
    remindersHook?.toggleReminder?.(reminder.id, reminder.status);
  };

  // Formatted date and time for presentation mode
  const formattedDateTime = useMemo(() => {
    if (!reminder.due_date_ms) return '';
    const d = new Date(reminder.due_date_ms);
    const dateStr = d.toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const capitalized = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
    return `${capitalized} • ${timeStr}`;
  }, [reminder.due_date_ms]);

  const priorityLabel = isCritical ? 'Alta' : 'Normal';

  // Add new subtask
  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !newSubtaskTitle.trim() || !remindersHook?.updateReminder) return;

    try {
      setIsAddingSubtask(true);
      const newSubtask: Subtask = {
        id: crypto.randomUUID(),
        title: newSubtaskTitle.trim(),
        completed: false,
      };
      const updatedSubtasks = [...subtasksList, newSubtask];
      await remindersHook.updateReminder(reminder.id, {
        subtasks: updatedSubtasks,
      });
      setNewSubtaskTitle('');
    } catch (err) {
      console.error('Error adding subtask:', err);
    } finally {
      setIsAddingSubtask(false);
    }
  };

  // Delete subtask
  const handleDeleteSubtask = async (subtaskId: string) => {
    if (!canEdit || !remindersHook?.updateReminder) return;
    const updatedSubtasks = subtasksList.filter((s) => s.id !== subtaskId);
    await remindersHook.updateReminder(reminder.id, {
      subtasks: updatedSubtasks,
    });
  };

  // Snooze handlers
  const handleSnooze = async (minutes: number) => {
    if (!canSnooze) return;
    if (remindersHook?.snoozeReminder) {
      await remindersHook.snoozeReminder(reminder.id, minutes);
      return;
    }
    if (!remindersHook?.updateReminder) return;
    const currentDue = reminder.due_date_ms || Date.now();
    await remindersHook.updateReminder(reminder.id, {
      due_date_ms: currentDue + minutes * 60 * 1000,
    });
  };

  const handleDeleteReminder = async () => {
    if (!canDelete || !remindersHook?.deleteReminder) return;
    await remindersHook.deleteReminder(reminder.id);
    onClose();
  };

  return (
    <div className="flex-1 flex flex-row h-full bg-veyra-canvas overflow-hidden select-text font-sans">
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
      {/* 1. Header Toolbar (Compact & Flat) */}
      <div className="min-h-10 py-1.5 border-b border-veyra-border px-3 sm:px-3.5 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 select-none bg-veyra-card/50">
        <div className="flex items-center gap-2 min-w-0">
          {!isSidebarOpen && onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              title="Mostrar barra lateral (Ctrl+\)"
              className="p-1 rounded text-veyra-muted hover:text-accent hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center mr-0.5 shrink-0"
            >
              <PanelLeft className="w-3.5 h-3.5 text-accent" />
            </button>
          )}

          <div
            style={{ backgroundColor: `${priorityColor}24`, color: priorityColor }}
            className="w-4 h-4 rounded-[4px] flex items-center justify-center shrink-0"
          >
            <CheckSquare className="w-2.5 h-2.5 stroke-[2.2]" />
          </div>

          <span className="hidden sm:inline text-[11px] font-bold text-veyra-subtle uppercase tracking-wider shrink-0">
            Recordatorio
          </span>
          <span className="hidden sm:inline text-veyra-subtle/50 text-[11px]">•</span>
          <span className="text-xs font-semibold text-veyra-text truncate max-w-[150px] sm:max-w-xs">
            {reminder.title}
          </span>
          {isShared && (
            <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent border border-accent/30 text-[10px] font-semibold shrink-0">
              {reminder.shared_owner_name ? `De: ${reminder.shared_owner_name}` : 'Compartido'}
              {isViewerOnly ? ' · Solo lectura' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap shrink-0">
          {/* Status Badge */}
          {isCompleted ? (
            <span className="px-2 py-0.5 rounded-[4px] text-[9.5px] font-bold tracking-wide uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
              <CheckCircle2 className="w-2.5 h-2.5" />
              Completado
            </span>
          ) : isOverdue ? (
            <span className="px-2 py-0.5 rounded-[4px] text-[9.5px] font-bold tracking-wide uppercase bg-red-500/15 text-red-400 border border-red-500/30 flex items-center gap-1">
              <AlertTriangle className="w-2.5 h-2.5" />
              Vencido
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded-[4px] text-[9.5px] font-semibold tracking-wide uppercase bg-blue-500/15 text-blue-400 border border-blue-500/30">
              Pendiente
            </span>
          )}

          {canSnooze && (
            <>
              <div className="w-[1px] h-3 bg-veyra-border mx-0.5" />

              {/* Snooze Pills */}
              <button
                type="button"
                onClick={() => handleSnooze(15)}
                title="Posponer 15 minutos"
                className="px-1.5 py-1 rounded text-veyra-muted hover:text-veyra-text hover:bg-white/5 text-[11px] font-medium cursor-pointer transition-colors"
              >
                +15m
              </button>
              <button
                type="button"
                onClick={() => handleSnooze(60)}
                title="Posponer 1 hora"
                className="px-1.5 py-1 rounded text-veyra-muted hover:text-veyra-text hover:bg-white/5 text-[11px] font-medium cursor-pointer transition-colors"
              >
                +1h
              </button>
              <button
                type="button"
                onClick={() => handleSnooze(24 * 60)}
                title="Posponer 1 día"
                className="px-1.5 py-1 rounded text-veyra-muted hover:text-veyra-text hover:bg-white/5 text-[11px] font-medium cursor-pointer transition-colors"
              >
                +1d
              </button>
            </>
          )}

          <div className="w-[1px] h-3 bg-veyra-border mx-0.5" />

          {/* Share Button */}
          <button
            type="button"
            onClick={() => setIsShareModalOpen(true)}
            title="Compartir recordatorio"
            className="px-2 py-1 rounded text-veyra-muted hover:text-accent hover:bg-white/5 text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1"
          >
            <Share2 className="w-3 h-3 text-accent" />
            <span className="hidden sm:inline">Compartir</span>
          </button>

          {canEdit && (
            <div className="w-[1px] h-3 bg-veyra-border mx-0.5" />
          )}

          {/* Edit Button / Actions */}
          {canEdit && (
            isEditing ? (
              <div className="flex items-center gap-1 bg-accent/10 border border-accent/30 rounded px-1.5 py-0.5">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="px-1.5 py-0.5 rounded text-veyra-subtle hover:text-veyra-text text-[11px] font-medium transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="px-2 py-0.5 rounded bg-accent text-white hover:opacity-90 text-[11px] font-medium transition-opacity cursor-pointer flex items-center gap-1 shadow-xs"
                >
                  <Check className="w-3 h-3 stroke-[2.5]" />
                  <span>Listo</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStartEdit}
                title="Editar recordatorio"
                className="px-2 py-1 rounded text-veyra-muted hover:text-accent hover:bg-white/5 text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 border border-transparent hover:border-accent/30"
              >
                <Pencil className="w-3 h-3 text-accent" />
                <span>Editar</span>
              </button>
            )
          )}

          {/* Delete Button */}
          {canDelete && (
            <ConfirmTooltip
              title="¿Eliminar recordatorio?"
              description={`"${reminder.title}"`}
              confirmText="Eliminar"
              onConfirm={handleDeleteReminder}
            >
              <button
                type="button"
                title="Eliminar recordatorio"
                className="p-1 rounded text-veyra-muted hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </ConfirmTooltip>
          )}

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            title="Cerrar vista"
            className="p-1.5 rounded-md bg-red-500/10 hover:bg-red-500/20 text-red-500 transition-colors cursor-pointer flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Scrollable Content Area (Balanced 2-column layout for desktop, stacked on mobile) */}
      <div
        onPaste={handlePasteAttachment}
        className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 w-full"
      >
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Columna Principal (Izquierda): Título, Descripción y Subtareas */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            {/* Title Row with Checkbox & Priority Chip */}
            <div className="flex items-start gap-3">
              <button
                type="button"
                disabled={!canComplete}
                onClick={handleToggleReminder}
                title={
                  !canComplete
                    ? 'Solo lectura — solo el dueño o editores pueden completar'
                    : isCompleted
                      ? 'Marcar como pendiente'
                      : 'Marcar como completado'
                }
                className={cn(
                  'w-5 h-5 rounded-full border flex items-center justify-center transition-colors shrink-0 mt-1',
                  !canComplete ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                  isCompleted
                    ? 'bg-accent border-accent text-white'
                    : 'border-veyra-subtle/80 hover:border-accent'
                )}
              >
                {isCompleted && <span className="text-[10px] font-bold">✓</span>}
              </button>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  {isEditing ? (
                    <div className="relative inline-flex items-center">
                      <select
                        value={controlLevel}
                        onChange={(e) => setControlLevel(e.target.value as ReminderControlLevel)}
                        style={{
                          backgroundColor: `${priorityColor}18`,
                          color: priorityColor,
                          borderColor: `${priorityColor}50`,
                        }}
                        title="Cambiar prioridad"
                        className="appearance-none cursor-pointer pl-2 pr-5 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider focus:outline-none focus:ring-1 focus:ring-accent hover:opacity-90 transition-opacity bg-veyra-card"
                      >
                        <option value="normal" className="bg-veyra-elevated text-veyra-text normal-case font-normal text-xs">
                          Prioridad Normal
                        </option>
                        <option value="critical" className="bg-veyra-elevated text-rose-400 normal-case font-normal text-xs">
                          Prioridad Alta (Crítico)
                        </option>
                      </select>
                      <ChevronDown
                        className="w-2.5 h-2.5 absolute right-1.5 pointer-events-none opacity-70"
                        style={{ color: priorityColor }}
                      />
                    </div>
                  ) : (
                    <span
                      style={{
                        backgroundColor: `${priorityColor}18`,
                        color: priorityColor,
                        borderColor: `${priorityColor}35`,
                      }}
                      className="px-2 py-0.2 rounded text-[10px] font-bold border uppercase tracking-wider"
                    >
                      Prioridad {priorityLabel}
                    </span>
                  )}

                  {reminder.repeat_rule && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-medium bg-white/5 border border-veyra-border text-veyra-subtle">
                      <Repeat className="w-3 h-3" />
                      Recurrente
                    </span>
                  )}
                </div>

                {isEditing ? (
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    autoFocus
                    placeholder="Título del recordatorio..."
                    className="font-display text-heading-3 font-bold text-veyra-text w-full bg-veyra-elevated border border-accent rounded-md px-2.5 py-1 focus:outline-none shadow-xs"
                  />
                ) : (
                  <h1
                    className={cn(
                      'font-display text-heading-3 font-bold text-veyra-text break-words',
                      isCompleted && 'line-through text-veyra-subtle opacity-70'
                    )}
                  >
                    {reminder.title}
                  </h1>
                )}
              </div>
            </div>

            {/* Descripción */}
            {isEditing ? (
              <div className="p-3.5 rounded-xl bg-veyra-card/50 border border-accent/50 text-sm text-veyra-muted leading-relaxed space-y-1.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-accent flex items-center justify-between">
                  <span>Descripción</span>
                  <span className="text-xs font-normal text-accent/80">Modo edición</span>
                </div>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Escribe detalles o notas adicionales aquí..."
                  className="w-full bg-veyra-elevated border border-veyra-border rounded-md p-2.5 text-sm text-veyra-text placeholder:text-veyra-subtle/50 leading-relaxed font-sans focus:outline-none focus:border-accent resize-y"
                />
              </div>
            ) : reminder.description ? (
              <div className="p-3.5 rounded-xl bg-veyra-card/40 border border-veyra-border text-sm text-veyra-muted leading-relaxed">
                <div className="text-xs font-semibold uppercase tracking-wider text-veyra-subtle mb-1">
                  Descripción
                </div>
                <div
                  className="prose dark:prose-invert max-w-none text-sm leading-relaxed [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_a]:break-all [&_a:hover]:opacity-80 [&_p]:mb-2 [&_p:last-child]:mb-0"
                  dangerouslySetInnerHTML={{ __html: reminder.description }}
                />
              </div>
            ) : null}

            {/* Subtareas y Pasos */}
            <div className="p-4 rounded-xl bg-veyra-card/40 border border-veyra-border space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                  <h2 className="text-xs font-bold text-veyra-text uppercase tracking-wider">
                    Subtareas ({completedSubtasksCount}/{subtasksList.length})
                  </h2>
                </div>
                {subtasksList.length > 0 && (
                  <span className="text-[11px] font-mono text-veyra-subtle">
                    {subtasksProgressPercent}%
                  </span>
                )}
              </div>

              {subtasksList.length > 0 && (
                <div className="w-full bg-veyra-card rounded-full h-1 overflow-hidden border border-veyra-border/60">
                  <div
                    style={{ width: `${subtasksProgressPercent}%` }}
                    className={cn(
                      'h-full transition-all duration-200 rounded-full',
                      subtasksProgressPercent === 100 ? 'bg-emerald-400' : 'bg-accent'
                    )}
                  />
                </div>
              )}

              {subtasksList.length > 0 ? (
                <div className="divide-y divide-veyra-border/50 border border-veyra-border rounded-lg bg-veyra-card/50 overflow-hidden">
                  {subtasksList.map((st) => (
                    <div
                      key={st.id}
                      className="group px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => {
                          if (!canEdit) return;
                          remindersHook?.toggleSubtask?.(reminder.id, st.id);
                        }}
                        className={cn(
                          'flex items-center gap-2 flex-1 min-w-0 text-left',
                          canEdit ? 'cursor-pointer' : 'cursor-default'
                        )}
                      >
                        <div
                          className={cn(
                            'w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center transition-colors shrink-0',
                            st.completed
                              ? 'bg-accent border-accent text-white'
                              : 'border-veyra-subtle hover:border-accent'
                          )}
                        >
                          {st.completed && <span className="text-[9px] font-bold">✓</span>}
                        </div>
                        <span
                          className={cn(
                            'text-xs font-medium text-veyra-text truncate',
                            st.completed && 'line-through text-veyra-subtle'
                          )}
                        >
                          {st.title}
                        </span>
                      </button>

                      {canEdit && (
                        <ConfirmTooltip
                          title="¿Eliminar subtarea?"
                          description={`"${st.title}"`}
                          confirmText="Eliminar"
                          onConfirm={() => handleDeleteSubtask(st.id)}
                        >
                          <button
                            type="button"
                            title="Eliminar subtarea"
                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-veyra-subtle hover:text-red-400 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </ConfirmTooltip>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-3 px-3 rounded-lg border border-dashed border-veyra-border/80 text-xs text-veyra-subtle text-center">
                  No hay subtareas registradas.
                </div>
              )}

              {canEdit && (
                <form onSubmit={handleAddSubtask} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Agregar un nuevo paso..."
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-veyra-elevated/60 border border-veyra-border text-xs text-veyra-text placeholder:text-veyra-subtle focus:outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    disabled={isAddingSubtask || !newSubtaskTitle.trim()}
                    className="px-3 py-1.5 rounded-lg bg-accent text-white font-medium text-xs hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3 h-3 stroke-[2.5]" />
                    <span>Agregar</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Columna Lateral (Derecha): Detalles y Adjuntos */}
          <div className="lg:col-span-5 space-y-4 min-w-0">
            {/* Tarjeta de Detalles */}
            <div className="p-4 rounded-xl bg-veyra-card/40 border border-veyra-border space-y-3 text-xs">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-veyra-subtle">
                Detalles
              </div>

              {/* Fecha y Hora */}
              <div className="flex items-start gap-2.5 text-veyra-muted">
                <Clock className="w-3.5 h-3.5 text-veyra-subtle shrink-0 mt-0.5" />
                {isEditing ? (
                  <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
                    <input
                      type="date"
                      value={dateVal}
                      onChange={(e) => setDateVal(e.target.value)}
                      className="bg-veyra-elevated text-xs font-semibold text-veyra-text rounded px-2 py-1 border border-accent/60 focus:border-accent focus:outline-none cursor-pointer"
                    />
                    <input
                      type="time"
                      value={timeVal}
                      onChange={(e) => setTimeVal(e.target.value)}
                      className="bg-veyra-elevated text-xs font-semibold text-veyra-text rounded px-2 py-1 border border-accent/60 focus:border-accent focus:outline-none cursor-pointer"
                    />
                  </div>
                ) : (
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold text-veyra-text">{formattedDateTime}</span>
                    {isCompleted ? (
                      <span className="text-emerald-400 font-bold ml-1.5">• Hecho</span>
                    ) : isOverdue ? (
                      <span className="text-red-400 font-bold ml-1.5">• Vencido</span>
                    ) : isToday ? (
                      <span className="text-amber-400 font-bold ml-1.5">• Hoy</span>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="h-[1px] bg-veyra-border/50" />

              {/* Evento Asociado */}
              <div className="flex items-center gap-2.5 text-veyra-muted">
                <Calendar className="w-3.5 h-3.5 text-veyra-subtle shrink-0" />
                {isEditing ? (
                  <div className="flex-1 min-w-0">
                    <select
                      value={selectedEventId}
                      onChange={(e) => setSelectedEventId(e.target.value)}
                      className="w-full px-2 py-1 rounded bg-veyra-elevated border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent"
                    >
                      <option value="">Sin evento asociado</option>
                      {eventsHook?.events?.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title} ({new Date(ev.start_time_ms).toLocaleDateString([], { day: 'numeric', month: 'short' })})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : linkedEvent ? (
                  <button
                    type="button"
                    onClick={() => onSelectEvent?.(linkedEvent.id)}
                    className="truncate text-accent hover:underline font-medium text-left cursor-pointer flex items-center gap-1"
                  >
                    <span>{linkedEvent.title}</span>
                    <ArrowRight className="w-3 h-3 shrink-0" />
                  </button>
                ) : (
                  <span className="text-veyra-subtle">Sin evento asociado</span>
                )}
              </div>

              <div className="h-[1px] bg-veyra-border/50" />

              {/* Nota Vinculada */}
              <div className="flex items-center gap-2.5 text-veyra-muted">
                <FileText className="w-3.5 h-3.5 text-veyra-subtle shrink-0" />
                {linkedNote ? (
                  <button
                    type="button"
                    onClick={() => onSelectNote(linkedNote.id)}
                    className="truncate text-accent hover:underline font-medium text-left cursor-pointer flex items-center gap-1"
                  >
                    <span>Nota: {linkedNote.title || 'Sin título'}</span>
                    <ArrowRight className="w-3 h-3 shrink-0" />
                  </button>
                ) : (
                  <span className="text-veyra-subtle">Sin nota vinculada</span>
                )}
              </div>
            </div>

            {/* Tarjeta de Adjuntos y Capturas (Siempre accesible + drag/drop + Ctrl+V) */}
            <div
              onDragOver={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                setIsDragOverAttachment(true);
              }}
              onDragLeave={() => setIsDragOverAttachment(false)}
              onDrop={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                setIsDragOverAttachment(false);
                if (e.dataTransfer.files?.length) {
                  void handleUploadAttachments(Array.from(e.dataTransfer.files));
                }
              }}
              className={cn(
                'p-4 rounded-xl border transition-colors space-y-3',
                isDragOverAttachment
                  ? 'bg-accent/10 border-accent border-dashed'
                  : 'bg-veyra-card/40 border-veyra-border'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Paperclip className="w-3.5 h-3.5 text-accent" />
                  <h2 className="text-xs font-bold text-veyra-text uppercase tracking-wider">
                    Adjuntos ({attachmentsList.length})
                  </h2>
                </div>

                {canEdit && (
                  <>
                    <input
                      ref={attachmentInputRef}
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          void handleUploadAttachments(Array.from(e.target.files));
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={isUploadingAttachment}
                      onClick={() => attachmentInputRef.current?.click()}
                      title="Adjuntar imagen o archivo (o pega con Ctrl+V)"
                      className="h-7 px-2.5 rounded-lg bg-veyra-elevated hover:bg-black/10 dark:hover:bg-white/10 border border-veyra-border text-[11px] font-medium text-veyra-text transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {isUploadingAttachment ? (
                        <Loader2 className="w-3 h-3 animate-spin text-accent" />
                      ) : (
                        <Upload className="w-3 h-3 text-accent" />
                      )}
                      <span>{isUploadingAttachment ? 'Subiendo...' : 'Adjuntar'}</span>
                    </button>
                  </>
                )}
              </div>

              {attachmentsList.length > 0 ? (
                <div className="space-y-3">
                  {/* Miniaturas de imágenes en cuadrícula */}
                  {imageAttachments.length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      {imageAttachments.map(({ att, idx }, imgPos) => (
                        <ReminderImageThumbnail
                          key={`${att.uri}-${idx}`}
                          att={att}
                          onOpen={() => setPreviewImageIndex(imgPos)}
                          onRemove={
                            canEdit
                              ? () => void handleRemoveAttachment(idx)
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  )}

                  {/* Lista de documentos y enlaces */}
                  {fileAttachments.length > 0 && (
                    <div className="space-y-1.5">
                      {fileAttachments.map(({ att, idx }) => (
                        <ReminderFileAttachmentRow
                          key={`${att.uri}-${idx}`}
                          att={att}
                          onRemove={
                            canEdit
                              ? () => void handleRemoveAttachment(idx)
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => attachmentInputRef.current?.click()}
                  disabled={!canEdit || isUploadingAttachment}
                  className="w-full py-4 px-3 rounded-lg border border-dashed border-veyra-border/80 hover:border-accent/50 hover:bg-accent/[0.03] text-[11px] text-veyra-subtle hover:text-veyra-text transition-colors text-center cursor-pointer disabled:cursor-default"
                >
                  {canEdit ? 'Haz clic, arrastra archivos o pega capturas (`Ctrl+V`)' : 'No hay archivos adjuntos.'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      </div>

      <SharePanel
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        targetType="reminder"
        targetId={reminder.id}
        targetName={reminder.title}
        ownerId={reminder.user_id}
        currentUserId={currentUserId}
        onLeftCollaboration={onClose}
      />

      {/* Lightbox para visualizar imágenes adjuntas ampliadas */}
      {previewImageIndex !== null && imageAttachments[previewImageIndex] && (
        <ReminderImageLightbox
          images={imageAttachments}
          currentIndex={previewImageIndex}
          onClose={() => setPreviewImageIndex(null)}
          onChangeIndex={setPreviewImageIndex}
        />
      )}
    </div>
  );
};
