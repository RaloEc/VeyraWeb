import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Shield, ScrollText, Sliders, Loader2, Download } from 'lucide-react';
import {
  downloadCsv,
  fetchAdminAuditLogs,
  fetchAdminInfrastructure,
  fetchAdminStaff,
  formatDateTime,
  setRolePermissions,
  updateAdminSettings,
  upsertStaffMember,
} from '../adminApi';
import {
  ALL_PERMISSIONS,
  type AdminAuditLogItem,
  type AdminPermission,
  type RolePermissionsItem,
  type StaffMemberItem,
} from '../types';
import { toast } from '../../../lib/toast';

export const SettingsStaffView: React.FC<{
  permissions: Set<AdminPermission>;
}> = ({ permissions }) => {
  const canManageStaff = permissions.has('staff.manage');
  const canAudit = permissions.has('audit.read');

  const [tab, setTab] = useState<'staff' | 'audit' | 'thresholds'>(() =>
    canManageStaff ? 'staff' : 'audit',
  );
  const [staff, setStaff] = useState<StaffMemberItem[]>([]);
  const [roles, setRoles] = useState<RolePermissionsItem[]>([]);
  const [logs, setLogs] = useState<AdminAuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Add staff form
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState('moderator');
  const [newNotes, setNewNotes] = useState('');
  const [savingStaff, setSavingStaff] = useState(false);

  // Create custom role
  const [customRoleName, setCustomRoleName] = useState('');

  // Thresholds / costs
  const [usdPerCredit, setUsdPerCredit] = useState('0.0005');
  const [proPriceUsd, setProPriceUsd] = useState('4.00');
  const [storageGbUsd, setStorageGbUsd] = useState('0.021');
  const [monthlyCostWarn, setMonthlyCostWarn] = useState('50');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      if (canManageStaff || canAudit) {
        const staffRes = await fetchAdminStaff();
        setStaff(staffRes.staff || []);
        setRoles(staffRes.roles || []);
      }
      if (canAudit) {
        const auditRes = await fetchAdminAuditLogs({ limit: 50, offset: 0 });
        setLogs(auditRes.items || []);
      }
      if (canManageStaff && permissions.has('infra.read')) {
        const infra = await fetchAdminInfrastructure();
        if (infra?.costs?.config) {
          setUsdPerCredit(String(infra.costs.config.usd_per_credit));
          setProPriceUsd(String(infra.costs.config.pro_monthly_price_usd));
          setStorageGbUsd(String(infra.costs.config.storage_gb_month_usd));
        }
        if (infra?.costs?.thresholds) {
          setMonthlyCostWarn(String(infra.costs.thresholds.monthly_cost_usd_warn));
        }
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error cargando configuración');
    } finally {
      setLoading(false);
    }
  }, [canManageStaff, canAudit, permissions]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setSavingStaff(true);
    try {
      await upsertStaffMember({
        email: newEmail.trim(),
        role: newRole,
        active: true,
        notes: newNotes.trim() || undefined,
      });
      toast.success('Miembro de staff guardado.');
      setNewEmail('');
      setNewNotes('');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo asignar el rol');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffActive = async (m: StaffMemberItem) => {
    if (!m.email) return;
    try {
      await upsertStaffMember({
        email: m.email,
        role: m.role,
        active: !m.active,
      });
      toast.success(m.active ? 'Acceso desactivado' : 'Acceso reactivado');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Error actualizando miembro');
    }
  };

  const handleTogglePermission = async (
    roleItem: RolePermissionsItem,
    perm: AdminPermission,
  ) => {
    if (roleItem.role === 'owner') return;
    const has = roleItem.permissions.includes(perm);
    const next = has
      ? roleItem.permissions.filter((p) => p !== perm)
      : [...roleItem.permissions, perm];
    if (next.length === 0) {
      toast.error('Un rol debe conservar al menos un permiso.');
      return;
    }
    try {
      await setRolePermissions(roleItem.role, next);
      toast.success(`Permisos de ${roleItem.role} actualizados.`);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Error actualizando permisos');
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customRoleName.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{1,31}$/.test(cleaned)) {
      toast.error('Usa minúsculas, números o guión bajo (ej. editor).');
      return;
    }
    try {
      await setRolePermissions(cleaned, ['dashboard.read']);
      toast.success(`Rol "${cleaned}" creado.`);
      setCustomRoleName('');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'Error creando rol');
    }
  };

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateAdminSettings('ai_cost_config', {
        usd_per_credit: Number(usdPerCredit) || 0.0005,
        usd_per_1k_tokens: 0.0003,
        pro_monthly_price_usd: Number(proPriceUsd) || 4.0,
        storage_gb_month_usd: Number(storageGbUsd) || 0.021,
      });
      await updateAdminSettings('alert_thresholds', {
        daily_ai_credits_user: 350,
        daily_ai_credits_global: 5000,
        storage_pct_warn: 85,
        monthly_cost_usd_warn: Number(monthlyCostWarn) || 50,
      });
      toast.success('Configuración de costes y umbrales guardada.');
    } catch (err: any) {
      toast.error(err?.message || 'Error guardando configuración');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-veyra-border pb-3">
        {canManageStaff && (
          <button
            type="button"
            onClick={() => setTab('staff')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
              tab === 'staff'
                ? 'bg-accent/15 text-accent border border-accent/30'
                : 'bg-veyra-card border border-veyra-border text-veyra-muted'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Equipo y Roles
          </button>
        )}
        {canAudit && (
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
              tab === 'audit'
                ? 'bg-accent/15 text-accent border border-accent/30'
                : 'bg-veyra-card border border-veyra-border text-veyra-muted'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            Registro de Auditoría
          </button>
        )}
        {canManageStaff && (
          <button
            type="button"
            onClick={() => setTab('thresholds')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
              tab === 'thresholds'
                ? 'bg-accent/15 text-accent border border-accent/30'
                : 'bg-veyra-card border border-veyra-border text-veyra-muted'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Costes y Alertas
          </button>
        )}
      </div>

      {loading && (
        <div className="py-8 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-accent" />
        </div>
      )}

      {/* STAFF & ROLES */}
      {!loading && tab === 'staff' && canManageStaff && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddStaff}
            className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-3"
          >
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-accent" />
              Asignar miembro de equipo
            </h3>
            <div className="flex flex-wrap gap-2.5">
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="correo@usuario.com (debe tener cuenta en index)"
                className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs"
              >
                {roles.map((r) => (
                  <option key={r.role} value={r.role}>
                    {r.role}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Nota opcional"
                className="px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs w-44"
              />
              <button
                type="submit"
                disabled={savingStaff}
                className="px-4 py-2 rounded-lg bg-accent text-white text-xs font-semibold disabled:opacity-50"
              >
                Guardar
              </button>
            </div>
          </form>

          {/* Staff Table */}
          <div className="bg-veyra-card border border-veyra-border rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-veyra-border">
              <h3 className="text-sm font-semibold">Miembros actuales</h3>
            </div>
            <div className="divide-y divide-veyra-border">
              {staff.map((m) => (
                <div
                  key={m.user_id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-veyra-text">
                      {m.display_name}{' '}
                      <span className="font-normal text-veyra-muted">({m.email})</span>
                    </p>
                    <p className="text-[11px] text-veyra-subtle">
                      MFA: {m.mfa_enrolled ? 'Configurado' : 'Pendiente (se exigirá al entrar)'}
                      {m.notes ? ` · ${m.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-accent/15 text-accent font-mono uppercase font-semibold">
                      {m.role}
                    </span>
                    {m.role !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => void handleToggleStaffActive(m)}
                        className={`px-2.5 py-1 rounded border text-[11px] ${
                          m.active
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                        }`}
                      >
                        {m.active ? 'Activo' : 'Inactivo'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Roles Matrix */}
          <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Matriz de permisos por rol</h3>
                <p className="text-xs text-veyra-muted">
                  Crea nuevos roles o ajusta permisos sin desplegar código
                </p>
              </div>
              <form onSubmit={handleCreateCustomRole} className="flex items-center gap-2">
                <input
                  type="text"
                  value={customRoleName}
                  onChange={(e) => setCustomRoleName(e.target.value)}
                  placeholder="Nuevo rol (ej. editor)"
                  className="px-3 py-1.5 rounded-lg bg-veyra-elevated border border-veyra-border text-xs w-40"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-veyra-elevated border border-veyra-border text-xs font-medium hover:text-accent"
                >
                  + Crear rol
                </button>
              </form>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-veyra-border text-veyra-muted">
                  <tr>
                    <th className="py-2 pr-4">Permiso</th>
                    {roles.map((r) => (
                      <th key={r.role} className="py-2 px-3 text-center uppercase font-mono">
                        {r.role}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-veyra-border">
                  {ALL_PERMISSIONS.map((perm) => (
                    <tr key={perm.key}>
                      <td className="py-2 pr-4">
                        <span className="font-medium text-veyra-text">{perm.label}</span>
                        <span className="block text-[10px] font-mono text-veyra-subtle">
                          {perm.key}
                        </span>
                      </td>
                      {roles.map((r) => {
                        const checked = r.permissions.includes(perm.key);
                        const locked = r.role === 'owner';
                        return (
                          <td key={r.role} className="py-2 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={locked}
                              onChange={() => void handleTogglePermission(r, perm.key)}
                              className="accent-teal-500 w-4 h-4 cursor-pointer disabled:opacity-50"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* AUDIT LOGS */}
      {!loading && tab === 'audit' && canAudit && (
        <div className="bg-veyra-card border border-veyra-border rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-veyra-border flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Registro de auditoría administrativa</h3>
            <button
              type="button"
              disabled={logs.length === 0}
              onClick={() =>
                downloadCsv(
                  `veyra_auditoria_${new Date().toISOString().slice(0, 10)}.csv`,
                  ['Fecha', 'Actor', 'Rol', 'Accion', 'Usuario afectado', 'Detalles'],
                  logs.map((l) => [
                    l.created_at,
                    l.actor_email || '',
                    l.actor_role,
                    l.action,
                    l.target_email || l.target_user_id || '',
                    JSON.stringify(l.details),
                  ]),
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-veyra-elevated border border-veyra-border text-xs text-veyra-muted hover:text-veyra-text disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-veyra-elevated border-b border-veyra-border text-veyra-muted">
                <tr>
                  <th className="px-4 py-2.5">Fecha</th>
                  <th className="px-3 py-2.5">Actor</th>
                  <th className="px-3 py-2.5">Acción</th>
                  <th className="px-3 py-2.5">Usuario afectado</th>
                  <th className="px-4 py-2.5">Detalles</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-veyra-border">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-veyra-subtle">
                      Aún no se han registrado acciones administrativas.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap text-veyra-muted">
                        {formatDateTime(l.created_at)}
                      </td>
                      <td className="px-3 py-2.5">
                        {l.actor_email || '—'}{' '}
                        <span className="text-[10px] uppercase font-mono text-accent">
                          ({l.actor_role})
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-veyra-text">
                        {l.action}
                      </td>
                      <td className="px-3 py-2.5 text-veyra-muted">
                        {l.target_email || l.target_user_id || '—'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-veyra-subtle max-w-xs truncate">
                        {JSON.stringify(l.details)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* THRESHOLDS */}
      {!loading && tab === 'thresholds' && canManageStaff && (
        <form
          onSubmit={handleSaveThresholds}
          className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-4 max-w-lg"
        >
          <h3 className="text-sm font-semibold">Tarifas de referencia y alertas</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-veyra-muted block">USD por crédito IA</span>
              <input
                type="number"
                step="0.0001"
                value={usdPerCredit}
                onChange={(e) => setUsdPerCredit(e.target.value)}
                className="w-full px-3 py-2 rounded bg-veyra-elevated border border-veyra-border font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-veyra-muted block">Precio mensual Pro (USD)</span>
              <input
                type="number"
                step="0.01"
                value={proPriceUsd}
                onChange={(e) => setProPriceUsd(e.target.value)}
                className="w-full px-3 py-2 rounded bg-veyra-elevated border border-veyra-border font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-veyra-muted block">USD por GB/mes Storage</span>
              <input
                type="number"
                step="0.001"
                value={storageGbUsd}
                onChange={(e) => setStorageGbUsd(e.target.value)}
                className="w-full px-3 py-2 rounded bg-veyra-elevated border border-veyra-border font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-veyra-muted block">Alerta coste mensual (USD)</span>
              <input
                type="number"
                step="1"
                value={monthlyCostWarn}
                onChange={(e) => setMonthlyCostWarn(e.target.value)}
                className="w-full px-3 py-2 rounded bg-veyra-elevated border border-veyra-border font-mono"
              />
            </label>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-accent text-white text-xs font-semibold"
          >
            Guardar configuración
          </button>
        </form>
      )}
    </div>
  );
};
