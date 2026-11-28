export const MEDICAL_ESCALATION_DELAY_MINUTES = 3;
export const MEDICAL_ESCALATION_DELAY_MS = MEDICAL_ESCALATION_DELAY_MINUTES * 60 * 1000;

const MEDICAL_HASHTAG_REGEX = /#(medicina|medicamento|medicamentos|salud)\b/i;

/**
 * Detects whether a reminder is medical-related based on hashtags in title or description.
 */
export function isMedicalReminder(title?: string | null, description?: string | null): boolean {
  const plainDesc = (description || '').replace(/<[^>]*>/g, ' ');
  const combined = `${title || ''} ${plainDesc}`;
  return MEDICAL_HASHTAG_REGEX.test(combined);
}

/**
 * Returns the collaborator escalation delay in ms:
 * - Owners always get 0 ms (exact time).
 * - Collaborators on medical reminders get a 3-minute grace window so they are only alerted
 *   if the owner hasn't completed or snoozed in time.
 */
export function getCollaboratorEscalationDelayMs(reminder: {
  is_shared?: number;
  title?: string | null;
  description?: string | null;
}): number {
  if (reminder.is_shared !== 1) return 0;
  return isMedicalReminder(reminder.title, reminder.description)
    ? MEDICAL_ESCALATION_DELAY_MS
    : 0;
}
