import React, { useEffect, useState, useCallback } from 'react';
import { AlertTriangle, HardDrive, DollarSign, Trash2, RefreshCw } from 'lucide-react';
import { fetchAdminInfrastructure, formatBytes } from '../adminApi';
import type { AdminInfrastructureData } from '../types';
import { HorizontalBarList } from '../components/AdminCharts';
import { InfoTooltip } from '../components/InfoTooltip';

export const InfrastructureView: React.FC = () => {
  const [data, setData] = useState<AdminInfrastructureData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminInfrastructure();
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Error cargando infraestructura');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return <div className="h-48 rounded-xl bg-veyra-card border border-veyra-border animate-pulse" />;
  }
  if (error) {
    return (
      <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-sm text-rose-400">
        {error}
      </div>
    );
  }
  if (!data) return null;
  const monthlyWarn = data.costs.thresholds?.monthly_cost_usd_warn ?? 50;
  const totalMonthCost = Number(data.costs.estimated_total_month_usd || 0);
  const queuePending = data.storage.deletion_queue_pending;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">Infraestructura, costes y alertas</h2>
          <p className="text-xs text-veyra-muted">
            Uso de Storage, cola de borrado físico y estimación de costes operativos
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-veyra-card border border-veyra-border text-xs text-veyra-muted hover:text-veyra-text"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Alerts */}
      {data.alerts.length > 0 && (
        <div className="space-y-2">
          {data.alerts.map((a, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
                a.severity === 'warning' || a.severity === 'critical'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong className="font-mono">{a.code}:</strong> {a.message}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-veyra-card border border-veyra-border rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-veyra-muted">
            <span className="inline-flex items-center gap-1.5">
              Storage usado
              <InfoTooltip
                title="Storage usado y reservado"
                whatItMeans="Espacio real ocupado en Supabase Storage. 'Reservado' son subidas iniciadas que aún no terminan o están por expirar."
                status={data.storage.reserved_bytes > data.storage.used_bytes ? 'attention' : 'good'}
                statusLabel="Saludable"
                insight={`Tienes ${formatBytes(data.storage.used_bytes)} confirmados y ${formatBytes(data.storage.reserved_bytes)} reservados temporalmente.`}
              />
            </span>
            <HardDrive className="w-4 h-4 text-accent" />
          </div>
          <p className="text-2xl font-bold font-mono mt-1">
            {formatBytes(data.storage.used_bytes)}
          </p>
          <p className="text-[11px] text-veyra-subtle mt-1">
            Reservado: {formatBytes(data.storage.reserved_bytes)}
          </p>
        </div>

        <div className="bg-veyra-card border border-veyra-border rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-veyra-muted">
            <span className="inline-flex items-center gap-1.5">
              Cola de borrado
              <InfoTooltip
                title="Cola de borrado físico"
                whatItMeans="Archivos de notas o cuentas eliminadas esperando ser borrados físicamente del bucket de almacenamiento."
                status={queuePending > 50 ? 'warning' : queuePending > 0 ? 'attention' : 'good'}
                statusLabel={queuePending > 50 ? 'Acumulado' : queuePending > 0 ? 'Pendiente' : 'Limpia'}
                insight={
                  queuePending > 50
                    ? `Hay ${queuePending} archivos pendientes; revisa si el worker de limpieza está ejecutándose.`
                    : `Cola bajo control (${queuePending} archivos pendientes).`
                }
              />
            </span>
            <Trash2 className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold font-mono mt-1">
            {data.storage.deletion_queue_pending}
          </p>
          <p className="text-[11px] text-veyra-subtle mt-1">
            {formatBytes(data.storage.deletion_queue_bytes)} por purgar
          </p>
        </div>

        <div className="bg-veyra-card border border-veyra-border rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-veyra-muted">
            <span className="inline-flex items-center gap-1.5">
              Coste est. IA (30d)
              <InfoTooltip
                title="Coste estimado de IA"
                whatItMeans="Cálculo aproximado según los créditos consumidos en 30 días y la tarifa configurada en Configuración → Costes."
                status={Number(data.costs.estimated_ai_cost_30d_usd) > monthlyWarn ? 'warning' : 'good'}
                statusLabel={Number(data.costs.estimated_ai_cost_30d_usd) > monthlyWarn ? 'Alto' : 'Controlado'}
                insight={`Equivale a $${Number(data.costs.estimated_ai_cost_30d_usd).toFixed(2)} USD en los últimos 30 días.`}
              />
            </span>
            <DollarSign className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-2xl font-bold font-mono mt-1">
            ${Number(data.costs.estimated_ai_cost_30d_usd).toFixed(2)}
          </p>
          <p className="text-[11px] text-veyra-subtle mt-1">
            {data.costs.ai_credits_30d.toLocaleString('es-ES')} créditos
          </p>
        </div>

        <div className="bg-veyra-card border border-veyra-border rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-veyra-muted">
            <span className="inline-flex items-center gap-1.5">
              Coste mensual total est.
              <InfoTooltip
                title="Coste operativo estimado"
                whatItMeans={`Suma estimada de consumo de IA + almacenamiento al mes, comparada con tu umbral de alerta ($${monthlyWarn}).`}
                status={totalMonthCost >= monthlyWarn ? 'warning' : 'good'}
                statusLabel={totalMonthCost >= monthlyWarn ? 'Sobre umbral' : 'En presupuesto'}
                insight={`Coste total estimado: $${totalMonthCost.toFixed(2)}/mes frente a un umbral configurado de $${monthlyWarn}.`}
              />
            </span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold font-mono mt-1">
            ${Number(data.costs.estimated_total_month_usd).toFixed(2)}
          </p>
          <p className="text-[11px] text-veyra-subtle mt-1">
            Storage: ${Number(data.costs.estimated_storage_cost_month_usd).toFixed(2)}/mes
          </p>
        </div>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <HorizontalBarList
          title="Adjuntos por proveedor"
          items={data.storage.by_provider.map((p) => ({
            label: p.provider === 'google_drive' ? 'Google Drive' : 'Supabase Storage',
            value: p.count,
            hint: formatBytes(p.bytes),
          }))}
          info={
            <InfoTooltip
              title="Adjuntos por proveedor"
              whatItMeans="Compara archivos guardados en tu almacenamiento de Supabase frente a archivos vinculados desde Google Drive (que no te cuestan espacio)."
              status="neutral"
              statusLabel="Distribución"
              insight="Cuanto más usen Google Drive, menor será tu factura de almacenamiento en Supabase."
            />
          }
        />
        <HorizontalBarList
          title="Adjuntos por tipo MIME (sin nombres de archivo)"
          items={data.storage.by_category.map((c) => ({
            label: c.category.toUpperCase(),
            value: c.count,
            hint: formatBytes(c.bytes),
            color: '#8B5CF6',
          }))}
          info={
            <InfoTooltip
              title="Adjuntos por tipo de archivo"
              whatItMeans="Clasifica los archivos por categoría general (imágenes, PDF, audio, video) sin mostrar nombres ni contenido."
              status="neutral"
              statusLabel="Privacidad"
              insight="Si ves mucho peso en Video o Audio, considera ajustar el tamaño máximo por archivo en tus planes."
            />
          }
        />
      </div>

      {/* Top Storage Users */}
      <div className="bg-veyra-card border border-veyra-border rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-veyra-border">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold">Mayor consumo de almacenamiento</h3>
            <InfoTooltip
              title="Top consumidores de Storage"
              whatItMeans="Muestra qué cuentas ocupan más espacio y qué porcentaje de su cuota han llenado."
              status={
                data.storage.top_users.some(
                  (u) => u.quota_bytes > 0 && (u.used_bytes / u.quota_bytes) * 100 >= 85,
                )
                  ? 'attention'
                  : 'good'
              }
              statusLabel="Cuotas"
              insight="Los usuarios por encima del 85% son buenos candidatos para pasar a Pro o limpiar archivos."
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-veyra-elevated border-b border-veyra-border text-veyra-muted">
              <tr>
                <th className="px-4 py-2.5">Usuario</th>
                <th className="px-3 py-2.5">Plan</th>
                <th className="px-3 py-2.5 text-right">Usado</th>
                <th className="px-3 py-2.5 text-right">Cuota</th>
                <th className="px-4 py-2.5 text-right">%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-veyra-border">
              {data.storage.top_users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-veyra-subtle">
                    Sin archivos almacenados aún
                  </td>
                </tr>
              ) : (
                data.storage.top_users.map((u) => {
                  const pct =
                    u.quota_bytes > 0 ? Math.round((u.used_bytes / u.quota_bytes) * 100) : 0;
                  return (
                    <tr key={u.user_id}>
                      <td className="px-4 py-2.5">{u.email || u.user_id}</td>
                      <td className="px-3 py-2.5 uppercase font-mono">{u.tier}</td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {formatBytes(u.used_bytes)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-veyra-muted">
                        {formatBytes(u.quota_bytes)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-semibold ${
                          pct >= 85 ? 'text-rose-400' : 'text-veyra-text'
                        }`}
                      >
                        {pct}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
