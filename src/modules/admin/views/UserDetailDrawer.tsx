import React, { useEffect, useState, useCallback } from 'react';
import {
  X,
  Mail,
  Copy,
  Check,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Crown,
  Loader2,
  StickyNote,
  Bell,
  Calendar,
  Folder,
  Paperclip,
  Users,
  Sparkles,
  HardDrive,
} from 'lucide-react';
import {
  fetchAdminUserDetail,
  formatBytes,
  formatDateShort,
  formatDateTime,
  getCountryName,
  invokeAdminUserAction,
} from '../adminApi';
import type { AdminPermission, AdminUserDetail } from '../types';
import { HorizontalBarList } from '../components/AdminCharts';
import { toast } from '../../../lib/toast';

interface UserDetailDrawerProps {
  userId: string;
  permissions: Set<AdminPermission>;
  onClose: () => void;
  onUserUpdated: () => void;
}

export const UserDetailDrawer: React.FC<UserDetailDrawerProps> = ({
  userId,
  permissions,
  onClose,
  onUserUpdated,
}) => {
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Action modals state
  const [actionBusy, setActionBusy] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [showSuspendBox, setShowSuspendBox] = useState(false);
  const [showPlanBox, setShowPlanBox] = useState(false);
  const [manualTier, setManualTier] = useState<'pro' | 'free'>('pro');
  const [manualDays, setManualDays] = useState<string>('30');
  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUserDetail(userId);
      setDetail(res);
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar el perfil administrativo.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleCopyEmail = () => {
    if (!detail?.account.email) return;
    navigator.clipboard.writeText(detail.account.email).catch(() => {});
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1800);
  };

  const handleSuspend = async () => {
    if (!suspendReason.trim()) {
      toast.error('Ingresa un motivo para la suspensión.');
      return;
    }
    setActionBusy(true);
    try {
      await invokeAdminUserAction({
        action: 'suspend_user',
        target_user_id: userId,
        reason: suspendReason.trim(),
      });
      toast.success('Cuenta suspendida correctamente.');
      setShowSuspendBox(false);
      setSuspendReason('');
      await loadDetail();
      onUserUpdated();
    } catch (err: any) {
      toast.error(err?.message || 'Error suspendiendo cuenta');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReactivate = async () => {
    setActionBusy(true);
    try {
      await invokeAdminUserAction({
        action: 'reactivate_user',
        target_user_id: userId,
      });
      toast.success('Cuenta reactivada correctamente.');
      await loadDetail();
      onUserUpdated();
    } catch (err: any) {
      toast.error(err?.message || 'Error reactivando cuenta');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSetManualPlan = async (force = false) => {
    setActionBusy(true);
    try {
      const daysNum = manualDays.trim() ? Number(manualDays) : null;
      await invokeAdminUserAction({
        action: 'set_manual_plan',
        target_user_id: userId,
        tier: manualTier,
        duration_days: manualTier === 'pro' && daysNum && daysNum > 0 ? daysNum : null,
        force,
      });
      toast.success(`Plan actualizado a ${manualTier.toUpperCase()} manual.`);
      setShowPlanBox(false);
      await loadDetail();
      onUserUpdated();
    } catch (err: any) {
      if (err?.code === 'ACTIVE_POLAR_SUBSCRIPTION' && !force) {
        if (
          window.confirm(
            'El usuario tiene una suscripción activa en Polar. ¿Sobrescribirla con un plan manual?',
          )
        ) {
          await handleSetManualPlan(true);
          return;
        }
      }
      toast.error(err?.message || 'Error actualizando plan');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteUser = async () => {
    setActionBusy(true);
    try {
      await invokeAdminUserAction({
        action: 'delete_user',
        target_user_id: userId,
        confirm_email: deleteConfirmEmail.trim(),
      });
      toast.success('Cuenta eliminada permanentemente.');
      onUserUpdated();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Error eliminando cuenta');
    } finally {
      setActionBusy(false);
    }
  };

  const storagePct =
    detail && detail.usage.storage_quota_bytes > 0
      ? Math.min(
          100,
          Math.round((detail.usage.storage_used_bytes / detail.usage.storage_quota_bytes) * 100),
        )
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-veyra-canvas border-l border-veyra-border h-full overflow-y-auto p-5 sm:p-6 space-y-6">
        <div className="flex items-start justify-between gap-3 border-b border-veyra-border pb-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-veyra-muted">
              Perfil administrativo del usuario
            </p>
            <h2 className="text-lg font-bold text-veyra-text mt-0.5">
              {detail?.account.display_name || 'Cargando...'}
            </h2>
            <p className="text-xs font-mono text-veyra-subtle">{userId}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-veyra-card border border-veyra-border text-veyra-muted hover:text-veyra-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading && (
          <div className="py-12 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-accent" />
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-sm text-rose-400">
            {error}
          </div>
        )}

        {detail && (
          <>
            {/* Account info */}
            <section className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Información de la cuenta</h3>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      detail.account.status === 'suspended'
                        ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    }`}
                  >
                    {detail.account.status === 'suspended' ? 'Suspendida' : 'Activa'}
                  </span>
                  {detail.account.staff_role && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent/15 text-accent border border-accent/30 uppercase">
                      Staff: {detail.account.staff_role}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-veyra-muted block">Correo electrónico</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-medium text-veyra-text truncate">
                      {detail.account.email || '—'}
                    </span>
                    {detail.account.email && (
                      <button
                        type="button"
                        onClick={handleCopyEmail}
                        className="text-accent hover:underline inline-flex items-center gap-1 shrink-0"
                      >
                        {copiedEmail ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-veyra-muted block">País / Plataforma</span>
                  <span className="font-medium text-veyra-text mt-0.5 block">
                    {getCountryName(detail.account.country)}
                    {detail.account.region ? ` (${detail.account.region})` : ''} ·{' '}
                    {detail.account.app_platform || 'web'}
                  </span>
                </div>
                <div>
                  <span className="text-veyra-muted block">Registro</span>
                  <span className="font-medium text-veyra-text mt-0.5 block">
                    {formatDateTime(detail.account.created_at)}
                  </span>
                </div>
                <div>
                  <span className="text-veyra-muted block">Última actividad</span>
                  <span className="font-medium text-veyra-text mt-0.5 block">
                    {formatDateTime(detail.account.last_seen_at)}
                  </span>
                </div>
              </div>

              {detail.account.status === 'suspended' && detail.account.suspended_reason && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                  <strong>Motivo de suspensión:</strong> {detail.account.suspended_reason} (
                  {formatDateShort(detail.account.suspended_at)})
                </div>
              )}
            </section>

            {/* Subscription */}
            <section className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Suscripción</h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${
                    detail.subscription.effective_tier === 'pro'
                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                      : 'bg-veyra-elevated text-veyra-muted border border-veyra-border'
                  }`}
                >
                  {detail.subscription.effective_tier}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-veyra-muted block">Proveedor</span>
                  <span className="font-medium mt-0.5 block">
                    {detail.subscription.provider || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-veyra-muted block">Estado</span>
                  <span className="font-medium mt-0.5 block">{detail.subscription.status}</span>
                </div>
                <div>
                  <span className="text-veyra-muted block">Inicio</span>
                  <span className="font-medium mt-0.5 block">
                    {formatDateShort(detail.subscription.current_period_start)}
                  </span>
                </div>
                <div>
                  <span className="text-veyra-muted block">Renovación / Fin</span>
                  <span className="font-medium mt-0.5 block">
                    {formatDateShort(
                      detail.subscription.current_period_end || detail.subscription.trial_ends_at,
                    )}
                  </span>
                </div>
              </div>

              {detail.subscription.recent_webhooks.length > 0 && (
                <div className="pt-2 border-t border-veyra-border">
                  <p className="text-[11px] text-veyra-muted mb-1.5">
                    Historial reciente de eventos Polar:
                  </p>
                  <div className="space-y-1">
                    {detail.subscription.recent_webhooks.slice(0, 4).map((w, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-[11px] text-veyra-subtle"
                      >
                        <span className="font-mono text-veyra-text">{w.event_type}</span>
                        <span>
                          {w.processing_status} · {formatDateShort(w.received_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Usage Stats (Counts Only) */}
            <section className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Estadísticas de uso</h3>
                <span className="text-[11px] text-veyra-subtle">Solo conteos · Sin contenido</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-veyra-elevated border border-veyra-border flex items-center gap-2">
                  <StickyNote className="w-4 h-4 text-accent" />
                  <div>
                    <p className="text-veyra-muted">Notas</p>
                    <p className="font-mono font-bold text-sm">{detail.usage.notes_count}</p>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-veyra-elevated border border-veyra-border flex items-center gap-2">
                  <Bell className="w-4 h-4 text-sky-400" />
                  <div>
                    <p className="text-veyra-muted">Recordatorios</p>
                    <p className="font-mono font-bold text-sm">
                      {detail.usage.reminders_count}{' '}
                      <span className="text-[10px] font-normal text-veyra-subtle">
                        ({detail.usage.reminders_completed_count} comp.)
                      </span>
                    </p>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-veyra-elevated border border-veyra-border flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-400" />
                  <div>
                    <p className="text-veyra-muted">Eventos</p>
                    <p className="font-mono font-bold text-sm">{detail.usage.events_count}</p>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-veyra-elevated border border-veyra-border flex items-center gap-2">
                  <Folder className="w-4 h-4 text-amber-400" />
                  <div>
                    <p className="text-veyra-muted">Carpetas</p>
                    <p className="font-mono font-bold text-sm">{detail.usage.folders_count}</p>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-veyra-elevated border border-veyra-border flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-veyra-muted" />
                  <div>
                    <p className="text-veyra-muted">Adjuntos</p>
                    <p className="font-mono font-bold text-sm">{detail.usage.attachments_count}</p>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-veyra-elevated border border-veyra-border flex items-center gap-2">
                  <Users className="w-4 h-4 text-violet-400" />
                  <div>
                    <p className="text-veyra-muted">Colaboraciones</p>
                    <p className="font-mono font-bold text-sm">
                      {detail.usage.collaborations_count}
                    </p>
                  </div>
                </div>
              </div>

              {/* Storage & AI */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-veyra-muted">
                    <HardDrive className="w-3.5 h-3.5" />
                    Almacenamiento
                  </span>
                  <span className="font-mono text-veyra-text">
                    {formatBytes(detail.usage.storage_used_bytes)} /{' '}
                    {formatBytes(detail.usage.storage_quota_bytes)} ({storagePct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-veyra-elevated overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      storagePct >= 85 ? 'bg-rose-500' : 'bg-accent'
                    }`}
                    style={{ width: `${storagePct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-veyra-border text-xs">
                <div>
                  <span className="text-veyra-muted flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-violet-400" />
                    Solicitudes IA
                  </span>
                  <span className="font-mono font-bold text-sm mt-0.5 block">
                    {detail.usage.ai_requests_total}
                  </span>
                </div>
                <div>
                  <span className="text-veyra-muted block">Créditos (30d / Total)</span>
                  <span className="font-mono font-bold text-sm mt-0.5 block">
                    {detail.usage.ai_credits_30d} / {detail.usage.ai_credits_total}
                  </span>
                </div>
                <div>
                  <span className="text-veyra-muted block">Multimodal</span>
                  <span className="font-mono font-bold text-sm mt-0.5 block">
                    {detail.usage.ai_multimodal_total}
                  </span>
                </div>
                <div>
                  <span className="text-veyra-muted block">Coste est. IA</span>
                  <span className="font-mono font-bold text-sm mt-0.5 block text-emerald-400">
                    ${detail.usage.estimated_ai_cost_usd.toFixed(4)}
                  </span>
                </div>
              </div>
            </section>

            {detail.usage.activity_30d_by_feature.length > 0 && (
              <HorizontalBarList
                title="Uso por funcionalidad (últimos 30 días)"
                items={detail.usage.activity_30d_by_feature.map((f) => ({
                  label: f.feature,
                  value: f.events,
                }))}
              />
            )}

            {/* Admin Actions */}
            <section className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-semibold">Acciones administrativas</h3>
              <div className="flex flex-wrap gap-2">
                {detail.account.email && (
                  <a
                    href={`mailto:${detail.account.email}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs font-medium hover:bg-veyra-hover"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Contactar por correo
                  </a>
                )}

                {permissions.has('users.plan') && (
                  <button
                    type="button"
                    onClick={() => {
                      setManualTier(detail.subscription.effective_tier === 'pro' ? 'free' : 'pro');
                      setShowPlanBox((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium hover:bg-amber-500/20"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    Plan manual
                  </button>
                )}

                {permissions.has('users.suspend') &&
                  (detail.account.status === 'suspended' ? (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleReactivate()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium hover:bg-emerald-500/20"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Reactivar cuenta
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSuspendBox((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium hover:bg-rose-500/20"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Suspender cuenta
                    </button>
                  ))}

                {permissions.has('users.delete') && !detail.account.staff_role && (
                  <button
                    type="button"
                    onClick={() => setShowDeleteBox((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-medium hover:bg-rose-600/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Eliminar cuenta
                  </button>
                )}
              </div>

              {showPlanBox && (
                <div className="p-3 rounded-lg bg-veyra-elevated border border-veyra-border space-y-2.5 text-xs">
                  <p className="font-semibold">Asignar plan manual</p>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={manualTier}
                      onChange={(e) => setManualTier(e.target.value as 'pro' | 'free')}
                      className="px-2.5 py-1.5 rounded bg-veyra-card border border-veyra-border"
                    >
                      <option value="pro">Pro</option>
                      <option value="free">Free</option>
                    </select>
                    {manualTier === 'pro' && (
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        value={manualDays}
                        onChange={(e) => setManualDays(e.target.value)}
                        placeholder="Días (vacío = sin expiración)"
                        className="px-2.5 py-1.5 rounded bg-veyra-card border border-veyra-border w-44"
                      />
                    )}
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleSetManualPlan(false)}
                      className="px-3 py-1.5 rounded bg-accent text-white font-semibold disabled:opacity-50"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              )}

              {showSuspendBox && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 space-y-2 text-xs">
                  <p className="font-semibold text-rose-300">Confirmar suspensión</p>
                  <input
                    type="text"
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="Motivo de suspensión (ej. Abuso de API)"
                    className="w-full px-3 py-2 rounded bg-veyra-card border border-veyra-border text-veyra-text"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSuspendBox(false)}
                      className="px-3 py-1.5 rounded bg-veyra-card border border-veyra-border"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleSuspend()}
                      className="px-3 py-1.5 rounded bg-rose-600 text-white font-semibold disabled:opacity-50"
                    >
                      Suspender ahora
                    </button>
                  </div>
                </div>
              )}

              {showDeleteBox && (
                <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 space-y-2 text-xs">
                  <p className="font-semibold text-rose-300">
                    Eliminación permanente (irreversible)
                  </p>
                  <p className="text-veyra-muted">
                    Escribe <code className="text-veyra-text">{detail.account.email}</code> para
                    confirmar:
                  </p>
                  <input
                    type="text"
                    value={deleteConfirmEmail}
                    onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                    placeholder={detail.account.email || 'correo@ejemplo.com'}
                    className="w-full px-3 py-2 rounded bg-veyra-card border border-veyra-border text-veyra-text"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDeleteBox(false)}
                      className="px-3 py-1.5 rounded bg-veyra-card border border-veyra-border"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleDeleteUser()}
                      className="px-3 py-1.5 rounded bg-rose-600 text-white font-semibold disabled:opacity-50"
                    >
                      Eliminar cuenta
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* User Audit History */}
            {detail.audit_logs.length > 0 && (
              <section className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-2.5">
                <h3 className="text-sm font-semibold">Historial administrativo</h3>
                <div className="space-y-2">
                  {detail.audit_logs.map((log) => (
                    <div
                      key={log.id}
                      className="text-xs p-2.5 rounded-lg bg-veyra-elevated border border-veyra-border flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono font-semibold text-accent">{log.action}</span>
                        <span className="text-veyra-muted">
                          {' '}
                          por {log.actor_email || 'sistema'} ({log.actor_role})
                        </span>
                      </div>
                      <span className="text-[11px] text-veyra-subtle shrink-0">
                        {formatDateTime(log.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};
