export const DEFAULT_ESCALATION_DELAY_MINUTES = 3;
export const ESCALATION_DELAY_OPTIONS_MINUTES = [1, 3, 5, 10] as const;

const ESCALATION_DELAY_STORAGE_KEY = 'kuraly_escalation_delay_minutes_v1';

/**
 * Determina si un recordatorio tiene activada la escalación con retardo para colaboradores.
 * Ahora se configura explícitamente desde el panel de compartir (sin depender de hashtags).
 */
export function hasEscalationEnabled(reminder?: {
  escalation_enabled?: boolean | null;
} | null): boolean {
  return Boolean(reminder?.escalation_enabled);
}

/**
 * @deprecated Mantenido solo por compatibilidad de importaciones; usar hasEscalationEnabled().
 */
export function hasEscalationTag(_title?: string | null, _description?: string | null): boolean {
  return false;
}

export function getStoredEscalationDelayMinutes(): number {
  if (typeof window === 'undefined') return DEFAULT_ESCALATION_DELAY_MINUTES;
  try {
    const raw = localStorage.getItem(ESCALATION_DELAY_STORAGE_KEY);
    if (!raw) return DEFAULT_ESCALATION_DELAY_MINUTES;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 30) {
      return Math.round(parsed);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_ESCALATION_DELAY_MINUTES;
}

export function setStoredEscalationDelayMinutes(minutes: number): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = Math.max(1, Math.min(30, Math.round(minutes)));
    localStorage.setItem(ESCALATION_DELAY_STORAGE_KEY, String(safe));
  } catch {
    // ignore storage errors
  }
}

/**
 * Devuelve el retraso en ms antes de alertar a colaboradores de un recordatorio compartido:
 * - El dueño siempre recibe la alerta a tiempo (0 ms).
 * - Los colaboradores en recordatorios con escalación activada esperan el margen configurado
 *   (por defecto 3 min) por si el dueño confirma o pospone a tiempo.
 */
export function getCollaboratorEscalationDelayMs(
  reminder: {
    is_shared?: number;
    escalation_enabled?: boolean | null;
    escalation_delay_minutes?: number | null;
    title?: string | null;
    description?: string | null;
  },
  options?: { customDelayMinutes?: number | null }
): number {
  if (reminder.is_shared !== 1) return 0;
  if (!hasEscalationEnabled(reminder)) return 0;
  const reminderDelay =
    typeof reminder.escalation_delay_minutes === 'number' && reminder.escalation_delay_minutes > 0
      ? reminder.escalation_delay_minutes
      : null;
  const delayMinutes =
    reminderDelay ??
    (typeof options?.customDelayMinutes === 'number' && options.customDelayMinutes > 0
      ? options.customDelayMinutes
      : DEFAULT_ESCALATION_DELAY_MINUTES);
  return delayMinutes * 60 * 1000;
}
