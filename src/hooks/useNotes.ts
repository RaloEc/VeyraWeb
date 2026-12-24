import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import type { Folder, Note, NoteContentPaginated } from '../types/notes';
import type { Database } from '../types/database';
import { localDB } from '../lib/db/local-db';
import { syncEngine } from '../lib/sync/syncEngine';
import { extractHashtagsFromNote, syncItemTags } from '../lib/tagUtils';
import { trackUsage } from '../services/telemetryService';

export function useNotes(userId?: string, initialNoteId?: string | null) {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [deletedNotes, setDeletedNotes] = useState<Note[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(initialNoteId || null);
  const [loading, setLoading] = useState<boolean>(true);
  const initialSelectionDoneRef = useRef<boolean>(false);
  const initialNoteIdRef = useRef<string | null | undefined>(initialNoteId);
  const deletedNoteIdsRef = useRef<Set<string>>(new Set());
  const collabSyncChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const broadcastNotesChanged = (payload: {
    action: 'upsert' | 'delete';
    noteId: string;
    note?: Partial<Note> & { id: string };
  }) => {
    collabSyncChannelRef.current?.send({
      type: 'broadcast',
      event: 'NOTES_CHANGED',
      payload,
    }).catch(() => {});
  };
  const selectedNoteIdRef = useRef<string | null>(selectedNoteId);
  const lastSyncedNoteTagsRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    selectedNoteIdRef.current = selectedNoteId;
  }, [selectedNoteId]);

  // Sync selectedNoteId if initialNoteId changes externally
  useEffect(() => {
    if (initialNoteId && !deletedNoteIdsRef.current.has(initialNoteId)) {
      setSelectedNoteId(initialNoteId);
    }
  }, [initialNoteId]);

  // 1. Instant load from IndexedDB (0 ms offline start)
  useEffect(() => {
    let isMounted = true;
    Promise.all([
      localDB.folders.filter((f) => f.deleted === 0).toArray(),
      localDB.notes.filter((n) => n.deleted === 0).toArray(),
      localDB.notes.filter((n) => n.deleted === 1 && (!userId || n.user_id === userId)).toArray(),
    ])
      .then(([cachedFolders, cachedNotes, cachedDeleted]) => {
        if (!isMounted) return;
        if (cachedFolders.length > 0) {
          setFolders(cachedFolders.sort((a, b) => a.name.localeCompare(b.name)));
        }
        if (cachedNotes.length > 0) {
          const sorted = cachedNotes.sort((a, b) => Number(b.updated_at_ms) - Number(a.updated_at_ms));
          setNotes(sorted);
          if (!initialSelectionDoneRef.current) {
            initialSelectionDoneRef.current = true;
            const targetId = initialNoteIdRef.current;
            if (targetId && sorted.some((n) => n.id === targetId)) {
              setSelectedNoteId(targetId);
            } else if (targetId === undefined && sorted.length > 0) {
              setSelectedNoteId(sorted[0].id);
            }
          }
        }
        if (cachedDeleted.length > 0) {
          setDeletedNotes(cachedDeleted);
        }
        if (cachedFolders.length > 0 || cachedNotes.length > 0) {
          setLoading(false);
        }
      })
      .catch((err) => {
        console.warn('[useNotes] Error reading localDB:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [userId]);

  // 2. Fetch data from Supabase or fallback to localDB
  const fetchData = useCallback(async () => {
    if (!userId) return;
    try {
      if (!syncEngine.isOnline()) {
        const [cachedFolders, cachedNotes, cachedDeleted] = await Promise.all([
          localDB.folders.filter((f) => f.deleted === 0).toArray(),
          localDB.notes.filter((n) => n.deleted === 0).toArray(),
          localDB.notes.filter((n) => n.deleted === 1 && n.user_id === userId).toArray(),
        ]);
        setFolders(cachedFolders.sort((a, b) => a.name.localeCompare(b.name)));
        setNotes(cachedNotes.sort((a, b) => Number(b.updated_at_ms) - Number(a.updated_at_ms)));
        setDeletedNotes(cachedDeleted);
        setLoading(false);
        return;
      }

      setLoading(true);
      const [foldersRes, notesRes, deletedNotesRes] = await Promise.all([
        supabase
          .from('folders')
          .select('*')
          .eq('deleted', 0)
          .order('name', { ascending: true }),
        supabase
          .from('notes')
          .select('*')
          .eq('deleted', 0)
          .order('updated_at_ms', { ascending: false }),
        supabase
          .from('notes')
          .select('*')
          .eq('user_id', userId)
          .eq('deleted', 1)
          .order('updated_at_ms', { ascending: false }),
      ]);

      if (foldersRes.data) {
        const fList = (foldersRes.data as unknown as Folder[]).filter((f) => !f.deleted);
        setFolders(fList);
        const activeFolderIds = new Set(fList.map((f) => f.id));
        const staleFolders = await localDB.folders
          .filter((f) => f.deleted === 0 && !activeFolderIds.has(f.id))
          .toArray();
        if (staleFolders.length > 0) {
          await localDB.folders.bulkDelete(staleFolders.map((f) => f.id));
        }
        if (fList.length > 0) {
          await localDB.folders.bulkPut(fList);
        }
      }

      if (notesRes.error) {
        console.error('[useNotes] Error fetching notes from Supabase:', notesRes.error);
      }

      if (notesRes.data) {
        let fetchedNotes = (notesRes.data as unknown as Note[])
          .filter((n) => !deletedNoteIdsRef.current.has(n.id) && n.deleted !== 1)
          .map((n) => ({
            ...n,
            created_at_ms: Number(n.created_at_ms || n.updated_at_ms || n.last_modified_ms || Date.now()),
          }));

        // On initial load: if an initialNoteId was specified and is not in the list, fetch it directly
        const targetId = initialNoteIdRef.current;
        if (
          !initialSelectionDoneRef.current &&
          targetId &&
          !deletedNoteIdsRef.current.has(targetId) &&
          !fetchedNotes.some((n) => n.id === targetId)
        ) {
          const { data: specificNote } = await supabase
            .from('notes')
            .select('*')
            .eq('id', targetId)
            .maybeSingle();

          if (
            specificNote &&
            !deletedNoteIdsRef.current.has(specificNote.id) &&
            specificNote.deleted !== 1
          ) {
            const mappedSpecific = {
              ...(specificNote as unknown as Note),
              created_at_ms: Number(
                specificNote.created_at_ms ||
                specificNote.updated_at_ms ||
                specificNote.last_modified_ms ||
                Date.now()
              ),
            };
            fetchedNotes = [mappedSpecific, ...fetchedNotes];
          }
        }

        setNotes(fetchedNotes);
        const activeNoteIds = new Set(fetchedNotes.map((n) => n.id));
        const staleNotes = await localDB.notes
          .filter((n) => n.deleted === 0 && !activeNoteIds.has(n.id))
          .toArray();
        if (staleNotes.length > 0) {
          await localDB.notes.bulkDelete(staleNotes.map((n) => n.id));
        }
        if (fetchedNotes.length > 0) {
          await localDB.notes.bulkPut(fetchedNotes);
        }

        // Auto select only ONCE on initial load
        if (!initialSelectionDoneRef.current) {
          initialSelectionDoneRef.current = true;
          if (targetId && fetchedNotes.some((n) => n.id === targetId)) {
            setSelectedNoteId(targetId);
          } else if (targetId === undefined && fetchedNotes.length > 0) {
            setSelectedNoteId(fetchedNotes[0].id);
          }
        }
      }

      if (deletedNotesRes.data) {
        const dList = deletedNotesRes.data as unknown as Note[];
        setDeletedNotes(dList);
        if (dList.length > 0) {
          await localDB.notes.bulkPut(dList);
        }
      }
    } catch (err) {
      console.error('[useNotes] Error fetching notes/folders:', err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Refrescar al volver a la pestaña (sincroniza cambios hechos desde móvil/Android)
  useEffect(() => {
    let lastFetch = Date.now();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetch > 5000) {
        lastFetch = Date.now();
        fetchData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, [fetchData]);

  // 3. Realtime subscription for notes and folders
  useEffect(() => {
    if (!userId) return;

    const channelName = `notes-folders-${userId}-${Math.random().toString(36).substring(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notes' },
        async (payload) => {
          const { eventType, new: newRec, old: oldRec } = payload;
          const rawNote = newRec as any;
          const note: Note = {
            ...rawNote,
            created_at_ms: Number(
              rawNote?.created_at_ms ||
              rawNote?.updated_at_ms ||
              rawNote?.last_modified_ms ||
              Date.now()
            ),
          };

          if (eventType === 'INSERT') {
            if (Number(note.deleted) === 1 || deletedNoteIdsRef.current.has(note.id)) {
              setDeletedNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
            } else {
              setNotes((prev) => {
                if (prev.some((n) => n.id === note.id)) {
                  return prev.map((n) => (n.id === note.id ? { ...n, ...note } : n));
                }
                return [note, ...prev];
              });
            }
            await localDB.notes.put(note);
          }

          if (eventType === 'UPDATE') {
            if (Number(note.deleted) === 1) {
              setNotes((prev) => prev.filter((n) => n.id !== note.id));
              setDeletedNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
              if (selectedNoteIdRef.current === note.id) {
                setNotes((remaining) => {
                  const next = remaining.filter((n) => n.id !== note.id);
                  setSelectedNoteId(next.length > 0 ? next[0].id : null);
                  return next;
                });
              }
            } else {
              setNotes((prev) => {
                const exists = prev.some((n) => n.id === note.id);
                if (exists) {
                  return prev.map((n) => (n.id === note.id ? { ...n, ...note } : n));
                }
                return [note, ...prev];
              });
              setDeletedNotes((prev) => prev.filter((n) => n.id !== note.id));
            }
            await localDB.notes.put(note);
          }

          if (eventType === 'DELETE') {
            const oldId = (oldRec as any)?.id;
            if (oldId) {
              setNotes((prev) => prev.filter((n) => n.id !== oldId));
              setDeletedNotes((prev) => prev.filter((n) => n.id !== oldId));
              await localDB.notes.delete(oldId);
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'folders' },
        async (payload) => {
          const { eventType, new: newRec, old: oldRec } = payload;
          const folder = newRec as Folder;

          if (eventType === 'INSERT') {
            if (Number(folder.deleted) !== 1) {
              setFolders((prev) => [...prev.filter((f) => f.id !== folder.id), folder]);
              await localDB.folders.put(folder);
            }
          }

          if (eventType === 'UPDATE') {
            if (Number(folder.deleted) === 1) {
              setFolders((prev) => prev.filter((f) => f.id !== folder.id));
              await localDB.folders.delete(folder.id);
            } else {
              setFolders((prev) => prev.map((f) => (f.id === folder.id ? folder : f)));
              await localDB.folders.put(folder);
            }
          }

          if (eventType === 'DELETE') {
            const oldId = (oldRec as any)?.id;
            if (oldId) {
              setFolders((prev) => prev.filter((f) => f.id !== oldId));
              await localDB.folders.delete(oldId);
            }
          }
        }
      )
      .subscribe();

    const collabChannel = supabase
      .channel(`collab_sync_${userId}`, { config: { private: true } })
      .on('broadcast', { event: 'NOTES_CHANGED' }, async ({ payload }) => {
        try {
          const data = payload as {
            action?: 'upsert' | 'delete';
            noteId?: string;
            note?: Partial<Note> & { id: string };
          };
          if (!data?.noteId) return;

          if (data.action === 'delete') {
            deletedNoteIdsRef.current.add(data.noteId);
            setNotes((prev) => {
              const target = prev.find((n) => n.id === data.noteId);
              if (target) {
                setDeletedNotes((dPrev) => [
                  { ...target, deleted: 1, last_modified_ms: Date.now() },
                  ...dPrev.filter((n) => n.id !== data.noteId),
                ]);
              }
              return prev.filter((n) => n.id !== data.noteId);
            });
            await localDB.notes.update(data.noteId, { deleted: 1, last_modified_ms: Date.now() });
            return;
          }

          if (data.action === 'upsert') {
            const existingLocal = await localDB.notes.get(data.noteId);
            if (existingLocal && data.note) {
              const merged: Note = {
                ...existingLocal,
                ...data.note,
                id: data.noteId,
                deleted: data.note.deleted ? 1 : 0,
              };
              if (merged.deleted === 1) {
                deletedNoteIdsRef.current.add(data.noteId);
                setNotes((prev) => prev.filter((n) => n.id !== data.noteId));
                setDeletedNotes((prev) => [merged, ...prev.filter((n) => n.id !== data.noteId)]);
              } else {
                deletedNoteIdsRef.current.delete(data.noteId);
                setDeletedNotes((prev) => prev.filter((n) => n.id !== data.noteId));
                setNotes((prev) => {
                  const exists = prev.some((n) => n.id === data.noteId);
                  if (exists) return prev.map((n) => (n.id === data.noteId ? { ...n, ...merged } : n));
                  return [merged, ...prev];
                });
              }
              await localDB.notes.put(merged);
            } else {
              // Mostrar inmediatamente con metadatos del broadcast si existen
              if (data.note && !data.note.deleted) {
                const nowMs = Date.now();
                const optimisticNote: Note = {
                  id: data.noteId,
                  user_id: data.note.user_id || userId,
                  folder_id: data.note.folder_id ?? null,
                  event_id: data.note.event_id ?? null,
                  title: data.note.title || 'Nota sin título',
                  content: '',
                  preview_text: data.note.preview_text || '',
                  created_at_ms: Number(data.note.created_at_ms || data.note.updated_at_ms || nowMs),
                  updated_at_ms: Number(data.note.updated_at_ms || data.note.last_modified_ms || nowMs),
                  last_modified_ms: Number(data.note.last_modified_ms || nowMs),
                  is_pinned: data.note.is_pinned ? 1 : 0,
                  deleted: 0,
                  created_at: new Date().toISOString(),
                  sync_mode: data.note.sync_mode === 'yjs' ? 'yjs' : 'rest',
                };
                deletedNoteIdsRef.current.delete(optimisticNote.id);
                setDeletedNotes((prev) => prev.filter((n) => n.id !== optimisticNote.id));
                setNotes((prev) => {
                  if (prev.some((n) => n.id === optimisticNote.id)) return prev;
                  return [optimisticNote, ...prev];
                });
                await localDB.notes.put(optimisticNote);
              }
              const { data: fullNote } = await supabase
                .from('notes')
                .select('*')
                .eq('id', data.noteId)
                .maybeSingle();
              if (fullNote) {
                const rawNote = fullNote as any;
                const note: Note = {
                  ...rawNote,
                  created_at_ms: Number(
                    rawNote.created_at_ms || rawNote.updated_at_ms || rawNote.last_modified_ms || Date.now()
                  ),
                };
                if (Number(note.deleted) === 1) {
                  deletedNoteIdsRef.current.add(note.id);
                  setNotes((prev) => prev.filter((n) => n.id !== note.id));
                  setDeletedNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
                } else {
                  deletedNoteIdsRef.current.delete(note.id);
                  setDeletedNotes((prev) => prev.filter((n) => n.id !== note.id));
                  setNotes((prev) => {
                    if (prev.some((n) => n.id === note.id)) {
                      return prev.map((n) => (n.id === note.id ? { ...n, ...note } : n));
                    }
                    return [note, ...prev];
                  });
                }
                await localDB.notes.put(note);
              }
            }
          }
        } catch (err) {
          console.warn('[useNotes] Error processing NOTES_CHANGED broadcast:', err);
        }
      })
      .subscribe();

    collabSyncChannelRef.current = collabChannel;

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(collabChannel);
      if (collabSyncChannelRef.current === collabChannel) {
        collabSyncChannelRef.current = null;
      }
    };
  }, [userId]);

  // Create folder
  const createFolder = async (
    name: string,
    color = '#3ab0b0',
    parentId: string | null = null,
    eventId: string | null = null
  ) => {
    if (!userId) return;
    const nowMs = Date.now();
    const id = crypto.randomUUID();

    const newFolder: Folder = {
      id,
      user_id: userId,
      parent_id: parentId || null,
      event_id: eventId || null,
      name: name.trim(),
      icon: 'folder',
      color,
      is_pinned: 0,
      created_at_ms: nowMs,
      updated_at_ms: nowMs,
      last_modified_ms: nowMs,
      deleted: 0,
    };

    setFolders((prev) => [...prev, newFolder]);
    await localDB.folders.put(newFolder);
    await syncEngine.enqueue('folders', 'upsert', id, newFolder, nowMs);
  };

  // Update folder
  const updateFolder = async (
    folderId: string,
    updates: Partial<Pick<Folder, 'name' | 'color'>>
  ) => {
    const nowMs = Date.now();
    setFolders((prev) =>
      prev.map((f) =>
        f.id === folderId
          ? { ...f, ...updates, updated_at_ms: nowMs, last_modified_ms: nowMs }
          : f
      )
    );

    const updatePayload = {
      ...updates,
      updated_at_ms: nowMs,
      last_modified_ms: nowMs,
    };

    await localDB.folders.update(folderId, updatePayload);
    await syncEngine.enqueue('folders', 'upsert', folderId, updatePayload, nowMs);
  };

  // Delete folder
  const deleteFolder = async (folderId: string) => {
    const nowMs = Date.now();
    setFolders((prev) => prev.filter((f) => f.id !== folderId && f.parent_id !== folderId));
    setNotes((prev) =>
      prev.map((n) =>
        n.folder_id === folderId
          ? { ...n, folder_id: null, updated_at_ms: nowMs, last_modified_ms: nowMs }
          : n
      )
    );

    if (selectedFolderId === folderId) {
      setSelectedFolderId(null);
    }

    await localDB.folders.update(folderId, { deleted: 1, last_modified_ms: nowMs });
    await syncEngine.enqueue('folders', 'delete', folderId, null, nowMs);
  };

  // Create note
  const createNote = async (
    folderId: string | null = null,
    eventId: string | null = null,
    initialTitle?: string,
    initialHtmlContent?: string,
    options?: {
      a4HeaderFooterConfig?: any;
      pageFormat?: 'infinite' | 'a4';
    }
  ) => {
    if (!userId) return;
    const nowMs = Date.now();
    const id = crypto.randomUUID();
    const pageId = crypto.randomUUID();
    const hasInitialHtml = Boolean(initialHtmlContent && initialHtmlContent.trim());
    const previewText = hasInitialHtml
      ? initialHtmlContent!
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180)
      : '';

    const initialPaginatedContent: NoteContentPaginated = {
      isPaginated: true,
      version: 2,
      layout: 'vertical',
      ...(options?.pageFormat ? { pageFormat: options.pageFormat } : {}),
      ...(options?.a4HeaderFooterConfig ? { a4HeaderFooterConfig: options.a4HeaderFooterConfig } : {}),
      pages: [
        {
          id: pageId,
          content: hasInitialHtml ? initialHtmlContent! : '<p></p>',
        },
      ],
    };

    if (typeof window !== 'undefined' && options?.a4HeaderFooterConfig) {
      try {
        localStorage.setItem(
          `veyra_a4_header_footer_config_${id}`,
          JSON.stringify(options.a4HeaderFooterConfig)
        );
        localStorage.setItem(
          `kuraly_note_page_format_${id}`,
          options.pageFormat ?? 'a4'
        );
      } catch {
        // ignore storage errors
      }
    }

    const newNote: Note = {
      id,
      user_id: userId,
      folder_id: folderId,
      event_id: eventId || null,
      title: initialTitle || 'Nota sin título',
      content: JSON.stringify(initialPaginatedContent),
      created_at_ms: nowMs,
      updated_at_ms: nowMs,
      is_pinned: 0,
      deleted: 0,
      last_modified_ms: nowMs,
      created_at: new Date().toISOString(),
      sync_mode: 'rest',
      preview_text: previewText,
    };

    setNotes((prev) => [newNote, ...prev]);
    setSelectedNoteId(id);

    await localDB.notes.put(newNote);
    await syncEngine.enqueue('notes', 'upsert', id, newNote, nowMs);
    trackUsage('notes', 'create');

    const initialTags = extractHashtagsFromNote(newNote.title, newNote.content);
    const initialTagSig = [...initialTags].sort().join(',');
    lastSyncedNoteTagsRef.current.set(id, initialTagSig);
    if (initialTags.length > 0) {
      syncItemTags(userId, 'note', id, initialTags).catch(() => {});
    }

    // Si hay conexión, sincronizar de inmediato con Supabase para evitar condiciones de carrera con Yjs
    if (syncEngine.isOnline()) {
      (async () => {
        try {
          const { error } = await supabase
            .from('notes')
            .upsert(newNote, { onConflict: 'id' });
          if (error) console.warn('[useNotes] Error en inserción inmediata de nota:', error);
          else {
            broadcastNotesChanged({
              action: 'upsert',
              noteId: id,
              note: {
                id,
                user_id: userId,
                folder_id: folderId,
                event_id: eventId || null,
                title: newNote.title,
                preview_text: newNote.preview_text,
                created_at_ms: nowMs,
                updated_at_ms: nowMs,
                last_modified_ms: nowMs,
                is_pinned: 0,
                deleted: 0,
                sync_mode: 'rest',
              },
            });
          }
        } catch (err) {
          console.warn('[useNotes] Fallo inserción inmediata de nota:', err);
        }
      })();
    }

    return newNote;
  };

  // Duplicate note
  const duplicateNote = async (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (!target || !userId) return null;
    const nowMs = Date.now();
    const newId = crypto.randomUUID();
    const duplicated: Note = {
      ...target,
      id: newId,
      title: `${target.title || 'Nota sin título'} (copia)`,
      created_at_ms: nowMs,
      updated_at_ms: nowMs,
      last_modified_ms: nowMs,
      is_pinned: 0,
      deleted: 0,
    };

    setNotes((prev) => [duplicated, ...prev]);
    setSelectedNoteId(newId);

    await localDB.notes.put(duplicated);
    await syncEngine.enqueue('notes', 'upsert', newId, duplicated, nowMs);

    return duplicated;
  };

  // Save note content and metadata
  const saveNote = async (
    id: string,
    updates: {
      title?: string;
      content?: string;
      htmlContent?: string;
      previewText?: string;
      folder_id?: string | null;
    }
  ) => {
    const nowMs = Date.now();
    const currentNote = notes.find((n) => n.id === id);
    if (!currentNote) return;

    let serializedContent = currentNote.content;
    if (updates.content !== undefined) {
      serializedContent = updates.content;
    } else if (updates.htmlContent !== undefined) {
      try {
        let parsed = currentNote.content ? JSON.parse(currentNote.content) : null;
        if (parsed && parsed.isPaginated && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
          parsed.pages[0].content = updates.htmlContent;
          serializedContent = JSON.stringify(parsed);
        } else {
          serializedContent = JSON.stringify({
            isPaginated: true,
            version: 2,
            layout: 'vertical',
            pages: [{ id: crypto.randomUUID(), content: updates.htmlContent }],
          });
        }
      } catch {
        serializedContent = JSON.stringify({
          isPaginated: true,
          version: 2,
          layout: 'vertical',
          pages: [{ id: crypto.randomUUID(), content: updates.htmlContent }],
        });
      }
    }

    const hasContentUpdate = updates.content !== undefined || updates.htmlContent !== undefined;

    const optimisticUpdates: Partial<Note> = {
      ...(updates.title !== undefined && { title: updates.title }),
      ...(hasContentUpdate && { content: serializedContent }),
      ...(updates.previewText !== undefined && { preview_text: updates.previewText }),
      ...(updates.folder_id !== undefined && { folder_id: updates.folder_id }),
      updated_at_ms: nowMs,
      last_modified_ms: nowMs,
    };

    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...optimisticUpdates } : n))
    );

    const updatePayload: Database['public']['Tables']['notes']['Update'] = {
      id,
      user_id: currentNote.user_id || userId,
      ...(updates.title !== undefined && { title: updates.title }),
      ...(updates.previewText !== undefined && { preview_text: updates.previewText }),
      ...(updates.folder_id !== undefined && { folder_id: updates.folder_id }),
      created_at_ms: currentNote.created_at_ms || nowMs,
      updated_at_ms: nowMs,
      last_modified_ms: nowMs,
    };

    if (currentNote.sync_mode !== 'yjs' && hasContentUpdate) {
      updatePayload.content = serializedContent;
    }

    await localDB.notes.update(id, optimisticUpdates);
    await syncEngine.enqueue('notes', 'upsert', id, updatePayload, nowMs);
    if (updates.title !== undefined || updates.previewText !== undefined || updates.folder_id !== undefined) {
      broadcastNotesChanged({
        action: 'upsert',
        noteId: id,
        note: {
          id,
          ...(updates.title !== undefined && { title: updates.title }),
          ...(updates.previewText !== undefined && { preview_text: updates.previewText }),
          ...(updates.folder_id !== undefined && { folder_id: updates.folder_id }),
          updated_at_ms: nowMs,
          last_modified_ms: nowMs,
          deleted: 0,
        },
      });
    }

    if (updates.title !== undefined || hasContentUpdate) {
      const effectiveTitle = updates.title !== undefined ? updates.title : currentNote.title;
      const effectiveContent = hasContentUpdate ? serializedContent : currentNote.content;
      const noteTags = extractHashtagsFromNote(effectiveTitle, effectiveContent);
      const tagSignature = [...noteTags].sort().join(',');
      if (lastSyncedNoteTagsRef.current.get(id) !== tagSignature) {
        lastSyncedNoteTagsRef.current.set(id, tagSignature);
        syncItemTags(userId, 'note', id, noteTags).catch(() => { });
      }
    }
  };

  // Delete note (soft delete)
  const deleteNote = async (id: string) => {
    const nowMs = Date.now();
    deletedNoteIdsRef.current.add(id);

    const noteToDelete = notes.find((n) => n.id === id);
    if (noteToDelete) {
      setDeletedNotes((prev) => [
        { ...noteToDelete, deleted: 1, last_modified_ms: nowMs },
        ...prev.filter((n) => n.id !== id),
      ]);
    }
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (selectedNoteId === id) {
      const remaining = notes.filter((n) => n.id !== id);
      setSelectedNoteId(remaining.length > 0 ? remaining[0].id : null);
    }

    await localDB.notes.update(id, { deleted: 1, last_modified_ms: nowMs });
    await syncEngine.enqueue('notes', 'delete', id, null, nowMs);
    broadcastNotesChanged({ action: 'delete', noteId: id });
  };

  // Restore note from trash
  const restoreNote = async (id: string) => {
    const nowMs = Date.now();
    deletedNoteIdsRef.current.delete(id);

    const noteToRestore = deletedNotes.find((n) => n.id === id);
    if (!noteToRestore) return;
    const restoredNote = { ...noteToRestore, deleted: 0, last_modified_ms: nowMs };

    setDeletedNotes((prev) => prev.filter((n) => n.id !== id));
    setNotes((prev) => [restoredNote, ...prev.filter((n) => n.id !== id)]);
    setSelectedNoteId(id);

    await localDB.notes.update(id, { deleted: 0, last_modified_ms: nowMs });
    await syncEngine.enqueue('notes', 'upsert', id, { deleted: 0, last_modified_ms: nowMs }, nowMs);
    broadcastNotesChanged({
      action: 'upsert',
      noteId: id,
      note: {
        id,
        title: restoredNote.title,
        preview_text: restoredNote.preview_text,
        folder_id: restoredNote.folder_id,
        event_id: restoredNote.event_id,
        updated_at_ms: restoredNote.updated_at_ms,
        last_modified_ms: nowMs,
        deleted: 0,
      },
    });
  };

  // Permanently delete a note
  const deleteNoteForever = async (id: string) => {
    deletedNoteIdsRef.current.add(id);
    setDeletedNotes((prev) => prev.filter((n) => n.id !== id));
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (selectedNoteId === id) {
      const remaining = notes.filter((n) => n.id !== id);
      setSelectedNoteId(remaining.length > 0 ? remaining[0].id : null);
    }

    await localDB.notes.delete(id);
    await syncEngine.enqueue('notes', 'delete', id, null, Date.now());
  };

  // Empty trash completely
  const emptyTrash = async () => {
    if (!userId) return;
    setDeletedNotes([]);
    try {
      await supabase.from('notes').delete().eq('user_id', userId).eq('deleted', 1);
      const toDelete = await localDB.notes.filter((n) => n.deleted === 1 && n.user_id === userId).toArray();
      for (const d of toDelete) {
        await localDB.notes.delete(d.id);
      }
    } catch (err) {
      console.error('[useNotes] Error emptying trash:', err);
    }
  };

  // Toggle favorite / pin
  const togglePinNote = async (id: string) => {
    const target = notes.find((n) => n.id === id);
    if (!target) return;
    const newPin = target.is_pinned === 1 ? 0 : 1;
    const nowMs = Date.now();

    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_pinned: newPin, last_modified_ms: nowMs } : n))
    );

    await localDB.notes.update(id, { is_pinned: newPin, last_modified_ms: nowMs });
    await syncEngine.enqueue(
      'notes',
      'upsert',
      id,
      { is_pinned: newPin, last_modified_ms: nowMs, created_at_ms: target.created_at_ms || nowMs },
      nowMs
    );
  };

  // Move note to folder
  const moveNote = async (noteId: string, targetFolderId: string | null) => {
    const target = notes.find((n) => n.id === noteId);
    const nowMs = Date.now();
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? { ...n, folder_id: targetFolderId, updated_at_ms: nowMs, last_modified_ms: nowMs }
          : n
      )
    );

    await localDB.notes.update(noteId, { folder_id: targetFolderId, updated_at_ms: nowMs, last_modified_ms: nowMs });
    await syncEngine.enqueue(
      'notes',
      'upsert',
      noteId,
      {
        folder_id: targetFolderId,
        updated_at_ms: nowMs,
        last_modified_ms: nowMs,
        created_at_ms: target?.created_at_ms || nowMs,
      },
      nowMs
    );
  };

  // Move folder inside another folder
  const moveFolder = async (folderId: string, targetParentId: string | null) => {
    const nowMs = Date.now();
    const targetParent = targetParentId ? folders.find((f) => f.id === targetParentId) : null;
    const nextEventId = targetParent ? targetParent.event_id ?? null : null;
    const updatePayload = {
      parent_id: targetParentId,
      event_id: nextEventId,
      updated_at_ms: nowMs,
      last_modified_ms: nowMs,
    };
    setFolders((prev) =>
      prev.map((f) => (f.id === folderId ? { ...f, ...updatePayload } : f))
    );

    await localDB.folders.update(folderId, updatePayload);
    await syncEngine.enqueue('folders', 'upsert', folderId, updatePayload, nowMs);
  };

  // Move folder into a smart notebook (event)
  const moveFolderToEvent = async (folderId: string, targetEventId: string | null) => {
    const nowMs = Date.now();
    const updatePayload = {
      event_id: targetEventId,
      parent_id: null,
      updated_at_ms: nowMs,
      last_modified_ms: nowMs,
    };
    setFolders((prev) =>
      prev.map((f) => (f.id === folderId ? { ...f, ...updatePayload } : f))
    );

    await localDB.folders.update(folderId, updatePayload);
    await syncEngine.enqueue('folders', 'upsert', folderId, updatePayload, nowMs);
  };

  // Move note to event
  const moveNoteToEvent = async (noteId: string, targetEventId: string | null) => {
    const nowMs = Date.now();
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? { ...n, event_id: targetEventId, updated_at_ms: nowMs, last_modified_ms: nowMs }
          : n
      )
    );

    await localDB.notes.update(noteId, { event_id: targetEventId, updated_at_ms: nowMs, last_modified_ms: nowMs });
    await syncEngine.enqueue('notes', 'upsert', noteId, { event_id: targetEventId, updated_at_ms: nowMs, last_modified_ms: nowMs }, nowMs);
  };

  const allAvailableNotes = [...notes, ...deletedNotes];
  const selectedNote = allAvailableNotes.find((n) => n.id === selectedNoteId) || null;

  const filteredNotes = selectedFolderId
    ? notes.filter((n) => n.folder_id === selectedFolderId)
    : notes;

  return {
    folders,
    notes: filteredNotes,
    allNotes: notes,
    deletedNotes,
    selectedFolderId,
    setSelectedFolderId,
    selectedNoteId,
    setSelectedNoteId,
    selectedNote,
    loading,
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
    refresh: fetchData,
  };
}
