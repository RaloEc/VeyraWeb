import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { UpgradePromptModal } from '../components/common/UpgradePromptModal';
import {
  registerProRequiredHandler,
  setTableFormulasAllowed,
  type UpgradePromptOptions,
} from '../lib/subscriptionGuards';
import type { AccentTheme } from '../theme/accentColors';

export type SubscriptionTier = 'free' | 'pro';
export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';

export interface PlanLimits {
  tier: SubscriptionTier;
  ai_daily_credits: number;
  ai_monthly_credits: number;
  ai_multimodal_monthly_limit: number | null;
  ai_full_doc_edit_enabled: boolean;
  storage_quota_bytes: number;
  storage_max_file_bytes: number;
  drive_max_files: number | null;
  max_shared_resources: number | null;
  collab_limits: {
    reminder: number;
    event: number;
    note: number;
    folder: number;
  };
  max_saved_templates: number | null;
  allowed_accent_themes: AccentTheme[];
  pdf_clean_export: boolean;
  table_formulas_enabled: boolean;
  pomodoro_sync_enabled: boolean;
  escalation_custom_enabled: boolean;
}

export interface SubscriptionUsage {
  ai: {
    daily_used: number;
    daily_limit: number;
    monthly_used: number;
    monthly_limit: number;
    multimodal_used: number;
    multimodal_limit: number | null;
    reset_date: string;
  };
  storage: {
    used_bytes: number;
    reserved_bytes: number;
    quota_bytes: number;
    max_file_bytes: number;
  };
  drive: {
    attached_files: number;
    max_files: number | null;
  };
  collaboration: {
    active_shared_resources: number;
    max_shared_resources: number | null;
    collaborator_limits: {
      reminder: number;
      event: number;
      note: number;
      folder: number;
    };
  };
  templates: {
    saved_count: number;
    max_saved_templates: number | null;
  };
}

export interface SubscriptionInfo {
  status: SubscriptionStatus;
  provider: string | null;
  current_period_end: string | null;
  trial_ends_at: string | null;
  grace_period_ends_at: string | null;
  cancel_at_period_end: boolean;
}

export interface SubscriptionEntitlements {
  tier: SubscriptionTier;
  is_premium: boolean;
  subscription: SubscriptionInfo;
  limits: PlanLimits;
  usage: SubscriptionUsage;
}

export type AnalyticsEventName = 'limit_hit' | 'upgrade_prompt_shown' | 'trial_started';

const FREE_LIMITS: PlanLimits = {
  tier: 'free',
  ai_daily_credits: 30,
  ai_monthly_credits: 300,
  ai_multimodal_monthly_limit: 3,
  ai_full_doc_edit_enabled: false,
  storage_quota_bytes: 50 * 1024 * 1024,
  storage_max_file_bytes: 10 * 1024 * 1024,
  drive_max_files: 10,
  max_shared_resources: 5,
  collab_limits: { reminder: 5, event: 10, note: 5, folder: 5 },
  max_saved_templates: 3,
  allowed_accent_themes: ['teal'],
  pdf_clean_export: false,
  table_formulas_enabled: false,
  pomodoro_sync_enabled: false,
  escalation_custom_enabled: false,
};

const PRO_LIMITS: PlanLimits = {
  tier: 'pro',
  ai_daily_credits: 400,
  ai_monthly_credits: 6000,
  ai_multimodal_monthly_limit: null,
  ai_full_doc_edit_enabled: true,
  storage_quota_bytes: 300 * 1024 * 1024,
  storage_max_file_bytes: 50 * 1024 * 1024,
  drive_max_files: null,
  max_shared_resources: null,
  collab_limits: { reminder: 30, event: 50, note: 50, folder: 50 },
  max_saved_templates: null,
  allowed_accent_themes: ['teal', 'blue', 'purple', 'red', 'green', 'amber', 'pink'],
  pdf_clean_export: true,
  table_formulas_enabled: true,
  pomodoro_sync_enabled: true,
  escalation_custom_enabled: true,
};

function buildDefaultEntitlements(tier: SubscriptionTier): SubscriptionEntitlements {
  const limits = tier === 'pro' ? PRO_LIMITS : FREE_LIMITS;
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  return {
    tier,
    is_premium: tier === 'pro',
    subscription: {
      status: 'active',
      provider: null,
      current_period_end: null,
      trial_ends_at: null,
      grace_period_ends_at: null,
      cancel_at_period_end: false,
    },
    limits,
    usage: {
      ai: {
        daily_used: 0,
        daily_limit: limits.ai_daily_credits,
        monthly_used: 0,
        monthly_limit: limits.ai_monthly_credits,
        multimodal_used: 0,
        multimodal_limit: limits.ai_multimodal_monthly_limit,
        reset_date: tomorrow,
      },
      storage: {
        used_bytes: 0,
        reserved_bytes: 0,
        quota_bytes: limits.storage_quota_bytes,
        max_file_bytes: limits.storage_max_file_bytes,
      },
      drive: {
        attached_files: 0,
        max_files: limits.drive_max_files,
      },
      collaboration: {
        active_shared_resources: 0,
        max_shared_resources: limits.max_shared_resources,
        collaborator_limits: limits.collab_limits,
      },
      templates: {
        saved_count: 0,
        max_saved_templates: limits.max_saved_templates,
      },
    },
  };
}

interface SubscriptionContextValue {
  isPremium: boolean;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  subscription: SubscriptionInfo;
  limits: PlanLimits;
  usage: SubscriptionUsage;
  loading: boolean;
  refresh: () => Promise<void>;
  openUpgradeModal: (options?: UpgradePromptOptions) => void;
  closeUpgradeModal: () => void;
  trackAnalyticsEvent: (
    eventName: AnalyticsEventName,
    feature?: string,
    metadata?: Record<string, unknown>
  ) => void;
}

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

function getClientTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export const SubscriptionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [entitlements, setEntitlements] = useState<SubscriptionEntitlements>(() =>
    buildDefaultEntitlements('free')
  );
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalOptions, setModalOptions] = useState<UpgradePromptOptions>({});
  const activeUserIdRef = useRef<string | null>(null);

  const trackAnalyticsEvent = useCallback(
    (eventName: AnalyticsEventName, feature?: string, metadata?: Record<string, unknown>) => {
      const uid = activeUserIdRef.current;
      if (!uid) return;
      (supabase as any)
        .from('analytics_events')
        .insert({
          user_id: uid,
          event_name: eventName,
          feature: feature || null,
          metadata: metadata || {},
        })
        .then(() => undefined, () => undefined);
    },
    []
  );

  const refresh = useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const userId = session?.user?.id ?? null;
      activeUserIdRef.current = userId;

      if (!userId) {
        const fallbackFree = buildDefaultEntitlements('free');
        setEntitlements(fallbackFree);
        setTableFormulasAllowed(false);
        return;
      }

      const { data, error } = await (supabase as any).rpc('get_entitlements', {
        p_timezone: getClientTimezone(),
      });

      if (!error && data && typeof data === 'object') {
        const parsed = data as SubscriptionEntitlements;
        setEntitlements(parsed);
        setTableFormulasAllowed(Boolean(parsed.limits?.table_formulas_enabled));
        return;
      }

      // Fallback compatible si la RPC nueva aún no se ha aplicado en remoto
      const { data: profileRow } = await supabase
        .from('profiles')
        .select('is_premium')
        .eq('id', userId)
        .maybeSingle();

      const isPro = Boolean(profileRow?.is_premium);
      const fallback = buildDefaultEntitlements(isPro ? 'pro' : 'free');
      setEntitlements(fallback);
      setTableFormulasAllowed(fallback.limits.table_formulas_enabled);
    } catch (err) {
      console.warn('[SubscriptionContext] Error cargando entitlements:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const openUpgradeModal = useCallback(
    (options: UpgradePromptOptions = {}) => {
      setModalOptions(options);
      setModalOpen(true);
      trackAnalyticsEvent('limit_hit', options.feature, {
        usageLabel: options.usageLabel || null,
      });
      trackAnalyticsEvent('upgrade_prompt_shown', options.feature);
    },
    [trackAnalyticsEvent]
  );

  const closeUpgradeModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  useEffect(() => {
    registerProRequiredHandler((opts) => {
      openUpgradeModal(opts);
    });
    return () => registerProRequiredHandler(null);
  }, [openUpgradeModal]);

  useEffect(() => {
    let mounted = true;
    let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;

    const subscribeForUser = async (userId: string) => {
      if (realtimeChannel) {
        await supabase.removeChannel(realtimeChannel).catch(() => {});
        realtimeChannel = null;
      }
      if (!mounted) return;

      realtimeChannel = supabase
        .channel(`subscription_sync_${userId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
          () => {
            void refresh();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'subscriptions', filter: `user_id=eq.${userId}` },
          () => {
            void refresh();
          }
        )
        .subscribe();
    };

    const bootstrap = async () => {
      await refresh();
      const uid = activeUserIdRef.current;
      if (uid && mounted) {
        await subscribeForUser(uid);
      }
    };

    void bootstrap();

    const {
      data: { subscription: authSub },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      activeUserIdRef.current = uid;
      void refresh();
      if (uid) {
        void subscribeForUser(uid);
      } else if (realtimeChannel) {
        void supabase.removeChannel(realtimeChannel).catch(() => {});
        realtimeChannel = null;
      }
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && activeUserIdRef.current) {
        void refresh();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      mounted = false;
      authSub.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (realtimeChannel) {
        void supabase.removeChannel(realtimeChannel).catch(() => {});
      }
    };
  }, [refresh]);

  const value = useMemo<SubscriptionContextValue>(
    () => ({
      isPremium: entitlements.is_premium,
      tier: entitlements.tier,
      status: entitlements.subscription.status,
      subscription: entitlements.subscription,
      limits: entitlements.limits,
      usage: entitlements.usage,
      loading,
      refresh,
      openUpgradeModal,
      closeUpgradeModal,
      trackAnalyticsEvent,
    }),
    [entitlements, loading, refresh, openUpgradeModal, closeUpgradeModal, trackAnalyticsEvent]
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
      <UpgradePromptModal
        isOpen={modalOpen}
        onClose={closeUpgradeModal}
        options={modalOptions}
        onRequestBeta={(feature) =>
          trackAnalyticsEvent('trial_started', feature || 'beta_waitlist', { source: 'upgrade_modal' })
        }
      />
    </SubscriptionContext.Provider>
  );
};

export function useSubscription(): SubscriptionContextValue {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) {
    throw new Error('useSubscription debe usarse dentro de SubscriptionProvider');
  }
  return ctx;
}
