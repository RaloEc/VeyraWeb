export type ReminderPriority = 1 | 3; // 1: Normal, 3: Crítico (Alto)
export type ReminderStatus = 'pending' | 'completed' | 'snoozed' | 'failed' | string;
export type ReminderControlLevel = 'normal' | 'critical';

export function normalizeReminderControlLevel(raw?: string | null): ReminderControlLevel {
  return raw?.toLowerCase() === 'critical' ? 'critical' : 'normal';
}

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface Reminder {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  due_date_ms: number;
  snooze_until_ms: number | null;
  repeat_rule: string | null;
  control_level: ReminderControlLevel | string | null;
  priority: number | null;
  status: ReminderStatus | string | null;
  next_attempt_ms: number | null;
  retry_count: number | null;
  max_retries: number | null;
  last_modified_ms: number;
  deleted: number | null;
  deleted_at_ms: number | null;
  subtasks: string | null;
  notification_ids?: string | null;
  attachments?: string | null;
  links?: string | null;
  event_id?: string | null;
  offset_minutes?: number | null;
  escalation_enabled?: boolean | null;
  escalation_delay_minutes?: number | null;
  // Client-enriched collaboration metadata (never persisted as remote DB columns)
  is_shared?: number;
  shared_owner_id?: string;
  shared_role?: 'viewer' | 'editor';
  shared_owner_name?: string;
  has_collaborators?: boolean;
}

export type ReminderFilterTab = 'today' | 'upcoming' | 'completed' | 'all';
