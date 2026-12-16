import React, { useEffect, useState, useCallback } from 'react';
import {
  Users,
  Activity,
  UserPlus,
  Crown,
  StickyNote,
  Bell,
  Calendar,
  Sparkles,
  HardDrive,
  DollarSign,
  RefreshCw,
} from 'lucide-react';
import { fetchAdminOverview, formatBytes } from '../adminApi';
import type { AdminOverviewData, AdminPermission } from '../types';
import { AreaTrendChart, DonutBreakdown } from '../components/AdminCharts';
import { InfoTooltip, type InfoTooltipProps } from '../components/InfoTooltip';

const StatCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  accent?: string;
  info?: InfoTooltipProps;
}> = ({ label, value, sub, icon, accent = 'text-accent', info }) => (
  <div className="bg-veyra-card border border-veyra-border rounded-xl p-4 flex items-start justify-between gap-3">
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <p className="text-xs text-veyra-muted font-medium truncate">{label}</p>
        {info && <InfoTooltip {...info} />}
      </div>
      <p className="text-2xl font-bold font-mono text-veyra-text mt-1">{value}</p>
      {sub && <p className="text-[11px] text-veyra-subtle mt-1 truncate">{sub}</p>}
    </div>
    <div className={`p-2 rounded-lg bg-veyra-elevated border border-veyra-border shrink-0 ${accent}`}>
      {icon}
    </div>
  </div>
);

export const DashboardView: React.FC<{ permissions: Set<AdminPermission> }> = ({
  permissions,
}) => {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOverview(days);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Error cargando resumen general');
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-xl bg-veyra-card border border-veyra-border animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-rose-500/10 border border-rose-500/25 rounded-xl p-4 text-sm text-rose-400">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const canBilling = permissions.has('billing.read') && data.billing !== null;
  const totalUsers = Math.max(1, data.users.total);
  const stickiness = data.users.mau > 0 ? Math.round((data.users.dau / data.users.mau) * 100) : 0;
  const mauPct = Math.round((data.users.mau / totalUsers) * 100);
  const proPct = Number(((data.users.pro / totalUsers) * 100).toFixed(1));
  const avgItemsPerUser = Math.round(
    (data.content_counts.notes + data.content_counts.reminders + data.content_counts.events) /
      totalUsers,
  );
  const activeSeriesUsers = data.series.activity.reduce((a, b) => a + b.active_users, 0);
  const signupsWindowTotal = data.series.signups.reduce((a, b) => a + b.value, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-veyra-text">Resumen general de index</h2>
          <p className="text-xs text-veyra-muted">
            Métricas globales en tiempo real (conteos y metadatos, sin contenido privado)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="px-3 py-1.5 rounded-lg bg-veyra-card border border-veyra-border text-xs text-veyra-text"
          >
            <option value={7}>Últimos 7 días</option>
            <option value={30}>Últimos 30 días</option>
            <option value={90}>Últimos 90 días</option>
          </select>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-veyra-card border border-veyra-border text-xs text-veyra-muted hover:text-veyra-text"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Usuarios registrados"
          value={data.users.total.toLocaleString('es-ES')}
          sub={`${data.users.suspended} suspendidos`}
          icon={<Users className="w-4 h-4" />}
          info={{
            title: 'Usuarios registrados',
            whatItMeans:
              'Total histórico de cuentas creadas en index, junto con cuántas están suspendidas actualmente.',
            status: data.users.suspended > 0 ? 'attention' : 'good',
            statusLabel: data.users.suspended > 0 ? 'Revisar' : 'Saludable',
            insight:
              data.users.suspended > 0
                ? `Tienes ${data.users.total} cuentas y ${data.users.suspended} suspendida(s). Conviene revisar si hubo algún caso reciente en Usuarios.`
                : `Tienes ${data.users.total} cuentas registradas y ninguna suspendida.`,
          }}
        />
        <StatCard
          label="Activos (DAU / WAU / MAU)"
          value={`${data.users.dau} / ${data.users.wau} / ${data.users.mau}`}
          sub="24h · 7 días · 30 días"
          icon={<Activity className="w-4 h-4" />}
          accent="text-emerald-400"
          info={{
            title: 'Usuarios activos (DAU / WAU / MAU)',
            whatItMeans:
              'Mide cuántas personas únicas abrieron o usaron index en las últimas 24 horas (DAU), 7 días (WAU) y 30 días (MAU).',
            status: data.users.mau === 0 ? 'neutral' : stickiness >= 25 && mauPct >= 40 ? 'good' : 'attention',
            statusLabel:
              data.users.mau === 0
                ? 'Sin actividad'
                : stickiness >= 25 && mauPct >= 40
                  ? 'Buena retención'
                  : 'Mejorable',
            insight:
              data.users.mau === 0
                ? 'Aún no hay actividad registrada en los últimos 30 días.'
                : `El ${mauPct}% de tus usuarios estuvo activo este mes y la adherencia diaria (DAU/MAU) es del ${stickiness}%. En apps diarias, sobre 20% es buena señal.`,
          }}
        />
        <StatCard
          label="Usuarios nuevos"
          value={`+${data.users.new_30d}`}
          sub={`Hoy: +${data.users.new_today} · 7d: +${data.users.new_7d}`}
          icon={<UserPlus className="w-4 h-4" />}
          accent="text-sky-400"
          info={{
            title: 'Usuarios nuevos',
            whatItMeans:
              'Cuentas creadas hoy, en los últimos 7 días y en los últimos 30 días. Mide el ritmo de adquisición.',
            status: data.users.new_30d > 0 ? 'good' : 'neutral',
            statusLabel: data.users.new_30d > 0 ? 'Creciendo' : 'Sin altas',
            insight:
              data.users.new_30d > 0
                ? `Sumaste ${data.users.new_30d} usuarios este mes (${data.users.new_7d} en la última semana).`
                : 'No hubo registros nuevos en los últimos 30 días.',
          }}
        />
        <StatCard
          label="Planes (Pro / Free)"
          value={`${data.users.pro} / ${data.users.free}`}
          sub={`${proPct}% conversión Pro`}
          icon={<Crown className="w-4 h-4" />}
          accent="text-amber-400"
          info={{
            title: 'Distribución Free vs Pro',
            whatItMeans:
              'Compara cuántas cuentas tienen acceso Pro activo (de pago, prueba o manual) frente a cuentas gratuitas.',
            status: proPct >= 5 ? 'good' : data.users.total < 20 ? 'neutral' : 'attention',
            statusLabel: proPct >= 5 ? 'Buena conversión' : data.users.total < 20 ? 'Etapa inicial' : 'Conversión baja',
            insight: `El ${proPct}% de tus cuentas son Pro (${data.plans.pro_polar} pagadas vía Polar y ${data.plans.pro_manual} manuales/owner). En SaaS freemium, 2% a 5% pagado es un rango saludable.`,
          }}
        />
      </div>

      {/* Content & Operational KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          label="Notas creadas"
          value={data.content_counts.notes.toLocaleString('es-ES')}
          icon={<StickyNote className="w-4 h-4" />}
          info={{
            title: 'Notas creadas',
            whatItMeans: 'Cantidad total de notas activas (no eliminadas) en toda la plataforma. Nunca lee títulos ni texto.',
            status: data.content_counts.notes > 0 ? 'good' : 'neutral',
            statusLabel: data.content_counts.notes > 0 ? 'En uso' : 'Vacío',
            insight: `Promedio combinado de ${avgItemsPerUser} elementos (notas + recordatorios + eventos) por usuario registrado.`,
          }}
        />
        <StatCard
          label="Recordatorios"
          value={data.content_counts.reminders.toLocaleString('es-ES')}
          icon={<Bell className="w-4 h-4" />}
          info={{
            title: 'Recordatorios creados',
            whatItMeans: 'Total de recordatorios activos en la base de datos. Indica cuánto dependen los usuarios de tus alertas.',
            status: data.content_counts.reminders > 0 ? 'good' : 'neutral',
            statusLabel: data.content_counts.reminders > 0 ? 'En uso' : 'Vacío',
            insight:
              data.content_counts.reminders >= data.content_counts.notes
                ? 'Los recordatorios son al menos tan populares como las notas; son un gancho fuerte de retención.'
                : 'Se crean más notas que recordatorios; puedes potenciar avisos desde notas.',
          }}
        />
        <StatCard
          label="Eventos"
          value={data.content_counts.events.toLocaleString('es-ES')}
          icon={<Calendar className="w-4 h-4" />}
          info={{
            title: 'Eventos de calendario',
            whatItMeans: 'Total de eventos activos creados en la agenda de index.',
            status: data.content_counts.events > 0 ? 'good' : 'neutral',
            statusLabel: data.content_counts.events > 0 ? 'En uso' : 'Vacío',
            insight: `Hay ${data.content_counts.events} eventos activos registrados en la plataforma.`,
          }}
        />
        <StatCard
          label="Solicitudes IA"
          value={data.ai.requests_total.toLocaleString('es-ES')}
          sub={`${data.ai.credits_window.toLocaleString('es-ES')} créditos (${days}d)`}
          icon={<Sparkles className="w-4 h-4" />}
          accent="text-violet-400"
          info={{
            title: 'Uso global de IA',
            whatItMeans:
              'Total histórico de peticiones al asistente de IA y créditos consumidos en el período seleccionado (sin guardar prompts).',
            status: data.ai.credits_window > 0 ? 'good' : 'neutral',
            statusLabel: data.ai.credits_window > 0 ? 'Activo' : 'Sin uso reciente',
            insight: `En los últimos ${days} días se hicieron ${data.ai.requests_window} solicitudes (${data.ai.credits_window} créditos). Revisa "Infraestructura" para ver el coste estimado.`,
          }}
        />
        <StatCard
          label="Almacenamiento"
          value={formatBytes(data.storage.used_bytes)}
          sub={`Prom: ${formatBytes(data.storage.avg_bytes_per_user)}/usr`}
          icon={<HardDrive className="w-4 h-4" />}
          info={{
            title: 'Almacenamiento usado',
            whatItMeans: 'Espacio total ocupado por archivos adjuntos en Supabase Storage y el promedio por cuenta.',
            status: data.storage.used_bytes > 5 * 1024 * 1024 * 1024 ? 'attention' : 'good',
            statusLabel: data.storage.used_bytes > 5 * 1024 * 1024 * 1024 ? 'Vigilar cuota' : 'Bajo control',
            insight: `El consumo promedio es de ${formatBytes(data.storage.avg_bytes_per_user)} por usuario (${data.content_counts.attachments} archivos activos).`,
          }}
        />
      </div>

      {canBilling && data.billing && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label="MRR estimado (Polar)"
            value={`$${data.billing.mrr_usd.toFixed(2)}`}
            sub={`${data.billing.paid_polar_count} suscripciones activas × $${data.billing.pro_price_usd}`}
            icon={<DollarSign className="w-4 h-4" />}
            accent="text-emerald-400"
            info={{
              title: 'MRR (Ingresos Recurrentes Mensuales)',
              whatItMeans:
                'Estimación de ingresos mensuales recurrentes multiplicando las suscripciones activas de Polar por el precio base Pro.',
              status: data.billing.paid_polar_count > 0 ? 'good' : 'neutral',
              statusLabel: data.billing.paid_polar_count > 0 ? 'Generando ingresos' : 'Sin pagos aún',
              insight:
                data.billing.paid_polar_count > 0
                  ? `Tienes ${data.billing.paid_polar_count} suscripción(es) pagada(s) en Polar generando ~$${data.billing.mrr_usd.toFixed(2)}/mes.`
                  : 'Aún no hay suscripciones activas cobradas en Polar (las cuentas Pro actuales son manuales/owner).',
            }}
          />
          <StatCard
            label="En prueba / En gracia"
            value={`${data.plans.trialing} / ${data.plans.past_due}`}
            sub="Trialing · Past due"
            icon={<Activity className="w-4 h-4" />}
            accent="text-amber-400"
            info={{
              title: 'Pruebas y pagos atrasados',
              whatItMeans:
                'Trialing son usuarios probando Pro; Past due son renovaciones cuyo cobro falló y están en período de gracia.',
              status: data.plans.past_due > 0 ? 'warning' : 'good',
              statusLabel: data.plans.past_due > 0 ? 'Pagos con fallo' : 'Sin atrasos',
              insight:
                data.plans.past_due > 0
                  ? `Hay ${data.plans.past_due} suscripción(es) con pago pendiente. Si no se regularizan, pasarán a Free.`
                  : 'No hay suscripciones con cobros fallidos en este momento.',
            }}
          />
          <StatCard
            label="Canceladas"
            value={data.plans.canceled}
            sub={`${data.plans.pro_manual} Pro manual/owner`}
            icon={<Crown className="w-4 h-4" />}
            accent="text-veyra-muted"
            info={{
              title: 'Suscripciones canceladas',
              whatItMeans: 'Usuarios que cancelaron su renovación automática de Pro.',
              status: data.plans.canceled > data.plans.pro_polar && data.plans.canceled > 0 ? 'attention' : 'neutral',
              statusLabel: data.plans.canceled > 0 ? 'Monitorear' : 'Cero bajas',
              insight:
                data.plans.canceled > 0
                  ? `Hay ${data.plans.canceled} cancelación(es) registrada(s). Compara este número frente a las activas para vigilar la rotación.`
                  : 'No hay cancelaciones registradas.',
            }}
          />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AreaTrendChart
          title="Crecimiento de usuarios"
          subtitle={`Nuevas cuentas por día (${days}d)`}
          data={data.series.signups.map((d) => ({ label: d.day, value: d.value }))}
          color="#0D9488"
          info={
            <InfoTooltip
              title="Crecimiento de usuarios"
              whatItMeans="Muestra cuántas cuentas nuevas se registraron cada día en la ventana elegida."
              status={signupsWindowTotal > 0 ? 'good' : 'neutral'}
              statusLabel={signupsWindowTotal > 0 ? `+${signupsWindowTotal} en ${days}d` : 'Plano'}
              insight={
                signupsWindowTotal > 0
                  ? `En los últimos ${days} días entraron ${signupsWindowTotal} usuarios nuevos.`
                  : `No hubo registros nuevos en los últimos ${days} días.`
              }
            />
          }
        />
        <AreaTrendChart
          title="Actividad diaria (Telemetría)"
          subtitle={`Usuarios activos diarios registrados (${days}d)`}
          data={data.series.activity.map((d) => ({ label: d.day, value: d.active_users }))}
          color="#3B82F6"
          info={
            <InfoTooltip
              title="Actividad diaria (Telemetría)"
              whatItMeans="Cuenta cuántos usuarios distintos enviaron eventos de uso cada día desde Web o Móvil."
              status={activeSeriesUsers > 0 ? 'good' : 'neutral'}
              statusLabel={activeSeriesUsers > 0 ? 'Registrando' : 'Recién activado'}
              insight={
                activeSeriesUsers > 0
                  ? 'La telemetría ya está recibiendo sesiones y acciones diarias correctamente.'
                  : 'Esta serie empieza a llenarse desde hoy conforme los usuarios abran la Web o Móvil actualizados.'
              }
            />
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AreaTrendChart
          title="Consumo diario de IA"
          subtitle={`Créditos consumidos por día (${days}d)`}
          data={data.series.ai.map((d) => ({ label: d.day, value: d.credits }))}
          color="#8B5CF6"
          valueSuffix=" cr"
          info={
            <InfoTooltip
              title="Consumo diario de IA"
              whatItMeans="Créditos de IA gastados cada día por todos los usuarios. Sirve para detectar picos de uso o abuso."
              status={data.ai.credits_window > 0 ? 'good' : 'neutral'}
              statusLabel={data.ai.credits_window > 0 ? 'En uso' : 'Sin consumo'}
              insight={`Se consumieron ${data.ai.credits_window} créditos en los últimos ${days} días.`}
            />
          }
        />
        <DonutBreakdown
          title="Distribución de planes"
          segments={[
            { label: 'Free', value: data.plans.free, color: '#6B7280' },
            { label: 'Pro (Polar)', value: data.plans.pro_polar, color: '#0D9488' },
            { label: 'Pro (Manual / Owner)', value: data.plans.pro_manual, color: '#F59E0B' },
            { label: 'Trialing', value: data.plans.trialing, color: '#3B82F6' },
          ]}
          info={
            <InfoTooltip
              title="Distribución de planes"
              whatItMeans="Proporción visual entre cuentas gratuitas, Pro pagadas con Polar, Pro manuales y pruebas activas."
              status={data.plans.pro_polar > 0 ? 'good' : 'neutral'}
              statusLabel={data.plans.pro_polar > 0 ? 'Con suscripciones' : 'Mayoría Free'}
              insight={`Free: ${data.plans.free} · Pro Polar: ${data.plans.pro_polar} · Manual/Owner: ${data.plans.pro_manual}.`}
            />
          }
        />
      </div>
    </div>
  );
};
