export type AccentTheme = 'teal' | 'blue' | 'purple' | 'red' | 'green' | 'amber' | 'pink';

export interface AccentPalette {
  primary: string;
  primaryMuted: string;
  primaryBg: string;
}

export const DEFAULT_ACCENT_THEME: AccentTheme = 'teal';
export const FREE_ACCENT_THEMES: readonly AccentTheme[] = ['teal'];

export function isAccentThemePro(theme: AccentTheme): boolean {
  return !FREE_ACCENT_THEMES.includes(theme);
}

export function isValidAccentTheme(value: unknown): value is AccentTheme {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ACCENT_PALETTES, value);
}

export const ACCENT_PALETTES: Record<AccentTheme, { light: AccentPalette; dark: AccentPalette }> = {
  teal: {
    light: { primary: '#0D9488', primaryMuted: '#5EEAD4', primaryBg: 'rgba(13, 148, 136, 0.08)' },
    dark:  { primary: '#2DD4BF', primaryMuted: '#0F766E', primaryBg: 'rgba(45, 212, 191, 0.12)' },
  },
  purple: {
    light: { primary: '#8B5CF6', primaryMuted: '#C4B5FD', primaryBg: 'rgba(139, 92, 246, 0.08)' },
    dark:  { primary: '#A78BFA', primaryMuted: '#7C3AED', primaryBg: 'rgba(167, 139, 250, 0.12)' },
  },
  blue: {
    light: { primary: '#3B82F6', primaryMuted: '#93C5FD', primaryBg: 'rgba(59, 130, 246, 0.08)' },
    dark:  { primary: '#60A5FA', primaryMuted: '#2563EB', primaryBg: 'rgba(96, 165, 250, 0.12)' },
  },
  red: {
    light: { primary: '#E11D48', primaryMuted: '#FDA4AF', primaryBg: 'rgba(225, 29, 72, 0.08)' },
    dark:  { primary: '#FB7185', primaryMuted: '#BE123C', primaryBg: 'rgba(251, 113, 133, 0.12)' },
  },
  green: {
    light: { primary: '#10B981', primaryMuted: '#6EE7B7', primaryBg: 'rgba(16, 185, 129, 0.08)' },
    dark:  { primary: '#34D399', primaryMuted: '#059669', primaryBg: 'rgba(52, 211, 153, 0.12)' },
  },
  amber: {
    light: { primary: '#F59E0B', primaryMuted: '#FCD34D', primaryBg: 'rgba(245, 158, 11, 0.08)' },
    dark:  { primary: '#FBBF24', primaryMuted: '#D97706', primaryBg: 'rgba(251, 191, 36, 0.12)' },
  },
  pink: {
    light: { primary: '#EC4899', primaryMuted: '#F9A8D4', primaryBg: 'rgba(236, 72, 153, 0.08)' },
    dark:  { primary: '#F472B6', primaryMuted: '#DB2777', primaryBg: 'rgba(244, 114, 182, 0.12)' },
  },
};

