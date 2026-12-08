import React, { useState } from 'react';
import {
  AlertTriangle,
  Crown,
  HardDrive,
  LayoutTemplate,
  RefreshCw,
  Share2,
  Sparkles,
  Cloud,
} from 'lucide-react';
import { useSubscription } from '../../context/SubscriptionContext';
import { formatBytesMiB } from '../../lib/subscriptionGuards';
import { ProBadge } from './ProBadge';
import { cn } from '../../lib/utils';

interface UsageMeterProps {
  icon: React.ReactNode;
  label: string;
  usedLabel: string;
  limitLabel: string;
  percent: number | null;
  sublabel?: string;
}

const UsageMeter: React.FC<UsageMeterProps> = ({
  icon,
  label,
  usedLabel,
  limitLabel,
  percent,
  sublabel,
}) => {
  const clamped = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  const isNearLimit = percent !== null && percent >= 80 && percent < 100;
  const isAtLimit = percent !== null && percent >= 100;

  return (
    <div className="p-3.5 rounded-xl bg-veyra-card/70 border border-veyra-border space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-veyra-text">
          {icon}
          <span>{label}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <span
            className={cn(
              'font-semibold tabular-nums',
              isAtLimit
                ? 'text-rose-500'
                : isNearLimit
                  ? 'text-amber-500'
                  : 'text-veyra-text'
            )}
          >
            {usedLabel}
          </span>
          <span className="text-veyra-muted">/ {limitLabel}</span>
        </div>
      </div>

      {percent !== null ? (
        <div className="h-1.5 w-full rounded-full bg-veyra-elevated overflow-hidden">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              isAtLimit
                ? 'bg-rose-500'
                : isNearLimit
                  ? 'bg-amber-500'
                  : 'bg-accent'
            )}
            style={{ width: `${clamped}%` }}
          />
        </div>
      ) : (
        <div className="h-1.5 w-full rounded-full bg-emerald-500/20 overflow-hidden">
          <div className="h-full w-full rounded-full bg-emerald-500/60" />
        </div>
      )}

      {sublabel && <p className="text-[11px] text-veyra-muted leading-snug">{sublabel}</p>}
    </div>
  );
};

export const PlanUsagePanel: React.FC = () => {
  const { isPremium, status, subscription, usage, limits, refresh, openUpgradeModal } =
    useSubscription();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const aiDailyPct = (usage.ai.daily_used / Math.max(1, usage.ai.daily_limit)) * 100;
  const aiMonthlyPct = (usage.ai.monthly_used / Math.max(1, usage.ai.monthly_limit)) * 100;
  const storageBytesUsed = usage.storage.used_bytes + usage.storage.reserved_bytes;
  const storagePct = (storageBytesUsed / Math.max(1, usage.storage.quota_bytes)) * 100;
  const drivePct =
    usage.drive.max_files === null
      ? null
      : (usage.drive.attached_files / Math.max(1, usage.drive.max_files)) * 100;
  const collabPct =
    usage.collaboration.max_shared_resources === null
      ? null
      : (usage.collaboration.active_shared_resources /
          Math.max(1, usage.collaboration.max_shared_resources)) *
        100;
  const templatesPct =
    usage.templates.max_saved_templates === null
      ? null
      : (usage.templates.saved_count / Math.max(1, usage.templates.max_saved_templates)) * 100;

  const statusLabel =
    status === 'trialing'
      ? 'Prueba gratuita activa'
      : status === 'past_due'
        ? 'Pago pendiente (en período de gracia)'
        : status === 'canceled' && isPremium
          ? 'Cancelada (activa hasta fin de período)'
          : isPremium
            ? 'Suscripción activa'
            : 'Plan gratuito';

  const endDateIso =
    status === 'trialing'
      ? subscription.trial_ends_at
      : status === 'past_due'
        ? subscription.grace_period_ends_at
        : subscription.current_period_end;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold text-veyra-text">Plan y Consumo</h4>
          <p className="text-xs text-veyra-muted mt-0.5 leading-snug">
            Controla tu consumo diario y mensual de IA, nube, Drive, colaboración y plantillas.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          title="Actualizar uso"
          className="p-2 rounded-lg bg-veyra-card border border-veyra-border text-veyra-muted hover:text-veyra-text disabled:opacity-40 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Tarjeta de Plan Actual */}
      <div className="p-4 rounded-xl border border-veyra-border bg-gradient-to-r from-accent/10 via-veyra-card to-veyra-card flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-veyra-text">
              {isPremium ? 'Veyra Pro' : 'Veyra Free'}
            </span>
            {isPremium && <ProBadge size="sm" />}
          </div>
          <p className="text-xs text-veyra-muted">
            {statusLabel}
            {endDateIso
              ? ` · Vence el ${new Date(endDateIso).toLocaleDateString()}`
              : ''}
          </p>
        </div>

        {!isPremium && (
          <button
            type="button"
            onClick={() =>
              openUpgradeModal({
                feature: 'plan_usage_panel',
                title: 'Pasa a Veyra Pro',
                description:
                  'Amplía tus créditos de IA, sube hasta 300 MiB, conecta Drive sin tope y comparte recursos ilimitados.',
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:bg-accent/90 transition-colors cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Ver Veyra Pro</span>
          </button>
        )}
      </div>

      {storageBytesUsed > usage.storage.quota_bytes && (
        <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            Tu almacenamiento supera la cuota actual ({formatBytesMiB(storageBytesUsed)} /{' '}
            {formatBytesMiB(usage.storage.quota_bytes)}). Tus archivos siguen accesibles en solo
            lectura; libera espacio o reactiva Pro para subir archivos nuevos.
          </p>
        </div>
      )}

      {/* Barras de consumo */}
      <div className="grid grid-cols-1 gap-3">
        <UsageMeter
          icon={<Sparkles className="w-3.5 h-3.5 text-accent" />}
          label="Créditos de IA hoy"
          usedLabel={`${usage.ai.daily_used}`}
          limitLabel={`${usage.ai.daily_limit}`}
          percent={aiDailyPct}
          sublabel={`Mes: ${usage.ai.monthly_used} / ${usage.ai.monthly_limit} créditos (${Math.round(aiMonthlyPct)}%) · Multimodal: ${usage.ai.multimodal_used} / ${
            usage.ai.multimodal_limit ?? 'Ilimitado'
          } · Reinicio diario: ${usage.ai.reset_date}`}
        />

        <UsageMeter
          icon={<Cloud className="w-3.5 h-3.5 text-accent" />}
          label="Almacenamiento en la nube"
          usedLabel={formatBytesMiB(storageBytesUsed)}
          limitLabel={formatBytesMiB(usage.storage.quota_bytes)}
          percent={storagePct}
          sublabel={`Máximo por archivo: ${formatBytesMiB(usage.storage.max_file_bytes)}`}
        />

        <UsageMeter
          icon={<HardDrive className="w-3.5 h-3.5 text-accent" />}
          label="Archivos de Google Drive"
          usedLabel={`${usage.drive.attached_files}`}
          limitLabel={usage.drive.max_files === null ? 'Ilimitado' : `${usage.drive.max_files}`}
          percent={drivePct}
          sublabel="Adjuntos vinculados por referencia desde tu Drive."
        />

        <UsageMeter
          icon={<Share2 className="w-3.5 h-3.5 text-accent" />}
          label="Recursos compartidos activos"
          usedLabel={`${usage.collaboration.active_shared_resources}`}
          limitLabel={
            usage.collaboration.max_shared_resources === null
              ? 'Ilimitado'
              : `${usage.collaboration.max_shared_resources}`
          }
          percent={collabPct}
          sublabel={`Topes por elemento: ${limits.collab_limits.note} notas/carpetas · ${limits.collab_limits.reminder} recordatorios · ${limits.collab_limits.event} eventos. Enviar copia sin colaboración es ilimitado.`}
        />

        <UsageMeter
          icon={<LayoutTemplate className="w-3.5 h-3.5 text-accent" />}
          label="Plantillas guardadas"
          usedLabel={`${usage.templates.saved_count}`}
          limitLabel={
            usage.templates.max_saved_templates === null
              ? 'Ilimitado'
              : `${usage.templates.max_saved_templates}`
          }
          percent={templatesPct}
        />
      </div>
    </div>
  );
};
