import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Loader2, PanelLeft, Search } from 'lucide-react';
import { toast } from '../../lib/toast';
import { NotesSidebar } from './NotesSidebar';
import { CollapsedSidebarRail } from './CollapsedSidebarRail';
import { KuralyLogo } from '../../components/common/KuralyLogo';
import { IndexWordmark } from '../../components/common/IndexWordmark';
import { NoteEditor } from './NoteEditor';
import { EventDetailView } from '../agenda/EventDetailView';
import { ReminderDetailView } from '../agenda/ReminderDetailView';
import { CalendarView } from '../agenda/CalendarView';
import { AgendaDashboardView } from '../agenda/dashboard/AgendaDashboardView';
import { GlobalSearchModal } from '../agenda/dashboard/GlobalSearchModal';
import { CreateWithVeyraAssistant } from '../../components/common/CreateWithVeyraAssistant';
import { AssistantChat } from '../../components/assistant/AssistantChat';
import { FloatingKuralyPanel } from '../../components/common/FloatingKuralyPanel';
import { isAssistantChatEnabled, useUserSettings } from '../../context/UserSettingsContext';
import { PomodoroHeaderPill } from '../../components/common/PomodoroHeaderPill';
import { UserSettingsModal } from '../../components/common/UserSettingsModal';
import { EventModal } from '../agenda/EventModal';
import { ReminderModal } from '../reminders/ReminderModal';
import { useTemplates } from './templates/useTemplates';
import type { NoteTemplate } from './templates/templatesData';
import { useNotes } from '../../hooks/useNotes';
import { useReminders } from '../../hooks/useReminders';
import { useEvents } from '../../hooks/useEvents';
import { useDocumentTitle, type DocumentTitleTarget } from '../../hooks/useDocumentTitle';
import { cn } from '../../lib/utils';

export interface NotesModuleProps {
  userId: string;
  userEmail: string;
  userName?: string;
  userAvatarUrl?: string;
  notesHook?: ReturnType<typeof useNotes>;
  remindersHook?: ReturnType<typeof useReminders>;
  initialEventId?: string | null;
  initialReminderId?: string | null;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onSignOut?: () => void;
}

const MIN_SIDEBAR_WIDTH = 300;
const MAX_SIDEBAR_WIDTH = 480;
const DEFAULT_SIDEBAR_WIDTH = 300;

export const NotesModule: React.FC<NotesModuleProps> = ({
  userId,
  userEmail,
  userName,
  userAvatarUrl,
  notesHook,
  remindersHook,
  initialEventId,
  initialReminderId,
  isSidebarOpen = true,
  onToggleSidebar,
  onSignOut,
}) => {
  const localHook = useNotes(notesHook ? undefined : userId);
  const eventsHook = useEvents(userId);
  const { allTemplates } = useTemplates(userId);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [isQuickAIModalOpen, setIsQuickAIModalOpen] = useState(false);
  const [isQuickAIMinimized, setIsQuickAIMinimized] = useState(false);
  const [pendingSearchHighlight, setPendingSearchHighlight] = useState<{
    noteId: string;
    query: string;
    ts: number;
  } | null>(null);
  const [isQuickAIExpanded, setIsQuickAIExpanded] = useState(false);
  const [isQuickEventModalOpen, setIsQuickEventModalOpen] = useState(false);
  const [isQuickReminderModalOpen, setIsQuickReminderModalOpen] = useState(false);
  const [isQuickModalWide, setIsQuickModalWide] = useState(false);
  const [isPagesSidebarOpen, setIsPagesSidebarOpen] = useState(false);
  const { settings } = useUserSettings();
  const useAssistantChatUI = isAssistantChatEnabled(settings);
  const [quickInitialDate, setQuickInitialDate] = useState<string | undefined>(undefined);
  const [quickInitialTime, setQuickInitialTime] = useState<string | undefined>(undefined);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const {
    folders,
    notes,
    allNotes,
    deletedNotes,
    selectedFolderId,
    setSelectedFolderId,
    selectedNoteId,
    setSelectedNoteId,
    selectedNote,
    createFolder,
    updateFolder,
    deleteFolder,
    moveFolder,
    moveFolderToEvent,
    createNote,
    duplicateNote,
    saveNote,
    deleteNote,
    restoreNote,
    deleteNoteForever,
    emptyTrash,
    togglePinNote,
    moveNote,
    moveNoteToEvent,
  } = notesHook || localHook;

  // State for active Event or Reminder selected in central view
  const [selectedEventId, setSelectedEventId] = useState<string | null>(() => {
    if (initialEventId) return initialEventId;
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(/^\/events\/([^/?#]+)/);
      return match ? match[1] : null;
    }
    return null;
  });

  const [selectedReminderId, setSelectedReminderId] = useState<string | null>(() => {
    if (initialReminderId) return initialReminderId;
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(/^\/reminders\/([^/?#]+)/);
      return match ? match[1] : null;
    }
    return null;
  });

  const [sidebarSection, setSidebarSection] = useState<'notes' | 'agenda'>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path.startsWith('/notes')) {
        return 'notes';
      }
    }
    // Por defecto al entrar a la página principal, la tab activa es 'agenda'
    return 'agenda';
  });

  const [agendaViewMode, setAgendaViewMode] = useState<'dashboard' | 'calendar'>(() => {
    if (typeof window !== 'undefined') {
      if (window.location.pathname.startsWith('/calendar')) {
        return 'calendar';
      }
    }
    return 'dashboard';
  });

  const [isCalendarOpen, setIsCalendarOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path.startsWith('/notes')) {
        return false;
      }
    }
    return true;
  });

  const [liveNoteTitle, setLiveNoteTitle] = useState<{ noteId: string; title: string } | null>(null);
  const handleLiveNoteTitleChange = useCallback((noteId: string, title: string) => {
    setLiveNoteTitle((prev) =>
      prev?.noteId === noteId && prev.title === title ? prev : { noteId, title }
    );
  }, []);

  // Ensure note is not selected simultaneously if an event, reminder or calendar was deep-linked
  useEffect(() => {
    if (selectedEventId || selectedReminderId || isCalendarOpen) {
      setSelectedNoteId(null);
    }
  }, []);

  const selectedEvent = useMemo(
    () => (selectedEventId ? eventsHook.events.find((e) => e.id === selectedEventId) || null : null),
    [selectedEventId, eventsHook.events]
  );

  const selectedReminder = useMemo(
    () =>
      selectedReminderId
        ? remindersHook?.reminders.find((r) => r.id === selectedReminderId) || null
        : null,
    [selectedReminderId, remindersHook?.reminders]
  );

  const handleSectionChange = (section: 'notes' | 'agenda') => {
    setSidebarSection(section);
  };

  const closeSidebarOnMobile = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768 && isSidebarOpen && onToggleSidebar) {
      onToggleSidebar();
    }
  }, [isSidebarOpen, onToggleSidebar]);

  const handleSelectNote = (id: string | null, searchQuery?: string) => {
    setIsSettingsOpen(false);
    setIsCalendarOpen(false);
    setSelectedEventId(null);
    setSelectedReminderId(null);
    setSelectedNoteId(id);
    if (id && searchQuery?.trim()) {
      setPendingSearchHighlight({ noteId: id, query: searchQuery.trim(), ts: Date.now() });
    } else {
      setPendingSearchHighlight(null);
    }
    if (id) closeSidebarOnMobile();
    if (typeof window !== 'undefined') {
      if (id) {
        window.history.pushState({ type: 'note', id }, '', `/notes/${id}`);
      } else {
        window.history.pushState({}, '', '/');
      }
    }
  };

  const openedFromCalendarRef = useRef(false);

  const restoreCalendarOrRoot = () => {
    if (typeof window === 'undefined') return;
    if (openedFromCalendarRef.current) {
      openedFromCalendarRef.current = false;
      setAgendaViewMode('calendar');
      setIsCalendarOpen(true);
      window.history.pushState({ type: 'calendar' }, '', '/calendar');
    } else {
      window.history.pushState({}, '', '/');
    }
  };

  const handleSelectEvent = (id: string | null) => {
    setIsSettingsOpen(false);
    setSelectedReminderId(null);
    setSelectedEventId(id);
    if (id) closeSidebarOnMobile();
    if (typeof window !== 'undefined') {
      if (id) {
        if ((isCalendarOpen && agendaViewMode === 'calendar') || window.location.pathname.startsWith('/calendar')) {
          openedFromCalendarRef.current = true;
        }
        setIsCalendarOpen(false);
        setSelectedNoteId(null);
        window.history.pushState({ type: 'event', id }, '', `/events/${id}`);
      } else {
        restoreCalendarOrRoot();
      }
    }
  };

  const handleSelectReminder = (id: string | null) => {
    setIsSettingsOpen(false);
    setSelectedEventId(null);
    setSelectedReminderId(id);
    if (id) closeSidebarOnMobile();
    if (typeof window !== 'undefined') {
      if (id) {
        if ((isCalendarOpen && agendaViewMode === 'calendar') || window.location.pathname.startsWith('/calendar')) {
          openedFromCalendarRef.current = true;
        }
        setIsCalendarOpen(false);
        setSelectedNoteId(null);
        window.history.pushState({ type: 'reminder', id }, '', `/reminders/${id}`);
      } else {
        restoreCalendarOrRoot();
      }
    }
  };

  const handleOpenCalendar = () => {
    openedFromCalendarRef.current = false;
    setIsSettingsOpen(false);
    setSelectedEventId(null);
    setSelectedReminderId(null);
    setSelectedNoteId(null);
    setAgendaViewMode('calendar');
    setIsCalendarOpen(true);
    closeSidebarOnMobile();
    if (typeof window !== 'undefined') {
      window.history.pushState({ type: 'calendar' }, '', '/calendar');
    }
  };

  const handleOpenDashboard = () => {
    openedFromCalendarRef.current = false;
    setIsSettingsOpen(false);
    setSelectedEventId(null);
    setSelectedReminderId(null);
    setSelectedNoteId(null);
    setAgendaViewMode('dashboard');
    setIsCalendarOpen(false);
    closeSidebarOnMobile();
    if (typeof window !== 'undefined') {
      window.history.pushState({ type: 'dashboard' }, '', '/');
    }
  };

  const handleCloseCalendar = () => {
    openedFromCalendarRef.current = false;
    setIsCalendarOpen(false);
    setAgendaViewMode('dashboard');
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
  };

  // Sync state when browser Back / Forward (popstate) occurs
  useEffect(() => {
    const handlePopState = () => {
      if (typeof window === 'undefined') return;
      const path = window.location.pathname;

      if (path.startsWith('/calendar')) {
        setSidebarSection('agenda');
        setAgendaViewMode('calendar');
        setIsCalendarOpen(true);
        setSelectedEventId(null);
        setSelectedReminderId(null);
        setSelectedNoteId(null);
        return;
      }

      if (path.startsWith('/agenda')) {
        setSidebarSection('agenda');
        setAgendaViewMode('dashboard');
        setIsCalendarOpen(true);
        setSelectedEventId(null);
        setSelectedReminderId(null);
        setSelectedNoteId(null);
        return;
      }

      const eventMatch = path.match(/^\/events\/([^/?#]+)/);
      if (eventMatch) {
        setSidebarSection('agenda');
        setIsCalendarOpen(false);
        setSelectedEventId(eventMatch[1]);
        setSelectedReminderId(null);
        setSelectedNoteId(null);
        return;
      }

      const reminderMatch = path.match(/^\/reminders\/([^/?#]+)/);
      if (reminderMatch) {
        setSidebarSection('agenda');
        setIsCalendarOpen(false);
        setSelectedReminderId(reminderMatch[1]);
        setSelectedEventId(null);
        setSelectedNoteId(null);
        return;
      }

      const noteMatch = path.match(/^\/notes\/([^/?#]+)/);
      if (noteMatch) {
        setSidebarSection('notes');
        setIsCalendarOpen(false);
        setSelectedNoteId(noteMatch[1]);
        setSelectedEventId(null);
        setSelectedReminderId(null);
        return;
      }

      if (path === '/') {
        setSidebarSection('agenda');
        setAgendaViewMode('dashboard');
        setIsCalendarOpen(true);
        setSelectedEventId(null);
        setSelectedReminderId(null);
        setSelectedNoteId(null);
        return;
      }

      if (path === '/notes') {
        setSidebarSection('notes');
        setIsCalendarOpen(false);
        setSelectedEventId(null);
        setSelectedReminderId(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [setSelectedNoteId]);

  // Sidebar width state with localStorage persistence
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return DEFAULT_SIDEBAR_WIDTH;
    const stored = localStorage.getItem('veyra_sidebar_width');
    const parsed = stored ? parseInt(stored, 10) : DEFAULT_SIDEBAR_WIDTH;
    return isNaN(parsed)
      ? DEFAULT_SIDEBAR_WIDTH
      : Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, parsed));
  });

  const [isResizing, setIsResizing] = useState(false);

  const startResizing = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, e.clientX));
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = (e: MouseEvent) => {
      setIsResizing(false);
      const finalWidth = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, e.clientX));
      if (typeof window !== 'undefined') {
        localStorage.setItem('veyra_sidebar_width', String(finalWidth));
      }
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing]);

  const handleCreateNoteInFolder = async () => {
    const newNote = await createNote(selectedFolderId);
    if (newNote) {
      handleSelectNote(newNote.id);
    }
  };

  const handleCreateNoteForEvent = async (eventId: string, folderId?: string | null) => {
    const targetEvent = eventsHook.events.find((e) => e.id === eventId);
    const title = targetEvent ? `Apuntes - ${targetEvent.title}` : 'Apuntes';
    const newNote = await createNote(folderId || null, eventId, title);
    if (newNote) {
      handleSelectNote(newNote.id);
    }
  };

  const handleDeleteNote = async (id: string) => {
    const isCurrent = selectedNoteId === id;
    await deleteNote(id);
    if (isCurrent) {
      const remaining = allNotes.filter((n) => n.id !== id);
      if (remaining.length > 0) {
        handleSelectNote(remaining[0].id);
      } else {
        handleSelectNote(null);
      }
    }
  };

  const isCalendarActive = isCalendarOpen && agendaViewMode === 'calendar';

  const documentTitleTarget = useMemo<DocumentTitleTarget>(() => {
    if (isSettingsOpen) return { kind: 'section', label: 'Ajustes' };
    if (selectedEvent) return { kind: 'event', title: selectedEvent.title };
    if (selectedReminder) return { kind: 'reminder', title: selectedReminder.title };
    if (selectedNote) {
      const currentTitle =
        liveNoteTitle?.noteId === selectedNote.id ? liveNoteTitle.title : selectedNote.title;
      return { kind: 'note', title: currentTitle };
    }
    if (isCalendarActive) return { kind: 'section', label: 'Calendario' };
    return { kind: 'home' };
  }, [
    isSettingsOpen,
    selectedEvent,
    selectedReminder,
    selectedNote,
    liveNoteTitle,
    isCalendarActive,
  ]);

  useDocumentTitle(documentTitleTarget);

  // Global search shortcut (Ctrl+K / Cmd+K)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleSelectFolderFromDashboard = useCallback(
    (folderId: string) => {
      setSelectedFolderId(folderId);
      setSidebarSection('notes');
      if (!isSidebarOpen && onToggleSidebar) {
        onToggleSidebar();
      }
    },
    [setSelectedFolderId, isSidebarOpen, onToggleSidebar]
  );

  const handleCreateNoteFromTemplate = useCallback(
    async (template: NoteTemplate) => {
      const html = template.getContent({ userName });
      const newNote = await createNote(
        selectedFolderId || null,
        null,
        template.title,
        html,
        template.a4HeaderFooterConfig
          ? {
              a4HeaderFooterConfig: template.a4HeaderFooterConfig,
              pageFormat: 'a4',
            }
          : undefined
      );
      if (!newNote) return;
      toast.success(`Nota creada con "${template.title}"`);
      handleSelectNote(newNote.id);
    },
    [createNote, selectedFolderId, userName, handleSelectNote]
  );

  const isNoteEditorActive =
    !isSettingsOpen &&
    !(selectedEventId && eventsHook.loading) &&
    !selectedEvent &&
    !(selectedReminderId && remindersHook?.loading) &&
    !selectedReminder &&
    Boolean(selectedNote);

  return (
    <div className="flex-1 flex h-full overflow-hidden relative">
      {/* Mobile Sidebar Backdrop */}
      {isSidebarOpen && onToggleSidebar && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-[1px] z-40 md:hidden"
          onClick={onToggleSidebar}
          aria-hidden="true"
        />
      )}

      {/* Super Smooth Animated & Resizable Left Sidebar (Drawer on mobile, inline rail/panel on md+) */}
      <div
        className={cn(
          'fixed inset-y-0 left-0 z-50 md:static md:z-auto h-full shrink-0 overflow-hidden max-w-[85vw] md:max-w-none shadow-2xl md:shadow-none',
          isResizing
            ? 'transition-none'
            : 'transition-[width,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isSidebarOpen
            ? 'opacity-100'
            : 'w-0 md:w-14 opacity-0 md:opacity-100 pointer-events-none md:pointer-events-auto'
        )}
        style={{ width: isSidebarOpen ? `${sidebarWidth}px` : undefined }}
      >
        {isSidebarOpen ? (
          <div style={{ width: `${sidebarWidth}px` }} className="h-full max-w-[85vw] md:max-w-none relative">
            <NotesSidebar
              folders={folders}
              notes={notes}
              allNotes={allNotes}
              deletedNotes={deletedNotes}
              selectedFolderId={selectedFolderId}
              onSelectFolder={setSelectedFolderId}
              selectedNoteId={selectedNoteId}
              onSelectNote={handleSelectNote}
              selectedEventId={selectedEventId}
              onSelectEvent={handleSelectEvent}
              selectedReminderId={selectedReminderId}
              onSelectReminder={handleSelectReminder}
              onOpenCalendar={handleOpenCalendar}
              isCalendarOpen={isCalendarActive && !selectedNote && !selectedEvent && !selectedReminder}
              onOpenDashboard={handleOpenDashboard}
              isDashboardActive={!isCalendarActive && !selectedNote && !selectedEvent && !selectedReminder}
              sidebarSection={sidebarSection}
              onSectionChange={handleSectionChange}
              onCreateNote={handleCreateNoteInFolder}
              onCreateFolder={createFolder}
              onUpdateFolder={updateFolder}
              onDeleteFolder={deleteFolder}
              onCreateNoteForEvent={handleCreateNoteForEvent}
              onMoveNote={moveNote}
              onMoveFolder={moveFolder}
              onMoveFolderToEvent={moveFolderToEvent}
              onMoveNoteToEvent={moveNoteToEvent}
              onDuplicateNote={duplicateNote}
              onDeleteNote={handleDeleteNote}
              onRestoreNote={restoreNote}
              onDeleteForever={deleteNoteForever}
              onEmptyTrash={emptyTrash}
              onTogglePinNote={togglePinNote}
              onToggleSidebar={onToggleSidebar}
              remindersHook={remindersHook}
              eventsHook={eventsHook}
              userId={userId}
              userEmail={userEmail}
              userName={userName}
              userAvatarUrl={userAvatarUrl}
              onOpenSettings={() => {
                setIsSettingsOpen(true);
                closeSidebarOnMobile();
              }}
              isSettingsActive={isSettingsOpen}
              onSignOut={onSignOut}
            />

            {/* Draggable Resizer Edge (Desktop only) */}
            <div
              onMouseDown={startResizing}
              title="Arrastra para cambiar el ancho"
              className={cn(
                'hidden md:block absolute top-0 right-0 w-1.5 h-full cursor-col-resize z-30 transition-colors',
                isResizing ? 'bg-accent' : 'hover:bg-accent/50'
              )}
            />
          </div>
        ) : (
          <CollapsedSidebarRail
            allNotes={allNotes}
            selectedNoteId={selectedNoteId}
            selectedEventId={selectedEventId}
            selectedReminderId={selectedReminderId}
            isCalendarOpen={isCalendarActive && !selectedNote && !selectedEvent && !selectedReminder}
            isDashboardActive={!isCalendarActive && !selectedNote && !selectedEvent && !selectedReminder}
            isSettingsActive={isSettingsOpen}
            sidebarSection={sidebarSection}
            remindersHook={remindersHook}
            eventsHook={eventsHook}
            userName={userName}
            userEmail={userEmail}
            userAvatarUrl={userAvatarUrl}
            onExpandSidebar={(targetSection) => {
              if (targetSection) {
                handleSectionChange(targetSection);
              }
              onToggleSidebar?.();
            }}
            onCreateNote={handleCreateNoteInFolder}
            onOpenDashboard={handleOpenDashboard}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onSelectNote={handleSelectNote}
            renderNotesFlyout={(closeFlyout) => (
              <NotesSidebar
                flyoutMode
                folders={folders}
                notes={notes}
                allNotes={allNotes}
                deletedNotes={deletedNotes}
                selectedFolderId={selectedFolderId}
                onSelectFolder={setSelectedFolderId}
                selectedNoteId={selectedNoteId}
                onSelectNote={(id) => {
                  handleSelectNote(id);
                  closeFlyout();
                }}
                selectedEventId={selectedEventId}
                onSelectEvent={(id) => {
                  handleSelectEvent(id);
                  closeFlyout();
                }}
                selectedReminderId={selectedReminderId}
                onSelectReminder={(id) => {
                  handleSelectReminder(id);
                  closeFlyout();
                }}
                onOpenCalendar={() => {
                  handleOpenCalendar();
                  closeFlyout();
                }}
                isCalendarOpen={isCalendarActive && !selectedNote && !selectedEvent && !selectedReminder}
                onOpenDashboard={() => {
                  handleOpenDashboard();
                  closeFlyout();
                }}
                isDashboardActive={!isCalendarActive && !selectedNote && !selectedEvent && !selectedReminder}
                sidebarSection="notes"
                onSectionChange={handleSectionChange}
                onCreateNote={() => {
                  closeFlyout();
                  handleCreateNoteInFolder();
                }}
                onCreateFolder={createFolder}
                onUpdateFolder={updateFolder}
                onDeleteFolder={deleteFolder}
                onCreateNoteForEvent={(eventId, folderId) => {
                  closeFlyout();
                  handleCreateNoteForEvent(eventId, folderId);
                }}
                onMoveNote={moveNote}
                onMoveFolder={moveFolder}
                onMoveFolderToEvent={moveFolderToEvent}
                onMoveNoteToEvent={moveNoteToEvent}
                onDuplicateNote={duplicateNote}
                onDeleteNote={handleDeleteNote}
                onRestoreNote={restoreNote}
                onDeleteForever={deleteNoteForever}
                onEmptyTrash={emptyTrash}
                onTogglePinNote={togglePinNote}
                remindersHook={remindersHook}
                eventsHook={eventsHook}
                userId={userId}
                userEmail={userEmail}
                userName={userName}
                userAvatarUrl={userAvatarUrl}
              />
            )}
            renderAgendaFlyout={(closeFlyout) => (
              <NotesSidebar
                flyoutMode
                folders={folders}
                notes={notes}
                allNotes={allNotes}
                deletedNotes={deletedNotes}
                selectedFolderId={selectedFolderId}
                onSelectFolder={setSelectedFolderId}
                selectedNoteId={selectedNoteId}
                onSelectNote={(id) => {
                  handleSelectNote(id);
                  closeFlyout();
                }}
                selectedEventId={selectedEventId}
                onSelectEvent={(id) => {
                  handleSelectEvent(id);
                  closeFlyout();
                }}
                selectedReminderId={selectedReminderId}
                onSelectReminder={(id) => {
                  handleSelectReminder(id);
                  closeFlyout();
                }}
                onOpenCalendar={() => {
                  handleOpenCalendar();
                  closeFlyout();
                }}
                isCalendarOpen={isCalendarActive && !selectedNote && !selectedEvent && !selectedReminder}
                onOpenDashboard={() => {
                  handleOpenDashboard();
                  closeFlyout();
                }}
                isDashboardActive={!isCalendarActive && !selectedNote && !selectedEvent && !selectedReminder}
                sidebarSection="agenda"
                onSectionChange={handleSectionChange}
                onCreateNote={() => {
                  closeFlyout();
                  handleCreateNoteInFolder();
                }}
                onCreateFolder={createFolder}
                onUpdateFolder={updateFolder}
                onDeleteFolder={deleteFolder}
                onCreateNoteForEvent={(eventId, folderId) => {
                  closeFlyout();
                  handleCreateNoteForEvent(eventId, folderId);
                }}
                onMoveNote={moveNote}
                onMoveFolder={moveFolder}
                onMoveFolderToEvent={moveFolderToEvent}
                onMoveNoteToEvent={moveNoteToEvent}
                onDuplicateNote={duplicateNote}
                onDeleteNote={handleDeleteNote}
                onRestoreNote={restoreNote}
                onDeleteForever={deleteNoteForever}
                onEmptyTrash={emptyTrash}
                onTogglePinNote={togglePinNote}
                remindersHook={remindersHook}
                eventsHook={eventsHook}
                userId={userId}
                userEmail={userEmail}
                userName={userName}
                userAvatarUrl={userAvatarUrl}
              />
            )}
          />
        )}
      </div>

      {/* Main Center Stage with Permanent Clean Top Header (hidden when NoteEditor renders its unified contextual header) */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden bg-veyra-canvas">
        {!isNoteEditorActive && (
          <header className="h-12 border-b border-veyra-border px-4 md:px-6 flex items-center justify-between gap-3 shrink-0 bg-veyra-canvas/90 backdrop-blur-md z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            {!isSidebarOpen && (
              <div className="flex items-center gap-1.5 min-w-0 md:hidden">
                <div className="flex items-center gap-1.5 min-w-0">
                  <KuralyLogo className="w-7 h-7 shrink-0" />
                  <IndexWordmark className="text-[16px]" />
                </div>
                {onToggleSidebar && (
                  <button
                    type="button"
                    onClick={onToggleSidebar}
                    title="Mostrar barra lateral (Ctrl+\)"
                    className="p-1.5 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer"
                  >
                    <PanelLeft className="w-4 h-4 text-accent" />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsGlobalSearchOpen(true)}
              title="Buscar en todo Index (Ctrl+K)"
              className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg bg-veyra-elevated/50 border border-veyra-border/80 hover:bg-veyra-elevated hover:border-accent/40 text-xs text-veyra-muted hover:text-veyra-text transition-colors cursor-pointer sm:w-56 md:w-64"
            >
              <span className="flex items-center gap-2 min-w-0 truncate">
                <Search className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className="truncate hidden sm:inline">Buscar en Index...</span>
              </span>
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.2 rounded bg-veyra-canvas border border-veyra-border text-[10px] font-mono text-veyra-subtle shrink-0">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2 min-w-0 ml-auto">
            <PomodoroHeaderPill />
          </div>
        </header>
        )}

        <div className="flex-1 min-h-0 flex overflow-hidden">
          {isSettingsOpen && (
            <div key="settings-stage" className="flex-1 min-w-0 flex h-full overflow-hidden veyra-stage-enter">
              <UserSettingsModal
                isOpen={isSettingsOpen}
                onClose={() => setIsSettingsOpen(false)}
                userId={userId}
                userEmail={userEmail}
                userName={userName}
                userAvatarUrl={userAvatarUrl}
                onSignOut={onSignOut}
              />
            </div>
          )}
          {selectedEventId && eventsHook.loading ? (
            !isSettingsOpen && (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-veyra-muted bg-veyra-canvas">
                <Loader2 className="w-6 h-6 text-accent animate-spin mb-3" />
                <h3 className="text-sm font-medium text-veyra-text">Cargando evento...</h3>
              </div>
            )
          ) : selectedEvent ? (
            !isSettingsOpen && (
              <div
                key={`event-stage-${(selectedEvent.title || '').trim().toLowerCase() || selectedEvent.id}`}
                className="flex-1 min-w-0 flex h-full overflow-hidden veyra-stage-enter"
              >
                <EventDetailView
                  event={selectedEvent}
                  allNotes={allNotes}
                  folders={folders}
                  remindersHook={remindersHook}
                  eventsHook={eventsHook}
                  onSelectNote={handleSelectNote}
                  onCreateNoteForEvent={async (folderId, title) => {
                    const newNote = await createNote(folderId || null, selectedEvent.id, title);
                    if (newNote) {
                      handleSelectNote(newNote.id);
                    }
                  }}
                  onDeleteNote={handleDeleteNote}
                  onSelectReminder={handleSelectReminder}
                  onClose={() => handleSelectEvent(null)}
                  isSidebarOpen={true}
                  onToggleSidebar={onToggleSidebar}
                  currentUserId={userId}
                />
              </div>
            )
          ) : selectedReminderId && remindersHook?.loading ? (
            !isSettingsOpen && (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-veyra-muted bg-veyra-canvas">
                <Loader2 className="w-6 h-6 text-accent animate-spin mb-3" />
                <h3 className="text-sm font-medium text-veyra-text">Cargando recordatorio...</h3>
              </div>
            )
          ) : selectedReminder ? (
            !isSettingsOpen && (
              <div
                key={`reminder-stage-${selectedReminder.id}`}
                className="flex-1 min-w-0 flex h-full overflow-hidden veyra-stage-enter"
              >
                <ReminderDetailView
                  reminder={selectedReminder}
                  allNotes={allNotes}
                  eventsHook={eventsHook}
                  remindersHook={remindersHook}
                  onSelectNote={handleSelectNote}
                  onSelectEvent={handleSelectEvent}
                  onClose={() => handleSelectReminder(null)}
                  isSidebarOpen={true}
                  onToggleSidebar={onToggleSidebar}
                  currentUserId={userId}
                />
              </div>
            )
          ) : selectedNote ? (
            <div className={isSettingsOpen ? 'hidden' : 'contents'}>
              <NoteEditor
                note={selectedNote}
                currentUserId={userId}
                userEmail={userEmail}
                userName={userName}
                onSaveNote={saveNote}
                onRestoreNote={restoreNote}
                onCloseNote={() => handleSelectNote(null)}
                isSidebarOpen={isSidebarOpen}
                onToggleSidebar={onToggleSidebar}
                onOpenGlobalSearch={() => setIsGlobalSearchOpen(true)}
                folders={folders}
                events={eventsHook.events}
                onSelectFolder={setSelectedFolderId}
                onSelectEvent={handleSelectEvent}
                pendingSearchHighlight={
                  pendingSearchHighlight && pendingSearchHighlight.noteId === selectedNote.id
                    ? pendingSearchHighlight
                    : null
                }
                onConsumeSearchHighlight={() => setPendingSearchHighlight(null)}
                onLiveTitleChange={handleLiveNoteTitleChange}
                onPagesSidebarOpenChange={setIsPagesSidebarOpen}
              />
            </div>
          ) : isCalendarActive ? (
            !isSettingsOpen && (
              <div key="calendar-stage" className="flex-1 min-w-0 flex h-full overflow-hidden veyra-stage-enter">
                <CalendarView
                  eventsHook={eventsHook}
                  remindersHook={remindersHook}
                  allNotes={allNotes}
                  onSelectEvent={handleSelectEvent}
                  onSelectReminder={handleSelectReminder}
                  onRequestCreateEvent={(dateYmd, timeStr) => {
                    setQuickInitialDate(dateYmd);
                    setQuickInitialTime(timeStr);
                    setIsQuickReminderModalOpen(false);
                    setIsQuickAIModalOpen(false);
                    setIsQuickAIMinimized(false);
                    setIsQuickModalWide(false);
                    setIsQuickEventModalOpen(true);
                  }}
                  onRequestCreateReminder={(dateYmd, timeStr) => {
                    setQuickInitialDate(dateYmd);
                    setQuickInitialTime(timeStr);
                    setIsQuickEventModalOpen(false);
                    setIsQuickAIModalOpen(false);
                    setIsQuickAIMinimized(false);
                    setIsQuickModalWide(false);
                    setIsQuickReminderModalOpen(true);
                  }}
                  onClose={handleCloseCalendar}
                  onOpenDashboard={handleOpenDashboard}
                  isSidebarOpen={true}
                  onToggleSidebar={onToggleSidebar}
                  hideViewSwitcher={true}
                />
              </div>
            )
          ) : (
            !isSettingsOpen && (
              <div key="dashboard-stage" className="flex-1 min-w-0 flex h-full overflow-hidden veyra-stage-enter">
                <AgendaDashboardView
                  eventsHook={eventsHook}
                  remindersHook={remindersHook}
                  allNotes={allNotes}
                  folders={folders}
                  userName={userName}
                  userEmail={userEmail}
                  currentUserId={userId}
                  templates={allTemplates}
                  onSelectEvent={handleSelectEvent}
                  onSelectReminder={handleSelectReminder}
                  onSelectNote={handleSelectNote}
                  onSelectFolder={handleSelectFolderFromDashboard}
                  onCreateFromTemplate={handleCreateNoteFromTemplate}
                  onOpenGlobalSearch={() => setIsGlobalSearchOpen(true)}
                  onCreateNote={async (folderId, eventId, title, contentHtml) => {
                    const newNote = await createNote(folderId || null, eventId || null, title, contentHtml);
                    return newNote || null;
                  }}
                  onOpenFullCalendar={handleOpenCalendar}
                  isSidebarOpen={isSidebarOpen}
                  onToggleSidebar={onToggleSidebar}
                />
              </div>
            )
          )}
        </div>
      </div>

      <FloatingKuralyPanel
        isOpen={isQuickAIModalOpen || isQuickEventModalOpen || isQuickReminderModalOpen}
        isMinimized={isQuickAIMinimized}
        isExpanded={isQuickAIExpanded}
        morphKey={
          isQuickEventModalOpen
            ? 'event'
            : isQuickReminderModalOpen
              ? 'reminder'
              : 'assistant'
        }
        minimizedTitle={
          isQuickEventModalOpen
            ? 'Nuevo Evento'
            : isQuickReminderModalOpen
              ? 'Nuevo Recordatorio'
              : 'Crear con Index'
        }
        hasDraftIndicator={isQuickEventModalOpen || isQuickReminderModalOpen}
        rightOffsetClass={
          selectedNote && !isSettingsOpen && isPagesSidebarOpen
            ? 'right-4 md:right-[336px]'
            : 'right-4'
        }
        maxWidthClass={
          isQuickEventModalOpen || isQuickReminderModalOpen
            ? isQuickModalWide
              ? 'sm:max-w-3xl'
              : 'sm:max-w-[440px]'
            : undefined
        }
        onOpen={() => {
          setIsQuickAIModalOpen(true);
          setIsQuickAIMinimized(false);
        }}
        onRestore={() => setIsQuickAIMinimized(false)}
        onClose={() => {
          setIsQuickAIModalOpen(false);
          setIsQuickAIMinimized(false);
          setIsQuickAIExpanded(false);
          setIsQuickEventModalOpen(false);
          setIsQuickReminderModalOpen(false);
          setIsQuickModalWide(false);
          setQuickInitialDate(undefined);
          setQuickInitialTime(undefined);
        }}
      >
        {isQuickEventModalOpen ? (
          <EventModal
            isOpen={isQuickEventModalOpen}
            onMinimize={() => setIsQuickAIMinimized(true)}
            isMinimized={isQuickAIMinimized}
            allNotes={allNotes}
            initialDateStr={quickInitialDate}
            initialTimeStr={quickInitialTime}
            onClose={() => {
              setIsQuickEventModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickModalWide(false);
              setQuickInitialDate(undefined);
              setQuickInitialTime(undefined);
            }}
            onCancel={() => {
              setIsQuickEventModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickModalWide(false);
              setQuickInitialDate(undefined);
              setQuickInitialTime(undefined);
              setIsQuickAIModalOpen(true);
            }}
            onSave={async (payload) => await eventsHook?.createEvent(payload)}
            placement="embedded"
            onAdvancedChange={setIsQuickModalWide}
          />
        ) : isQuickReminderModalOpen ? (
          <ReminderModal
            isOpen={isQuickReminderModalOpen}
            onMinimize={() => setIsQuickAIMinimized(true)}
            isMinimized={isQuickAIMinimized}
            initialDateStr={quickInitialDate}
            initialTimeStr={quickInitialTime}
            onClose={() => {
              setIsQuickReminderModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickModalWide(false);
              setQuickInitialDate(undefined);
              setQuickInitialTime(undefined);
            }}
            onCancel={() => {
              setIsQuickReminderModalOpen(false);
              setIsQuickAIMinimized(false);
              setIsQuickModalWide(false);
              setQuickInitialDate(undefined);
              setQuickInitialTime(undefined);
              setIsQuickAIModalOpen(true);
            }}
            events={eventsHook.events}
            onSave={async (payload) => await remindersHook?.createReminder(payload)}
            placement="embedded"
            onAdvancedChange={setIsQuickModalWide}
          />
        ) : useAssistantChatUI ? (
          <AssistantChat
            userId={userId}
            events={eventsHook.events}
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
              setIsQuickReminderModalOpen(true);
            }}
            onManualEvent={() => {
              setIsQuickAIMinimized(false);
              setIsQuickEventModalOpen(true);
            }}
            onManualNote={async () => {
              const newNote = await createNote(null, null, 'Nota rápida');
              if (newNote) handleSelectNote(newNote.id);
            }}
            onSaveReminder={async (payload) => await remindersHook?.createReminder(payload)}
            onSaveEvent={async (payload) => await eventsHook?.createEvent(payload)}
            onSaveNote={async (title, contentHtml) => {
              const created = await createNote(null, null, title, contentHtml);
              if (created && created.id) {
                handleSelectNote(created.id);
              }
            }}
            onSelectEvent={(id) => {
              setIsQuickAIMinimized(true);
              handleSelectEvent(id);
            }}
            onSelectReminder={(id) => {
              setIsQuickAIMinimized(true);
              handleSelectReminder(id);
            }}
            onSelectNote={(id) => {
              setIsQuickAIMinimized(true);
              handleSelectNote(id);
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
              setIsQuickReminderModalOpen(true);
            }}
            onManualEvent={() => {
              setIsQuickAIMinimized(false);
              setIsQuickEventModalOpen(true);
            }}
            onManualNote={async () => {
              const newNote = await createNote(null, null, 'Nota rápida');
              if (newNote) handleSelectNote(newNote.id);
            }}
            onSaveReminder={async (payload) => await remindersHook?.createReminder(payload)}
            onSaveEvent={async (payload) => await eventsHook?.createEvent(payload)}
            onSaveNote={async (title, contentHtml) => {
              const created = await createNote(null, null, title, contentHtml);
              if (created && created.id) {
                handleSelectNote(created.id);
              }
            }}
            autoFocus={true}
          />
        )}
      </FloatingKuralyPanel>

      <GlobalSearchModal
        isOpen={isGlobalSearchOpen}
        onClose={() => setIsGlobalSearchOpen(false)}
        notes={allNotes}
        folders={folders}
        events={eventsHook.events}
        reminders={remindersHook?.reminders || []}
        templates={allTemplates}
        onSelectNote={handleSelectNote}
        onSelectFolder={handleSelectFolderFromDashboard}
        onSelectEvent={handleSelectEvent}
        onSelectReminder={handleSelectReminder}
        onCreateFromTemplate={handleCreateNoteFromTemplate}
        onCreateBlankNote={async () => {
          const newNote = await createNote(null, null, 'Nueva nota');
          if (newNote) handleSelectNote(newNote.id);
        }}
        onOpenCalendar={handleOpenCalendar}
      />
    </div>
  );
};
