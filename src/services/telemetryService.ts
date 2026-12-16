import { supabase } from '../lib/supabase';

export type TelemetryFeature =
  | 'app'
  | 'notes'
  | 'reminders'
  | 'events'
  | 'folders'
  | 'ai_notes'
  | 'ai_quick_add'
  | 'ai_assistant'
  | 'ai_multimodal'
  | 'storage'
  | 'google_drive'
  | 'collaboration'
  | 'pomodoro'
  | 'templates'
  | 'campus_sync'
  | 'export_pdf';

export type TelemetryAction =
  | 'session_start'
  | 'heartbeat'
  | 'create'
  | 'update'
  | 'complete'
  | 'delete'
  | 'share'
  | 'ai_request'
  | 'upload'
  | 'sync'
  | 'export';

const TZ_COUNTRY_MAP: Record<string, string> = {
  'America/Guayaquil': 'EC',
  'Pacific/Galapagos': 'EC',
  'America/Bogota': 'CO',
  'America/Lima': 'PE',
  'America/Mexico_City': 'MX',
  'America/Monterrey': 'MX',
  'America/Cancun': 'MX',
  'America/Tijuana': 'MX',
  'America/Santiago': 'CL',
  'America/Argentina/Buenos_Aires': 'AR',
  'America/Buenos_Aires': 'AR',
  'America/Caracas': 'VE',
  'America/La_Paz': 'BO',
  'America/Asuncion': 'PY',
  'America/Montevideo': 'UY',
  'America/Panama': 'PA',
  'America/Costa_Rica': 'CR',
  'America/Guatemala': 'GT',
  'America/El_Salvador': 'SV',
  'America/Tegucigalpa': 'HN',
  'America/Managua': 'NI',
  'America/Santo_Domingo': 'DO',
  'America/Puerto_Rico': 'PR',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Toronto': 'CA',
  'America/Sao_Paulo': 'BR',
  'Europe/Madrid': 'ES',
  'Europe/London': 'GB',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
};

function inferCountryFromTimezone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz) return null;
    if (TZ_COUNTRY_MAP[tz]) return TZ_COUNTRY_MAP[tz];
    if (tz.startsWith('America/Argentina/')) return 'AR';
    return null;
  } catch {
    return null;
  }
}

let lastSessionStartUserId: string | null = null;
let lastHeartbeatAt = 0;
const HEARTBEAT_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Emits a privacy-first operational usage event (never sends titles, bodies, prompts, or PII).
 * Fire-and-forget: never throws or blocks UI.
 */
export function trackUsage(
  feature: TelemetryFeature,
  action: TelemetryAction,
  options?: { tokens?: number },
): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  const country = inferCountryFromTimezone();
  const appVersion =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_APP_VERSION) || 'web';

  void (async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session?.user) return;

      const { data } = await supabase.rpc('log_usage_event', {
        p_feature: feature,
        p_action: action,
        p_platform: 'web',
        p_app_version: String(appVersion),
        p_tokens: typeof options?.tokens === 'number' ? Math.round(options.tokens) : null,
        p_country: country,
        p_region: null,
      });

      if (data && typeof data === 'object' && (data as any).code === 'ACCOUNT_SUSPENDED') {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('veyra:account-suspended'));
        }
      }
    } catch {
      // Telemetry must never disrupt user flows
    }
  })();
}

export function startWebTelemetrySession(userId: string): () => void {
  if (!userId) return () => {};

  if (lastSessionStartUserId !== userId) {
    lastSessionStartUserId = userId;
    lastHeartbeatAt = Date.now();
    trackUsage('app', 'session_start');
  }

  const onVisibilityOrInterval = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (now - lastHeartbeatAt >= HEARTBEAT_INTERVAL_MS) {
      lastHeartbeatAt = now;
      trackUsage('app', 'heartbeat');
    }
  };

  const timer = window.setInterval(onVisibilityOrInterval, 60_000);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityOrInterval);
  }

  return () => {
    window.clearInterval(timer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityOrInterval);
    }
  };
}
