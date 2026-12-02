import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { supabase } from '../lib/supabase';
import { ACCENT_PALETTES, type AccentTheme, type AccentPalette } from './accentColors';

export type ThemeMode = 'light' | 'dark' | 'system';
export type NotePaperMode = 'auto' | 'light' | 'dark';

export interface ThemeContextType {
  mode: ThemeMode;
  setMode: (mode: ThemeMode, options?: { animate?: boolean }) => void;
  accentTheme: AccentTheme;
  setAccentTheme: (theme: AccentTheme) => Promise<void>;
  isDark: boolean;
  amoledEnabled: boolean;
  setAmoledEnabled: (enabled: boolean) => void;
  isAmoled: boolean;
  palette: AccentPalette;
  notePaperMode: NotePaperMode;
  setNotePaperMode: (mode: NotePaperMode) => void;
  isPaperLight: boolean;
  isPaperDark: boolean;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

function readMigratedStorage(newKey: string, legacyKey: string): string | null {
  if (typeof window === 'undefined') return null;
  const current = localStorage.getItem(newKey);
  if (current !== null) return current;
  const legacy = localStorage.getItem(legacyKey);
  if (legacy !== null) {
    try {
      localStorage.setItem(newKey, legacy);
    } catch { /* noop */ }
  }
  return legacy;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // 1. Modo Claro / Oscuro: INDEPENDIENTE para la Web (guardado en localStorage web)
  const [mode, setModeState] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    return (readMigratedStorage('kuraly_web_theme_mode', 'veyra_web_theme_mode') as ThemeMode) || 'dark';
  });
  const modeRef = useRef<ThemeMode>(mode);
  modeRef.current = mode;

  // 1.0.1 Modo AMOLED (Negro puro #000000 en modo oscuro)
  const [amoledEnabled, setAmoledEnabledState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return readMigratedStorage('kuraly_web_amoled_enabled', 'veyra_web_amoled_enabled') === 'true';
  });

  const setAmoledEnabled = useCallback((enabled: boolean) => {
    setAmoledEnabledState(enabled);
    if (typeof window !== 'undefined') {
      localStorage.setItem('kuraly_web_amoled_enabled', String(Boolean(enabled)));
    }
  }, []);

  // 1.1 Apariencia de la hoja en Modo Oscuro (auto = oscura como el tema, light = hoja blanca)
  const [notePaperMode, setNotePaperModeState] = useState<NotePaperMode>(() => {
    if (typeof window === 'undefined') return 'auto';
    return (readMigratedStorage('kuraly_note_paper_mode', 'veyra_note_paper_mode') as NotePaperMode) || 'auto';
  });

  const setNotePaperMode = useCallback((newMode: NotePaperMode) => {
    setNotePaperModeState(newMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('kuraly_note_paper_mode', newMode);
      window.dispatchEvent(new CustomEvent('kuraly_note_paper_mode_changed', { detail: newMode }));
      window.dispatchEvent(new CustomEvent('veyra_note_paper_mode_changed', { detail: newMode }));
    }
  }, []);

  const resolveIsDark = useCallback((targetMode: ThemeMode) => {
    if (targetMode === 'system') {
      return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return targetMode === 'dark';
  }, []);

  const applyThemeToDom = useCallback(
    (targetIsDark: boolean, targetIsAmoled: boolean, targetPalette: AccentPalette) => {
      const root = document.documentElement;
      const resolvedBg =
        targetIsAmoled && targetPalette.primaryBg.includes('0.12)')
          ? targetPalette.primaryBg.replace('0.12)', '0.16)')
          : targetPalette.primaryBg;

      root.style.setProperty('--accent-primary', targetPalette.primary);
      root.style.setProperty('--accent-muted', targetPalette.primaryMuted);
      root.style.setProperty('--accent-bg', resolvedBg);

      if (targetIsDark) {
        root.classList.add('dark');
        if (targetIsAmoled) {
          root.classList.add('amoled');
        } else {
          root.classList.remove('amoled');
        }
        root.style.colorScheme = 'dark';
        root.style.setProperty('--bg-main', targetIsAmoled ? '#000000' : '#0E0F11');
        root.style.setProperty('--bg-surface', targetIsAmoled ? '#0C0D10' : '#16181C');
        root.style.setProperty('--bg-elevated', targetIsAmoled ? '#14161A' : '#1E2026');
        root.style.setProperty('--bg-hover', 'rgba(255, 255, 255, 0.04)');
        root.style.setProperty('--border-main', targetIsAmoled ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.10)');
        root.style.setProperty('--border-subtle', targetIsAmoled ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.06)');
        root.style.setProperty('--text-main', '#F3F4F6');
        root.style.setProperty('--text-muted', '#9CA3AF');
        root.style.setProperty('--text-subtle', '#6B7280');
      } else {
        root.classList.remove('dark', 'amoled');
        root.style.colorScheme = 'light';
        root.style.setProperty('--bg-main', '#FAFAFA');
        root.style.setProperty('--bg-surface', '#FFFFFF');
        root.style.setProperty('--bg-elevated', '#F3F4F6');
        root.style.setProperty('--bg-hover', 'rgba(0, 0, 0, 0.04)');
        root.style.setProperty('--border-main', 'rgba(0, 0, 0, 0.10)');
        root.style.setProperty('--border-subtle', 'rgba(0, 0, 0, 0.06)');
        root.style.setProperty('--text-main', '#111827');
        root.style.setProperty('--text-muted', '#4B5563');
        root.style.setProperty('--text-subtle', '#9CA3AF');
      }
    },
    []
  );

  // 2. Color de acento: Sincronizado en tiempo real con el móvil
  const [accentTheme, setAccentThemeState] = useState<AccentTheme>('teal');
  const [userId, setUserId] = useState<string | null>(null);

  const setMode = useCallback(
    (newMode: ThemeMode, options?: { animate?: boolean }) => {
      const updateStorage = () => {
        if (typeof window !== 'undefined') {
          localStorage.setItem('kuraly_web_theme_mode', newMode);
        }
      };

      const canAnimate =
        options?.animate &&
        typeof document !== 'undefined' &&
        'startViewTransition' in document &&
        resolveIsDark(newMode) !== resolveIsDark(modeRef.current);

      if (!canAnimate) {
        modeRef.current = newMode;
        setModeState(newMode);
        updateStorage();
        return;
      }

      const nextIsDark = resolveIsDark(newMode);
      const nextIsAmoled = Boolean(nextIsDark && amoledEnabled);
      const nextPalette = (ACCENT_PALETTES[accentTheme] || ACCENT_PALETTES.teal)[nextIsDark ? 'dark' : 'light'];

      const docWithVT = document as Document & {
        startViewTransition: (cb: () => void) => { finished: Promise<void> };
      };

      docWithVT.startViewTransition(() => {
        flushSync(() => {
          setModeState(newMode);
        });
        updateStorage();
        applyThemeToDom(nextIsDark, nextIsAmoled, nextPalette);
      });
    },
    [accentTheme, amoledEnabled, applyThemeToDom, resolveIsDark]
  );

  // Carga inicial y escucha de WebSockets en tiempo real
  useEffect(() => {
    let activeChannel: any = null;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      setUserId(user.id);

      // Acento inicial guardado en la cuenta
      const cloudAccent = user.user_metadata?.settings?.accentTheme || user.user_metadata?.accentTheme;
      if (cloudAccent && ACCENT_PALETTES[cloudAccent as AccentTheme]) {
        setAccentThemeState(cloudAccent as AccentTheme);
      }
      if (
        typeof user.user_metadata?.settings?.amoledEnabled === 'boolean' &&
        localStorage.getItem('kuraly_web_amoled_enabled') === null &&
        localStorage.getItem('veyra_web_amoled_enabled') === null
      ) {
        setAmoledEnabledState(user.user_metadata.settings.amoledEnabled);
        localStorage.setItem('kuraly_web_amoled_enabled', String(user.user_metadata.settings.amoledEnabled));
      }

      // Canal WebSocket compartido con el móvil (collab_sync_${userId})
      activeChannel = supabase.channel(`collab_sync_${user.id}`, { config: { private: true } })
        .on('broadcast', { event: 'THEME_CHANGED' }, ({ payload }) => {
          if (payload?.accentTheme && ACCENT_PALETTES[payload.accentTheme as AccentTheme]) {
            console.log('🎨 [Realtime Theme] Nuevo acento recibido desde el móvil:', payload.accentTheme);
            setAccentThemeState(payload.accentTheme as AccentTheme);
          }
        })
        .subscribe();
    });

    return () => {
      if (activeChannel) {
        supabase.removeChannel(activeChannel).catch(() => {});
      }
    };
  }, []);

  // Cambiar el color desde la Web (emite a la app móvil y guarda en Supabase)
  const setAccentTheme = async (newAccent: AccentTheme) => {
    setAccentThemeState(newAccent);
    if (!userId) return;

    // 1. Emitir por WebSocket para actualización instantánea en el móvil (100–250ms)
    supabase.channel(`collab_sync_${userId}`, { config: { private: true } }).send({
      type: 'broadcast',
      event: 'THEME_CHANGED',
      payload: { accentTheme: newAccent },
    }).catch(() => {});

    // 2. Persistir en la cuenta en la nube
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await supabase.auth.updateUser({
        data: {
          settings: {
            ...(user.user_metadata?.settings || {}),
            accentTheme: newAccent,
          },
        },
      });
    }
  };

  // Resolver si la vista es oscura según modo o preferencias del sistema
  const isDark = mode === 'system'
    ? (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    : mode === 'dark';

  const isAmoled = Boolean(isDark && amoledEnabled);

  const palette = (ACCENT_PALETTES[accentTheme] || ACCENT_PALETTES.teal)[isDark ? 'dark' : 'light'];

  // Inyectar variables CSS en el DOM
  useEffect(() => {
    applyThemeToDom(isDark, isAmoled, palette);
  }, [applyThemeToDom, isDark, isAmoled, palette]);

  const isPaperLight = isDark && notePaperMode === 'light';
  const isPaperDark = !isDark && notePaperMode === 'dark';

  return (
    <ThemeContext.Provider
      value={{
        mode,
        setMode,
        accentTheme,
        setAccentTheme,
        isDark,
        amoledEnabled,
        setAmoledEnabled,
        isAmoled,
        palette,
        notePaperMode,
        setNotePaperMode,
        isPaperLight,
        isPaperDark,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme debe usarse dentro de ThemeProvider');
  return context;
};
