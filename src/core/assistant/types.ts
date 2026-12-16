export type AssistantEntityType = 'event' | 'reminder' | 'note';

export interface AssistantEventInput {
  id: string;
  title: string;
  description?: string | null;
  start_time_ms: number;
  end_time_ms: number;
  is_all_day?: boolean | number | null;
  all_day_date?: string | null;
  timezone?: string | null;
  repeat_rule?: string | null;
  recurrence_rule?: string | null;
  location?: string | null;
  tags?: unknown;
  deleted?: number | null;
}

export interface AssistantReminderInput {
  id: string;
  title: string;
  description?: string | null;
  due_date_ms: number;
  snooze_until_ms?: number | null;
  repeat_rule?: string | null;
  control_level?: string | null;
  priority?: number | null;
  status?: string | null;
  deleted?: number | null;
  event_id?: string | null;
  is_shared?: number;
  shared_role?: 'viewer' | 'editor';
  shared_owner_name?: string;
}

export interface AssistantNoteInput {
  id: string;
  title?: string | null;
  content?: string | null;
  preview_text?: string | null;
  folder_id?: string | null;
  event_id?: string | null;
  updated_at_ms: number;
  deleted?: number | null;
}

export interface AssistantFolderInput {
  id: string;
  name: string;
  deleted?: number | null;
}

export interface AssistantTagInput {
  id: string;
  name: string;
  slug: string;
}

export interface AssistantItemTagInput {
  item_type: string;
  item_id: string;
  tag_id: string;
}

export interface AssistantAliasEntry {
  alias: string;
  type: AssistantEntityType;
  id: string;
  title: string;
  isShared?: boolean;
}

export interface AssistantReference {
  type: AssistantEntityType;
  alias: string;
  id?: string;
  title?: string;
}

export interface AssistantHistoryReference {
  type: AssistantEntityType;
  id: string;
  title?: string;
}

export interface AssistantHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
  references?: AssistantHistoryReference[];
}

export interface FreeSlot {
  dateYmd: string;
  startTimeMs: number;
  endTimeMs: number;
  startHHmm: string;
  endHHmm: string;
  durationMinutes: number;
}

export interface EventConflict {
  eventId: string;
  title: string;
  startTimeMs: number;
  endTimeMs: number;
}

export interface PendingCounts {
  pendingTotal: number;
  overdueTotal: number;
  dueTodayTotal: number;
}

export interface QuickAddReminderData {
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  priority?: 'normal' | 'critical';
  description?: string;
  recurrence?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
}

export interface QuickAddEventData {
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  isAllDay?: boolean;
  location?: string;
  description?: string;
  tags?: string[];
  recurrence?: 'none' | 'daily' | 'weekly' | 'weekdays' | 'monthly' | 'yearly';
  recurrenceEndDate?: string; // YYYY-MM-DD
}

export interface QuickAddNoteData {
  title: string;
  contentHtml: string;
}

export type QuickAddProposalItem =
  | { action: 'create_reminder'; data: QuickAddReminderData }
  | { action: 'create_event'; data: QuickAddEventData }
  | { action: 'create_note'; data: QuickAddNoteData };

export type QuickAddProposal =
  | QuickAddProposalItem
  | { action: 'create_batch'; items: QuickAddProposalItem[] }
  | { action: 'clarify'; question: string }
  | { action: 'unknown'; reason: string };

export interface AssistantEnvelope {
  reply: string;
  references: AssistantReference[];
  action: QuickAddProposal | null;
}

export interface AssistantContextResult {
  snapshotBlock: string;
  aliasMap: Map<string, AssistantAliasEntry>;
  freeSlotsToday: FreeSlot[];
  freeSlotsTomorrow: FreeSlot[];
  allDayEventsToday: string[];
  allDayEventsTomorrow: string[];
  pendingCounts: PendingCounts;
  matchedTags: string[];
  truncated: boolean;
}
