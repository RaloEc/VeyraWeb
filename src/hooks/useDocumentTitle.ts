import { useEffect } from 'react';
import { usePomodoro } from '../context/PomodoroContext';

const DEFAULT_APP_TITLE = 'Index — Asistente y Productividad';
const MAX_TITLE_LENGTH = 60;

export type DocumentTitleTarget =
  | { kind: 'note'; title?: string | null }
  | { kind: 'event'; title?: string | null }
  | { kind: 'reminder'; title?: string | null }
  | { kind: 'section'; label: string }
  | { kind: 'home' };

function truncateTitle(raw: string, maxLen = MAX_TITLE_LENGTH): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatBaseTitle(target: DocumentTitleTarget): string {
  switch (target.kind) {
    case 'note': {
      const name = truncateTitle(target.title || '') || 'Sin título';
      return `${name} — Index`;
    }
    case 'event': {
      const name = truncateTitle(target.title || '') || 'Evento';
      return `${name} · Evento — Index`;
    }
    case 'reminder': {
      const name = truncateTitle(target.title || '') || 'Recordatorio';
      return `${name} · Recordatorio — Index`;
    }
    case 'section': {
      const label = truncateTitle(target.label || '');
      return label ? `${label} — Index` : DEFAULT_APP_TITLE;
    }
    case 'home':
    default:
      return DEFAULT_APP_TITLE;
  }
}

/**
 * Updates `document.title` based on the currently open note, event, reminder,
 * or section, and prefixes an active Pomodoro countdown when running.
 */
export function useDocumentTitle(target: DocumentTitleTarget): void {
  const { isRunning, formattedTime, mode } = usePomodoro();
  const baseTitle = formatBaseTitle(target);

  useEffect(() => {
    const nextTitle = isRunning
      ? `${mode === 'work' ? '⏱' : '☕'} ${formattedTime} · ${baseTitle}`
      : baseTitle;

    if (document.title !== nextTitle) {
      document.title = nextTitle;
    }
  }, [baseTitle, isRunning, formattedTime, mode]);

  useEffect(() => {
    return () => {
      document.title = DEFAULT_APP_TITLE;
    };
  }, []);
}
