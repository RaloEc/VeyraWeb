import React, { useState } from 'react';
import type { useEvents } from '../../../hooks/useEvents';
import type { useReminders } from '../../../hooks/useReminders';
import type { Note, Folder } from '../../../types/notes';
import type { ReminderPriority, ReminderControlLevel } from '../../../types/reminders';
import type { NoteTemplate } from '../../notes/templates/templatesData';
import { GreetingWidget } from './widgets/GreetingWidget';
import { QuickScratchpadWidget } from './widgets/QuickScratchpadWidget';
import { JoinWithCodeWidget } from './widgets/JoinWithCodeWidget';
import { UnifiedNotesWidget } from './widgets/UnifiedNotesWidget';
import { QuickTemplatesWidget } from './widgets/QuickTemplatesWidget';
import { useSharedNotes } from './useSharedNotes';
import { EventModal } from '../EventModal';
import { ReminderModal } from '../../reminders/ReminderModal';
import { CreateWithVeyraAssistant } from '../../../components/common/CreateWithVeyraAssistant';
import { AssistantChat } from '../../../components/assistant/AssistantChat';
import { FloatingKuralyPanel } from '../../../components/common/FloatingKuralyPanel';
import { isAssistantChatEnabled, useUserSettings } from '../../../context/UserSettingsContext';

export interface AgendaDashboardViewProps {
  eventsHook?: ReturnType<typeof useEvents>;
  remindersHook?: ReturnType<typeof useReminders>;
  allNotes: Note[];
  folders: Folder[];
  userName?: string;
  userEmail?: string;
  currentUserId?: string;
  templates?: NoteTemplate[];
  onSelectEvent: (eventId: string) => void;
  onSelectReminder: (reminderId: string) => void;
  onSelectNote: (noteId: string) => void;
  onSelectFolder?: (folderId: string) => void;
  onCreateFromTemplate?: (template: NoteTemplate) => Promise<void> | void;
  onOpenGlobalSearch?: () => void;
  onCreateNote: (
    folderId?: string | null,
    eventId?: string | null,
    title?: string,
    contentJson?: string
  ) => Promise<{ id: string } | null | void>;
  onOpenFullCalendar: () => void;
  onClose?: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export const AgendaDashboardView: React.FC<AgendaDashboardViewProps> = ({
  eventsHook,
  remindersHook,
  allNotes,
  folders,
  userName,
  userEmail,
  currentUserId,
  templates = [],
  onSelectEvent,
  onSelectReminder,
  onSelectNote,
  onSelectFolder,
  onCreateFromTemplate,
  onCreateNote,
  onOpenFullCalendar,
}) => {
  // Creation modals
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [isQuickAIModalOpen, setIsQuickAIModalOpen] = useState(false);
  const [isQuickAIMinimized, setIsQuickAIMinimized] = useState(false);
  const [isQuickAIExpanded, setIsQuickAIExpanded] = useState(false);
  const [isQuickModalWide, setIsQuickModalWide] = useState(false);
  const { settings } = useUserSettings();
  const useAssistantChatUI = isAssistantChatEnabled(settings);

  const { sharedNotes } = useSharedNotes(currentUserId, allNotes);

  const events = eventsHook?.events || [];
  const todayEvents = eventsHook?.todayEvents || [];
  const todayReminders = remindersHook?.todayReminders || [];

  const handleSaveEvent = async (payload: {
    id?: string;
    title: string;
    description?: string;
    start_time_ms: number;
    end_time_ms: number;
    location?: string;
    color?: string;
    is_all_day?: boolean;
    all_day_date?: string | null;
    timezone?: string;
    tags?: string[] | null;
    repeat_rule?: string | null;
    recurrence_rule?: string | null;
    is_birthday_like?: boolean;
    notification_offset_min?: number | null;
    notification_offsets?: string | null;
    note_id?: string | null;
    attachments?: string | null;
  }) => {
    return await eventsHook?.createEvent({
      title: payload.title,
      description: payload.description,
      start_time_ms: payload.start_time_ms,
      end_time_ms: payload.end_time_ms,
      location: payload.location,
      color: payload.color,
      is_all_day: payload.is_all_day,
      all_day_date: payload.all_day_date,
      timezone: payload.timezone,
      tags: payload.tags,
      repeat_rule: payload.repeat_rule,
      recurrence_rule: payload.recurrence_rule,
      is_birthday_like: payload.is_birthday_like,
      notification_offset_min: payload.notification_offset_min,
      notification_offsets: payload.notification_offsets,
      note_id: payload.note_id,
      attachments: payload.attachments,
    });
  };

  const handleSaveReminder = async (payload: {
    title: string;
    description?: string;
    due_date_ms: number;
    priority?: ReminderPriority;
    control_level?: ReminderControlLevel;
    subtasks?: any[];
    repeat_rule?: string | null;
    attachments?: string | null;
    links?: string | null;
    event_id?: string | null;
    offset_minutes?: number | null;
  }) => {
    return await remindersHook?.createReminder({
      title: payload.title,
      description: payload.description,
      due_date_ms: payload.due_date_ms,
      priority: payload.priority,
      control_level: payload.control_level,
      subtasks: payload.subtasks,
      repeat_rule: payload.repeat_rule,
      attachments: payload.attachments,
      links: payload.links,
      event_id: payload.event_id,
      offset_minutes: payload.offset_minutes,
    });
  };

  const handleOpenNewNote = () => onCreateNote(null, null, 'Nota rápida');

  const handleJoinedResource = async ({
    targetType,
    targetId,
  }: {
    targetType?: string;
    targetId?: string;
    targetName?: string;
    isBatch?: boolean;
  }) => {
    if (targetType === 'event') {
      await eventsHook?.refresh?.();
      if (targetId) onSelectEvent(targetId);
    } else if (targetType === 'reminder') {
      await remindersHook?.refresh?.();
      if (targetId) onSelectReminder(targetId);
    } else if (targetType === 'note') {
      if (targetId) onSelectNote(targetId);
    } else if (targetType === 'folder') {
      if (targetId) onSelectFolder?.(targetId);
    } else {
      await Promise.all([eventsHook?.refresh?.(), remindersHook?.refresh?.()]);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F4F4F6] dark:bg-veyra-canvas overflow-hidden">
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 xl:px-10 pt-4 xl:pt-5 2xl:pt-6 pb-12 custom-scrollbar">
        <div className="max-w-4xl xl:max-w-5xl 2xl:max-w-[1160px] mx-auto flex flex-col space-y-6 lg:space-y-8 xl:space-y-10 2xl:space-y-12">
          {/* Header + Single-line Today Strip + Compact Join with Code (stacked above scratchpad on <lg, top-right on lg+) */}
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div className="min-w-0 flex-1">
              <GreetingWidget
                userName={userName}
                userEmail={userEmail}
                todayEvents={todayEvents}
                todayReminders={todayReminders}
                onSelectEvent={onSelectEvent}
                onSelectReminder={onSelectReminder}
                onOpenFullCalendar={onOpenFullCalendar}
              />
            </div>

            <div className="shrink-0 w-full lg:w-auto lg:pt-0.5">
              <JoinWithCodeWidget compact onJoinedResource={handleJoinedResource} />
            </div>
          </div>

          {/* Quick Scratchpad (Borderless, compact & auto-growing) */}
          <QuickScratchpadWidget
            onCreateNote={async (title, contentHtml) => {
              const res = await onCreateNote(null, null, title, contentHtml);
              return res;
            }}
            onSelectNote={onSelectNote}
          />

          {/* Unified Notes (4 horizontal cards) */}
          <UnifiedNotesWidget
            notes={allNotes}
            sharedNotes={sharedNotes}
            folders={folders}
            onSelectNote={onSelectNote}
            onCreateNote={() => onCreateNote(null, null, 'Nueva nota')}
          />

          {/* Templates (Clean readable row without truncation) */}
          <QuickTemplatesWidget
            templates={templates}
            onCreateFromTemplate={async (tpl) => {
              if (onCreateFromTemplate) {
                await onCreateFromTemplate(tpl);
              }
            }}
          />
        </div>
      </main>

      <FloatingKuralyPanel
        isOpen={isQuickAIModalOpen || isEventModalOpen || isReminderModalOpen}
        isMinimized={isQuickAIMinimized}
        isExpanded={isQuickAIExpanded}
        morphKey={
          isEventModalOpen
            ? 'event'
            : isReminderModalOpen
              ? 'reminder'
              : 'assistant'
        }
        minimizedTitle={
          isEventModalOpen
            ? 'Nuevo Evento'
            : isReminderModalOpen
              ? 'Nuevo Recordatorio'
              : 'Crear con Index'
        }
        hasDraftIndicator={isEventModalOpen || isReminderModalOpen}
        maxWidthClass={
          isEventModalOpen || isReminderModalOpen
            ? isQuickModalWide
              ? 'sm:max-w-3xl'
              : 'sm:max-w-[440px]'
            : undefined
        }
        onRestore={() => setIsQuickAIMinimized(false)}
        onClose={() => {
          setIsQuickAIModalOpen(false);
          setIsQuickAIMinimized(false);
          setIsQuickAIExpanded(false);
          setIsEventModalOpen(false);
          setIsReminderModalOpen(false);
          setIsQuickModalWide(false);
        }}
      >
        {isEventModalOpen ? (
          <EventModal
            isOpen={isEventModalOpen}
            onMinimize={() => setIsQuickAIMinimized(true)}
            isMinimized={isQuickAIMinimized}
            onClose={() => {
              setIsEventModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickModalWide(false);
            }}
            onCancel={() => {
              setIsEventModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickModalWide(false);
              setIsQuickAIModalOpen(true);
            }}
            allNotes={allNotes}
            onSave={handleSaveEvent}
            placement="embedded"
            onAdvancedChange={setIsQuickModalWide}
          />
        ) : isReminderModalOpen ? (
          <ReminderModal
            isOpen={isReminderModalOpen}
            onMinimize={() => setIsQuickAIMinimized(true)}
            isMinimized={isQuickAIMinimized}
            onClose={() => {
              setIsReminderModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickModalWide(false);
            }}
            onCancel={() => {
              setIsReminderModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickModalWide(false);
              setIsQuickAIModalOpen(true);
            }}
            events={events}
            onSave={handleSaveReminder}
            placement="embedded"
            onAdvancedChange={setIsQuickModalWide}
          />
        ) : useAssistantChatUI ? (
          <AssistantChat
            userId={currentUserId}
            events={events}
            reminders={remindersHook?.reminders || []}
            notes={allNotes}
            folders={folders}
            variant="sidebar"
            onMinimize={() => setIsQuickAIMinimized(true)}
            onClose={() => {
              setIsQuickAIModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickAIExpanded(false);
            }}
            onHasProposalChange={setIsQuickAIExpanded}
            onManualReminder={() => {
              setIsQuickAIMinimized(false);
              setIsReminderModalOpen(true);
            }}
            onManualEvent={() => {
              setIsQuickAIMinimized(false);
              setIsEventModalOpen(true);
            }}
            onManualNote={handleOpenNewNote}
            onSaveReminder={async (payload) => await remindersHook?.createReminder(payload)}
            onSaveEvent={async (payload) => await eventsHook?.createEvent(payload)}
            onSaveNote={async (title, contentHtml) => {
              const created = await onCreateNote(null, null, title, contentHtml);
              if (created && typeof created === 'object' && 'id' in created && created.id) {
                onSelectNote(created.id);
              }
            }}
            onSelectEvent={(id) => {
              setIsQuickAIMinimized(true);
              onSelectEvent(id);
            }}
            onSelectReminder={(id) => {
              setIsQuickAIMinimized(true);
              onSelectReminder(id);
            }}
            onSelectNote={(id) => {
              setIsQuickAIMinimized(true);
              onSelectNote(id);
            }}
            autoFocus={true}
          />
        ) : (
          <CreateWithVeyraAssistant
            variant="sidebar"
            onMinimize={() => setIsQuickAIMinimized(true)}
            onClose={() => {
              setIsQuickAIModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickAIExpanded(false);
            }}
            onHasProposalChange={setIsQuickAIExpanded}
            onManualReminder={() => {
              setIsQuickAIMinimized(false);
              setIsReminderModalOpen(true);
            }}
            onManualEvent={() => {
              setIsQuickAIMinimized(false);
              setIsEventModalOpen(true);
            }}
            onManualNote={handleOpenNewNote}
            onSaveReminder={async (payload) => await remindersHook?.createReminder(payload)}
            onSaveEvent={async (payload) => await eventsHook?.createEvent(payload)}
            onSaveNote={async (title, contentHtml) => {
              const created = await onCreateNote(null, null, title, contentHtml);
              if (created && typeof created === 'object' && 'id' in created && created.id) {
                onSelectNote(created.id);
              }
            }}
            autoFocus={true}
          />
        )}
      </FloatingKuralyPanel>
    </div>
  );
};
