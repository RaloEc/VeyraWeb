import { supabase, supabaseAnonKey, supabaseUrl } from '../../lib/supabase';
import type {
  AdminAnalyticsData,
  AdminAuditLogItem,
  AdminGeographyData,
  AdminInfrastructureData,
  AdminOverviewData,
  AdminPermission,
  AdminUserDetail,
  AdminUsersListResponse,
  RolePermissionsItem,
  StaffIdentity,
  StaffMemberItem,
} from './types';

export async function fetchStaffIdentity(): Promise<StaffIdentity> {
  const { data, error } = await supabase.rpc('my_staff_identity');
  if (error) throw error;
  return (data as unknown as StaffIdentity) || { is_staff: false };
}

export async function fetchAdminOverview(days = 30): Promise<AdminOverviewData> {
  const { data, error } = await supabase.rpc('admin_get_overview', { p_days: days });
  if (error) throw error;
  return data as unknown as AdminOverviewData;
}

export interface ListUsersParams {
  search?: string;
  tier?: string;
  status?: string;
  subStatus?: string;
  country?: string;
  activeWithinDays?: number | null;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export async function fetchAdminUsers(params: ListUsersParams): Promise<AdminUsersListResponse> {
  const { data, error } = await supabase.rpc('admin_list_users', {
    p_search: params.search || null,
    p_tier: params.tier || null,
    p_status: params.status || null,
    p_sub_status: params.subStatus || null,
    p_country: params.country || null,
    p_active_within_days: params.activeWithinDays ?? null,
    p_sort_by: params.sortBy || 'created_at',
    p_sort_dir: params.sortDir || 'desc',
    p_limit: params.limit ?? 25,
    p_offset: params.offset ?? 0,
  });
  if (error) throw error;
  return data as unknown as AdminUsersListResponse;
}

export async function fetchAdminUserDetail(userId: string): Promise<AdminUserDetail> {
  const { data, error } = await supabase.rpc('admin_get_user_detail', { p_user_id: userId });
  if (error) throw error;
  return data as unknown as AdminUserDetail;
}

export async function fetchAdminAnalytics(days = 30): Promise<AdminAnalyticsData> {
  const { data, error } = await supabase.rpc('admin_get_analytics', { p_days: days });
  if (error) throw error;
  return data as unknown as AdminAnalyticsData;
}

export async function fetchAdminGeography(): Promise<AdminGeographyData> {
  const { data, error } = await supabase.rpc('admin_get_geography');
  if (error) throw error;
  return data as unknown as AdminGeographyData;
}

export async function fetchAdminInfrastructure(): Promise<AdminInfrastructureData> {
  const { data, error } = await supabase.rpc('admin_get_infrastructure');
  if (error) throw error;
  return data as unknown as AdminInfrastructureData;
}

export async function fetchAdminAuditLogs(params: {
  action?: string;
  limit?: number;
  offset?: number;
}): Promise<{ total: number; items: AdminAuditLogItem[] }> {
  const { data, error } = await supabase.rpc('admin_list_audit_logs', {
    p_action: params.action || null,
    p_limit: params.limit ?? 50,
    p_offset: params.offset ?? 0,
  });
  if (error) throw error;
  return data as unknown as { total: number; items: AdminAuditLogItem[] };
}

export async function fetchAdminStaff(): Promise<{
  staff: StaffMemberItem[];
  roles: RolePermissionsItem[];
}> {
  const { data, error } = await supabase.rpc('admin_list_staff');
  if (error) throw error;
  return data as unknown as { staff: StaffMemberItem[]; roles: RolePermissionsItem[] };
}

export async function upsertStaffMember(params: {
  email: string;
  role: string;
  active?: boolean;
  notes?: string;
}) {
  const { data, error } = await supabase.rpc('admin_upsert_staff_member', {
    p_email: params.email,
    p_role: params.role,
    p_active: params.active ?? true,
    p_notes: params.notes || null,
  });
  if (error) throw error;
  return data;
}

export async function setRolePermissions(role: string, permissions: AdminPermission[]) {
  const { data, error } = await supabase.rpc('admin_set_role_permissions', {
    p_role: role,
    p_permissions: permissions,
  });
  if (error) throw error;
  return data;
}

export async function updateAdminSettings(key: 'ai_cost_config' | 'alert_thresholds', value: Record<string, number>) {
  const { data, error } = await supabase.rpc('admin_update_settings', {
    p_key: key,
    p_value: value,
  });
  if (error) throw error;
  return data;
}

export async function invokeAdminUserAction(payload: {
  action: 'suspend_user' | 'reactivate_user' | 'set_manual_plan' | 'delete_user';
  target_user_id: string;
  reason?: string;
  tier?: 'free' | 'pro';
  duration_days?: number | null;
  force?: boolean;
  confirm_email?: string;
}) {
  const { data: sessionData } = await supabase.auth.getSession();
  const jwt = sessionData?.session?.access_token;
  if (!jwt) throw new Error('Sesión expirada');

  const res = await fetch(`${supabaseUrl}/functions/v1/admin-user-action`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(payload),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error || `Error (${res.status})`) as Error & { code?: string };
    err.code = json?.code;
    throw err;
  }
  return json;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

const COUNTRY_NAMES: Record<string, string> = {
  EC: 'Ecuador',
  CO: 'Colombia',
  PE: 'Perú',
  MX: 'México',
  AR: 'Argentina',
  CL: 'Chile',
  US: 'Estados Unidos',
  ES: 'España',
  VE: 'Venezuela',
  BO: 'Bolivia',
  PY: 'Paraguay',
  UY: 'Uruguay',
  PA: 'Panamá',
  CR: 'Costa Rica',
  GT: 'Guatemala',
  DO: 'Rep. Dominicana',
  BR: 'Brasil',
  CA: 'Canadá',
  GB: 'Reino Unido',
  FR: 'Francia',
  DE: 'Alemania',
  UN: 'Sin país registrado',
};

export function getCountryName(code?: string | null): string {
  if (!code) return 'Sin país registrado';
  return COUNTRY_NAMES[code.toUpperCase()] || code.toUpperCase();
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): void {
  const escapeCell = (val: string | number | boolean | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
