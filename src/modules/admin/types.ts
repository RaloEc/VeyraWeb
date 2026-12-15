export type AdminPermission =
  | 'dashboard.read'
  | 'users.read'
  | 'users.suspend'
  | 'users.delete'
  | 'users.plan'
  | 'analytics.read'
  | 'billing.read'
  | 'infra.read'
  | 'audit.read'
  | 'staff.manage';

export const ALL_PERMISSIONS: Array<{ key: AdminPermission; label: string; group: string }> = [
  { key: 'dashboard.read', label: 'Ver Dashboard general', group: 'General' },
  { key: 'users.read', label: 'Ver listado y perfil de usuarios', group: 'Usuarios' },
  { key: 'users.suspend', label: 'Suspender y reactivar cuentas', group: 'Usuarios' },
  { key: 'users.plan', label: 'Asignar plan Pro manual', group: 'Usuarios' },
  { key: 'users.delete', label: 'Eliminar cuentas permanentemente', group: 'Usuarios' },
  { key: 'analytics.read', label: 'Ver analítica de uso y geografía', group: 'Analítica' },
  { key: 'billing.read', label: 'Ver ingresos / MRR estimado', group: 'Negocio' },
  { key: 'infra.read', label: 'Ver infraestructura, costes y alertas', group: 'Infraestructura' },
  { key: 'audit.read', label: 'Ver registro de auditoría', group: 'Seguridad' },
  { key: 'staff.manage', label: 'Gestionar equipo, roles y umbrales', group: 'Seguridad' },
];

export type AdminSectionId =
  | 'dashboard'
  | 'users'
  | 'analytics'
  | 'infrastructure'
  | 'geography'
  | 'settings';

export interface StaffIdentity {
  is_staff: boolean;
  user_id?: string;
  role?: string;
  aal?: string;
  mfa_enrolled?: boolean;
  mfa_verified?: boolean;
  permissions?: AdminPermission[];
  role_permissions?: AdminPermission[];
}

export interface AdminOverviewData {
  users: {
    total: number;
    dau: number;
    wau: number;
    mau: number;
    new_today: number;
    new_7d: number;
    new_30d: number;
    suspended: number;
    pro: number;
    free: number;
  };
  plans: {
    free: number;
    pro_polar: number;
    pro_manual: number;
    trialing: number;
    past_due: number;
    canceled: number;
  };
  content_counts: {
    notes: number;
    reminders: number;
    events: number;
    attachments: number;
    collaborations: number;
  };
  ai: {
    requests_total: number;
    credits_total: number;
    requests_window: number;
    credits_window: number;
  };
  storage: {
    used_bytes: number;
    reserved_bytes: number;
    avg_bytes_per_user: number;
  };
  billing: {
    mrr_usd: number;
    pro_price_usd: number;
    paid_polar_count: number;
  } | null;
  series: {
    signups: Array<{ day: string; value: number }>;
    ai: Array<{ day: string; requests: number; credits: number }>;
    activity: Array<{ day: string; active_users: number; events: number }>;
  };
}

export interface AdminUserListItem {
  id: string;
  email: string | null;
  display_name: string;
  created_at: string;
  last_active_at: string;
  account_status: 'active' | 'suspended';
  country: string | null;
  app_platform: string | null;
  effective_tier: 'free' | 'pro';
  sub_status: string;
  sub_provider: string | null;
  staff_role: string | null;
  notes_count: number;
  reminders_count: number;
  events_count: number;
  ai_requests: number;
  ai_credits: number;
  storage_bytes: number;
}

export interface AdminUsersListResponse {
  total: number;
  limit: number;
  offset: number;
  items: AdminUserListItem[];
}

export interface AdminUserDetail {
  account: {
    id: string;
    email: string | null;
    display_name: string;
    created_at: string;
    last_sign_in_at: string | null;
    last_seen_at: string | null;
    email_confirmed_at: string | null;
    status: 'active' | 'suspended';
    suspended_at: string | null;
    suspended_reason: string | null;
    country: string | null;
    region: string | null;
    app_platform: string | null;
    app_version: string | null;
    staff_role: string | null;
    mfa_enabled: boolean;
  };
  subscription: {
    effective_tier: 'free' | 'pro';
    tier: string;
    status: string;
    provider: string | null;
    current_period_start: string | null;
    current_period_end: string | null;
    trial_ends_at: string | null;
    cancel_at_period_end: boolean;
    polar_customer_id: string | null;
    recent_webhooks: Array<{
      event_type: string;
      processing_status: string;
      received_at: string;
    }>;
  };
  usage: {
    notes_count: number;
    events_count: number;
    reminders_count: number;
    reminders_completed_count: number;
    folders_count: number;
    attachments_count: number;
    collaborations_count: number;
    storage_used_bytes: number;
    storage_quota_bytes: number;
    ai_requests_total: number;
    ai_credits_total: number;
    ai_credits_30d: number;
    ai_multimodal_total: number;
    tokens_total: number;
    estimated_ai_cost_usd: number;
    activity_30d_by_feature: Array<{ feature: string; events: number }>;
  };
  audit_logs: Array<{
    id: string;
    actor_email: string | null;
    actor_role: string;
    action: string;
    details: Record<string, unknown>;
    created_at: string;
  }>;
}

export interface AdminAnalyticsData {
  total_users: number;
  inactive_30d: number;
  feature_adoption: Array<{
    feature: string;
    unique_users: number;
    events: number;
    tokens: number;
  }>;
  baseline_adoption: Array<{
    feature: string;
    users: number;
  }>;
  platforms: Array<{ platform: string; users: number }>;
  cohorts: Array<{
    cohort_week: string;
    size: number;
    retained_w1: number;
    retained_w2: number;
    active_last_7d: number;
  }>;
  top_ai_consumers: Array<{
    user_id: string;
    email: string | null;
    tier: string;
    requests: number;
    credits: number;
    multimodal: number;
    estimated_cost_usd: number;
  }>;
  upgrade_funnel: Array<{
    event_name: string;
    feature: string;
    cnt: number;
    users: number;
  }>;
}

export interface AdminGeographyData {
  countries: Array<{
    country: string;
    total_users: number;
    active_30d: number;
    pro_users: number;
  }>;
  regions: Array<{
    country: string;
    region: string;
    total_users: number;
  }>;
}

export interface AdminInfrastructureData {
  storage: {
    used_bytes: number;
    reserved_bytes: number;
    deletion_queue_pending: number;
    deletion_queue_bytes: number;
    by_provider: Array<{ provider: string; count: number; bytes: number }>;
    by_category: Array<{ category: string; count: number; bytes: number }>;
    top_users: Array<{
      user_id: string;
      email: string | null;
      tier: string;
      used_bytes: number;
      quota_bytes: number;
    }>;
  };
  costs: {
    ai_credits_30d: number;
    tokens_30d: number;
    estimated_ai_cost_30d_usd: number;
    estimated_storage_cost_month_usd: number;
    estimated_total_month_usd: number;
    config: {
      usd_per_credit: number;
      usd_per_1k_tokens: number;
      pro_monthly_price_usd: number;
      storage_gb_month_usd: number;
    };
    thresholds: {
      daily_ai_credits_user: number;
      daily_ai_credits_global: number;
      storage_pct_warn: number;
      monthly_cost_usd_warn: number;
    };
  };
  alerts: Array<{
    severity: 'info' | 'warning' | 'critical';
    code: string;
    message: string;
  }>;
}

export interface AdminAuditLogItem {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  actor_role: string;
  action: string;
  target_user_id: string | null;
  target_email: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface StaffMemberItem {
  user_id: string;
  email: string | null;
  display_name: string;
  role: string;
  active: boolean;
  notes: string | null;
  mfa_enrolled: boolean;
  created_at: string;
  updated_at: string;
}

export interface RolePermissionsItem {
  role: string;
  permissions: AdminPermission[];
}
