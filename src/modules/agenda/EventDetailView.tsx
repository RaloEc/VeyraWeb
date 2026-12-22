import React, { useMemo, useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  Repeat,
  Tag,
  FileText,
  Folder as FolderIcon,
  Plus,
  ArrowRight,
  Trash2,
  X,
  PanelLeft,
  PanelRight,
  CheckSquare,
  Star,
  ExternalLink,
  Pencil,
  Check,
  Paperclip,
  Loader2,
  Share2,
  Bell,
} from 'lucide-react';
import type { CalendarEvent } from '../../hooks/useEvents';
import type { Note, Folder } from '../../types/notes';
import type { useReminders } from '../../hooks/useReminders';
import type { useEvents } from '../../hooks/useEvents';
import { useUserSettings } from '../../context/UserSettingsContext';
import { useTheme } from '../../theme/ThemeProvider';
import { cn, isImageAttachment, parseAttachments, toLocalYmd } from '../../lib/utils';
import { ConfirmTooltip } from '../../components/common/ConfirmTooltip';
import { SharePanel } from '../../components/common/SharePanel';

const COLOR_OPTIONS = [
  { value: '#3B82F6', label: 'Azul' },
  { value: '#10B981', label: 'Esmeralda' },
  { value: '#F59E0B', label: 'Ámbar' },
  { value: '#F43F5E', label: 'Rosa' },
  { value: '#8B5CF6', label: 'Púrpura' },
  { value: '#6366F1', label: 'Índigo' },
  { value: '#06B6D4', label: 'Cian' },
  { value: '#64748B', label: 'Pizarra' },
];

const URL_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;

function renderTextWithLinks(text: string): React.ReactNode {
  const parts = text.split(URL_REGEX);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^(https?:\/\/|www\.)/i.test(part)) {
      const cleaned = part.replace(/[.,;:!?)]+$/, '');
      const trailing = part.slice(cleaned.length);
      const href = cleaned.startsWith('www.') ? `https://${cleaned}` : cleaned;
      return (
        <React.Fragment key={idx}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-accent hover:underline break-all"
          >
            {cleaned}
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export interface EventDetailViewProps {
  event: CalendarEvent;
  allNotes: Note[];
  folders: Folder[];
  remindersHook?: ReturnType<typeof useReminders>;
  eventsHook?: ReturnType<typeof useEvents>;
  onSelectNote: (noteId: string) => void;
  onCreateNoteForEvent: (folderId?: string | null, title?: string) => Promise<void>;
  onDeleteNote?: (noteId: string) => void | Promise<void>;
  onSelectReminder?: (reminderId: string) => void;
  onClose: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  currentUserId?: string;
}

export const EventDetailView: React.FC<EventDetailViewProps> = ({
  event,
  allNotes,
  folders,
  remindersHook,
  eventsHook,
  onSelectNote,
  onCreateNoteForEvent,
  onDeleteNote,
  onSelectReminder,
  onClose,
  isSidebarOpen,
  onToggleSidebar,
  currentUserId,
}) => {
  const { palette } = useTheme();
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(event.title || '');
  const [location, setLocation] = useState(event.location || '');
  const [description, setDescription] = useState(event.description || '');
  const [dateVal, setDateVal] = useState('');
  const [startTimeVal, setStartTimeVal] = useState('09:00');
  const [endTimeVal, setEndTimeVal] = useState('10:00');
  const [isAllDay, setIsAllDay] = useState(Boolean(event.is_all_day));
  const [colorVal, setColorVal] = useState(event.color || palette.primary || '#3B82F6');
  const [recurrenceVal, setRecurrenceVal] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');
  const [tagsVal, setTagsVal] = useState<string[]>([]);
  const [isAddingTag, setIsAddingTag] = useState(false);
  const [newTagText, setNewTagText] = useState('');

  const [isCreatingNote, setIsCreatingNote] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const [showCreateNoteForm, setShowCreateNoteForm] = useState(false);
  const [togglingNoteId, setTogglingNoteId] = useState<string | null>(null);

  const [showAddReminderForm, setShowAddReminderForm] = useState(false);
  const [newReminderTitle, setNewReminderTitle] = useState('');
  const [newReminderDueDate, setNewReminderDueDate] = useState('');
  const [newReminderDueTime, setNewReminderDueTime] = useState('');
  const [newReminderPriority, setNewReminderPriority] = useState<1 | 3>(1);
  const [isSavingReminder, setIsSavingReminder] = useState(false);

  const [customAlarmValue, setCustomAlarmValue] = useState<string>('3');
  const [customAlarmUnit, setCustomAlarmUnit] = useState<'minutes' | 'hours' | 'days'>('hours');
  const [isSavingAlarms, setIsSavingAlarms] = useState(false);

  const getEventStartTimeForDate = (ymd?: string): string => {
    let targetEvent = event;
    if (ymd && siblingEvents.length > 1) {
      const [y, m, d] = ymd.split('-').map(Number);
      if (y && m && d) {
        const targetWeekday = new Date(y, m - 1, d).getDay();
        const matchingSib = siblingEvents.find((sib) =>
          getEventWeekdays(sib).includes(targetWeekday)
        );
        if (matchingSib) targetEvent = matchingSib;
      }
    }
    if (targetEvent.is_all_day) return '09:00';
    const ms = Number(targetEvent.start_time_ms) || Date.now();
    return new Date(ms).toTimeString().substring(0, 5);
  };

  const handleOpenAddReminder = () => {
    const s = Number(event.start_time_ms) || Date.now();
    const d = new Date(s);
    const ymd = toLocalYmd(d);
    setDateVal(ymd);
    setNewReminderDueDate(ymd);
    setNewReminderDueTime(getEventStartTimeForDate(ymd));
    setNewReminderPriority(1);
    setShowAddReminderForm(true);
  };

  const handleCreateReminderForEvent = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newReminderTitle.trim() || !remindersHook?.createReminder) return;

    setIsSavingReminder(true);
    try {
      let dueMs = Number(event.start_time_ms) || Date.now();
      if (newReminderDueDate) {
        const [y, m, d] = newReminderDueDate.split('-').map(Number);
        const [h, min] = (newReminderDueTime || '12:00').split(':').map(Number);
        dueMs = new Date(y, m - 1, d, h || 0, min || 0).getTime();
      }

      await remindersHook.createReminder({
        title: newReminderTitle.trim(),
        due_date_ms: dueMs,
        priority: newReminderPriority,
        event_id: event.id,
      });

      setNewReminderTitle('');
      setShowAddReminderForm(false);
    } catch (err) {
      console.error('[EventDetailView] Error creating reminder for event:', err);
    } finally {
      setIsSavingReminder(false);
    }
  };

  const initDraftState = () => {
    setTitle(event.title || '');
    setLocation(event.location || '');
    setDescription(event.description || '');
    setColorVal(event.color || palette.primary || '#3B82F6');
    setIsAllDay(Boolean(event.is_all_day));

    const s = Number(event.start_time_ms) || Date.now();
    const e = Number(event.end_time_ms) || s + 60 * 60 * 1000;
    const startDate = new Date(s);
    const endDate = new Date(e);

    if (event.is_all_day && event.all_day_date) {
      setDateVal(event.all_day_date);
    } else {
      setDateVal(toLocalYmd(startDate));
    }
    setStartTimeVal(startDate.toTimeString().substring(0, 5));
    setEndTimeVal(endDate.toTimeString().substring(0, 5));

    if (Array.isArray(event.tags)) {
      setTagsVal(event.tags.map(String));
    } else if (typeof event.tags === 'string' && event.tags) {
      try {
        const parsed = JSON.parse(event.tags);
        setTagsVal(Array.isArray(parsed) ? parsed : [event.tags]);
      } catch {
        setTagsVal(event.tags.split(',').map((t) => t.trim()).filter(Boolean));
      }
    } else {
      setTagsVal([]);
    }

    const rawRule = event.repeat_rule || '';
    try {
      const parsed = JSON.parse(rawRule);
      if (parsed.type === 'daily') setRecurrenceVal('daily');
      else if (parsed.type === 'weekly') setRecurrenceVal('weekly');
      else if (parsed.type === 'monthly') setRecurrenceVal('monthly');
      else setRecurrenceVal('none');
    } catch {
      if (rawRule.includes('daily') || rawRule.includes('diario')) setRecurrenceVal('daily');
      else if (rawRule.includes('weekly') || rawRule.includes('semanal')) setRecurrenceVal('weekly');
      else if (rawRule.includes('monthly') || rawRule.includes('mensual')) setRecurrenceVal('monthly');
      else setRecurrenceVal('none');
    }

    setIsAddingTag(false);
    setNewTagText('');
  };

  useEffect(() => {
    if (!isEditing) {
      initDraftState();
    }
  }, [
    event.id,
    event.title,
    event.location,
    event.description,
    event.color,
    event.is_all_day,
    event.start_time_ms,
    event.end_time_ms,
    event.tags,
    event.repeat_rule,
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
    if (!eventsHook?.updateEvent) {
      setIsEditing(false);
      return;
    }

    const [y, m, d] = dateVal.split('-').map(Number);
    let startMs: number;
    let endMs: number;

    if (isAllDay) {
      startMs = new Date(y, m - 1, d, 0, 0, 0).getTime();
      endMs = new Date(y, m - 1, d, 23, 59, 59).getTime();
    } else {
      const [startH, startMin] = startTimeVal.split(':').map(Number);
      const [endH, endMin] = endTimeVal.split(':').map(Number);
      startMs = new Date(y, m - 1, d, startH || 0, startMin || 0).getTime();
      endMs = new Date(y, m - 1, d, endH || 0, endMin || 0).getTime();
      if (endMs <= startMs) {
        endMs = startMs + 30 * 60 * 1000;
      }
    }

    let repeatRule: string | null = null;
    if (recurrenceVal === 'daily') {
      repeatRule = JSON.stringify({ type: 'daily' });
    } else if (recurrenceVal === 'weekly') {
      repeatRule = JSON.stringify({ type: 'weekly', days: [new Date(startMs).getDay()] });
    } else if (recurrenceVal === 'monthly') {
      repeatRule = JSON.stringify({ type: 'monthly' });
    }

    await eventsHook.updateEvent(event.id, {
      title: title.trim() || event.title,
      description: description.trim() || null,
      location: location.trim() || null,
      color: colorVal,
      is_all_day: isAllDay,
      all_day_date: isAllDay ? dateVal : null,
      start_time_ms: startMs,
      end_time_ms: endMs,
      tags: tagsVal.length > 0 ? tagsVal : null,
      repeat_rule: repeatRule,
    });

    setIsEditing(false);
  };

  const handleAddTag = () => {
    const clean = newTagText.trim().replace(/^#/, '');
    if (!clean) {
      setIsAddingTag(false);
      setNewTagText('');
      return;
    }
    if (!tagsVal.includes(clean)) {
      setTagsVal([...tagsVal, clean]);
    }
    setIsAddingTag(false);
    setNewTagText('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTagsVal(tagsVal.filter((t) => t !== tagToRemove));
  };

  const handleTogglePrimaryNote = async (e: React.MouseEvent, noteId: string) => {
    e.stopPropagation();
    if (!eventsHook?.updateEvent) return;
    try {
      setTogglingNoteId(noteId);
      const newNoteId = event.note_id === noteId ? null : noteId;
      await eventsHook.updateEvent(event.id, { note_id: newNoteId });
    } catch (err) {
      console.error('Error toggling primary note for event:', err);
    } finally {
      setTogglingNoteId(null);
    }
  };

  const handleDeleteLinkedNote = async (noteId: string) => {
    if (!onDeleteNote) return;
    try {
      if (event.note_id === noteId && eventsHook?.updateEvent) {
        await eventsHook.updateEvent(event.id, { note_id: null });
      }
      await onDeleteNote(noteId);
    } catch (err) {
      console.error('Error deleting linked note for event:', err);
    }
  };

  const attachmentsList = useMemo(() => {
    return parseAttachments((event as any).attachments);
  }, [(event as any).attachments]);

  const WEEKDAY_SHORT_MAP: Record<number, string> = {
    0: 'Dom',
    1: 'Lun',
    2: 'Mar',
    3: 'Mié',
    4: 'Jue',
    5: 'Vie',
    6: 'Sáb',
  };

  function getEventWeekdays(ev: CalendarEvent): number[] {
    const raw = ev.recurrence_rule || ev.repeat_rule;
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.type === 'weekly') {
          const arr = Array.isArray(parsed.by_weekday)
            ? parsed.by_weekday
            : Array.isArray(parsed.days)
              ? parsed.days
              : [];
          const valid = Array.from(
            new Set<number>(
              (arr as unknown[]).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
            )
          ).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
          if (valid.length > 0) return valid;
        }
        if (parsed?.type === 'weekdays') return [1, 2, 3, 4, 5];
      } catch {
        // ignore non-JSON
      }
    }
    const start = Number(ev.start_time_ms);
    return Number.isFinite(start) ? [new Date(start).getDay()] : [];
  }

  // Detect same event across multiple days of the week (e.g. Tue & Thu class sessions)
  const siblingEvents = useMemo(() => {
    const normalizedTitle = (event.title || '').trim().toLowerCase();
    const all = eventsHook?.events || [];
    if (!normalizedTitle || all.length === 0) return [event];

    const matches = all.filter(
      (ev) => ev.deleted !== 1 && (ev.title || '').trim().toLowerCase() === normalizedTitle
    );
    if (matches.length <= 1) return [event];

    return [...matches].sort((a, b) => {
      const aDay = getEventWeekdays(a)[0] ?? new Date(Number(a.start_time_ms) || 0).getDay();
      const bDay = getEventWeekdays(b)[0] ?? new Date(Number(b.start_time_ms) || 0).getDay();
      const aOrder = (aDay + 6) % 7;
      const bOrder = (bDay + 6) % 7;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return Number(a.start_time_ms || 0) - Number(b.start_time_ms || 0);
    });
  }, [eventsHook?.events, event]);

  const siblingEventIds = useMemo(() => new Set(siblingEvents.map((e) => e.id)), [siblingEvents]);

  // 0. Folders explicitly assigned to this event (or its sibling sessions), including nested subfolders
  const eventFolderIds = useMemo(() => {
    const ids = new Set<string>();
    folders.forEach((f) => {
      if (f.deleted === 0 && f.event_id && siblingEventIds.has(f.event_id)) {
        ids.add(f.id);
      }
    });
    let added = true;
    while (added) {
      added = false;
      folders.forEach((f) => {
        if (f.deleted === 0 && f.parent_id && ids.has(f.parent_id) && !ids.has(f.id)) {
          ids.add(f.id);
          added = true;
        }
      });
    }
    return ids;
  }, [folders, siblingEventIds]);

  // 1. Linked Notes: Primary note + notes linked to this event/siblings + notes inside the event's folders
  const linkedNotes = useMemo(() => {
    const primaryNoteIds = new Set(
      siblingEvents.map((ev) => ev.note_id).filter((id): id is string => Boolean(id))
    );
    return allNotes.filter((n) => {
      if (n.deleted === 1) return false;
      return (
        (n.event_id && siblingEventIds.has(n.event_id)) ||
        primaryNoteIds.has(n.id) ||
        Boolean(n.folder_id && eventFolderIds.has(n.folder_id))
      );
    });
  }, [allNotes, siblingEvents, siblingEventIds, eventFolderIds]);

  const hasNotes = linkedNotes.length > 0;

  // Auto-open right sidebar only if the event actually has notes; otherwise start closed
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState<boolean>(() => hasNotes);

  // Sync state whenever switching to another event
  useEffect(() => {
    setIsRightSidebarOpen(hasNotes);
  }, [event.id, hasNotes]);

  const eventColor = event.color || palette.primary || '#3B82F6';

  // Times & duration
  const startTimeMs = Number(event.start_time_ms);
  const endTimeMs = Number(event.end_time_ms);
  const nowMs = Date.now();
  const isHappeningNow = nowMs >= startTimeMs && nowMs <= endTimeMs;
  const isPast = nowMs > endTimeMs;

  const isRecurringEvent = useMemo(() => Boolean(
    (event.repeat_rule && event.repeat_rule !== 'none' && event.repeat_rule !== 'null') ||
    (event.recurrence_rule && event.recurrence_rule !== 'none' && event.recurrence_rule !== 'null')
  ), [event.repeat_rule, event.recurrence_rule]);

  const durationMinutes = Math.max(0, Math.round((endTimeMs - startTimeMs) / (1000 * 60)));
  const durationText = useMemo(() => {
    if (durationMinutes <= 0) return '';
    const h = Math.floor(durationMinutes / 60);
    const m = durationMinutes % 60;
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }, [durationMinutes]);

  // Tags
  const tagsList: string[] = useMemo(() => {
    if (!event.tags) return [];
    if (Array.isArray(event.tags)) return event.tags.map(String);
    return [];
  }, [event.tags]);

  // 2. Linked Folders: folders assigned directly to this event (or its sibling sessions) + folders holding linked notes
  const linkedFolders = useMemo(() => {
    const folderIds = new Set<string>();
    linkedNotes.forEach((n) => {
      if (n.folder_id) folderIds.add(n.folder_id);
    });
    return folders.filter(
      (f) =>
        f.deleted === 0 &&
        (folderIds.has(f.id) || Boolean(f.event_id && siblingEventIds.has(f.event_id)))
    );
  }, [linkedNotes, folders, siblingEventIds]);

  const [collapsedEventFolders, setCollapsedEventFolders] = useState<Record<string, boolean>>({});
  const toggleEventFolder = (folderId: string) => {
    setCollapsedEventFolders((prev) => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  const formatNoteDate = (ms?: number) => {
    if (!ms) return '';
    const d = new Date(ms);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (diffDays === 1) return 'Ayer';
    if (diffDays < 7) {
      const weekday = d.toLocaleDateString('es-ES', { weekday: 'short' });
      return weekday.charAt(0).toUpperCase() + weekday.slice(1);
    }
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  };

  const getNotePageCount = (note: Note): number => {
    if (!note.content) return 1;
    try {
      const parsed = JSON.parse(note.content);
      if (parsed && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
        return parsed.pages.length;
      }
    } catch {
      // not JSON
    }
    return 1;
  };

  // 3. Linked Reminders (including sibling weekly sessions)
  const linkedReminders = useMemo(() => {
    if (!remindersHook?.reminders) return [];
    return remindersHook.reminders.filter(
      (r) => r.event_id && siblingEventIds.has(r.event_id) && r.deleted !== 1
    );
  }, [remindersHook?.reminders, siblingEventIds]);

  // 4. Event Alarms / Notification Offsets
  const eventOffsets = useMemo(() => {
    const rawOffsets = (event as unknown as { notification_offsets?: string | null }).notification_offsets;
    const primaryOffset = (event as unknown as { notification_offset_min?: number | null }).notification_offset_min;
    let list: number[] = [];

    if (rawOffsets) {
      try {
        const parsed = JSON.parse(rawOffsets);
        if (Array.isArray(parsed)) {
          list = parsed.map(Number).filter((n) => Number.isFinite(n) && n >= 0);
        }
      } catch {
        // ignore invalid JSON
      }
    }
    if (list.length === 0 && primaryOffset !== undefined && primaryOffset !== null && Number.isFinite(Number(primaryOffset))) {
      list = [Number(primaryOffset)];
    }
    return Array.from(new Set(list)).sort((a, b) => a - b);
  }, [event]);

  const formatAlarmOffset = (minutes: number): string => {
    if (minutes === 0) return 'A la hora del evento';
    if (minutes % 1440 === 0) {
      const days = minutes / 1440;
      return days === 1 ? '1 día antes' : `${days} días antes`;
    }
    if (minutes % 60 === 0) {
      const hours = minutes / 60;
      return hours === 1 ? '1 hora antes' : `${hours} horas antes`;
    }
    return `${minutes} min antes`;
  };

  const handleSaveAlarms = async (nextOffsets: number[]) => {
    if (!eventsHook?.updateEvent || isSavingAlarms) return;
    const clean = Array.from(new Set(nextOffsets.filter((n) => Number.isFinite(n) && n >= 0))).sort(
      (a, b) => a - b
    );
    const json = clean.length > 0 ? JSON.stringify(clean) : null;
    const primary = clean.length > 0 ? clean[0] : null;

    setIsSavingAlarms(true);
    try {
      const targets = siblingEvents.length > 1 ? siblingEvents : [event];
      await Promise.all(
        targets.map((ev) =>
          eventsHook.updateEvent(ev.id, {
            notification_offsets: json,
            notification_offset_min: primary,
          })
        )
      );
    } catch (err) {
      console.error('[EventDetailView] Error updating event alarms:', err);
    } finally {
      setIsSavingAlarms(false);
    }
  };

  const handleToggleAlarmOffset = (offsetMin: number) => {
    if (eventOffsets.includes(offsetMin)) {
      handleSaveAlarms(eventOffsets.filter((o) => o !== offsetMin));
    } else {
      handleSaveAlarms([...eventOffsets, offsetMin]);
    }
  };

  const handleAddCustomAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(1, Math.floor(Number(customAlarmValue) || 0));
    if (!num) return;
    const multiplier = customAlarmUnit === 'days' ? 1440 : customAlarmUnit === 'hours' ? 60 : 1;
    const totalMinutes = num * multiplier;
    if (!eventOffsets.includes(totalMinutes)) {
      handleSaveAlarms([...eventOffsets, totalMinutes]);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingNote) return;
    try {
      setIsCreatingNote(true);
      const titleToUse = newNoteTitle.trim() || `Nota - ${event.title}`;
      const folderToUse = selectedFolderId || (linkedFolders.length > 0 ? linkedFolders[0].id : null);
      await onCreateNoteForEvent(folderToUse, titleToUse);
      setNewNoteTitle('');
      setShowCreateNoteForm(false);
    } catch (err) {
      console.error('Error creating note for event:', err);
    } finally {
      setIsCreatingNote(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!eventsHook?.deleteEvent) return;
    await eventsHook.deleteEvent(event.id);
    onClose();
  };

  const handleSnoozeEvent = async () => {
    if (!eventsHook?.updateEvent) return;
    const oneDayMs = 24 * 60 * 60 * 1000;
    await eventsHook.updateEvent(event.id, {
      start_time_ms: startTimeMs + oneDayMs,
      end_time_ms: endTimeMs + oneDayMs,
    });
  };

  const formattedDate = useMemo(() => {
    if (!startTimeMs) return '';
    const d = new Date(startTimeMs);
    const str = d.toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return str.charAt(0).toUpperCase() + str.slice(1);
  }, [startTimeMs]);

  const { settings } = useUserSettings();
  const useHour12 = !settings.timeFormat24h;

  const formattedTimeRange = useMemo(() => {
    if (!startTimeMs || !endTimeMs) return '';
    const s = new Date(startTimeMs).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: useHour12,
    });
    const e = new Date(endTimeMs).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: useHour12,
    });
    return `${s} – ${e}`;
  }, [startTimeMs, endTimeMs, useHour12]);

  const recurrenceText = useMemo(() => {
    if (siblingEvents.length > 1) {
      return `Semanal (${siblingEvents.length} días)`;
    }

    const rawRecurrence =
      event.repeat_rule ||
      (event as unknown as { recurrence_rule?: string }).recurrence_rule;
    if (!rawRecurrence) return null;
    try {
      const parsed = JSON.parse(rawRecurrence);
      if (parsed.type === 'weekly') {
        const rawDays = Array.isArray(parsed.by_weekday)
          ? parsed.by_weekday
          : Array.isArray(parsed.days)
            ? parsed.days
            : [];
        const daysList = rawDays.length > 0 ? rawDays : getEventWeekdays(event);
        const days = daysList
          .map((d: number) => WEEKDAY_SHORT_MAP[d] ?? d)
          .join(', ');
        return `Semanal (${days || 'Días'})`;
      }
      if (parsed.type === 'daily') return 'Diario';
      if (parsed.type === 'monthly') return 'Mensual';
    } catch {
      // not JSON
    }
    return String(rawRecurrence);
  }, [event, siblingEvents]);

  return (
    <div className="flex-1 flex flex-row h-full bg-veyra-canvas overflow-hidden select-text font-sans">
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
      {/* 1. Top Header Toolbar */}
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
            style={{ backgroundColor: `${eventColor}24`, color: eventColor }}
            className="w-4 h-4 rounded-[4px] flex items-center justify-center shrink-0"
          >
            <Calendar className="w-2.5 h-2.5 stroke-[2.2]" />
          </div>

          <span className="hidden sm:inline text-[11px] font-bold text-veyra-subtle uppercase tracking-wider shrink-0">
            Evento
          </span>
          <span className="hidden sm:inline text-veyra-subtle/50 text-[11px]">•</span>
          <span className="text-xs font-semibold text-veyra-text truncate max-w-[150px] sm:max-w-xs">
            {event.title}
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap shrink-0">
          {/* Status Badge */}
          {isHappeningNow ? (
            <span
              style={{ backgroundColor: `${eventColor}18`, color: eventColor }}
              className="px-2 py-0.5 rounded-[4px] text-[9.5px] font-extrabold tracking-wider uppercase flex items-center gap-1"
            >
              <span
                style={{ backgroundColor: eventColor }}
                className="w-1.5 h-1.5 rounded-full animate-pulse"
              />
              EN CURSO
            </span>
          ) : isPast ? (
            <span className="px-1.5 py-0.5 rounded-[4px] text-[9.5px] font-medium tracking-wide uppercase bg-white/5 text-veyra-subtle border border-veyra-border/60">
              Finalizado
            </span>
          ) : (
            <span
              style={{ backgroundColor: `${eventColor}14`, color: eventColor }}
              className="px-1.5 py-0.5 rounded-[4px] text-[9.5px] font-bold tracking-wide uppercase"
            >
              Próximo
            </span>
          )}

          {/* Toggle Right Notes Sidebar */}
          <button
            type="button"
            onClick={() => setIsRightSidebarOpen((prev) => !prev)}
            title={isRightSidebarOpen ? 'Ocultar panel de notas' : 'Ver notas del evento'}
            className={cn(
              'px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 border',
              isRightSidebarOpen
                ? 'bg-accent/15 text-accent border-accent/30'
                : 'text-veyra-muted hover:text-veyra-text hover:bg-white/5 border-transparent'
            )}
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span>Notas ({linkedNotes.length})</span>
          </button>

          <div className="w-[1px] h-3 bg-veyra-border mx-0.5" />

          {/* Quick Snooze - Solo para eventos no recurrentes */}
          {!isRecurringEvent && (
            <>
              <button
                type="button"
                onClick={handleSnoozeEvent}
                title="Posponer 1 día (+24 horas)"
                className="px-2 py-1 rounded text-veyra-muted hover:text-veyra-text hover:bg-white/5 text-[11px] font-medium cursor-pointer transition-colors flex items-center gap-1"
              >
                <Clock className="w-3 h-3 text-veyra-subtle" />
                <span>+1d</span>
              </button>
              <div className="w-[1px] h-3 bg-veyra-border mx-0.5" />
            </>
          )}

          {/* Share Button */}
          <button
            type="button"
            onClick={() => setIsShareModalOpen(true)}
            title="Compartir evento"
            className="px-2 py-1 rounded text-veyra-muted hover:text-accent hover:bg-white/5 text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1"
          >
            <Share2 className="w-3 h-3 text-accent" />
            <span className="hidden sm:inline">Compartir</span>
          </button>

          <div className="w-[1px] h-3 bg-veyra-border mx-0.5" />

          {/* Edit Button / Actions */}
          {eventsHook?.updateEvent && (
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
                title="Editar evento"
                className="px-2 py-1 rounded text-veyra-muted hover:text-accent hover:bg-white/5 text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 border border-transparent hover:border-accent/30"
              >
                <Pencil className="w-3 h-3 text-accent" />
                <span>Editar</span>
              </button>
            )
          )}

          {/* Delete Button */}
          {eventsHook?.deleteEvent && (
            <ConfirmTooltip
              title="¿Eliminar evento?"
              description={`"${event.title}"`}
              confirmText="Eliminar"
              onConfirm={handleDeleteEvent}
            >
              <button
                type="button"
                title="Eliminar evento"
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

      {/* 2. Main Body: Left Details Stage + Right Notes Sidebar */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        {/* LEFT / CENTER: Event Information & Reminders */}
        <div className="flex-1 lg:overflow-y-auto px-4 py-5 sm:px-6 md:px-8 space-y-5">
          {/* Title Header with Color Indicator & All-Day */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Color Selector */}
              {isEditing ? (
                <div className="flex items-center gap-1.5 p-1 rounded-full bg-veyra-card border border-veyra-border shadow-xs">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      onClick={() => setColorVal(c.value)}
                      style={{ backgroundColor: c.value }}
                      className={cn(
                        'w-3.5 h-3.5 rounded-full cursor-pointer transition-transform hover:scale-115',
                        colorVal === c.value && 'ring-2 ring-white ring-offset-1 ring-offset-black scale-110'
                      )}
                    />
                  ))}
                </div>
              ) : (
                <span
                  style={{ backgroundColor: eventColor }}
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                />
              )}

              <span className="text-[10.5px] font-bold uppercase tracking-wider text-veyra-subtle">
                Detalles del evento
              </span>

              {/* Todo el día Toggle */}
              {isEditing ? (
                <label className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10.5px] bg-veyra-elevated border border-accent/40 text-veyra-text cursor-pointer select-none ml-auto sm:ml-0">
                  <input
                    type="checkbox"
                    checked={isAllDay}
                    onChange={(e) => setIsAllDay(e.target.checked)}
                    className="rounded border-veyra-border text-accent focus:ring-accent w-3 h-3 cursor-pointer"
                  />
                  <span>Todo el día</span>
                </label>
              ) : (
                event.is_all_day && (
                  <span className="px-1.5 py-0.2 rounded text-[10px] bg-veyra-card border border-veyra-border text-veyra-muted">
                    Todo el día
                  </span>
                )
              )}
            </div>

            {/* Title: Input in edit mode, Heading in read-only */}
            {isEditing ? (
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus
                placeholder="Título del evento..."
                className="font-display text-heading-3 font-bold text-veyra-text w-full bg-veyra-elevated border border-accent rounded-md px-2.5 py-1 focus:outline-none shadow-xs"
              />
            ) : (
              <h1 className="font-display text-heading-3 font-bold text-veyra-text break-words">
                {event.title}
              </h1>
            )}
          </div>

          {/* Flat Properties Grid (Linear / Notion style) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3.5 rounded-lg bg-veyra-card/40 border border-veyra-border text-xs">
            {/* Horario */}
            <div className="flex items-center gap-2 py-1 px-1.5 text-veyra-muted">
              <Clock className="w-3.5 h-3.5 text-veyra-subtle shrink-0" />
              {isEditing ? (
                <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
                  <input
                    type="date"
                    value={dateVal}
                    onChange={(e) => setDateVal(e.target.value)}
                    className="bg-veyra-elevated text-xs font-semibold text-veyra-text rounded px-2 py-1 border border-accent/60 focus:border-accent focus:outline-none cursor-pointer"
                  />
                  {!isAllDay && (
                    <>
                      <input
                        type="time"
                        value={startTimeVal}
                        onChange={(e) => setStartTimeVal(e.target.value)}
                        className="bg-veyra-elevated text-xs font-medium text-veyra-text rounded px-1.5 py-1 border border-accent/60 focus:border-accent focus:outline-none cursor-pointer"
                      />
                      <span className="text-veyra-subtle text-xs">–</span>
                      <input
                        type="time"
                        value={endTimeVal}
                        onChange={(e) => setEndTimeVal(e.target.value)}
                        className="bg-veyra-elevated text-xs font-medium text-veyra-text rounded px-1.5 py-1 border border-accent/60 focus:border-accent focus:outline-none cursor-pointer"
                      />
                    </>
                  )}
                </div>
              ) : siblingEvents.length > 1 ? (
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {siblingEvents.map((sib) => {
                    const daysLabel = getEventWeekdays(sib)
                      .map((d) => WEEKDAY_SHORT_MAP[d] ?? d)
                      .join(', ');
                    const sibStart = Number(sib.start_time_ms);
                    const sibEnd = Number(sib.end_time_ms);
                    const sibTime = sib.is_all_day
                      ? 'Todo el día'
                      : sibStart && sibEnd
                        ? `${new Date(sibStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: useHour12 })} – ${new Date(sibEnd).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: useHour12 })}`
                        : '';
                    const hasDifferentLocation =
                      sib.location &&
                      sib.location.trim().toLowerCase() !== (event.location || '').trim().toLowerCase();

                    return (
                      <span
                        key={sib.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-veyra-card/70 border border-veyra-border/80 text-[11.5px]"
                      >
                        <span className="font-semibold text-veyra-text">{daysLabel}</span>
                        {sibTime && <span className="text-veyra-subtle">{sibTime}</span>}
                        {hasDifferentLocation && (
                          <span className="text-[10.5px] text-veyra-subtle/80 truncate max-w-[110px]">
                            · {sib.location}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <div className="truncate">
                  <span className="font-semibold text-veyra-text">{formattedDate}</span>
                  <span className="text-veyra-subtle ml-1.5">
                    {formattedTimeRange} {durationText && `(${durationText})`}
                  </span>
                </div>
              )}
            </div>

            {/* Ubicación */}
            <div className="flex items-center gap-2 py-1 px-1.5 text-veyra-muted">
              <MapPin className="w-3.5 h-3.5 text-veyra-subtle shrink-0" />
              {isEditing ? (
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Escribe ubicación o enlace..."
                  className="flex-1 min-w-0 bg-veyra-elevated border border-accent/50 rounded px-2 py-0.5 text-xs text-veyra-text placeholder:text-veyra-subtle/50 font-medium focus:outline-none"
                />
              ) : (
                <div className="flex items-center gap-1.5 flex-1 min-w-0 truncate">
                  <span className="truncate text-veyra-text font-medium">
                    {event.location || 'Sin ubicación'}
                  </span>
                  {event.location &&
                    (event.location.startsWith('http') ||
                      event.location.includes('meet.google') ||
                      event.location.includes('zoom')) && (
                      <a
                        href={event.location.startsWith('http') ? event.location : `https://${event.location}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 rounded text-accent hover:bg-white/5 transition-colors shrink-0"
                        title="Abrir enlace de reunión"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                </div>
              )}
            </div>

            {/* Recurrencia */}
            <div className="flex items-center gap-2 py-1 px-1.5 text-veyra-muted">
              <Repeat className="w-3.5 h-3.5 text-veyra-subtle shrink-0" />
              {isEditing ? (
                <select
                  value={recurrenceVal}
                  onChange={(e) => setRecurrenceVal(e.target.value as 'none' | 'daily' | 'weekly' | 'monthly')}
                  className="bg-veyra-elevated border border-accent/50 rounded text-xs font-medium text-veyra-text cursor-pointer px-1.5 py-0.5 focus:outline-none flex-1 truncate"
                >
                  <option value="none">Evento único (no recurrente)</option>
                  <option value="daily">Todos los días (Diario)</option>
                  <option value="weekly">Semanal</option>
                  <option value="monthly">Mensual</option>
                </select>
              ) : (
                <span className="truncate text-veyra-text font-medium">
                  {recurrenceText || 'Evento único (no recurrente)'}
                </span>
              )}
            </div>

            {/* Etiquetas */}
            <div className="flex items-center gap-2 py-1 px-1.5 text-veyra-muted">
              <Tag className="w-3.5 h-3.5 text-veyra-subtle shrink-0" />
              {isEditing ? (
                <div className="flex flex-wrap items-center gap-1 flex-1 min-w-0">
                  {tagsVal.map((tag, idx) => (
                    <span
                      key={idx}
                      className="group/tag inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-veyra-elevated border border-accent/30 text-[10.5px] font-mono text-veyra-text/90"
                    >
                      <span>#{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        title="Eliminar etiqueta"
                        className="hover:text-red-400 p-0.2 transition-opacity cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}

                  {isAddingTag ? (
                    <input
                      type="text"
                      value={newTagText}
                      onChange={(e) => setNewTagText(e.target.value)}
                      onBlur={handleAddTag}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddTag();
                        if (e.key === 'Escape') {
                          setIsAddingTag(false);
                          setNewTagText('');
                        }
                      }}
                      autoFocus
                      placeholder="etiqueta..."
                      className="w-20 px-1 py-0.2 rounded bg-veyra-elevated border border-accent text-[10.5px] font-mono text-veyra-text focus:outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsAddingTag(true)}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-white/5 hover:bg-white/10 text-veyra-subtle hover:text-veyra-text text-[10px] cursor-pointer transition-colors"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      <span>Tag</span>
                    </button>
                  )}
                </div>
              ) : tagsList.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {tagsList.map((tag, idx) => (
                    <span
                      key={idx}
                      className="px-1.5 py-0.2 rounded bg-veyra-card border border-veyra-border text-[10.5px] font-mono text-veyra-text/90"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-veyra-subtle text-xs">Sin etiquetas</span>
              )}
            </div>
          </div>

          {/* Descripción: Editable en edición, vista limpia en lectura */}
          {isEditing ? (
            <div className="p-3.5 rounded-lg bg-veyra-card/50 border border-accent/50 text-xs text-veyra-muted leading-relaxed space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-accent flex items-center justify-between">
                <span>Descripción</span>
                <span className="text-[9.5px] font-normal text-accent/80">Modo edición</span>
              </div>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Añadir descripción o notas del evento..."
                className="w-full bg-veyra-elevated border border-veyra-border rounded-md p-2.5 text-sm text-veyra-text placeholder:text-veyra-subtle/50 leading-relaxed font-sans focus:outline-none focus:border-accent resize-y"
              />
            </div>
          ) : event.description ? (
            <div className="p-3.5 rounded-lg bg-veyra-card/30 border border-veyra-border/60 text-sm text-veyra-muted leading-relaxed whitespace-pre-wrap">
              <div className="text-xs font-semibold uppercase tracking-wider text-veyra-subtle mb-1">
                Descripción
              </div>
              {renderTextWithLinks(event.description)}
            </div>
          ) : null}

          {/* Adjuntos y Enlaces */}
          {attachmentsList.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-2">
                <Paperclip className="w-3.5 h-3.5 text-accent" />
                <h2 className="text-xs font-bold text-veyra-text uppercase tracking-wider">
                  Adjuntos ({attachmentsList.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {attachmentsList.map((att, idx) => {
                  const isImg = isImageAttachment(att.uri) || isImageAttachment(att.name);
                  return (
                    <a
                      key={idx}
                      href={att.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 p-2 rounded-lg bg-veyra-card/60 border border-veyra-border hover:border-accent/40 transition-all text-xs group"
                    >
                      {isImg ? (
                        <img
                          src={att.uri}
                          alt={att.name}
                          className="w-10 h-10 rounded object-cover border border-veyra-border/60 shrink-0 bg-black/10 group-hover:scale-105 transition-transform"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="w-10 h-10 rounded bg-accent/10 border border-accent/20 flex items-center justify-center shrink-0 text-accent">
                          <FileText className="w-4 h-4" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="truncate text-veyra-text font-medium text-xs group-hover:text-accent transition-colors">
                          {att.name}
                        </div>
                        <div className="text-[10px] text-veyra-subtle flex items-center gap-1">
                          <span>{isImg ? 'Imagen adjunta' : 'Documento / Enlace'}</span>
                          <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                        </div>
                      </div>
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* Alarmas y Avisos del Evento */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-veyra-subtle">
                <Bell className="w-3.5 h-3.5 text-amber-400" />
                <span>Alarmas del evento ({eventOffsets.length})</span>
              </div>
              {isSavingAlarms && <Loader2 className="w-3.5 h-3.5 text-accent animate-spin" />}
            </div>

            <div className="p-3.5 rounded-lg bg-veyra-card/35 border border-veyra-border/70 space-y-3">
              {/* Presets rápidos */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'A la hora', value: 0 },
                  { label: '15 min', value: 15 },
                  { label: '30 min', value: 30 },
                  { label: '1 hora', value: 60 },
                  { label: '2 horas', value: 120 },
                  { label: '1 día', value: 1440 },
                  { label: '2 días', value: 2880 },
                ].map((preset) => {
                  const active = eventOffsets.includes(preset.value);
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      disabled={isSavingAlarms || !eventsHook?.updateEvent}
                      onClick={() => handleToggleAlarmOffset(preset.value)}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-[11px] border transition-all cursor-pointer select-none',
                        active
                          ? 'bg-accent/20 border-accent text-accent font-semibold shadow-xs'
                          : 'bg-veyra-card border-veyra-border text-veyra-muted hover:text-veyra-text hover:border-accent/40'
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Alarmas personalizadas activas (ej. 3 horas antes, 5 días antes) */}
              {eventOffsets.some((o) => ![0, 15, 30, 60, 120, 1440, 2880].includes(o)) && (
                <div className="flex flex-wrap gap-1.5">
                  {eventOffsets
                    .filter((o) => ![0, 15, 30, 60, 120, 1440, 2880].includes(o))
                    .map((customMin) => (
                      <span
                        key={customMin}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-medium"
                      >
                        <Bell className="w-2.5 h-2.5" />
                        <span>{formatAlarmOffset(customMin)}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleAlarmOffset(customMin)}
                          title="Quitar alarma"
                          className="hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                </div>
              )}

              {/* Añadir alarma personalizada (X minutos / horas / días antes) */}
              {eventsHook?.updateEvent && (
                <form onSubmit={handleAddCustomAlarm} className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-veyra-subtle">Personalizada:</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={customAlarmValue}
                    onChange={(e) => setCustomAlarmValue(e.target.value)}
                    className="w-16 px-2 py-1 rounded bg-veyra-canvas border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent"
                  />
                  <select
                    value={customAlarmUnit}
                    onChange={(e) => setCustomAlarmUnit(e.target.value as 'minutes' | 'hours' | 'days')}
                    className="px-2 py-1 rounded bg-veyra-canvas border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent cursor-pointer"
                  >
                    <option value="minutes">minutos antes</option>
                    <option value="hours">horas antes</option>
                    <option value="days">días antes</option>
                  </select>
                  <button
                    type="submit"
                    disabled={isSavingAlarms}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-veyra-card border border-veyra-border hover:border-accent/50 text-[11px] font-medium text-veyra-text transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-accent" />
                    <span>Agregar alarma</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Tareas y Recordatorios del Evento */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-veyra-subtle">
                <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                <span>Tareas y recordatorios asociados ({linkedReminders.length})</span>
              </div>

              {remindersHook && (
                <button
                  type="button"
                  onClick={() => {
                    if (showAddReminderForm) {
                      setShowAddReminderForm(false);
                    } else {
                      handleOpenAddReminder();
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-accent text-white font-medium text-[11px] hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
                >
                  <Plus className="w-3 h-3 stroke-[2.5]" />
                  <span>Añadir</span>
                </button>
              )}
            </div>

            {/* Inline Formulario para Crear Recordatorio Vinculado */}
            {showAddReminderForm && (
              <form
                onSubmit={handleCreateReminderForEvent}
                className="p-3.5 rounded-lg bg-veyra-card border border-accent/40 shadow-sm space-y-3 animate-in fade-in-50 duration-150"
              >
                <div className="text-[11px] font-semibold text-veyra-text flex items-center justify-between">
                  <span>Nuevo recordatorio para este evento</span>
                  <button
                    type="button"
                    onClick={() => setShowAddReminderForm(false)}
                    className="text-veyra-subtle hover:text-veyra-text text-xs p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  placeholder="¿Qué necesitas recordar? (ej. Entregar tarea, llevar documentos, preparar informe...)"
                  value={newReminderTitle}
                  onChange={(e) => setNewReminderTitle(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md bg-veyra-canvas border border-veyra-border text-xs text-veyra-text placeholder:text-veyra-subtle focus:outline-none focus:border-accent"
                  autoFocus
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] text-veyra-subtle flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-accent" />
                      <span>Fecha límite / entrega</span>
                    </label>
                    <input
                      type="date"
                      value={newReminderDueDate}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        const prevEventTime = getEventStartTimeForDate(newReminderDueDate);
                        setNewReminderDueDate(nextDate);
                        if (newReminderDueTime === prevEventTime) {
                          setNewReminderDueTime(getEventStartTimeForDate(nextDate));
                        }
                      }}
                      className="w-full px-2 py-1.5 rounded-md bg-veyra-canvas border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] text-veyra-subtle flex items-center gap-1">
                        <Clock className="w-3 h-3 text-accent" />
                        <span>Hora</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setNewReminderDueTime(getEventStartTimeForDate(newReminderDueDate))}
                        className="text-[10px] font-medium text-accent hover:underline cursor-pointer"
                      >
                        Misma hora del evento ({getEventStartTimeForDate(newReminderDueDate)})
                      </button>
                    </div>
                    <input
                      type="time"
                      value={newReminderDueTime}
                      onChange={(e) => setNewReminderDueTime(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-md bg-veyra-canvas border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10.5px] text-veyra-subtle">Prioridad:</span>
                    <select
                      value={newReminderPriority}
                      onChange={(e) => setNewReminderPriority(Number(e.target.value) as 1 | 3)}
                      className="px-2 py-1 rounded bg-veyra-canvas border border-veyra-border text-[11px] text-veyra-text focus:outline-none focus:border-accent cursor-pointer"
                    >
                      <option value={1}>Normal</option>
                      <option value={3}>Crítico</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddReminderForm(false);
                        setNewReminderTitle('');
                      }}
                      className="px-2.5 py-1 text-xs text-veyra-subtle hover:text-veyra-text cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={!newReminderTitle.trim() || isSavingReminder}
                      className="px-3 py-1 rounded-md bg-accent text-white text-xs font-medium hover:opacity-90 disabled:opacity-40 transition-opacity flex items-center gap-1 cursor-pointer shadow-xs"
                    >
                      {isSavingReminder ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      )}
                      <span>Guardar</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {linkedReminders.length === 0 ? (
              <div className="p-3.5 rounded-lg border border-dashed border-veyra-border text-xs text-veyra-subtle">
                Sin recordatorios asignados directamente a este evento.
              </div>
            ) : (
              <div className="divide-y divide-veyra-border/50 border border-veyra-border rounded-lg bg-veyra-card/40 overflow-hidden">
                {linkedReminders.map((reminder) => {
                  const isDone = reminder.status === 'completed';
                  const isCritical = reminder.control_level === 'critical' || reminder.priority === 3;

                  return (
                    <div
                      key={reminder.id}
                      onClick={() => onSelectReminder?.(reminder.id)}
                      className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.04] transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            remindersHook?.toggleReminder(reminder.id, reminder.status);
                          }}
                          className={cn(
                            'w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center transition-colors cursor-pointer shrink-0',
                            isDone
                              ? 'bg-accent border-accent text-white'
                              : 'border-veyra-subtle hover:border-accent'
                          )}
                        >
                          {isDone && <span className="text-[9px] font-bold">✓</span>}
                        </button>
                        <span
                          className={cn(
                            'text-xs font-medium text-veyra-text truncate',
                            isDone && 'line-through text-veyra-subtle'
                          )}
                        >
                          {reminder.title}
                        </span>

                        {isCritical && !isDone && (
                          <span className="px-1 py-0.2 rounded text-[8px] font-extrabold uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/25 shrink-0">
                            Alta
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-veyra-subtle shrink-0">
                        {reminder.due_date_ms && (
                          <span className="font-mono text-[10.5px]">
                            {new Date(reminder.due_date_ms).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: useHour12,
                            })}
                          </span>
                        )}

                        {remindersHook?.deleteReminder && (
                          <div onClick={(e) => e.stopPropagation()}>
                            <ConfirmTooltip
                              title="¿Eliminar recordatorio?"
                              description={`"${reminder.title}"`}
                              confirmText="Eliminar"
                              onConfirm={() => remindersHook.deleteReminder(reminder.id)}
                            >
                              <button
                                type="button"
                                title="Eliminar recordatorio"
                                className="p-1 rounded opacity-0 group-hover:opacity-100 hover:text-rose-400 text-veyra-subtle transition-all cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </ConfirmTooltip>
                          </div>
                        )}

                        <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 text-accent transition-opacity" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Subtle CTA if notes sidebar is closed */}
          {!isRightSidebarOpen && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsRightSidebarOpen(true);
                  if (linkedNotes.length === 0) {
                    setShowCreateNoteForm(true);
                  }
                }}
                className="w-full py-2 px-3 rounded-lg border border-dashed border-veyra-border/80 hover:border-accent/50 text-xs text-veyra-subtle hover:text-veyra-text hover:bg-white/[0.02] transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <FileText className="w-3.5 h-3.5 text-accent" />
                <span>
                  {linkedNotes.length > 0
                    ? `Ver notas del evento (${linkedNotes.length})`
                    : 'Agregar notas o apuntes para este evento'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* RIGHT: Notas del Evento (Dedicated Right Sidebar on lg+, stacked below on mobile) */}
        {isRightSidebarOpen && (
          <div className="w-full lg:w-80 xl:w-96 border-t lg:border-t-0 lg:border-l border-veyra-border shrink-0 flex flex-col lg:h-full bg-veyra-card/25 lg:overflow-hidden">
            {/* Header of the Right Notes Sidebar */}
            <div className="h-10 px-3.5 border-b border-veyra-border flex items-center justify-between text-xs shrink-0 select-none bg-veyra-card/50">
              <div className="flex items-center gap-1.5 font-bold text-veyra-text uppercase tracking-wider text-[11px]">
                <FileText className="w-3.5 h-3.5 text-accent" />
                <span>Notas del Evento</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-veyra-elevated text-veyra-muted font-mono">
                  {linkedNotes.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowCreateNoteForm((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-accent text-white font-medium text-[11px] hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
              >
                <Plus className="w-3 h-3 stroke-[2.5]" />
                <span>Nueva</span>
              </button>
            </div>

            {/* Scrollable list of notes and folders */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* Inline Form to create note */}
              {showCreateNoteForm && (
                <form
                  onSubmit={handleCreateNote}
                  className="p-3 rounded-lg bg-veyra-card border border-accent/40 shadow-sm space-y-2.5 animate-in fade-in-50 duration-150"
                >
                  <div className="text-[11px] font-semibold text-veyra-text">
                    Crear nota para "{event.title}"
                  </div>
                  <input
                    type="text"
                    placeholder={`Título (ej. Apuntes - ${event.title})`}
                    value={newNoteTitle}
                    onChange={(e) => setNewNoteTitle(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md bg-veyra-canvas border border-veyra-border text-xs text-veyra-text placeholder:text-veyra-subtle focus:outline-none focus:border-accent"
                    autoFocus
                  />
                  <select
                    value={selectedFolderId}
                    onChange={(e) => setSelectedFolderId(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-md bg-veyra-canvas border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent"
                  >
                    <option value="">📁 Sin carpeta</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        📁 {f.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-end gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowCreateNoteForm(false)}
                      className="px-2.5 py-1 rounded text-xs text-veyra-muted hover:text-veyra-text cursor-pointer transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isCreatingNote}
                      className="px-3 py-1 rounded-md bg-accent text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {isCreatingNote ? 'Creando...' : 'Crear y Abrir'}
                    </button>
                  </div>
                </form>
              )}

              {/* Linked Notes List (grouped by folder when folders exist) */}
              {linkedNotes.length === 0 && linkedFolders.length === 0 ? (
                <div className="p-5 rounded-xl border border-dashed border-veyra-border/80 text-center bg-veyra-card/25 space-y-3 flex flex-col items-center">
                  <div className="w-10 h-10 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-veyra-text font-semibold">
                      Sin apuntes vinculados
                    </div>
                    <p className="text-[11px] text-veyra-subtle max-w-[220px] mx-auto leading-relaxed">
                      Toma notas durante este evento y quedarán guardadas aquí automáticamente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newNoteTitle) setNewNoteTitle(`Apuntes - ${event.title}`);
                      setShowCreateNoteForm(true);
                    }}
                    className="mt-1 px-3 py-1.5 rounded-lg bg-accent/15 hover:bg-accent/25 border border-accent/30 text-xs text-accent font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Crear apunte</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {(() => {
                    const renderEventNoteCard = (note: Note) => {
                      const isPrimary = event.note_id === note.id;
                      const noteDateStr = formatNoteDate(note.updated_at_ms || note.created_at_ms);
                      const pageCount = getNotePageCount(note);

                      return (
                      <div
                        key={note.id}
                        onClick={() => onSelectNote(note.id)}
                        className="group flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-white/[0.05] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <FileText
                            className={cn(
                              'w-3.5 h-3.5 shrink-0 transition-colors',
                              isPrimary ? 'text-amber-400' : 'text-veyra-muted group-hover:text-accent'
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-veyra-text truncate group-hover:text-white transition-colors">
                              {note.title || 'Apunte sin título'}
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-veyra-subtle font-mono">
                              <span>
                                {pageCount} {pageCount === 1 ? 'hoja' : 'hojas'}
                              </span>
                              {noteDateStr && (
                                <>
                                  <span>·</span>
                                  <span>{noteDateStr}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isPrimary ? (
                            <button
                              type="button"
                              onClick={(e) => handleTogglePrimaryNote(e, note.id)}
                              disabled={togglingNoteId === note.id}
                              title="Nota principal del evento (clic para desmarcar)"
                              className="p-0.5 rounded hover:bg-white/10 text-amber-400 cursor-pointer"
                            >
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => handleTogglePrimaryNote(e, note.id)}
                              disabled={togglingNoteId === note.id}
                              title="Marcar como nota principal de este evento"
                              className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-white/10 text-veyra-subtle hover:text-amber-400 transition-all cursor-pointer"
                            >
                              <Star className="w-3 h-3" />
                            </button>
                          )}

                          {onDeleteNote && (
                            <div onClick={(e) => e.stopPropagation()}>
                              <ConfirmTooltip
                                title="¿Eliminar apunte?"
                                description={`"${note.title || 'Apunte sin título'}"`}
                                confirmText="Eliminar"
                                onConfirm={() => handleDeleteLinkedNote(note.id)}
                              >
                                <button
                                  type="button"
                                  title="Eliminar apunte"
                                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-rose-500/15 text-veyra-subtle hover:text-rose-500 transition-all cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </ConfirmTooltip>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                    };

                    const linkedFolderIds = new Set(linkedFolders.map((f) => f.id));
                    const looseNotes = linkedNotes.filter(
                      (n) => !n.folder_id || !linkedFolderIds.has(n.folder_id)
                    );

                    return (
                      <>
                        {linkedFolders.map((folder) => {
                          const folderNotes = linkedNotes.filter((n) => n.folder_id === folder.id);
                          const isCollapsed = !!collapsedEventFolders[folder.id];
                          return (
                            <div key={folder.id} className="space-y-1">
                              <button
                                type="button"
                                onClick={() => toggleEventFolder(folder.id)}
                                className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg bg-white/[0.02] hover:bg-white/[0.05] text-xs transition-colors cursor-pointer group"
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[10px] text-veyra-subtle w-3 text-center transition-transform">
                                    {isCollapsed ? '▸' : '▾'}
                                  </span>
                                  <FolderIcon
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: folder.color || palette.primary }}
                                  />
                                  <span className="font-medium text-veyra-text truncate">
                                    {folder.name}
                                  </span>
                                </span>
                                <span className="px-1.5 py-0.5 rounded-full bg-white/[0.05] text-[10px] font-mono text-veyra-muted shrink-0">
                                  {folderNotes.length}
                                </span>
                              </button>
                              {!isCollapsed && (
                                <div className="ml-2.5 pl-2.5 border-l border-veyra-border/50 space-y-1">
                                  {folderNotes.length === 0 ? (
                                    <div className="px-2 py-1.5 text-[11px] italic text-veyra-subtle/70">
                                      Carpeta vacía
                                    </div>
                                  ) : (
                                    folderNotes.map(renderEventNoteCard)
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                        {looseNotes.length > 0 && (
                          <div className="space-y-1.5">
                            {linkedFolders.length > 0 && (
                              <div className="px-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-veyra-subtle">
                                Sin carpeta
                              </div>
                            )}
                            {looseNotes.map(renderEventNoteCard)}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      </div>

      <SharePanel
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        targetType="event"
        targetId={event.id}
        targetName={event.title}
        ownerId={event.user_id}
        currentUserId={currentUserId}
        onLeftCollaboration={onClose}
      />
    </div>
  );
};
