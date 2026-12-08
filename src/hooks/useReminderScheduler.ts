import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import type { Reminder } from '../types/reminders';
import type { CalendarEvent } from './useEvents';
import { alertSoundPlayer } from '../lib/audio/alertSounds';
import {
  type AlertItem,
  classifyInAppAlert,
  formatLeadTimeLabel,
  upsertAlertInQueue,
} from '../lib/inAppAlertLogic';
import { useUserSettings } from '../context/UserSettingsContext';
import { expandOccurrences } from '../services/recurrence/recurrenceEngine';
import {
  buildEventNotificationTag,
  buildReminderNotificationTag,
  parseEventNotificationOffsets,
} from '../lib/pushUtils';
import {
  getCollaboratorEscalationDelayMs,
  getStoredEscalationDelayMinutes,
  hasEscalationTag,
} from '../lib/reminderEscalation';
import { useSubscription } from '../context/SubscriptionContext';

interface UseReminderSchedulerProps {
  reminders: Reminder[];
  events?: CalendarEvent[];
  onCompleteReminder?: (id: string) => Promise<void> | void;
  onSnoozeReminder?: (id: string, minutes: number) => Promise<void> | void;
}

const BROADCAST_CHANNEL_NAME = 'veyra_alert_coordination';
const MAX_VISIBLE_TOASTS = 4;

function parseTimeMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function isWithinQuietHours(now: Date, startStr: string, endStr: string): boolean {
  const curMin = now.getHours() * 60 + now.getMinutes();
  const startMin = parseTimeMinutes(startStr);
  const endMin = parseTimeMinutes(endStr);
  if (startMin === endMin) return false;
  if (startMin > endMin) {
    return curMin >= startMin || curMin < endMin;
  }
  return curMin >= startMin && curMin < endMin;
}

function parseEventOffsets(ev: CalendarEvent, defaultLeadMinutes: number): number[] {
  return parseEventNotificationOffsets(
    ev.notification_offsets,
    ev.notification_offset_min,
    defaultLeadMinutes
  );
}

export function useReminderScheduler({
  reminders,
  events = [],
  onCompleteReminder,
  onSnoozeReminder,
}: UseReminderSchedulerProps) {
  const { settings } = useUserSettings();
  const { limits } = useSubscription();
  const [criticalAlerts, setCriticalAlerts] = useState<AlertItem[]>([]);
  const [toastAlerts, setToastAlerts] = useState<AlertItem[]>([]);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);

  // Set of alert keys we have already triggered in this session
  const triggeredSetRef = useRef<Set<string>>(new Set());

  const enqueueInAppAlert = useCallback((item: AlertItem) => {
    if (classifyInAppAlert(item) === 'critical-modal') {
      setCriticalAlerts((prev) => upsertAlertInQueue(prev, item, 'by-id'));
    } else {
      setToastAlerts((prev) => upsertAlertInQueue(prev, item, 'by-key', MAX_VISIBLE_TOASTS));
    }
  }, []);

  // Setup BroadcastChannel for tab coordination
  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;

    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    broadcastChannelRef.current = channel;

    channel.onmessage = (event) => {
      const data = event.data;
      if (!data) return;

      if (data.type === 'ALERT_TRIGGERED') {
        triggeredSetRef.current.add(data.key);
      } else if (data.type === 'ALERT_COMPLETED' || data.type === 'ALERT_SNOOZED') {
        setCriticalAlerts((prev) => prev.filter((entry) => entry.id !== data.id));
        setToastAlerts((prev) => prev.filter((entry) => entry.id !== data.id));
      } else if (data.type === 'ALERT_DISMISSED') {
        // Never dismiss critical modals from ALERT_DISMISSED; only close matching side toasts
        setToastAlerts((prev) =>
          prev.filter((entry) =>
            data.alertKey ? entry.alertKey !== data.alertKey : entry.id !== data.id
          )
        );
      }
    };

    return () => {
      channel.close();
      broadcastChannelRef.current = null;
    };
  }, []);

  // Derive active alerts filtered against current reminders (so external completion/deletion/snooze hides them immediately)
  const { visibleCriticalAlerts, visibleToastAlerts } = useMemo(() => {
    const reminderById = new Map(reminders.map((r) => [r.id, r]));

    const isStillActiveReminder = (entry: AlertItem) => {
      if (entry.isEvent) return true;
      const current = reminderById.get(entry.id);
      if (!current) return false;
      if (current.status === 'completed' || current.deleted === 1) return false;
      if (current.snooze_until_ms && current.snooze_until_ms > entry.dueDateMs) return false;
      if (current.due_date_ms && current.due_date_ms > entry.dueDateMs) return false;
      return true;
    };

    return {
      visibleCriticalAlerts: criticalAlerts.filter(isStillActiveReminder),
      visibleToastAlerts: toastAlerts.filter(isStillActiveReminder),
    };
  }, [criticalAlerts, toastAlerts, reminders]);

  // Fire an alert
  const triggerAlert = useCallback(
    (itemWithoutKey: Omit<AlertItem, 'alertKey'> & { alertKey?: string }, alertKey: string) => {
      if (triggeredSetRef.current.has(alertKey)) return;
      triggeredSetRef.current.add(alertKey);

      const item: AlertItem = {
        ...itemWithoutKey,
        alertKey,
      };

      broadcastChannelRef.current?.postMessage({
        type: 'ALERT_TRIGGERED',
        key: alertKey,
        id: item.id,
      });

      const isTabFocused =
        typeof document !== 'undefined' && document.hasFocus && document.hasFocus();

      const inQuietHours =
        settings.quietHoursEnabled &&
        isWithinQuietHours(new Date(), settings.quietHoursStart, settings.quietHoursEnd);
      const isViewerShared = Boolean(item.isShared && item.sharedRole === 'viewer');
      const isEffectiveCritical = item.controlLevel === 'critical' && !isViewerShared;
      const shouldPlaySound =
        settings.soundAlertsEnabled && (!inQuietHours || isEffectiveCritical);

      // 1. Play offline synthesized audio if allowed by sound & quiet hours settings
      if (shouldPlaySound) {
        alertSoundPlayer.play(isEffectiveCritical ? item.controlLevel : 'normal');
      }

      const alertKind = classifyInAppAlert(item);
      const leadLabel = formatLeadTimeLabel(item.leadMinutes);
      const ownerPrefix = item.isShared && item.sharedOwnerName ? ` de ${item.sharedOwnerName}` : '';

      // 2. Critical reminders always enter the persistent modal queue so they await explicit completion
      if (alertKind === 'critical-modal') {
        enqueueInAppAlert(item);

        if (
          !isTabFocused &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            const notif = new Notification(`Recordatorio crítico${ownerPrefix}: ${item.title}`, {
              body: item.description || 'Requiere confirmación de completado',
              tag: item.notificationTag || buildReminderNotificationTag(item.id),
              requireInteraction: true,
              silent: !shouldPlaySound,
              icon: '/pwa-192x192.png',
              badge: '/pwa-badge-96x96.png',
            });

            notif.onclick = () => {
              window.focus();
              notif.close();
            };
          } catch (e) {
            console.warn('[useReminderScheduler] Native notification failed:', e);
          }
        }
        return;
      }

      // 3. Events and normal/lead reminders: show side toast if focused, else Web Notification
      if (isTabFocused) {
        enqueueInAppAlert(item);
      } else if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const notifTitle = item.isEvent
            ? leadLabel && (item.leadMinutes ?? 0) > 0
              ? `Evento (${leadLabel}): ${item.title}`
              : `Evento: ${item.title}`
            : item.isLeadNotice && leadLabel
              ? `Recordatorio${ownerPrefix} (${leadLabel}): ${item.title}`
              : `Recordatorio${ownerPrefix}: ${item.title}`;

          const notifBody =
            item.description ||
            (item.isEvent
              ? item.location
                ? `Ubicación: ${item.location}`
                : 'Evento agendado'
              : 'Tienes un recordatorio pendiente');

          const notif = new Notification(notifTitle, {
            body: notifBody,
            tag:
              item.notificationTag ||
              (item.isEvent ? `event-${item.id}` : buildReminderNotificationTag(item.id)),
            requireInteraction: false,
            silent: !shouldPlaySound,
            icon: '/pwa-192x192.png',
            badge: '/pwa-badge-96x96.png',
          });

          notif.onclick = () => {
            window.focus();
            enqueueInAppAlert(item);
            notif.close();
          };
        } catch (e) {
          console.warn('[useReminderScheduler] Native notification failed:', e);
          enqueueInAppAlert(item);
        }
      } else {
        enqueueInAppAlert(item);
      }
    },
    [
      enqueueInAppAlert,
      settings.quietHoursEnabled,
      settings.quietHoursStart,
      settings.quietHoursEnd,
      settings.soundAlertsEnabled,
    ]
  );

  // Pre-filter active reminders so the 5s tick skips completed/deleted history
  const activeReminders = useMemo(
    () => reminders.filter((r) => r.status !== 'completed' && r.deleted !== 1 && Boolean(r.due_date_ms || r.snooze_until_ms)),
    [reminders]
  );

  // Pre-expand calendar event occurrences when events/settings change instead of on every 5s tick
  const precomputedEventAlerts = useMemo(() => {
    const nowDate = new Date();
    const rangeStart = new Date(
      nowDate.getFullYear(),
      nowDate.getMonth(),
      nowDate.getDate(),
      0,
      0,
      0,
      0
    );
    const rangeEnd = new Date(rangeStart.getTime() + 9 * 24 * 60 * 60 * 1000);
    const expanded: Array<{
      ev: CalendarEvent;
      startTimeMs: number;
      endTimeMs: number;
      offsetMin: number;
      triggerAtMs: number;
    }> = [];

    for (const ev of events) {
      if (ev.deleted === 1) continue;
      const offsets = parseEventOffsets(ev, settings.defaultLeadMinutes || 0);
      const occurrences = expandOccurrences(
        {
          id: ev.id,
          start_time_ms: Number(ev.start_time_ms),
          end_time_ms: Number(ev.end_time_ms),
          repeat_rule: ev.repeat_rule,
          recurrence_rule: ev.recurrence_rule,
          timezone: ev.timezone,
          is_all_day: ev.is_all_day,
          all_day_date: ev.all_day_date,
        },
        rangeStart,
        rangeEnd
      );
      for (const occ of occurrences) {
        for (const offsetMin of offsets) {
          expanded.push({
            ev,
            startTimeMs: occ.startTimeMs,
            endTimeMs: occ.endTimeMs,
            offsetMin,
            triggerAtMs: occ.startTimeMs - offsetMin * 60 * 1000,
          });
        }
      }
    }
    return expanded;
  }, [events, settings.defaultLeadMinutes]);

  // Scheduler check loop (every 5 seconds)
  useEffect(() => {
    const checkSchedule = () => {
      const now = Date.now();

      // 1. Check Active Reminders
      for (const r of activeReminders) {
        const isSnoozed = Boolean(r.snooze_until_ms && r.snooze_until_ms > 0);
        const rawEffectiveTime = isSnoozed ? r.snooze_until_ms! : r.due_date_ms;
        if (!rawEffectiveTime) continue;

        const isShared = r.is_shared === 1;
        const sharedRole = r.shared_role;
        const sharedOwnerName = r.shared_owner_name;
        const isViewerShared = isShared && sharedRole === 'viewer';
        const isEscalated = hasEscalationTag(r.title, r.description);
        const escalationDelayMs = getCollaboratorEscalationDelayMs(r, {
          customDelayMinutes: limits.escalation_custom_enabled
            ? getStoredEscalationDelayMinutes()
            : null,
        });
        const effectiveTime = rawEffectiveTime + escalationDelayMs;
        const level = r.control_level?.toLowerCase() === 'critical' ? 'critical' : 'normal';
        const leadMinutes = isSnoozed
          ? 0
          : typeof r.offset_minutes === 'number'
            ? r.offset_minutes
            : settings.defaultLeadMinutes || 0;

        // Optional advance lead notice (skipped for delayed collaborator escalation)
        if (!isSnoozed && leadMinutes > 0 && escalationDelayMs === 0) {
          const leadTime = effectiveTime - leadMinutes * 60 * 1000;
          const leadDiff = now - leadTime;
          if (leadDiff >= 0 && leadDiff < 5 * 60 * 1000 && now < effectiveTime) {
            const leadKey = `${r.id}-${effectiveTime}-lead-${leadMinutes}`;
            if (!triggeredSetRef.current.has(leadKey)) {
              triggerAlert(
                {
                  alertKey: leadKey,
                  id: r.id,
                  title: r.title,
                  description: r.description,
                  controlLevel: level,
                  dueDateMs: effectiveTime,
                  isEvent: false,
                  isLeadNotice: true,
                  leadMinutes,
                  isShared,
                  sharedRole,
                  sharedOwnerName,
                },
                leadKey
              );
            }
          }
        }

        const diff = now - effectiveTime;
        const escalationOwnerNote =
          escalationDelayMs > 0 && isEscalated && sharedOwnerName
            ? `${sharedOwnerName} aún no confirma: `
            : '';

        // Base notification: trigger within a 15-minute window if not yet fired
        if (diff >= 0 && diff < 15 * 60 * 1000) {
          const baseKey = `${r.id}-${effectiveTime}-base`;
          if (!triggeredSetRef.current.has(baseKey)) {
            triggerAlert(
              {
                alertKey: baseKey,
                id: r.id,
                title: `${escalationOwnerNote}${r.title}`,
                description: r.description,
                controlLevel: level,
                dueDateMs: effectiveTime,
                isEvent: false,
                isLeadNotice: false,
                leadMinutes: 0,
                isShared,
                sharedRole,
                sharedOwnerName,
              },
              baseKey
            );
          }
        }

        // Insistence follow-ups for 'critical' (every 5m, max 5) — skipped for shared viewers
        if (level === 'critical' && !isViewerShared && diff > 0) {
          const followUps = [
            5 * 60 * 1000,
            10 * 60 * 1000,
            15 * 60 * 1000,
            20 * 60 * 1000,
            25 * 60 * 1000,
          ];
          for (let i = 0; i < followUps.length; i++) {
            const followTime = followUps[i];
            if (diff >= followTime && diff < followTime + 5 * 60 * 1000) {
              const followKey = `${r.id}-${effectiveTime}-critical-${i + 1}`;
              if (!triggeredSetRef.current.has(followKey)) {
                triggerAlert(
                  {
                    alertKey: followKey,
                    id: r.id,
                    title: `[Urgente ${i + 1}] ${escalationOwnerNote}${r.title}`,
                    description: r.description,
                    controlLevel: 'critical',
                    dueDateMs: effectiveTime,
                    isEvent: false,
                    isLeadNotice: false,
                    leadMinutes: 0,
                    isShared,
                    sharedRole,
                    sharedOwnerName,
                  },
                  followKey
                );
              }
            }
          }
        }
      }

      // 2. Check Pre-expanded Calendar Events
      for (const entry of precomputedEventAlerts) {
        const diff = now - entry.triggerAtMs;
        if (diff >= 0 && diff < 5 * 60 * 1000) {
          const { ev, startTimeMs, endTimeMs, offsetMin } = entry;
          const eventKey = `ev-${ev.id}-${startTimeMs}-offset-${offsetMin}`;
          if (!triggeredSetRef.current.has(eventKey)) {
            triggerAlert(
              {
                alertKey: eventKey,
                id: ev.id,
                title: ev.title,
                description: ev.description,
                location: ev.location,
                color: ev.color,
                isAllDay: Boolean(ev.is_all_day),
                controlLevel: 'normal',
                dueDateMs: startTimeMs,
                endDateMs: endTimeMs,
                leadMinutes: offsetMin,
                isEvent: true,
                notificationTag: buildEventNotificationTag(ev.id, startTimeMs, offsetMin),
              },
              eventKey
            );
          }
        }
      }
    };

    checkSchedule();
    const interval = setInterval(checkSchedule, 5000);
    return () => clearInterval(interval);
  }, [activeReminders, precomputedEventAlerts, settings.defaultLeadMinutes, triggerAlert]);

  // Actions
  const handleComplete = useCallback(
    async (id: string) => {
      setCriticalAlerts((prev) => prev.filter((entry) => entry.id !== id));
      setToastAlerts((prev) => prev.filter((entry) => entry.id !== id));
      broadcastChannelRef.current?.postMessage({ type: 'ALERT_COMPLETED', id });
      if (onCompleteReminder) {
        await onCompleteReminder(id);
      }
    },
    [onCompleteReminder]
  );

  const handleSnooze = useCallback(
    async (id: string, minutes: number) => {
      setToastAlerts((prev) => prev.filter((entry) => entry.id !== id));
      broadcastChannelRef.current?.postMessage({ type: 'ALERT_SNOOZED', id, minutes });
      if (onSnoozeReminder) {
        await onSnoozeReminder(id, minutes);
      }
    },
    [onSnoozeReminder]
  );

  const handleDismissToast = useCallback((alertKey: string) => {
    setToastAlerts((prev) => prev.filter((entry) => entry.alertKey !== alertKey));
    broadcastChannelRef.current?.postMessage({
      type: 'ALERT_DISMISSED',
      alertKey,
    });
  }, []);

  return {
    activeCriticalAlert: visibleCriticalAlerts[0] ?? null,
    criticalAlertCount: visibleCriticalAlerts.length,
    toastAlerts: visibleToastAlerts,
    use24h: settings.timeFormat24h,
    handleComplete,
    handleSnooze,
    handleDismissToast,
  };
}
