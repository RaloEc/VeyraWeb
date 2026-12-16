import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, UserMinus, Sparkles, Layers } from 'lucide-react';
import { fetchAdminAnalytics } from '../adminApi';
import type { AdminAnalyticsData } from '../types';
import { DonutBreakdown, HorizontalBarList } from '../components/AdminCharts';
import { InfoTooltip } from '../components/InfoTooltip';

const FEATURE_LABELS: Record<string, string> = {
  notes: 'Notas',
  reminders: 'Recordatorios',
  events: 'Eventos',
  ai_assistant: 'Asistente IA (histórico)',
  ai_notes: 'IA en Notas',
  ai_quick_add: 'IA Quick Add',
  ai_multimodal: 'IA Multimodal',
  attachments: 'Archivos adjuntos',
  storage: 'Subida de archivos',
  google_drive: 'Google Drive',
  collaboration: 'Colaboración',
  pomodoro: 'Pomodoro',
  templates: 'Plantillas',
  campus_sync: 'Campus Sync',
  export_pdf: 'Exportar PDF',
  app: 'Sesiones / Heartbeat',
};

const PLATFORM_COLORS: Record<string, string> = {
  web: '#0D9488',
  android: '#10B981',
  ios: '#3B82F6',
  desconocido: '#6B7280',
};

export const AnalyticsView: React.FC = () => {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AdminAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminAnalytics(days);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Error cargando analítica');
    } finally {
      setLoading(false);
    }
  }, [days]);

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

  const totalUsers = Math.max(1, data.total_users);
  const inactivePct = Math.round((data.inactive_30d / totalUsers) * 100);
  const activeTelemetryCount = data.feature_adoption.filter((f) => f.feature !== 'app').length;
  const topBaseline = [...data.baseline_adoption].sort((a, b) => b.users - a.users)[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Analítica de uso y retención</h2>
          <p className="text-xs text-veyra-muted">
            Adopción de funcionalidades, retención por cohortes y consumo de IA sin contenido privado
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="px-3 py-1.5 rounded-lg bg-veyra-card border border-veyra-border text-xs"
          >
            <option value={7}>7 días</option>
            <option value={30}>30 días</option>
            <option value={90}>90 días</option>
          </select>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-veyra-card border border-veyra-border text-xs text-veyra-muted hover:text-veyra-text"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      {/* Top summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-xs text-veyra-muted">Inactivos (&gt;30 días)</p>
              <InfoTooltip
                title="Usuarios inactivos (>30 días)"
                whatItMeans="Cuentas que no han registrado actividad en el último mes. Mide abandono o usuarios que probaron y no volvieron."
                status={inactivePct <= 35 ? 'good' : inactivePct <= 60 ? 'attention' : 'warning'}
                statusLabel={inactivePct <= 35 ? 'Bajo abandono' : inactivePct <= 60 ? 'Moderado' : 'Abandono alto'}
                insight={`${inactivePct}% de las cuentas (${data.inactive_30d} de ${data.total_users}) llevan más de 30 días sin entrar.`}
              />
            </div>
            <p className="text-2xl font-bold font-mono mt-1">{data.inactive_30d}</p>
            <p className="text-[11px] text-veyra-subtle">
              {((data.inactive_30d / totalUsers) * 100).toFixed(1)}% del total
            </p>
          </div>
          <UserMinus className="w-5 h-5 text-amber-400" />
        </div>

        <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-xs text-veyra-muted">Funcionalidades activas ({days}d)</p>
              <InfoTooltip
                title="Funcionalidades activas"
                whatItMeans="Cuántas herramientas distintas de index (notas, recordatorios, IA, storage, etc.) tuvieron actividad en los últimos días."
                status={activeTelemetryCount > 0 ? 'good' : 'neutral'}
                statusLabel={activeTelemetryCount > 0 ? 'Con telemetría' : 'Sin eventos aún'}
                insight={
                  activeTelemetryCount > 0
                    ? `Se registraron ${activeTelemetryCount} funcionalidades distintas con uso real.`
                    : 'Empezará a subir en cuanto los usuarios usen la versión con telemetría.'
                }
              />
            </div>
            <p className="text-2xl font-bold font-mono mt-1">{activeTelemetryCount}</p>
            <p className="text-[11px] text-veyra-subtle">Con eventos de telemetría</p>
          </div>
          <Layers className="w-5 h-5 text-accent" />
        </div>

        <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-xs text-veyra-muted">Consumidores IA ({days}d)</p>
              <InfoTooltip
                title="Consumidores de IA"
                whatItMeans="Cantidad de usuarios que utilizaron funciones de IA en el período elegido."
                status={data.top_ai_consumers.length > 0 ? 'good' : 'neutral'}
                statusLabel={data.top_ai_consumers.length > 0 ? 'Con adopción' : 'Sin uso'}
                insight={
                  data.top_ai_consumers.length > 0
                    ? `El usuario con mayor consumo usó ${data.top_ai_consumers[0].credits} créditos ($${Number(data.top_ai_consumers[0].estimated_cost_usd).toFixed(4)} est.).`
                    : 'Ningún usuario consumió créditos de IA en esta ventana.'
                }
              />
            </div>
            <p className="text-2xl font-bold font-mono mt-1">{data.top_ai_consumers.length}</p>
            <p className="text-[11px] text-veyra-subtle">Top cuentas en la ventana</p>
          </div>
          <Sparkles className="w-5 h-5 text-violet-400" />
        </div>
      </div>

      {/* Baseline + Telemetry Adoption */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <HorizontalBarList
          title="Adopción histórica real (por tablas de negocio)"
          subtitle="Usuarios únicos que han creado al menos un elemento"
          items={data.baseline_adoption.map((b) => ({
            label: FEATURE_LABELS[b.feature] || b.feature,
            value: b.users,
            hint: `${((b.users / totalUsers) * 100).toFixed(0)}%`,
          }))}
          info={
            <InfoTooltip
              title="Adopción histórica real"
              whatItMeans="Porcentaje de todos tus usuarios que han probado al menos una vez cada módulo principal de index."
              status={topBaseline && topBaseline.users > 0 ? 'good' : 'neutral'}
              statusLabel={topBaseline ? `Líder: ${FEATURE_LABELS[topBaseline.feature] || topBaseline.feature}` : 'Sin datos'}
              insight={
                topBaseline
                  ? `La función más adoptada es ${FEATURE_LABELS[topBaseline.feature] || topBaseline.feature} (${Math.round((topBaseline.users / totalUsers) * 100)}% de usuarios). Las que tengan menos % son oportunidades de mejora o difusión.`
                  : 'Aún no hay datos de adopción.'
              }
            />
          }
        />
        <HorizontalBarList
          title={`Eventos de telemetría (${days} días)`}
          subtitle="Actividad granular desde el despliegue de telemetría"
          items={data.feature_adoption
            .filter((f) => f.feature !== 'app')
            .map((f) => ({
              label: FEATURE_LABELS[f.feature] || f.feature,
              value: f.events,
              hint: `${f.unique_users} usr`,
              color: '#3B82F6',
            }))}
          emptyText="Aún no hay eventos granulares en esta ventana (se llenarán conforme los usuarios usen la app)."
          info={
            <InfoTooltip
              title="Eventos de telemetría"
              whatItMeans="Frecuencia de uso reciente de cada función (creaciones, completados, peticiones IA, subidas), sin guardar contenido."
              status={activeTelemetryCount > 0 ? 'good' : 'neutral'}
              statusLabel={activeTelemetryCount > 0 ? 'Activo' : 'Esperando datos'}
              insight="Sirve para medir si una función nueva se usa una sola vez o de forma recurrente cada semana."
            />
          }
        />
      </div>

      {/* Platforms & Upgrade Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DonutBreakdown
          title="Distribución por plataforma"
          segments={data.platforms.map((p) => ({
            label: p.platform,
            value: p.users,
            color: PLATFORM_COLORS[p.platform] || '#6B7280',
          }))}
          info={
            <InfoTooltip
              title="Distribución por plataforma"
              whatItMeans="Muestra desde qué plataforma (Web, Android o iOS) se conectó por última vez cada usuario."
              status="neutral"
              statusLabel="Desglose"
              insight="Los usuarios marcados como 'desconocido' aún no han abierto la versión con telemetría."
            />
          }
        />

        <HorizontalBarList
          title={`Embudo de conversión (${days}d)`}
          subtitle="Eventos de analytics_events (límites e intentos Pro)"
          items={data.upgrade_funnel.map((fn) => ({
            label: `${fn.event_name} (${fn.feature})`,
            value: fn.cnt,
            hint: `${fn.users} usr`,
            color: '#F59E0B',
          }))}
          info={
            <InfoTooltip
              title="Embudo de conversión"
              whatItMeans="Registra cuántas veces los usuarios Free toparon un límite (limit_hit) y vieron la pantalla de mejora a Pro."
              status={data.upgrade_funnel.length > 0 ? 'good' : 'neutral'}
              statusLabel={data.upgrade_funnel.length > 0 ? 'Con señales' : 'Sin topes aún'}
              insight="Si hay muchos 'limit_hit' en una función pero pocas compras Pro, esa función es tu mejor candidata para ajustar precio o límites."
            />
          }
        />
      </div>

      {/* Retention Cohorts */}
      <div className="bg-veyra-card border border-veyra-border rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-veyra-border">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold">Retención por cohortes semanales</h3>
            <InfoTooltip
              title="Retención por cohortes"
              whatItMeans="Agrupa a los usuarios según la semana en que se registraron y muestra qué porcentaje siguió volviendo después de 7 días, 14 días y en la última semana."
              status={data.cohorts.length > 0 ? 'good' : 'neutral'}
              statusLabel="Análisis de retorno"
              insight="Si el % cae muy rápido en la columna +7d, significa que la primera experiencia (onboarding) no está enganchando lo suficiente."
            />
          </div>
          <p className="text-xs text-veyra-muted">
            Últimas 8 semanas de registro según actividad posterior
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-veyra-elevated border-b border-veyra-border text-veyra-muted">
              <tr>
                <th className="px-4 py-2.5">Semana de registro</th>
                <th className="px-3 py-2.5 text-right">Usuarios</th>
                <th className="px-3 py-2.5 text-right">Activos +7d</th>
                <th className="px-3 py-2.5 text-right">Activos +14d</th>
                <th className="px-4 py-2.5 text-right">Activos últimos 7d</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-veyra-border">
              {data.cohorts.map((c) => {
                const sz = Math.max(1, c.size);
                return (
                  <tr key={c.cohort_week}>
                    <td className="px-4 py-2.5 font-mono">{c.cohort_week}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold">{c.size}</td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {c.retained_w1} ({Math.round((c.retained_w1 / sz) * 100)}%)
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {c.retained_w2} ({Math.round((c.retained_w2 / sz) * 100)}%)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-emerald-400">
                      {c.active_last_7d} ({Math.round((c.active_last_7d / sz) * 100)}%)
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top AI Consumers */}
      <div className="bg-veyra-card border border-veyra-border rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-veyra-border">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold">Top consumidores de IA ({days} días)</h3>
            <InfoTooltip
              title="Top consumidores de IA"
              whatItMeans="Lista de las 10 cuentas que más créditos de IA gastaron en el período, junto con su coste estimado."
              status="neutral"
              statusLabel="Control de costes"
              insight="Útil para verificar si usuarios Free consumen demasiado o si los usuarios Pro justifican el costo de su suscripción."
            />
          </div>
          <p className="text-xs text-veyra-muted">Solo conteos y coste estimado (sin prompts)</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-veyra-elevated border-b border-veyra-border text-veyra-muted">
              <tr>
                <th className="px-4 py-2.5">Usuario</th>
                <th className="px-3 py-2.5">Plan</th>
                <th className="px-3 py-2.5 text-right">Solicitudes</th>
                <th className="px-3 py-2.5 text-right">Créditos</th>
                <th className="px-3 py-2.5 text-right">Multimodal</th>
                <th className="px-4 py-2.5 text-right">Coste est.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-veyra-border">
              {data.top_ai_consumers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-veyra-subtle">
                    Sin consumo de IA en este período
                  </td>
                </tr>
              ) : (
                data.top_ai_consumers.map((u) => (
                  <tr key={u.user_id}>
                    <td className="px-4 py-2.5">{u.email || u.user_id}</td>
                    <td className="px-3 py-2.5 uppercase font-mono">{u.tier}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{u.requests}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold">{u.credits}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{u.multimodal}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-emerald-400">
                      ${Number(u.estimated_cost_usd).toFixed(4)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
