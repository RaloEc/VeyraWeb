import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { toast } from '../lib/toast';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { useSubscription } from './SubscriptionContext';
import { trackUsage } from '../services/telemetryService';

export type PomodoroMode = 'work' | 'shortBreak' | 'longBreak';

export const POMODORO_DURATIONS: Record<PomodoroMode, number> = {
  work: 25 * 60,
  shortBreak: 5 * 60,
  longBreak: 15 * 60,
};

interface StoredPomodoroState {
  mode: PomodoroMode;
  isRunning: boolean;
  endTimeMs: number | null;
  remainingSeconds: number;
  completedSessions: number;
  updatedAt: number;
}

interface PomodoroSyncPayload extends StoredPomodoroState {
  senderId: string;
}

const STORAGE_KEY = 'kuraly_pomodoro_state_v1';
const LEGACY_STORAGE_KEY = 'veyra_pomodoro_state_v1';
const DURATIONS_STORAGE_KEY = 'kuraly_pomodoro_durations_v1';
const LEGACY_DURATIONS_STORAGE_KEY = 'veyra_pomodoro_durations_v1';

function clampMinutes(mins: number): number {
  if (!Number.isFinite(mins)) return 25;
  return Math.min(120, Math.max(1, Math.round(mins)));
}

function loadInitialDurations(): Record<PomodoroMode, number> {
  if (typeof window === 'undefined') {
    return { ...POMODORO_DURATIONS };
  }
  try {
    const raw = localStorage.getItem(DURATIONS_STORAGE_KEY) ?? localStorage.getItem(LEGACY_DURATIONS_STORAGE_KEY);
    if (!raw) return { ...POMODORO_DURATIONS };
    const parsed = JSON.parse(raw) as Partial<Record<PomodoroMode, number>>;
    const sanitize = (val: unknown, fallbackSeconds: number) =>
      typeof val === 'number' && Number.isFinite(val) && val >= 60 && val <= 120 * 60
        ? Math.round(val / 60) * 60
        : fallbackSeconds;
    return {
      work: sanitize(parsed.work, POMODORO_DURATIONS.work),
      shortBreak: sanitize(parsed.shortBreak, POMODORO_DURATIONS.shortBreak),
      longBreak: sanitize(parsed.longBreak, POMODORO_DURATIONS.longBreak),
    };
  } catch {
    return { ...POMODORO_DURATIONS };
  }
}

function loadInitialState(initialDurations: Record<PomodoroMode, number>): StoredPomodoroState {
  const legacyCompleted =
    typeof window !== 'undefined'
      ? parseInt(
          localStorage.getItem('kuraly_pomodoro_completed') ??
            localStorage.getItem('veyra_pomodoro_completed') ??
            '0',
          10
        ) || 0
      : 0;

  if (typeof window === 'undefined') {
    return {
      mode: 'work',
      isRunning: false,
      endTimeMs: null,
      remainingSeconds: initialDurations.work,
      completedSessions: legacyCompleted,
      updatedAt: 0,
    };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return {
        mode: 'work',
        isRunning: false,
        endTimeMs: null,
        remainingSeconds: initialDurations.work,
        completedSessions: legacyCompleted,
        updatedAt: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredPomodoroState>;
    const mode: PomodoroMode =
      parsed.mode === 'shortBreak' || parsed.mode === 'longBreak' ? parsed.mode : 'work';
    const completedSessions =
      typeof parsed.completedSessions === 'number' ? parsed.completedSessions : legacyCompleted;
    const updatedAt = typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0;

    if (parsed.isRunning && typeof parsed.endTimeMs === 'number') {
      const remaining = Math.max(0, Math.ceil((parsed.endTimeMs - Date.now()) / 1000));
      return {
        mode,
        isRunning: remaining > 0,
        endTimeMs: remaining > 0 ? parsed.endTimeMs : null,
        remainingSeconds: remaining,
        completedSessions,
        updatedAt,
      };
    }

    const remainingSeconds =
      typeof parsed.remainingSeconds === 'number' && parsed.remainingSeconds >= 0
        ? parsed.remainingSeconds
        : initialDurations[mode];

    return {
      mode,
      isRunning: false,
      endTimeMs: null,
      remainingSeconds,
      completedSessions,
      updatedAt,
    };
  } catch {
    return {
      mode: 'work',
      isRunning: false,
      endTimeMs: null,
      remainingSeconds: initialDurations.work,
      completedSessions: legacyCompleted,
      updatedAt: 0,
    };
  }
}

interface PomodoroContextValue {
  mode: PomodoroMode;
  timeLeft: number;
  isRunning: boolean;
  isActive: boolean;
  completedSessions: number;
  durations: Record<PomodoroMode, number>;
  formattedTime: string;
  progressPercent: number;
  toggleRunning: () => void;
  switchMode: (newMode: PomodoroMode) => void;
  reset: () => void;
  setModeDuration: (targetMode: PomodoroMode, minutes: number) => void;
}

const HMR_CONTEXT_KEY = '__veyra_pomodoro_context__';
const PomodoroContext: React.Context<PomodoroContextValue | null> =
  ((globalThis as Record<string, unknown>)[HMR_CONTEXT_KEY] as
    | React.Context<PomodoroContextValue | null>
    | undefined) ??
  (((globalThis as Record<string, unknown>)[HMR_CONTEXT_KEY] =
    createContext<PomodoroContextValue | null>(null)) as React.Context<PomodoroContextValue | null>);

export const PomodoroProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { limits } = useSubscription();
  const isPomodoroSyncEnabled = limits.pomodoro_sync_enabled;
  const [durations, setDurations] = useState<Record<PomodoroMode, number>>(loadInitialDurations);
  const [state, setState] = useState<StoredPomodoroState>(() =>
    loadInitialState(loadInitialDurations())
  );
  const [, setTick] = useState(0);
  const clientIdRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `web_${Math.random().toString(36).slice(2)}`
  );
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastRemoteAtRef = useRef<number>(0);

  const broadcastState = useCallback(
    (nextState: StoredPomodoroState) => {
      if (!isPomodoroSyncEnabled) return;

      const payload: PomodoroSyncPayload = {
        ...nextState,
        senderId: clientIdRef.current,
      };

      const channel = channelRef.current;
      if (channel) {
        channel
          .send({
            type: 'broadcast',
            event: 'POMODORO_SYNC',
            payload,
          })
          .catch(() => {});
      }

      // Enviar push silencioso de alta prioridad a Android para despertar si el teléfono estaba bloqueado
      supabase.functions
        .invoke('pomodoro-sync', {
          body: { pomodoro: payload },
        })
        .catch(() => {});
    },
    [isPomodoroSyncEnabled]
  );

  // Suscripción Realtime bidireccional con Android (canal collab_sync_${userId})
  useEffect(() => {
    if (!isPomodoroSyncEnabled) return;
    let mounted = true;
    let activeChannel: RealtimeChannel | null = null;

    const setupRealtime = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!mounted || !user?.id) return;

      activeChannel = supabase
        .channel(`collab_sync_${user.id}`, { config: { private: true } })
        .on('broadcast', { event: 'POMODORO_SYNC' }, ({ payload }) => {
          const remote = payload as Partial<PomodoroSyncPayload> | undefined;
          if (!remote || remote.senderId === clientIdRef.current) return;
          const remoteUpdatedAt = typeof remote.updatedAt === 'number' ? remote.updatedAt : Date.now();
          if (remoteUpdatedAt < lastRemoteAtRef.current) return;
          lastRemoteAtRef.current = remoteUpdatedAt;

          const mode: PomodoroMode =
            remote.mode === 'shortBreak' || remote.mode === 'longBreak' ? remote.mode : 'work';
          const isRunning = Boolean(remote.isRunning && remote.endTimeMs && remote.endTimeMs > Date.now());
          const endTimeMs = isRunning && typeof remote.endTimeMs === 'number' ? remote.endTimeMs : null;
          const remainingSeconds = isRunning && endTimeMs
            ? Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000))
            : typeof remote.remainingSeconds === 'number'
              ? remote.remainingSeconds
              : POMODORO_DURATIONS[mode];

          setState((prev) => ({
            mode,
            isRunning,
            endTimeMs,
            remainingSeconds,
            completedSessions:
              typeof remote.completedSessions === 'number'
                ? remote.completedSessions
                : prev.completedSessions,
            updatedAt: remoteUpdatedAt,
          }));
        });

      activeChannel.subscribe();
      channelRef.current = activeChannel;
    };

    void setupRealtime();

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        if (activeChannel) {
          supabase.removeChannel(activeChannel).catch(() => {});
          activeChannel = null;
          channelRef.current = null;
        }
        void setupRealtime();
      } else if (event === 'SIGNED_OUT' && activeChannel) {
        supabase.removeChannel(activeChannel).catch(() => {});
        activeChannel = null;
        channelRef.current = null;
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
      if (activeChannel) {
        supabase.removeChannel(activeChannel).catch(() => {});
      }
      channelRef.current = null;
    };
  }, [isPomodoroSyncEnabled]);

  // Persistir duraciones personalizadas en localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(DURATIONS_STORAGE_KEY, JSON.stringify(durations));
    } catch {
      // ignore storage quota errors
    }
  }, [durations]);

  // Persistir estado en localStorage ante cualquier cambio
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      localStorage.setItem('kuraly_pomodoro_completed', String(state.completedSessions));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  // Calcular tiempo restante real basado en endTimeMs (inmune a throttling de pestañas)
  const timeLeft = state.isRunning && state.endTimeMs
    ? Math.max(0, Math.ceil((state.endTimeMs - Date.now()) / 1000))
    : state.remainingSeconds;

  // Tick de refresco visual mientras corre + sincronización al volver a la pestaña
  useEffect(() => {
    if (!state.isRunning) return;
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % 1000000);
    }, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setTick((t) => (t + 1) % 1000000);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [state.isRunning]);

  // Manejar finalización de sesión
  useEffect(() => {
    if (!state.isRunning || timeLeft > 0) return;

    const now = Date.now();
    if (state.mode === 'work') {
      const nextCount = state.completedSessions + 1;
      const nextMode: PomodoroMode = nextCount % 4 === 0 ? 'longBreak' : 'shortBreak';
      toast.success('¡Sesión de enfoque completada! Tómate un respiro.');
      const nextState: StoredPomodoroState = {
        mode: nextMode,
        isRunning: false,
        endTimeMs: null,
        remainingSeconds: durations[nextMode],
        completedSessions: nextCount,
        updatedAt: now,
      };
      setState(nextState);
      broadcastState(nextState);
      trackUsage('pomodoro', 'complete');
    } else {
      toast.info('¡Descanso terminado! Listo para enfocarte.');
      const nextState: StoredPomodoroState = {
        mode: 'work',
        isRunning: false,
        endTimeMs: null,
        remainingSeconds: durations.work,
        completedSessions: state.completedSessions,
        updatedAt: now,
      };
      setState(nextState);
      broadcastState(nextState);
      trackUsage('pomodoro', 'complete');
    }
  }, [state.isRunning, state.mode, state.completedSessions, timeLeft, durations, broadcastState]);

  const toggleRunning = useCallback(() => {
    setState((prev) => {
      const now = Date.now();
      let nextState: StoredPomodoroState;
      if (prev.isRunning && prev.endTimeMs) {
        const remaining = Math.max(0, Math.ceil((prev.endTimeMs - now) / 1000));
        nextState = {
          ...prev,
          isRunning: false,
          endTimeMs: null,
          remainingSeconds: remaining,
          updatedAt: now,
        };
      } else {
        const baseSeconds =
          prev.remainingSeconds > 0 ? prev.remainingSeconds : durations[prev.mode];
        nextState = {
          ...prev,
          isRunning: true,
          endTimeMs: now + baseSeconds * 1000,
          remainingSeconds: baseSeconds,
          updatedAt: now,
        };
      }
      broadcastState(nextState);
      return nextState;
    });
  }, [durations, broadcastState]);

  const switchMode = useCallback(
    (newMode: PomodoroMode) => {
      setState((prev) => {
        const nextState: StoredPomodoroState = {
          ...prev,
          mode: newMode,
          isRunning: false,
          endTimeMs: null,
          remainingSeconds: durations[newMode],
          updatedAt: Date.now(),
        };
        broadcastState(nextState);
        return nextState;
      });
    },
    [durations, broadcastState]
  );

  const reset = useCallback(() => {
    setState((prev) => {
      const nextState: StoredPomodoroState = {
        ...prev,
        isRunning: false,
        endTimeMs: null,
        remainingSeconds: durations[prev.mode],
        updatedAt: Date.now(),
      };
      broadcastState(nextState);
      return nextState;
    });
  }, [durations, broadcastState]);

  const setModeDuration = useCallback(
    (targetMode: PomodoroMode, minutes: number) => {
      const clampedMins = clampMinutes(minutes);
      const newSeconds = clampedMins * 60;
      setDurations((prev) => ({
        ...prev,
        [targetMode]: newSeconds,
      }));
      setState((prev) => {
        if (prev.mode !== targetMode || prev.isRunning) return prev;
        const nextState: StoredPomodoroState = {
          ...prev,
          isRunning: false,
          endTimeMs: null,
          remainingSeconds: newSeconds,
          updatedAt: Date.now(),
        };
        broadcastState(nextState);
        return nextState;
      });
    },
    [broadcastState]
  );

  const totalDuration = durations[state.mode];
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const progressPercent = Math.round(((totalDuration - timeLeft) / totalDuration) * 100);
  const isActive = state.isRunning || timeLeft < totalDuration;

  const value = useMemo<PomodoroContextValue>(
    () => ({
      mode: state.mode,
      timeLeft,
      isRunning: state.isRunning,
      isActive,
      completedSessions: state.completedSessions,
      durations,
      formattedTime,
      progressPercent,
      toggleRunning,
      switchMode,
      reset,
      setModeDuration,
    }),
    [
      state.mode,
      timeLeft,
      state.isRunning,
      isActive,
      state.completedSessions,
      durations,
      formattedTime,
      progressPercent,
      toggleRunning,
      switchMode,
      reset,
      setModeDuration,
    ]
  );

  return <PomodoroContext.Provider value={value}>{children}</PomodoroContext.Provider>;
};

export const usePomodoro = (): PomodoroContextValue => {
  const ctx = useContext(PomodoroContext);
  if (!ctx) {
    throw new Error('usePomodoro must be used within a PomodoroProvider');
  }
  return ctx;
};
