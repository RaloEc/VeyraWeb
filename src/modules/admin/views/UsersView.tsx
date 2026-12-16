import React, { useEffect, useState, useCallback } from 'react';
import { Search, ChevronLeft, ChevronRight, RefreshCw, Download } from 'lucide-react';
import { downloadCsv, fetchAdminUsers, formatBytes, formatDateShort, getCountryName } from '../adminApi';
import type { AdminPermission, AdminUserListItem } from '../types';
import { UserDetailDrawer } from './UserDetailDrawer';

interface UsersViewProps {
  permissions: Set<AdminPermission>;
  initialCountry?: string | null;
}

export const UsersView: React.FC<UsersViewProps> = ({ permissions, initialCountry }) => {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [tier, setTier] = useState('all');
  const [status, setStatus] = useState('all');
  const [subStatus, setSubStatus] = useState('all');
  const [country, setCountry] = useState(initialCountry || 'all');
  const [activeDays, setActiveDays] = useState<string>('all');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const limit = 25;

  const [items, setItems] = useState<AdminUserListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  useEffect(() => {
    if (initialCountry) {
      setCountry(initialCountry);
      setPage(0);
    }
  }, [initialCountry]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUsers({
        search: debouncedSearch || undefined,
        tier,
        status,
        subStatus,
        country,
        activeWithinDays: activeDays === 'all' ? null : Number(activeDays),
        sortBy,
        sortDir,
        limit,
        offset: page * limit,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Error listando usuarios');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, tier, status, subStatus, country, activeDays, sortBy, sortDir, page]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-veyra-subtle absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por correo, nombre o UUID..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs text-veyra-text focus:outline-none focus:border-accent"
            />
          </div>

          <select
            value={tier}
            onChange={(e) => {
              setTier(e.target.value);
              setPage(0);
            }}
            className="px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs"
          >
            <option value="all">Plan: Todos</option>
            <option value="pro">Plan: Pro</option>
            <option value="free">Plan: Free</option>
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
            className="px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs"
          >
            <option value="all">Estado: Todos</option>
            <option value="active">Activos</option>
            <option value="suspended">Suspendidos</option>
          </select>

          <select
            value={subStatus}
            onChange={(e) => {
              setSubStatus(e.target.value);
              setPage(0);
            }}
            className="px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs"
          >
            <option value="all">Suscripción: Todas</option>
            <option value="active">Active</option>
            <option value="trialing">Trialing</option>
            <option value="past_due">Past due</option>
            <option value="canceled">Canceled</option>
          </select>

          <select
            value={activeDays}
            onChange={(e) => {
              setActiveDays(e.target.value);
              setPage(0);
            }}
            className="px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs"
          >
            <option value="all">Actividad: Cualquiera</option>
            <option value="1">Últimas 24h</option>
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
          </select>

          <select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [sb, sd] = e.target.value.split(':');
              setSortBy(sb);
              setSortDir(sd as 'asc' | 'desc');
              setPage(0);
            }}
            className="px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs"
          >
            <option value="created_at:desc">Más recientes</option>
            <option value="created_at:asc">Más antiguos</option>
            <option value="last_seen_at:desc">Última actividad</option>
            <option value="ai_credits:desc">Mayor uso IA</option>
            <option value="storage_bytes:desc">Mayor almacenamiento</option>
            <option value="notes_count:desc">Más notas</option>
          </select>

          {country !== 'all' && (
            <button
              type="button"
              onClick={() => setCountry('all')}
              className="px-2.5 py-2 rounded-lg bg-accent/15 border border-accent/30 text-accent text-xs font-medium"
            >
              País: {getCountryName(country)} ×
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadUsers()}
            className="p-2 rounded-lg bg-veyra-elevated border border-veyra-border text-veyra-muted hover:text-veyra-text"
            title="Refrescar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            disabled={items.length === 0}
            onClick={() =>
              downloadCsv(
                `index_usuarios_${new Date().toISOString().slice(0, 10)}.csv`,
                [
                  'ID',
                  'Nombre',
                  'Correo',
                  'Plan',
                  'Estado',
                  'Suscripcion',
                  'Pais',
                  'Plataforma',
                  'Registro',
                  'Ultima actividad',
                  'Notas',
                  'Recordatorios',
                  'Eventos',
                  'IA creditos',
                  'Storage bytes',
                ],
                items.map((u) => [
                  u.id,
                  u.display_name,
                  u.email,
                  u.effective_tier,
                  u.account_status,
                  u.sub_status,
                  u.country || '',
                  u.app_platform || '',
                  u.created_at,
                  u.last_active_at,
                  u.notes_count,
                  u.reminders_count,
                  u.events_count,
                  u.ai_credits,
                  u.storage_bytes,
                ]),
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs text-veyra-muted hover:text-veyra-text disabled:opacity-40"
            title="Exportar página actual a CSV"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-sm text-rose-400">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-veyra-card border border-veyra-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-veyra-elevated border-b border-veyra-border text-veyra-muted uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 font-semibold">Usuario</th>
                <th className="px-3 py-3 font-semibold">Plan</th>
                <th className="px-3 py-3 font-semibold">Estado</th>
                <th className="px-3 py-3 font-semibold">Registro</th>
                <th className="px-3 py-3 font-semibold text-right">Notas</th>
                <th className="px-3 py-3 font-semibold text-right">Rec.</th>
                <th className="px-3 py-3 font-semibold text-right">Eventos</th>
                <th className="px-3 py-3 font-semibold text-right">IA (cr.)</th>
                <th className="px-4 py-3 font-semibold text-right">Storage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-veyra-border">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-veyra-subtle">
                    {loading ? 'Cargando usuarios...' : 'No se encontraron usuarios con esos filtros.'}
                  </td>
                </tr>
              ) : (
                items.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => setSelectedUserId(u.id)}
                    className="hover:bg-veyra-hover cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-veyra-text truncate max-w-[200px]">
                            {u.display_name}
                          </p>
                          <p className="text-[11px] text-veyra-muted truncate max-w-[220px]">
                            {u.email || u.id}
                          </p>
                        </div>
                        {u.staff_role && (
                          <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent text-[10px] font-bold uppercase shrink-0">
                            {u.staff_role}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                          u.effective_tier === 'pro'
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-veyra-elevated text-veyra-muted'
                        }`}
                      >
                        {u.effective_tier}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          u.account_status === 'suspended'
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-emerald-500/15 text-emerald-400'
                        }`}
                      >
                        {u.account_status === 'suspended' ? 'Suspendido' : 'Activo'}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-veyra-muted whitespace-nowrap">
                      {formatDateShort(u.created_at)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono">{u.notes_count}</td>
                    <td className="px-3 py-3 text-right font-mono">{u.reminders_count}</td>
                    <td className="px-3 py-3 text-right font-mono">{u.events_count}</td>
                    <td className="px-3 py-3 text-right font-mono">{u.ai_credits}</td>
                    <td className="px-4 py-3 text-right font-mono whitespace-nowrap">
                      {formatBytes(u.storage_bytes)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-veyra-border flex items-center justify-between text-xs text-veyra-muted">
          <span>
            Total: <strong className="text-veyra-text">{total}</strong> usuarios
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="p-1.5 rounded bg-veyra-elevated border border-veyra-border disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono">
              {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 rounded bg-veyra-elevated border border-veyra-border disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {selectedUserId && (
        <UserDetailDrawer
          userId={selectedUserId}
          permissions={permissions}
          onClose={() => setSelectedUserId(null)}
          onUserUpdated={() => void loadUsers()}
        />
      )}
    </div>
  );
};
