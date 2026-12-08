import {
  DEFAULT_ESCALATION_DELAY_MINUTES,
  hasEscalationTag,
  getCollaboratorEscalationDelayMs,
} from './reminderEscalation.ts';

export const MEDICAL_ESCALATION_DELAY_MINUTES = DEFAULT_ESCALATION_DELAY_MINUTES;
export const MEDICAL_ESCALATION_DELAY_MS = DEFAULT_ESCALATION_DELAY_MINUTES * 60 * 1000;
export const isMedicalReminder = hasEscalationTag;
export { getCollaboratorEscalationDelayMs };
