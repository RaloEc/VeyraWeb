import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { normalizeReminderControlLevel, type Reminder, type ReminderPriority, type ReminderControlLevel, type Subtask } from '../types/reminders';
import { isDateToday, parseSubtasks } from '../lib/utils';
import { computeNextReminderOccurrence } from '../services/recurrence/recurrenceEngine';
import { localDB } from '../lib/db/local-db';
import { syncEngine } from '../lib/sync/syncEngine';
import { extractHashtags, syncItemTags } from '../lib/tagUtils';
import { CollaborationService } from '../lib/collaborationService';
import { triggerReminderCompletionCelebration } from '../lib/celebrationEffects';
import { trackUsage } from '../services/telemetryService';

function formatSharedOwnerName(rawName?: string | null, email?: string | null): string | undefined {
  let display = rawName?.trim() || undefined;
  if (display && display.includes('@')) {
    const prefix = display.split('@')[0];
    display = prefix ? prefix.charAt(0).toUpperCase() + prefix.slice(1) : undefined;
  }
  if (!display && email && email.includes('@')) {
    const prefix = email.split('@')[0];
    display = prefix ? prefix.charAt(0).toUpperCase() + prefix.slice(1) : undefined;
  }
  return display;
}

function isViewerOnlyReminder(r?: Reminder | null): boolean {
  return Boolean(r && r.is_shared === 1 && r.shared_role === 'viewer');
}

function isSharedOrCollaborative(r?: Reminder | null, currentUserId?: string): boolean {
  return Boolean(
    r && (r.is_shared === 1 || r.has_collaborators || (currentUserId && r.user_id !== currentUserId))
  );
}

async function enrichSharedReminders(list: Reminder[], currentUserId: string): Promise<Reminder[]> {
  if (list.length === 0) return list;

  const sharedItems = list.filter((r) => r.user_id !== currentUserId);
  const roleMap = new Map<string, 'viewer' | 'editor'>();
  const ownedSharedIds = new Set<string>();
  const ownerNameMap = new Map<string, string>();

  try {
    const [memberCollabsRes, ownedCollabsRes] = await Promise.all([
      sharedItems.length > 0
        ? supabase
            .from('collaborations')
            .select('target_id, role')
            .eq('target_type', 'reminder')
            .eq('member_id', currentUserId)
        : Promise.resolve({ data: null }),
      supabase
        .from('collaborations')
        .select('target_id')
        .eq('target_type', 'reminder')
        .eq('owner_id', currentUserId),
    ]);

    if (memberCollabsRes.data) {
      for (const row of memberCollabsRes.data) {
        roleMap.set(row.target_id, row.role === 'editor' ? 'editor' : 'viewer');
      }
    }
    if (ownedCollabsRes.data) {
      for (const row of ownedCollabsRes.data) {
        ownedSharedIds.add(row.target_id);
      }
    }
  } catch (err) {
    console.warn('[useReminders] Error resolving collaboration roles:', err);
  }

  if (sharedItems.length > 0) {
    const ownerIds = [...new Set(sharedItems.map((r) => r.user_id))];
    const rawNameByOwner = new Map<string, string>();
    const emailByOwner = new Map<string, string>();

    try {
      const [profilesRes, activitiesRes] = await Promise.all([
        supabase.from('profiles').select('id, email').in('id', ownerIds),
        supabase
          .from('collaboration_activity')
          .select('actor_id, actor_name')
          .in('actor_id', ownerIds)
          .not('actor_name', 'is', null)
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (profilesRes.data) {
        for (const p of profilesRes.data) {
          if (p.email) emailByOwner.set(p.id, p.email);
        }
      }
      if (activitiesRes.data) {
        for (const act of activitiesRes.data) {
          if (act.actor_name && !rawNameByOwner.has(act.actor_id)) {
            rawNameByOwner.set(act.actor_id, act.actor_name);
          }
        }
      }
    } catch (err) {
      console.warn('[useReminders] Error resolving shared owner names:', err);
    }

    for (const ownerId of ownerIds) {
      const formatted = formatSharedOwnerName(
        rawNameByOwner.get(ownerId),
        emailByOwner.get(ownerId)
      );
      if (formatted) {
        ownerNameMap.set(ownerId, formatted);
      }
    }
  }

  return list.map((r) => {
    const isShared = r.user_id !== currentUserId;
    return {
      ...r,
      is_shared: isShared ? 1 : 0,
      shared_owner_id: isShared ? r.user_id : undefined,
      shared_role: isShared ? roleMap.get(r.id) ?? 'viewer' : undefined,
      shared_owner_name: isShared ? ownerNameMap.get(r.user_id) : undefined,
      has_collaborators: isShared || ownedSharedIds.has(r.id),
    };
  });
}

export function useReminders(userId?: string) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // 1. Initial instant load from IndexedDB (0 ms offline start)
  useEffect(() => {
    let isMounted = true;
    localDB.reminders
      .filter((r) => r.deleted === 0 && (!userId || r.user_id === userId || (r as unknown as { is_shared?: number }).is_shared === 1))
      .sortBy('due_date_ms')
      .then((cached) => {
        if (isMounted && cached.length > 0) {
          setReminders(cached);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.warn('[useReminders] Error reading from localDB:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [userId]);

  // 2. Fetch and sync reminders with Supabase
  const fetchReminders = useCallback(async () => {
    if (!userId) return;
    try {
      syncEngine.setUserId(userId);

      // Check offline first
      if (!syncEngine.isOnline()) {
        const cached = await localDB.reminders
          .filter((r) => r.deleted === 0 && (r.user_id === userId || (r as unknown as { is_shared?: number }).is_shared === 1))
          .sortBy('due_date_ms');
        setReminders(cached);
        setLoading(false);
        return;
      }

      setLoading(true);
      const recentCompletedCutoffMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const { data, error } = await supabase
        .from('reminders')
        .select('*')
        .eq('deleted', 0)
        .or(`status.neq.completed,last_modified_ms.gte.${recentCompletedCutoffMs}`)
        .order('due_date_ms', { ascending: true });

      if (error) throw error;

      const rawList = (data as unknown as Reminder[]) || [];
      const remoteList = await enrichSharedReminders(rawList, userId);

      // Save to local IndexedDB for future offline usage
      if (remoteList.length > 0) {
        await localDB.reminders.bulkPut(remoteList);
      }

      setReminders(remoteList);
    } catch (err: unknown) {
      console.error('[useReminders] Error fetching:', err);
      setError((err as Error).message);
      // Fallback to local DB
      const cached = await localDB.reminders
        .filter((r) => r.deleted === 0 && (!userId || r.user_id === userId || (r as unknown as { is_shared?: number }).is_shared === 1))
        .sortBy('due_date_ms');
      if (cached.length > 0) {
        setReminders(cached);
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchReminders();
  }, [fetchReminders]);

  // 3. Realtime subscription (syncs incoming remote changes to local DB & state)
  useEffect(() => {
    if (!userId) return;

    const channelName = `reminders-changes-${userId}-${Math.random().toString(36).substring(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reminders',
        },
        async (payload) => {
          const { eventType, new: newRecord, old: oldRecord } = payload;

          if (eventType === 'INSERT') {
            const raw = newRecord as Reminder;
            if (raw.deleted === 1) {
              await localDB.reminders.delete(raw.id);
              setReminders((prev) => prev.filter((r) => r.id !== raw.id));
              return;
            }
            const baseItem: Reminder = {
              ...raw,
              is_shared: raw.user_id !== userId ? 1 : 0,
              shared_owner_id: raw.user_id !== userId ? raw.user_id : undefined,
            };
            const [item] =
              baseItem.is_shared === 1
                ? await enrichSharedReminders([baseItem], userId)
                : [baseItem];
            await localDB.reminders.put(item);
            setReminders((prev) => {
              if (prev.some((r) => r.id === item.id)) {
                return prev.map((r) => (r.id === item.id ? item : r));
              }
              return [...prev, item].sort((a, b) => a.due_date_ms - b.due_date_ms);
            });
          }

          if (eventType === 'UPDATE') {
            const raw = newRecord as Reminder;
            if (raw.deleted === 1) {
              await localDB.reminders.delete(raw.id);
              setReminders((prev) => prev.filter((r) => r.id !== raw.id));
              return;
            }
            const existingLocal = await localDB.reminders.get(raw.id);
            const isShared = raw.user_id !== userId;
            const updated: Reminder = {
              ...raw,
              is_shared: isShared ? 1 : 0,
              shared_owner_id: isShared ? raw.user_id : undefined,
              shared_role: isShared ? existingLocal?.shared_role ?? 'viewer' : undefined,
              shared_owner_name: isShared ? existingLocal?.shared_owner_name : undefined,
              has_collaborators: isShared || existingLocal?.has_collaborators || false,
            };
            await localDB.reminders.put(updated);
            setReminders((prev) =>
              prev
                .map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
                .sort((a, b) => a.due_date_ms - b.due_date_ms)
            );
          }

          if (eventType === 'DELETE') {
            if (oldRecord && oldRecord.id) {
              await localDB.reminders.delete(oldRecord.id);
              setReminders((prev) => prev.filter((r) => r.id !== oldRecord.id));
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'collaborations',
          filter: `member_id=eq.${userId}`,
        },
        async (payload) => {
          const { eventType, new: newRow, old: oldRow } = payload as {
            eventType: string;
            new?: { target_type?: string; target_id?: string; role?: string };
            old?: { target_type?: string; target_id?: string };
          };
          const targetType = newRow?.target_type || oldRow?.target_type;
          const targetId = newRow?.target_id || oldRow?.target_id;
          if (targetType !== 'reminder' || !targetId) return;

          if (eventType === 'UPDATE' && newRow?.role) {
            const nextRole: 'viewer' | 'editor' = newRow.role === 'editor' ? 'editor' : 'viewer';
            const existingLocal = await localDB.reminders.get(targetId);
            if (existingLocal) {
              await localDB.reminders.put({ ...existingLocal, shared_role: nextRole });
            }
            setReminders((prev) =>
              prev.map((r) =>
                r.id === targetId ? { ...r, is_shared: 1, shared_role: nextRole } : r
              )
            );
          } else if (eventType === 'INSERT') {
            void fetchReminders();
          } else if (eventType === 'DELETE') {
            const existingLocal = await localDB.reminders.get(targetId);
            if (existingLocal && existingLocal.user_id !== userId) {
              await localDB.reminders.delete(targetId);
              setReminders((prev) => prev.filter((r) => r.id !== targetId));
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'collaborations',
          filter: `owner_id=eq.${userId}`,
        },
        async (payload) => {
          const { eventType, new: newRow, old: oldRow } = payload as {
            eventType: string;
            new?: { target_type?: string; target_id?: string };
            old?: { target_type?: string; target_id?: string };
          };
          const targetType = newRow?.target_type || oldRow?.target_type;
          const targetId = newRow?.target_id || oldRow?.target_id;
          if (targetType !== 'reminder' || !targetId) return;

          if (eventType === 'INSERT') {
            const existingLocal = await localDB.reminders.get(targetId);
            if (existingLocal) {
              await localDB.reminders.put({ ...existingLocal, has_collaborators: true });
            }
            setReminders((prev) =>
              prev.map((r) => (r.id === targetId ? { ...r, has_collaborators: true } : r))
            );
          } else if (eventType === 'DELETE') {
            void fetchReminders();
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log('[useReminders] Subscribed to reminders-changes WebSocket channel');
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, fetchReminders]);

  // Create new reminder with UUID, local IndexedDB persistence and Outbox enqueue
  const createReminder = useCallback(
    async (payload: {
      title: string;
      description?: string;
      due_date_ms: number;
      priority?: ReminderPriority;
      control_level?: ReminderControlLevel;
      subtasks?: Subtask[];
      repeat_rule?: string | null;
      attachments?: string | null;
      links?: string | null;
      event_id?: string | null;
      offset_minutes?: number | null;
    }) => {
      if (!userId) return;
      const newId = crypto.randomUUID();
      const nowMs = Date.now();

      const controlLevel: ReminderControlLevel = payload.control_level
        ? normalizeReminderControlLevel(payload.control_level)
        : (payload.priority === 3 ? 'critical' : 'normal');
      const priorityNum: ReminderPriority = controlLevel === 'critical' ? 3 : 1;
      const subtasksJson = payload.subtasks && payload.subtasks.length > 0 ? JSON.stringify(payload.subtasks) : null;

      const newReminder: Reminder = {
        id: newId,
        user_id: userId,
        title: payload.title.trim(),
        description: payload.description?.trim() || null,
        due_date_ms: payload.due_date_ms,
        snooze_until_ms: null,
        repeat_rule: payload.repeat_rule || null,
        control_level: controlLevel,
        priority: priorityNum,
        status: 'pending',
        next_attempt_ms: null,
        retry_count: 0,
        max_retries: 3,
        last_modified_ms: nowMs,
        deleted: 0,
        deleted_at_ms: null,
        subtasks: subtasksJson,
        attachments: payload.attachments || null,
        links: payload.links || null,
        event_id: payload.event_id || null,
        offset_minutes: payload.offset_minutes !== undefined ? payload.offset_minutes : null,
      };

      // 1. Optimistic in-memory update
      setReminders((prev) => [...prev, newReminder].sort((a, b) => a.due_date_ms - b.due_date_ms));

      // 2. Persist to local IndexedDB
      await localDB.reminders.put(newReminder);

      // 3. Enqueue to Outbox (processed automatically if online, or saved for reconnect)
      await syncEngine.enqueue(
        'reminders',
        'upsert',
        newId,
        {
          id: newId,
          user_id: userId,
          title: newReminder.title,
          description: newReminder.description,
          due_date_ms: newReminder.due_date_ms,
          control_level: newReminder.control_level,
          priority: newReminder.priority,
          status: 'pending',
          last_modified_ms: nowMs,
          deleted: 0,
          repeat_rule: newReminder.repeat_rule,
          subtasks: newReminder.subtasks,
          attachments: newReminder.attachments,
          links: newReminder.links,
          event_id: newReminder.event_id,
          offset_minutes: newReminder.offset_minutes,
        },
        nowMs
      );

      const extractedTags = extractHashtags(`${newReminder.title} ${newReminder.description || ''}`);
      if (extractedTags.length > 0) {
        syncItemTags(userId, 'reminder', newId, extractedTags).catch(() => {});
      }
      trackUsage('reminders', 'create');

      return newId;
    },
    [userId]
  );

  // Optimistic Toggle Reminder completion status (with same-ID recurrence rescheduling and outbox support)
  const toggleReminder = useCallback(
    async (id: string, currentStatus: string | null) => {
      const targetReminder = reminders.find((r) => r.id === id) || (await localDB.reminders.get(id));
      if (isViewerOnlyReminder(targetReminder)) return;

      const isCurrentlyCompleted = currentStatus === 'completed';
      const nextStatus = isCurrentlyCompleted ? 'pending' : 'completed';
      const nowMs = Date.now();

      // Microinteraction celebratory confetti, emoji & sound when completing
      if (nextStatus === 'completed') {
        trackUsage('reminders', 'complete');
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);
        const todayEndMs = todayEnd.getTime();
        const pendingToday = reminders.filter((r) => {
          if (r.status === 'completed') return false;
          const effectiveDue =
            r.snooze_until_ms && r.snooze_until_ms > nowMs ? r.snooze_until_ms : r.due_date_ms;
          return effectiveDue <= todayEndMs || isDateToday(effectiveDue);
        });
        const allTodayCompleted =
          pendingToday.length === 1 && pendingToday[0].id === id;
        triggerReminderCompletionCelebration({ allTodayCompleted });
      }

      const nextDateMs =
        nextStatus === 'completed' && targetReminder?.repeat_rule
          ? computeNextReminderOccurrence(
              targetReminder.due_date_ms,
              targetReminder.repeat_rule,
              nowMs
            )
          : null;

      if (nextDateMs && targetReminder) {
        const parsedSubtasks = parseSubtasks(targetReminder.subtasks);
        const resetSubtasksJson =
          parsedSubtasks.length > 0
            ? JSON.stringify(parsedSubtasks.map((st) => ({ ...st, completed: false })))
            : undefined;

        const reschedulePayload: Record<string, any> = {
          due_date_ms: nextDateMs,
          snooze_until_ms: null,
          status: 'pending',
          retry_count: 0,
          next_attempt_ms: null,
          last_modified_ms: nowMs,
        };
        if (resetSubtasksJson !== undefined) {
          reschedulePayload.subtasks = resetSubtasksJson;
        }

        // 1. Optimistic in-memory reschedule on the SAME reminder ID
        setReminders((prev) =>
          prev
            .map((r) => (r.id === id ? { ...r, ...reschedulePayload } : r))
            .sort((a, b) => a.due_date_ms - b.due_date_ms)
        );

        // 2. Local IndexedDB update
        const localItem = await localDB.reminders.get(id);
        if (localItem) {
          await localDB.reminders.update(id, reschedulePayload);
        }

        // 3. Enqueue to Outbox
        await syncEngine.enqueue('reminders', 'upsert', id, reschedulePayload, nowMs);

        if (isSharedOrCollaborative(targetReminder, userId)) {
          const details = 'Completó la toma y reprogramó la siguiente ocurrencia';
          CollaborationService.logActivity(
            'reminder',
            id,
            'completed',
            targetReminder.title,
            details
          ).catch(() => {});
          CollaborationService.notifyChange({
            targetType: 'reminder',
            targetId: id,
            action: 'completed',
            itemTitle: targetReminder.title,
            details,
            skipActivityLog: true,
          }).catch(() => {});
        }
        return;
      }

      // 1. Optimistic in-memory update
      setReminders((prev) =>
        prev.map((r) =>
          r.id === id
            ? { ...r, status: nextStatus, last_modified_ms: nowMs }
            : r
        )
      );

      // 2. Local IndexedDB update
      const localItem = await localDB.reminders.get(id);
      if (localItem) {
        await localDB.reminders.update(id, {
          status: nextStatus,
          last_modified_ms: nowMs,
        });
      }

      // 3. Enqueue to Outbox
      await syncEngine.enqueue(
        'reminders',
        'upsert',
        id,
        {
          status: nextStatus,
          last_modified_ms: nowMs,
        },
        nowMs
      );

      if (targetReminder && isSharedOrCollaborative(targetReminder, userId)) {
        const action = nextStatus === 'completed' ? 'completed' : 'uncompleted';
        CollaborationService.logActivity(
          'reminder',
          id,
          action,
          targetReminder.title
        ).catch(() => {});
        CollaborationService.notifyChange({
          targetType: 'reminder',
          targetId: id,
          action,
          itemTitle: targetReminder.title,
          skipActivityLog: true,
        }).catch(() => {});
      }
    },
    [reminders, userId]
  );

  // Snooze reminder
  const snoozeReminder = useCallback(
    async (id: string, minutes: number = 60) => {
      const targetReminder = reminders.find((r) => r.id === id) || (await localDB.reminders.get(id));
      if (isViewerOnlyReminder(targetReminder)) return;

      const nowMs = Date.now();
      const snoozeUntilMs = nowMs + minutes * 60 * 1000;

      // 1. Optimistic memory
      setReminders((prev) =>
        prev.map((r) =>
          r.id === id
            ? { ...r, snooze_until_ms: snoozeUntilMs, last_modified_ms: nowMs }
            : r
        )
      );

      // 2. Local IndexedDB
      await localDB.reminders.update(id, {
        snooze_until_ms: snoozeUntilMs,
        last_modified_ms: nowMs,
      });

      // 3. Outbox
      await syncEngine.enqueue(
        'reminders',
        'upsert',
        id,
        {
          snooze_until_ms: snoozeUntilMs,
          last_modified_ms: nowMs,
        },
        nowMs
      );

      if (targetReminder && isSharedOrCollaborative(targetReminder, userId)) {
        const details = `Pospuso ${minutes} min`;
        CollaborationService.logActivity(
          'reminder',
          id,
          'snoozed',
          targetReminder.title,
          details
        ).catch(() => {});
        CollaborationService.notifyChange({
          targetType: 'reminder',
          targetId: id,
          action: 'snoozed',
          itemTitle: targetReminder.title,
          details,
          skipActivityLog: true,
        }).catch(() => {});
      }
    },
    [reminders, userId]
  );

  // Toggle Subtask
  const toggleSubtask = useCallback(
    async (reminderId: string, subtaskId: string) => {
      const targetReminder = reminders.find((r) => r.id === reminderId);
      if (!targetReminder || isViewerOnlyReminder(targetReminder)) return;

      const subtasks = parseSubtasks(targetReminder.subtasks);
      const updatedSubtasks = subtasks.map((st) =>
        st.id === subtaskId ? { ...st, completed: !st.completed } : st
      );

      const serialized = JSON.stringify(updatedSubtasks);
      const nowMs = Date.now();

      // 1. In-memory
      setReminders((prev) =>
        prev.map((r) =>
          r.id === reminderId
            ? { ...r, subtasks: serialized, last_modified_ms: nowMs }
            : r
        )
      );

      // 2. Local IndexedDB
      await localDB.reminders.update(reminderId, {
        subtasks: serialized,
        last_modified_ms: nowMs,
      });

      // 3. Outbox
      await syncEngine.enqueue(
        'reminders',
        'upsert',
        reminderId,
        {
          subtasks: serialized,
          last_modified_ms: nowMs,
        },
        nowMs
      );
    },
    [reminders]
  );

  // Update existing reminder
  const updateReminder = useCallback(
    async (
      id: string,
      updates: {
        title?: string;
        description?: string | null;
        due_date_ms?: number;
        priority?: ReminderPriority;
        control_level?: ReminderControlLevel;
        subtasks?: Subtask[];
        repeat_rule?: string | null;
        attachments?: string | null;
        links?: string | null;
        event_id?: string | null;
        offset_minutes?: number | null;
      }
    ) => {
      const targetReminder = reminders.find((r) => r.id === id) || (await localDB.reminders.get(id));
      if (isViewerOnlyReminder(targetReminder)) return;

      const nowMs = Date.now();
      const normalizedControlLevel =
        updates.control_level !== undefined
          ? normalizeReminderControlLevel(updates.control_level)
          : undefined;

      const priorityNum: ReminderPriority | undefined =
        normalizedControlLevel !== undefined
          ? (normalizedControlLevel === 'critical' ? 3 : 1)
          : updates.priority !== undefined
          ? (updates.priority === 3 ? 3 : 1)
          : undefined;

      const subtasksJson = updates.subtasks ? JSON.stringify(updates.subtasks) : undefined;

      // 1. In-memory
      setReminders((prev) =>
        prev
          .map((r) => {
            if (r.id !== id) return r;
            return {
              ...r,
              ...(updates.title !== undefined && { title: updates.title.trim() }),
              ...(updates.description !== undefined && { description: updates.description?.trim() || null }),
              ...(updates.due_date_ms !== undefined && { due_date_ms: updates.due_date_ms }),
              ...(normalizedControlLevel !== undefined && { control_level: normalizedControlLevel }),
              ...(priorityNum !== undefined && { priority: priorityNum }),
              ...(updates.repeat_rule !== undefined && { repeat_rule: updates.repeat_rule }),
              ...(subtasksJson !== undefined && { subtasks: subtasksJson }),
              ...(updates.attachments !== undefined && { attachments: updates.attachments }),
              ...(updates.links !== undefined && { links: updates.links }),
              ...(updates.event_id !== undefined && { event_id: updates.event_id }),
              ...(updates.offset_minutes !== undefined && { offset_minutes: updates.offset_minutes }),
              last_modified_ms: nowMs,
            };
          })
          .sort((a, b) => a.due_date_ms - b.due_date_ms)
      );

      // 2. Prepare payload
      const updatePayload: Record<string, any> = {
        last_modified_ms: nowMs,
      };
      if (updates.title !== undefined) updatePayload.title = updates.title.trim();
      if (updates.description !== undefined) updatePayload.description = updates.description?.trim() || null;
      if (updates.due_date_ms !== undefined) updatePayload.due_date_ms = updates.due_date_ms;
      if (normalizedControlLevel !== undefined) updatePayload.control_level = normalizedControlLevel;
      if (priorityNum !== undefined) updatePayload.priority = priorityNum;
      if (updates.repeat_rule !== undefined) updatePayload.repeat_rule = updates.repeat_rule;
      if (subtasksJson !== undefined) updatePayload.subtasks = subtasksJson;
      if (updates.attachments !== undefined) updatePayload.attachments = updates.attachments;
      if (updates.links !== undefined) updatePayload.links = updates.links;
      if (updates.event_id !== undefined) updatePayload.event_id = updates.event_id;
      if (updates.offset_minutes !== undefined) updatePayload.offset_minutes = updates.offset_minutes;

      // 3. Local IndexedDB
      await localDB.reminders.update(id, updatePayload);

      // 4. Outbox
      await syncEngine.enqueue('reminders', 'upsert', id, updatePayload, nowMs);

      if (updates.title !== undefined || updates.description !== undefined) {
        const localUpdated = await localDB.reminders.get(id);
        const extractedTags = extractHashtags(
          `${updates.title ?? localUpdated?.title ?? ''} ${updates.description ?? localUpdated?.description ?? ''}`
        );
        syncItemTags(userId, 'reminder', id, extractedTags).catch(() => {});
      }

      if (targetReminder && isSharedOrCollaborative(targetReminder, userId)) {
        const changedFields: string[] = [];
        if (updates.title !== undefined && updates.title.trim() !== targetReminder.title) changedFields.push('título');
        if (updates.description !== undefined) changedFields.push('descripción');
        if (updates.due_date_ms !== undefined && updates.due_date_ms !== targetReminder.due_date_ms) changedFields.push('fecha/hora');
        if (normalizedControlLevel !== undefined) changedFields.push('nivel de alerta');
        if (updates.repeat_rule !== undefined) changedFields.push('repetición');
        if (subtasksJson !== undefined) changedFields.push('subtareas');
        const details = changedFields.length > 0 ? `Cambió: ${changedFields.join(', ')}` : 'Editó detalles';
        const itemTitle = updates.title?.trim() || targetReminder.title;

        CollaborationService.logActivity('reminder', id, 'edited', itemTitle, details).catch(() => {});
        CollaborationService.notifyChange({
          targetType: 'reminder',
          targetId: id,
          action: 'edited',
          itemTitle,
          details,
          skipActivityLog: true,
        }).catch(() => {});
      }
    },
    [reminders, userId]
  );

  // Soft delete reminder
  const deleteReminder = useCallback(async (id: string) => {
    const targetReminder = reminders.find((r) => r.id === id) || (await localDB.reminders.get(id));
    if (isViewerOnlyReminder(targetReminder)) return;

    const nowMs = Date.now();

    // 1. In-memory
    setReminders((prev) => prev.filter((r) => r.id !== id));

    // 2. Local IndexedDB
    await localDB.reminders.update(id, {
      deleted: 1,
      deleted_at_ms: nowMs,
      last_modified_ms: nowMs,
    });

    // 3. Outbox
    await syncEngine.enqueue('reminders', 'delete', id, null, nowMs);

    if (targetReminder && isSharedOrCollaborative(targetReminder, userId)) {
      CollaborationService.logActivity('reminder', id, 'deleted', targetReminder.title).catch(() => {});
    }
  }, [reminders, userId]);

  // Restore soft-deleted reminder (Undo)
  const restoreReminder = useCallback(async (id: string) => {
    const nowMs = Date.now();

    await localDB.reminders.update(id, {
      deleted: 0,
      deleted_at_ms: null,
      last_modified_ms: nowMs,
    });

    const restored = await localDB.reminders.get(id);
    if (restored) {
      setReminders((prev) => {
        if (prev.some((r) => r.id === id)) return prev;
        return [...prev, restored as Reminder];
      });
      await syncEngine.enqueue(
        'reminders',
        'upsert',
        id,
        {
          deleted: 0,
          deleted_at_ms: null,
          last_modified_ms: nowMs,
        },
        nowMs
      );
    }
  }, []);

  // Filtered views
  const todayReminders = useMemo(() => {
    return reminders.filter((r) => {
      if (r.status === 'completed') return false;
      const effectiveDue = (r.snooze_until_ms && r.snooze_until_ms > Date.now()) ? r.snooze_until_ms : r.due_date_ms;
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);
      return effectiveDue <= todayEnd.getTime() || isDateToday(effectiveDue);
    });
  }, [reminders]);

  const upcomingReminders = useMemo(() => {
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);
    return reminders.filter((r) => {
      if (r.status === 'completed') return false;
      const effectiveDue = (r.snooze_until_ms && r.snooze_until_ms > Date.now()) ? r.snooze_until_ms : r.due_date_ms;
      return effectiveDue > todayEnd.getTime();
    });
  }, [reminders]);

  const completedReminders = useMemo(() => {
    return reminders.filter((r) => r.status === 'completed');
  }, [reminders]);

  return {
    reminders,
    todayReminders,
    upcomingReminders,
    completedReminders,
    loading,
    error,
    toggleReminder,
    toggleSubtask,
    createReminder,
    updateReminder,
    deleteReminder,
    restoreReminder,
    snoozeReminder,
    refresh: fetchReminders,
  };
}
