import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useTheme, type ReducedMotionMode } from '../theme/ThemeProvider';
import { isValidAccentTheme, type AccentTheme } from '../theme/accentColors';
import { DeviceService } from '../lib/deviceService';
import { PushService } from '../lib/pushService';
import { clearAllWebLocalData } from '../lib/clearLocalData';
import { toast } from '../lib/toast';

export type UserProfileType = 'student' | 'work' | 'personal' | 'custom';
export type ControlLevel = 'normal' | 'critical';
export type NotePageFormat = 'infinite' | 'a4';
export type ExplorerSortMode = 'alphabetical' | 'manual';
export type EditorFontFamily = 'inter' | 'serif' | 'mono' | 'handwriting';
export type UiDensity = 'compact' | 'comfortable' | 'spacious';
export type { ReducedMotionMode };

export interface SoundSettings {
  normal: string;
  critical: string;
}

export interface GlobalUserSettings {
  // Perfil & Cuenta
  userName: string;
  userAvatar: string | null;
  defaultControlLevel: ControlLevel;

  // Apariencia
  accentTheme: AccentTheme;
  themeMode: 'dark' | 'light' | 'system';
  amoledEnabled: boolean;
  notePaperMode: 'auto' | 'light' | 'dark';
  editorFontFamily: EditorFontFamily;

  // Apariencia avanzada & Accesibilidad
  uiFontSize: number; // 12 - 22 px (default 16)
  codeFontSize: number; // 10 - 20 px (default 13)
  reducedMotion: ReducedMotionMode; // 'system' | 'on' | 'off'
  contrastLevel: number; // 85 - 130 (default 100)
  uiDensity: UiDensity; // 'compact' | 'comfortable' | 'spacious'
  enhancedFocus: boolean;
  underlineLinks: boolean;

  // Notas
  notePageFormat: NotePageFormat;
  explorerSortMode: ExplorerSortMode;
  autoSaveDelayMs: number;

  // Recordatorios & Agenda
  defaultLeadMinutes: number; // 0 = exacto, 5, 10, 15, 30, 60
  soundSettings: SoundSettings;
  soundAlertsEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // "22:00"
  quietHoursEnd: string; // "07:00"
  timeFormat24h: boolean;
  firstDayMonday: boolean;

  // Asistente IA & Efectos UI
  assistantChatEnabled: boolean;
  liquidCursorEnabled: boolean;
  liquidCursorGoo: number; // 2 - 12 (default 6)
  liquidCursorSize: number; // 14 - 34 (default 22)
  liquidCursorOpacity: number; // 20 - 100 (default 50)
  liquidCursorMorph: boolean;
}

export const DEFAULT_USER_SETTINGS: GlobalUserSettings = {
  userName: '',
  userAvatar: null,
  defaultControlLevel: 'normal',

  accentTheme: 'teal',
  themeMode: 'dark',
  amoledEnabled: false,
  notePaperMode: 'auto',
  editorFontFamily: 'inter',

  uiFontSize: 16,
  codeFontSize: 13,
  reducedMotion: 'system',
  contrastLevel: 100,
  uiDensity: 'comfortable',
  enhancedFocus: false,
  underlineLinks: false,

  notePageFormat: 'infinite',
  explorerSortMode: 'alphabetical',
  autoSaveDelayMs: 600,

  defaultLeadMinutes: 0,
  soundSettings: {
    normal: 'ping_brillante.wav',
    critical: 'alarma_incendio.mp3',
  },
  soundAlertsEnabled: true,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  timeFormat24h: true,
  firstDayMonday: true,

  assistantChatEnabled: false,
  liquidCursorEnabled: false,
  liquidCursorGoo: 6,
  liquidCursorSize: 22,
  liquidCursorOpacity: 50,
  liquidCursorMorph: true,
};

export function isAssistantChatEnabled(settings: Pick<GlobalUserSettings, 'assistantChatEnabled'>): boolean {
  const envFlag = import.meta.env.VITE_ENABLE_ASSISTANT_CHAT;
  if (envFlag === 'false') return false;
  if (envFlag === 'true') return true;
  return Boolean(settings.assistantChatEnabled);
}

interface UserSettingsContextType {
  settings: GlobalUserSettings;
  isLoading: boolean;
  isSaving: boolean;
  updateSetting: <K extends keyof GlobalUserSettings>(key: K, value: GlobalUserSettings[K]) => Promise<void>;
  updateSettings: (partial: Partial<GlobalUserSettings>) => Promise<void>;
  resetToDefaults: () => Promise<void>;
}

const UserSettingsContext = createContext<UserSettingsContextType | null>(null);

const STORAGE_KEY = 'kuraly_user_settings_cache_v1';
const LEGACY_STORAGE_KEY = 'veyra_user_settings_cache_v1';

const readMigratedKey = (newKey: string, legacyKey: string): string | null => {
  const value = localStorage.getItem(newKey);
  if (value !== null) return value;
  const legacy = localStorage.getItem(legacyKey);
  if (legacy !== null) {
    try {
      localStorage.setItem(newKey, legacy);
    } catch { /* noop */ }
  }
  return legacy;
};

const normalizeControlLevel = (raw?: string | null): ControlLevel => {
  return raw?.toLowerCase() === 'critical' ? 'critical' : 'normal';
};

export const UserSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    accentTheme: activeThemeAccent,
    setAccentTheme,
    setMode,
    setAmoledEnabled,
    setNotePaperMode,
    setContrastLevel,
    setReducedMotion,
  } = useTheme();

  // 1. Inicializar desde caché local instantánea (sin delay)
  const [settings, setSettings] = useState<GlobalUserSettings>(() => {
    if (typeof window === 'undefined') return DEFAULT_USER_SETTINGS;
    try {
      const cached = readMigratedKey(STORAGE_KEY, LEGACY_STORAGE_KEY);
      const parsed = cached ? JSON.parse(cached) : {};

      // Respaldo de claves históricas de localStorage si aún no existía la caché unificada
      const legacyNoteFormat = readMigratedKey('kuraly_note_page_format', 'veyra_note_page_format') as NotePageFormat | null;
      const legacySort = readMigratedKey('kuraly_explorer_sort_mode', 'veyra_explorer_sort_mode') as ExplorerSortMode | null;
      const legacyPaper = readMigratedKey('kuraly_note_paper_mode', 'veyra_note_paper_mode') as 'auto' | 'light' | 'dark' | null;
      const webThemeMode = readMigratedKey('kuraly_web_theme_mode', 'veyra_web_theme_mode') as 'dark' | 'light' | 'system' | null;

      return {
        ...DEFAULT_USER_SETTINGS,
        ...(legacyNoteFormat ? { notePageFormat: legacyNoteFormat } : {}),
        ...(legacySort ? { explorerSortMode: legacySort } : {}),
        ...(legacyPaper ? { notePaperMode: legacyPaper } : {}),
        ...parsed,
        ...(webThemeMode === 'dark' || webThemeMode === 'light' || webThemeMode === 'system'
          ? { themeMode: webThemeMode }
          : {}),
        defaultControlLevel: normalizeControlLevel(parsed.defaultControlLevel),
      };
    } catch {
      return DEFAULT_USER_SETTINGS;
    }
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const savingCountRef = useRef<number>(0);
  const activeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const subscribedUserIdRef = useRef<string | null>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const settingsRef = useRef<GlobalUserSettings>(settings);
  settingsRef.current = settings;

  // Guardar en localStorage cada vez que cambien
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      } catch (err) {
        console.warn('[UserSettings] Could not cache to localStorage:', err);
      }
    }
  }, [settings]);

  // Sincronizar hacia fuentes locales de compatibilidad (ej: notas, temas)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('kuraly_note_page_format', settings.notePageFormat);
    localStorage.setItem('kuraly_explorer_sort_mode', settings.explorerSortMode);
    localStorage.setItem('kuraly_note_paper_mode', settings.notePaperMode);
    window.dispatchEvent(new CustomEvent('kuraly_note_page_format_changed', { detail: settings.notePageFormat }));
    window.dispatchEvent(new CustomEvent('veyra_note_page_format_changed', { detail: settings.notePageFormat }));
  }, [settings.notePageFormat, settings.explorerSortMode, settings.notePaperMode]);

  // Mantener ThemeProvider siempre sincronizado con el estado de UserSettingsContext
  useEffect(() => {
    setAmoledEnabled(Boolean(settings.amoledEnabled));
    setNotePaperMode(settings.notePaperMode);
    setMode(settings.themeMode);
    setContrastLevel(
      typeof settings.contrastLevel === 'number' && Number.isFinite(settings.contrastLevel)
        ? settings.contrastLevel
        : 100
    );
    setReducedMotion(
      settings.reducedMotion === 'on' || settings.reducedMotion === 'off' || settings.reducedMotion === 'system'
        ? settings.reducedMotion
        : 'system'
    );
  }, [
    settings.amoledEnabled,
    settings.notePaperMode,
    settings.themeMode,
    settings.contrastLevel,
    settings.reducedMotion,
    setAmoledEnabled,
    setNotePaperMode,
    setMode,
    setContrastLevel,
    setReducedMotion,
  ]);

  // Aplicar preferencias tipográficas y de accesibilidad visual en el DOM
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const clampedUiFont = Math.min(22, Math.max(12, Number(settings.uiFontSize) || 16));
    const clampedCodeFont = Math.min(20, Math.max(10, Number(settings.codeFontSize) || 13));

    root.style.fontSize = `${clampedUiFont}px`;
    root.style.setProperty('--code-font-size', `${clampedCodeFont}px`);

    const density =
      settings.uiDensity === 'compact' || settings.uiDensity === 'spacious'
        ? settings.uiDensity
        : 'comfortable';
    root.dataset.uiDensity = density;
    if (density === 'compact') {
      root.style.setProperty('--leading-body', '1.4');
      root.style.setProperty('--leading-ui', '1.25');
    } else if (density === 'spacious') {
      root.style.setProperty('--leading-body', '1.7');
      root.style.setProperty('--leading-ui', '1.5');
    } else {
      root.style.setProperty('--leading-body', '1.55');
      root.style.setProperty('--leading-ui', '1.35');
    }

    root.classList.toggle('enhanced-focus', Boolean(settings.enhancedFocus));
    root.classList.toggle('underline-links', Boolean(settings.underlineLinks));
  }, [
    settings.uiFontSize,
    settings.codeFontSize,
    settings.uiDensity,
    settings.enhancedFocus,
    settings.underlineLinks,
  ]);

  // Mantener settings.accentTheme sincronizado con ThemeProvider (fuente de verdad visual)
  useEffect(() => {
    setSettings((prev) =>
      prev.accentTheme === activeThemeAccent ? prev : { ...prev, accentTheme: activeThemeAccent }
    );
  }, [activeThemeAccent]);

  // 2. Cargar ajustes desde Supabase al autenticarse y suscribirse a Realtime
  useEffect(() => {
    let isMounted = true;

    const cleanupChannel = () => {
      if (activeChannelRef.current) {
        supabase.removeChannel(activeChannelRef.current).catch(() => {});
        activeChannelRef.current = null;
        subscribedUserIdRef.current = null;
      }
    };

    const initSettings = async () => {
      try {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        const user = userData?.user;
        if (!isMounted || userError || !user) {
          if (isMounted) setIsLoading(false);
          return;
        }

        setCurrentUserId(user.id);

        // A) Leer metadata de auth (donde syncService y useStore de la app móvil guardan)
        const remoteSettings = user.user_metadata?.settings || {};
        const profileName = user.user_metadata?.full_name || user.user_metadata?.name || '';
        const remoteAvatarEmoji = (user.user_metadata as any)?.avatar_emoji ?? remoteSettings.userAvatar ?? null;
        const rawCloudAccent = remoteSettings.accentTheme ?? user.user_metadata?.accentTheme;
        const cloudAccent = isValidAccentTheme(rawCloudAccent) ? rawCloudAccent : null;

        // B) Leer tabla profiles para default_control_level (con fallback seguro)
        let profileRow: { default_control_level?: string | null } | null = null;
        try {
          const { data } = await supabase
            .from('profiles')
            .select('default_control_level')
            .eq('id', user.id)
            .maybeSingle();
          profileRow = data;
        } catch {
          // Ignorar fallas de red silenciosamente
        }

        if (!isMounted) return;

        if (cloudAccent && savingCountRef.current === 0) {
          setAccentTheme(cloudAccent, { persist: false });
        }

        setSettings((prev) => {
          const resolvedAmoled = typeof remoteSettings.amoledEnabled === 'boolean' ? remoteSettings.amoledEnabled : prev.amoledEnabled;
          const resolvedNotePaperMode: 'auto' | 'light' | 'dark' =
            remoteSettings.notePaperMode === 'light' ||
            remoteSettings.notePaperMode === 'dark' ||
            remoteSettings.notePaperMode === 'auto'
              ? remoteSettings.notePaperMode
              : prev.notePaperMode;
          const merged: GlobalUserSettings = {
            ...prev,
            ...remoteSettings,
            userName: remoteSettings.userName || profileName || prev.userName,
            userAvatar: remoteAvatarEmoji ?? prev.userAvatar,
            defaultControlLevel: normalizeControlLevel(
              profileRow?.default_control_level || remoteSettings.defaultControlLevel || prev.defaultControlLevel
            ),
            accentTheme: cloudAccent || prev.accentTheme || DEFAULT_USER_SETTINGS.accentTheme,
            // themeMode es independiente por dispositivo (Web vs Móvil)
            themeMode: prev.themeMode,
            amoledEnabled: Boolean(resolvedAmoled),
            notePaperMode: resolvedNotePaperMode,
          };
          return merged;
        });

        // C) Suscripción Realtime única por usuario (canal `collab_sync_${user.id}`) para sincronización instantánea con el móvil
        if (subscribedUserIdRef.current !== user.id) {
          cleanupChannel();
          subscribedUserIdRef.current = user.id;
          activeChannelRef.current = supabase
            .channel(`collab_sync_${user.id}`, { config: { private: true } })
            .on('broadcast', { event: 'THEME_CHANGED' }, ({ payload }) => {
              if (isValidAccentTheme(payload?.accentTheme)) {
                setAccentTheme(payload.accentTheme, { persist: false });
                setSettings((s) => (s.accentTheme === payload.accentTheme ? s : { ...s, accentTheme: payload.accentTheme }));
              }
            })
            .on('broadcast', { event: 'SETTINGS_CHANGED' }, ({ payload }) => {
              if (payload?.settings) {
                const { theme: _ignoredMobileTheme, ...otherRemoteSettings } = payload.settings;
                const incomingAccent = isValidAccentTheme(payload.settings.accentTheme)
                  ? payload.settings.accentTheme
                  : null;
                if (incomingAccent) {
                  setAccentTheme(incomingAccent, { persist: false });
                }
                setSettings((s) => ({
                  ...s,
                  ...otherRemoteSettings,
                  ...(incomingAccent ? { accentTheme: incomingAccent } : { accentTheme: s.accentTheme }),
                  ...(payload.settings.notePaperMode === 'light' ||
                  payload.settings.notePaperMode === 'dark' ||
                  payload.settings.notePaperMode === 'auto'
                    ? { notePaperMode: payload.settings.notePaperMode }
                    : {}),
                  ...(payload.settings.defaultControlLevel
                    ? { defaultControlLevel: normalizeControlLevel(payload.settings.defaultControlLevel) }
                    : {}),
                }));
              }
            })
            .on('broadcast', { event: 'FORCE_SIGNOUT_DEVICE' }, async ({ payload }) => {
              try {
                const myDeviceId = DeviceService.getOrCreateDeviceId();
                const myEndpoint = (await PushService.getExistingSubscription())?.endpoint;
                const isTarget =
                  payload?.targetDeviceId === '*' ||
                  (payload?.targetDeviceId && payload.targetDeviceId === myDeviceId) ||
                  (payload?.targetEndpoint && myEndpoint && payload.targetEndpoint === myEndpoint);
                if (isTarget) {
                  await clearAllWebLocalData();
                  await supabase.auth.signOut({ scope: 'local' });
                  if (typeof window !== 'undefined') {
                    window.location.href = '/';
                  }
                }
              } catch (err) {
                console.warn('[UserSettings] Error handling FORCE_SIGNOUT_DEVICE:', err);
              }
            })
            .subscribe();
        }
      } catch (err) {
        console.warn('[UserSettings] Error loading remote settings:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    initSettings();

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        initSettings();
      } else if (event === 'USER_UPDATED' && savingCountRef.current === 0) {
        initSettings();
      } else if (event === 'SIGNED_OUT') {
        setCurrentUserId(null);
        cleanupChannel();
      }
    });

    return () => {
      isMounted = false;
      authListener?.subscription?.unsubscribe();
      if (cloudSaveTimerRef.current) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
      cleanupChannel();
    };
  }, [setAccentTheme]);

  // 3. Persistir ajustes combinando Supabase Auth metadata + Postgres Profiles + Realtime Broadcast
  const saveSettingsToCloud = useCallback(async (newSettings: GlobalUserSettings) => {
    savingCountRef.current += 1;
    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const resolvedUserId = currentUserId || user.id;

      const currentRemoteSettings = user.user_metadata?.settings || {};

      const settingsPayload = {
        ...currentRemoteSettings,
        userName: newSettings.userName,
        userAvatar: newSettings.userAvatar,
        defaultControlLevel: newSettings.defaultControlLevel,
        accentTheme: newSettings.accentTheme,
        // No sobrescribir `theme` para mantener el modo claro/oscuro independiente entre Web y Móvil
        amoledEnabled: newSettings.amoledEnabled,
        soundSettings: newSettings.soundSettings,
        soundAlertsEnabled: newSettings.soundAlertsEnabled,
        defaultLeadMinutes: newSettings.defaultLeadMinutes,
        quietHoursEnabled: newSettings.quietHoursEnabled,
        quietHoursStart: newSettings.quietHoursStart,
        quietHoursEnd: newSettings.quietHoursEnd,
        timeFormat24h: newSettings.timeFormat24h,
        firstDayMonday: newSettings.firstDayMonday,
        notePageFormat: newSettings.notePageFormat,
        explorerSortMode: newSettings.explorerSortMode,
        editorFontFamily: newSettings.editorFontFamily,
        autoSaveDelayMs: newSettings.autoSaveDelayMs,
        notePaperMode: newSettings.notePaperMode,
        uiFontSize: newSettings.uiFontSize,
        codeFontSize: newSettings.codeFontSize,
        reducedMotion: newSettings.reducedMotion,
        contrastLevel: newSettings.contrastLevel,
        uiDensity: newSettings.uiDensity,
        enhancedFocus: newSettings.enhancedFocus,
        underlineLinks: newSettings.underlineLinks,
        assistantChatEnabled: newSettings.assistantChatEnabled,
        liquidCursorEnabled: newSettings.liquidCursorEnabled,
        liquidCursorGoo: newSettings.liquidCursorGoo,
        liquidCursorSize: newSettings.liquidCursorSize,
        liquidCursorOpacity: newSettings.liquidCursorOpacity,
        liquidCursorMorph: newSettings.liquidCursorMorph,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      };

      // 1. Guardar en user_metadata (rápido, sin migración de esquema)
      const { error: authUpdateError } = await supabase.auth.updateUser({
        data: {
          full_name: newSettings.userName || undefined,
          name: newSettings.userName || undefined,
          avatar_emoji: newSettings.userAvatar ?? null,
          settings: settingsPayload,
        },
      });
      if (authUpdateError) {
        throw authUpdateError;
      }

      // 2. Reflejar en la tabla profiles usando UPDATE por id (evita 403 en INSERT/upsert)
      await supabase
        .from('profiles')
        .update({
          default_control_level: newSettings.defaultControlLevel,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id);

      // 3. Broadcast instantáneo por WebSocket hacia la App Móvil reutilizando el canal suscrito
      const targetChannel =
        activeChannelRef.current && subscribedUserIdRef.current === resolvedUserId
          ? activeChannelRef.current
          : supabase.channel(`collab_sync_${resolvedUserId}`, { config: { private: true } });

      targetChannel
        .send({
          type: 'broadcast',
          event: 'SETTINGS_CHANGED',
          payload: { settings: settingsPayload },
        })
        .catch(() => { });

      // Si hay color de acento, emitir también el evento THEME_CHANGED que escucha nativamente la app móvil
      if (newSettings.accentTheme) {
        targetChannel
          .send({
            type: 'broadcast',
            event: 'THEME_CHANGED',
            payload: { accentTheme: newSettings.accentTheme },
          })
          .catch(() => { });
      }
    } catch (err: any) {
      console.error('[UserSettings] Error saving settings to cloud:', err);
      toast.error('No se pudieron guardar algunos ajustes en la nube');
    } finally {
      savingCountRef.current = Math.max(0, savingCountRef.current - 1);
      if (savingCountRef.current === 0) {
        setIsSaving(false);
      }
    }
  }, [currentUserId]);

  const updateSetting = useCallback(
    async <K extends keyof GlobalUserSettings>(key: K, value: GlobalUserSettings[K]) => {
      // Optimistic update usando el último estado real
      const next = { ...settingsRef.current, [key]: value };
      settingsRef.current = next;
      setSettings(next);

      // Sincronizar estados visuales inmediatos (sin duplicar updateUser para accentTheme)
      if (key === 'accentTheme') {
        setAccentTheme(value as AccentTheme, { persist: false });
      } else if (key === 'themeMode') {
        setMode(value as 'dark' | 'light' | 'system', { animate: true });
        // El tema claro/oscuro es local a la Web y no se sincroniza con Android
        return;
      } else if (key === 'amoledEnabled') {
        setAmoledEnabled(Boolean(value));
      } else if (key === 'notePaperMode') {
        setNotePaperMode(value as 'auto' | 'light' | 'dark');
      } else if (key === 'contrastLevel') {
        setContrastLevel(Number(value));
      } else if (key === 'reducedMotion') {
        setReducedMotion(value as ReducedMotionMode);
      }

      // Los sliders del cursor líquido disparan muchos cambios seguidos; los agrupamos
      // para no golpear el rate limit de supabase.auth.updateUser (429).
      const isLiquidCursorSlider = key === 'liquidCursorGoo' || key === 'liquidCursorSize' || key === 'liquidCursorOpacity';
      if (isLiquidCursorSlider) {
        if (cloudSaveTimerRef.current) window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = window.setTimeout(() => {
          cloudSaveTimerRef.current = null;
          void saveSettingsToCloud(settingsRef.current);
        }, 700);
        return;
      }

      if (cloudSaveTimerRef.current) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }

      await saveSettingsToCloud(next);
    },
    [saveSettingsToCloud, setAccentTheme, setMode, setAmoledEnabled, setNotePaperMode, setContrastLevel, setReducedMotion]
  );

  const updateSettings = useCallback(
    async (partial: Partial<GlobalUserSettings>) => {
      const next = { ...settingsRef.current, ...partial };
      settingsRef.current = next;
      setSettings(next);

      if (partial.accentTheme) {
        setAccentTheme(partial.accentTheme, { persist: false });
      }
      if (partial.themeMode) {
        setMode(partial.themeMode);
      }
      if (typeof partial.amoledEnabled === 'boolean') {
        setAmoledEnabled(partial.amoledEnabled);
      }
      if (partial.notePaperMode) {
        setNotePaperMode(partial.notePaperMode);
      }
      if (typeof partial.contrastLevel === 'number') {
        setContrastLevel(partial.contrastLevel);
      }
      if (partial.reducedMotion) {
        setReducedMotion(partial.reducedMotion);
      }

      const hasCloudKeys = Object.keys(partial).some((k) => k !== 'themeMode');
      if (hasCloudKeys) {
        await saveSettingsToCloud(next);
      }
    },
    [saveSettingsToCloud, setAccentTheme, setMode, setAmoledEnabled, setNotePaperMode, setContrastLevel, setReducedMotion]
  );

  const resetToDefaults = useCallback(async () => {
    settingsRef.current = DEFAULT_USER_SETTINGS;
    setSettings(DEFAULT_USER_SETTINGS);
    setAccentTheme(DEFAULT_USER_SETTINGS.accentTheme, { persist: false });
    setMode(DEFAULT_USER_SETTINGS.themeMode === 'system' ? 'dark' : DEFAULT_USER_SETTINGS.themeMode);
    setAmoledEnabled(DEFAULT_USER_SETTINGS.amoledEnabled);
    setNotePaperMode(DEFAULT_USER_SETTINGS.notePaperMode);
    setContrastLevel(DEFAULT_USER_SETTINGS.contrastLevel);
    setReducedMotion(DEFAULT_USER_SETTINGS.reducedMotion);
    await saveSettingsToCloud(DEFAULT_USER_SETTINGS);
    toast.success('Ajustes restablecidos por defecto');
  }, [saveSettingsToCloud, setAccentTheme, setMode, setAmoledEnabled, setNotePaperMode, setContrastLevel, setReducedMotion]);

  const value = useMemo(
    () => ({
      settings,
      isLoading,
      isSaving,
      updateSetting,
      updateSettings,
      resetToDefaults,
    }),
    [settings, isLoading, isSaving, updateSetting, updateSettings, resetToDefaults]
  );

  return <UserSettingsContext.Provider value={value}>{children}</UserSettingsContext.Provider>;
};

export const useUserSettings = () => {
  const ctx = useContext(UserSettingsContext);
  if (!ctx) {
    throw new Error('useUserSettings must be used within a UserSettingsProvider');
  }
  return ctx;
};
