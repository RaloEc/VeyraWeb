import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { supabase } from '../lib/supabase';
import { toast } from '../lib/toast';
import {
  ACCENT_PALETTES,
  DEFAULT_ACCENT_THEME,
  isValidAccentTheme,
  type AccentTheme,
  type AccentPalette,
} from './accentColors';

export type ThemeMode = 'light' | 'dark' | 'system';
export type NotePaperMode = 'auto' | 'light' | 'dark';
export type ReducedMotionMode = 'system' | 'on' | 'off';

export interface ThemeContextType {
  mode: ThemeMode;
  setMode: (mode: ThemeMode, options?: { animate?: boolean }) => void;
  accentTheme: AccentTheme;
  setAccentTheme: (theme: AccentTheme, options?: { persist?: boolean }) => Promise<void>;
  isDark: boolean;
  amoledEnabled: boolean;
  setAmoledEnabled: (enabled: boolean) => void;
  isAmoled: boolean;
  palette: AccentPalette;
  notePaperMode: NotePaperMode;
  setNotePaperMode: (mode: NotePaperMode) => void;
  isPaperLight: boolean;
  isPaperDark: boolean;
  contrastLevel: number;
  setContrastLevel: (level: number) => void;
  reducedMotion: ReducedMotionMode;
  setReducedMotion: (mode: ReducedMotionMode) => void;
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

const ACCENT_STORAGE_KEY = 'kuraly_web_accent_theme';
const LEGACY_ACCENT_STORAGE_KEY = 'veyra_web_accent_theme';

function readInitialAccentTheme(): AccentTheme {
  if (typeof window === 'undefined') return DEFAULT_ACCENT_THEME;
  const stored = readMigratedStorage(ACCENT_STORAGE_KEY, LEGACY_ACCENT_STORAGE_KEY);
  if (isValidAccentTheme(stored)) return stored;

  // Fallback desde la caché unificada de ajustes si aún no existía la clave dedicada
  try {
    const cachedSettings =
      localStorage.getItem('kuraly_user_settings_cache_v1') ||
      localStorage.getItem('veyra_user_settings_cache_v1');
    if (cachedSettings) {
      const parsed = JSON.parse(cachedSettings);
      if (isValidAccentTheme(parsed?.accentTheme)) {
        localStorage.setItem(ACCENT_STORAGE_KEY, parsed.accentTheme);
        return parsed.accentTheme;
      }
    }
  } catch {
    /* noop */
  }

  return DEFAULT_ACCENT_THEME;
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

  // 1.2 Accesibilidad visual: Contraste (85 - 130, default 100) y Reducir movimiento
  const [contrastLevel, setContrastLevelState] = useState<number>(() => {
    if (typeof window === 'undefined') return 100;
    const raw = Number(localStorage.getItem('kuraly_web_contrast_level'));
    return Number.isFinite(raw) && raw >= 85 && raw <= 130 ? raw : 100;
  });

  const setContrastLevel = useCallback((level: number) => {
    const clamped = Math.min(130, Math.max(85, Math.round(level)));
    setContrastLevelState(clamped);
    if (typeof window !== 'undefined') {
      localStorage.setItem('kuraly_web_contrast_level', String(clamped));
    }
  }, []);

  const [reducedMotion, setReducedMotionState] = useState<ReducedMotionMode>(() => {
    if (typeof window === 'undefined') return 'system';
    const raw = localStorage.getItem('kuraly_web_reduced_motion');
    return raw === 'on' || raw === 'off' || raw === 'system' ? raw : 'system';
  });

  const setReducedMotion = useCallback((nextMotion: ReducedMotionMode) => {
    setReducedMotionState(nextMotion);
    if (typeof window !== 'undefined') {
      localStorage.setItem('kuraly_web_reduced_motion', nextMotion);
    }
  }, []);

  const resolveIsDark = useCallback((targetMode: ThemeMode) => {
    if (targetMode === 'system') {
      return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return targetMode === 'dark';
  }, []);

  const applyThemeToDom = useCallback(
    (targetIsDark: boolean, targetIsAmoled: boolean, targetPalette: AccentPalette, targetContrast: number) => {
      const root = document.documentElement;
      const resolvedBg =
        targetIsAmoled && targetPalette.primaryBg.includes('0.12)')
          ? targetPalette.primaryBg.replace('0.12)', '0.16)')
          : targetPalette.primaryBg;

      root.style.setProperty('--accent-primary', targetPalette.primary);
      root.style.setProperty('--accent-muted', targetPalette.primaryMuted);
      root.style.setProperty('--accent-bg', resolvedBg);

      const clampedContrast = Math.min(130, Math.max(85, targetContrast));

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

        const baseBorderMain = targetIsAmoled ? 0.16 : 0.10;
        const baseBorderSubtle = targetIsAmoled ? 0.10 : 0.06;

        if (clampedContrast > 100) {
          const t = (clampedContrast - 100) / 30;
          const pct = Math.round(t * 68);
          const subtlePct = Math.round(t * 72);
          root.style.setProperty('--border-main', `rgba(255, 255, 255, ${(baseBorderMain + t * 0.22).toFixed(2)})`);
          root.style.setProperty('--border-subtle', `rgba(255, 255, 255, ${(baseBorderSubtle + t * 0.14).toFixed(2)})`);
          root.style.setProperty('--text-main', '#FFFFFF');
          root.style.setProperty('--text-muted', `color-mix(in srgb, #A6B0BD ${100 - pct}%, #FFFFFF ${pct}%)`);
          root.style.setProperty('--text-subtle', `color-mix(in srgb, #9099A7 ${100 - subtlePct}%, #E5E7EB ${subtlePct}%)`);
        } else if (clampedContrast < 100) {
          const t = (100 - clampedContrast) / 15;
          const pct = Math.round(t * 24);
          root.style.setProperty('--border-main', `rgba(255, 255, 255, ${Math.max(0.04, baseBorderMain - t * 0.04).toFixed(2)})`);
          root.style.setProperty('--border-subtle', `rgba(255, 255, 255, ${Math.max(0.03, baseBorderSubtle - t * 0.025).toFixed(2)})`);
          root.style.setProperty('--text-main', `color-mix(in srgb, #F3F4F6 ${100 - pct}%, #9CA3AF ${pct}%)`);
          root.style.setProperty('--text-muted', `color-mix(in srgb, #A6B0BD ${100 - pct}%, #6B7280 ${pct}%)`);
          root.style.setProperty('--text-subtle', `color-mix(in srgb, #9099A7 ${100 - pct}%, #6B7280 ${pct}%)`);
        } else {
          root.style.setProperty('--border-main', `rgba(255, 255, 255, ${baseBorderMain.toFixed(2)})`);
          root.style.setProperty('--border-subtle', `rgba(255, 255, 255, ${baseBorderSubtle.toFixed(2)})`);
          root.style.setProperty('--text-main', '#F3F4F6');
          root.style.setProperty('--text-muted', '#A6B0BD');
          root.style.setProperty('--text-subtle', '#9099A7');
        }
      } else {
        root.classList.remove('dark', 'amoled');
        root.style.colorScheme = 'light';
        root.style.setProperty('--bg-main', '#FAFAFA');
        root.style.setProperty('--bg-surface', '#FFFFFF');
        root.style.setProperty('--bg-elevated', '#F3F4F6');
        root.style.setProperty('--bg-hover', 'rgba(0, 0, 0, 0.04)');

        if (clampedContrast > 100) {
          const t = (clampedContrast - 100) / 30;
          const pct = Math.round(t * 68);
          const subtlePct = Math.round(t * 72);
          root.style.setProperty('--border-main', `rgba(0, 0, 0, ${(0.10 + t * 0.24).toFixed(2)})`);
          root.style.setProperty('--border-subtle', `rgba(0, 0, 0, ${(0.06 + t * 0.15).toFixed(2)})`);
          root.style.setProperty('--text-main', '#000000');
          root.style.setProperty('--text-muted', `color-mix(in srgb, #4B5563 ${100 - pct}%, #000000 ${pct}%)`);
          root.style.setProperty('--text-subtle', `color-mix(in srgb, #5B6472 ${100 - subtlePct}%, #111827 ${subtlePct}%)`);
        } else if (clampedContrast < 100) {
          const t = (100 - clampedContrast) / 15;
          const pct = Math.round(t * 24);
          root.style.setProperty('--border-main', `rgba(0, 0, 0, ${Math.max(0.04, 0.10 - t * 0.04).toFixed(2)})`);
          root.style.setProperty('--border-subtle', `rgba(0, 0, 0, ${Math.max(0.03, 0.06 - t * 0.025).toFixed(2)})`);
          root.style.setProperty('--text-main', `color-mix(in srgb, #111827 ${100 - pct}%, #4B5563 ${pct}%)`);
          root.style.setProperty('--text-muted', `color-mix(in srgb, #4B5563 ${100 - pct}%, #9CA3AF ${pct}%)`);
          root.style.setProperty('--text-subtle', `color-mix(in srgb, #5B6472 ${100 - pct}%, #9CA3AF ${pct}%)`);
        } else {
          root.style.setProperty('--border-main', 'rgba(0, 0, 0, 0.10)');
          root.style.setProperty('--border-subtle', 'rgba(0, 0, 0, 0.06)');
          root.style.setProperty('--text-main', '#111827');
          root.style.setProperty('--text-muted', '#4B5563');
          root.style.setProperty('--text-subtle', '#5B6472');
        }
      }
    },
    []
  );

  // 2. Color de acento: Persistido en localStorage y sincronizado en tiempo real con la nube y el móvil
  const [accentTheme, setAccentThemeState] = useState<AccentTheme>(readInitialAccentTheme);
  const activeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const subscribedUserIdRef = useRef<string | null>(null);
  const persistingAccentCountRef = useRef<number>(0);
  const accentSaveSeqRef = useRef<number>(0);

  const applyLocalAccentTheme = useCallback((nextAccent: AccentTheme) => {
    setAccentThemeState(nextAccent);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(ACCENT_STORAGE_KEY, nextAccent);
      } catch {
        /* noop */
      }
    }
  }, []);

  const setMode = useCallback(
    (newMode: ThemeMode, options?: { animate?: boolean }) => {
      const updateStorage = () => {
        if (typeof window !== 'undefined') {
          localStorage.setItem('kuraly_web_theme_mode', newMode);
        }
      };

      const isReducedMotionActive =
        reducedMotion === 'on' ||
        (reducedMotion === 'system' &&
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches);

      const canAnimate =
        options?.animate &&
        !isReducedMotionActive &&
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
        applyThemeToDom(nextIsDark, nextIsAmoled, nextPalette, contrastLevel);
      });
    },
    [accentTheme, amoledEnabled, applyThemeToDom, contrastLevel, reducedMotion, resolveIsDark]
  );

  // Carga inicial, reacción a cambios de sesión y escucha de WebSockets en tiempo real
  useEffect(() => {
    let isMounted = true;

    const cleanupChannel = () => {
      if (activeChannelRef.current) {
        supabase.removeChannel(activeChannelRef.current).catch(() => {});
        activeChannelRef.current = null;
        subscribedUserIdRef.current = null;
      }
    };

    const syncFromUser = async () => {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (!isMounted || error || !user) return;

        // Acento guardado en la cuenta (no pisar si hay un guardado local en curso)
        if (persistingAccentCountRef.current === 0) {
          const cloudAccent = user.user_metadata?.settings?.accentTheme || user.user_metadata?.accentTheme;
          if (isValidAccentTheme(cloudAccent)) {
            applyLocalAccentTheme(cloudAccent);
          }
        }

        if (
          typeof user.user_metadata?.settings?.amoledEnabled === 'boolean' &&
          localStorage.getItem('kuraly_web_amoled_enabled') === null &&
          localStorage.getItem('veyra_web_amoled_enabled') === null
        ) {
          setAmoledEnabledState(user.user_metadata.settings.amoledEnabled);
          localStorage.setItem('kuraly_web_amoled_enabled', String(user.user_metadata.settings.amoledEnabled));
        }

        // Mantener una única suscripción WebSocket por usuario en ThemeProvider
        if (subscribedUserIdRef.current !== user.id) {
          cleanupChannel();
          subscribedUserIdRef.current = user.id;
          activeChannelRef.current = supabase
            .channel(`collab_sync_${user.id}`, { config: { private: true } })
            .on('broadcast', { event: 'THEME_CHANGED' }, ({ payload }) => {
              if (isValidAccentTheme(payload?.accentTheme)) {
                applyLocalAccentTheme(payload.accentTheme);
              }
            })
            .subscribe();
        }
      } catch (err) {
        console.warn('[ThemeProvider] Error syncing theme from account:', err);
      }
    };

    syncFromUser();

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        syncFromUser();
      } else if (event === 'USER_UPDATED' && persistingAccentCountRef.current === 0) {
        syncFromUser();
      } else if (event === 'SIGNED_OUT') {
        cleanupChannel();
      }
    });

    return () => {
      isMounted = false;
      authListener?.subscription?.unsubscribe();
      cleanupChannel();
    };
  }, [applyLocalAccentTheme]);

  // Cambiar el color desde la Web (actualiza localStorage, emite a la app móvil y guarda en Supabase)
  const setAccentTheme = useCallback(
    async (newAccent: AccentTheme, options?: { persist?: boolean }) => {
      if (!isValidAccentTheme(newAccent)) return;

      applyLocalAccentTheme(newAccent);

      if (options?.persist === false) {
        return;
      }

      const seq = ++accentSaveSeqRef.current;
      persistingAccentCountRef.current += 1;

      try {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError || !user) return;

        // 1. Emitir por WebSocket para actualización instantánea en el móvil
        const targetChannel =
          activeChannelRef.current && subscribedUserIdRef.current === user.id
            ? activeChannelRef.current
            : supabase.channel(`collab_sync_${user.id}`, { config: { private: true } });

        targetChannel
          .send({
            type: 'broadcast',
            event: 'THEME_CHANGED',
            payload: { accentTheme: newAccent },
          })
          .catch(() => {});

        // Si el usuario ya eligió otro color más reciente, evitar pisar la nube con una selección vieja
        if (seq !== accentSaveSeqRef.current) return;

        // 2. Persistir en la cuenta en la nube
        const { error: updateError } = await supabase.auth.updateUser({
          data: {
            settings: {
              ...(user.user_metadata?.settings || {}),
              accentTheme: newAccent,
            },
          },
        });

        if (updateError) {
          throw updateError;
        }
      } catch (err) {
        console.error('[ThemeProvider] Error persisting accentTheme:', err);
        toast.error('No se pudo guardar el color de acento en la nube');
      } finally {
        persistingAccentCountRef.current = Math.max(0, persistingAccentCountRef.current - 1);
      }
    },
    [applyLocalAccentTheme]
  );

  // Resolver si la vista es oscura según modo o preferencias del sistema
  const isDark = mode === 'system'
    ? (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    : mode === 'dark';

  const isAmoled = Boolean(isDark && amoledEnabled);

  const palette = (ACCENT_PALETTES[accentTheme] || ACCENT_PALETTES.teal)[isDark ? 'dark' : 'light'];

  // Inyectar variables CSS en el DOM
  useEffect(() => {
    applyThemeToDom(isDark, isAmoled, palette, contrastLevel);
  }, [applyThemeToDom, isDark, isAmoled, palette, contrastLevel]);

  // Aplicar clase reduce-motion en el DOM según preferencia
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => {
      const shouldReduce =
        reducedMotion === 'on' || (reducedMotion === 'system' && mq.matches);
      root.classList.toggle('reduce-motion', shouldReduce);
    };
    syncMotion();
    if (reducedMotion === 'system') {
      mq.addEventListener?.('change', syncMotion);
      return () => mq.removeEventListener?.('change', syncMotion);
    }
  }, [reducedMotion]);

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
        contrastLevel,
        setContrastLevel,
        reducedMotion,
        setReducedMotion,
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
