import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  Crown,
  FileText,
  Folder,
  HardDrive,
  LayoutTemplate,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useSubscription } from '../../context/SubscriptionContext';
import { formatBytesMiB } from '../../lib/subscriptionGuards';
import { createPolarPortalSession } from '../../lib/polarBilling';
import { toast } from '../../lib/toast';
import { supabase } from '../../lib/supabase';
import { cn } from '../../lib/utils';

type DetailKind = 'drive' | 'shared' | null;

interface DriveItemRow {
  id: string;
  fileName: string;
  targetType: string;
  parentTitle: string;
}

interface SharedItemRow {
  key: string;
  targetType: string;
  title: string;
  isActiveCollab: boolean;
}

function getTargetLabel(targetType: string): string {
  switch (targetType) {
    case 'note':
      return 'Nota';
    case 'folder':
      return 'Carpeta';
    case 'reminder':
      return 'Recordatorio';
    case 'event':
      return 'Evento';
    default:
      return 'Elemento';
  }
}

async function resolveRemoteTitles(
  items: Array<{ targetType: string; targetId: string | null }>
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const byType: Record<string, string[]> = {
    note: [],
    folder: [],
    reminder: [],
    event: [],
  };

  for (const it of items) {
    if (!it.targetId) continue;
    if (byType[it.targetType] && !byType[it.targetType].includes(it.targetId)) {
      byType[it.targetType].push(it.targetId);
    }
  }

  const fetchTable = async (
    table: 'notes' | 'folders' | 'reminders' | 'events',
    col: 'title' | 'name',
    ids: string[]
  ) => {
    if (ids.length === 0) return;
    const { data } = await (supabase as any)
      .from(table)
      .select(`id, ${col}`)
      .in('id', ids);
    for (const row of data || []) {
      if (row?.id && row?.[col]) {
        map.set(`${table}:${row.id}`, row[col]);
      }
    }
  };

  await Promise.all([
    fetchTable('notes', 'title', byType.note),
    fetchTable('folders', 'name', byType.folder),
    fetchTable('reminders', 'title', byType.reminder),
    fetchTable('events', 'title', byType.event),
  ]);

  return map;
}

interface UsageMeterProps {
  icon: React.ReactNode;
  label: string;
  usedLabel: string;
  limitLabel: string;
  percent: number | null;
  sublabel?: string;
  onClick?: () => void;
}

const UsageMeter: React.FC<UsageMeterProps> = ({
  icon,
  label,
  usedLabel,
  limitLabel,
  percent,
  sublabel,
  onClick,
}) => {
  const clamped = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  const isNearLimit = percent !== null && percent >= 80 && percent < 100;
  const isAtLimit = percent !== null && percent >= 100;

  const content = (
    <>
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
          {onClick && <ChevronRight className="w-3.5 h-3.5 text-veyra-muted ml-0.5" />}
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
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left p-3.5 rounded-xl bg-veyra-card/70 border border-veyra-border hover:border-accent/40 hover:bg-veyra-elevated/40 transition-colors space-y-2 cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="p-3.5 rounded-xl bg-veyra-card/70 border border-veyra-border space-y-2">
      {content}
    </div>
  );
};

export const PlanUsagePanel: React.FC = () => {
  const { isPremium, status, subscription, usage, limits, refresh, openUpgradeModal } =
    useSubscription();
  const [refreshing, setRefreshing] = useState(false);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [detailKind, setDetailKind] = useState<DetailKind>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [driveItems, setDriveItems] = useState<DriveItemRow[]>([]);
  const [sharedItems, setSharedItems] = useState<SharedItemRow[]>([]);

  useEffect(() => {
    if (!detailKind) return;
    let cancelled = false;

    const loadDetails = async () => {
      setDetailLoading(true);
      setDetailError(null);
      try {
        const { data: authData } = await supabase.auth.getUser();
        const userId = authData?.user?.id;
        if (!userId) throw new Error('Sesión no encontrada');

        if (detailKind === 'drive') {
          const { data, error } = await (supabase as any)
            .from('attachments')
            .select('id, name, target_type, target_id, created_at')
            .eq('storage_owner_id', userId)
            .eq('provider', 'google_drive')
            .is('deleted_at', null)
            .order('created_at', { ascending: false });

          if (error) throw error;
          const rows = (data || []) as Array<{
            id: string;
            name: string;
            target_type: string;
            target_id: string | null;
          }>;
          const titles = await resolveRemoteTitles(
            rows.map((r) => ({ targetType: r.target_type, targetId: r.target_id }))
          );

          if (!cancelled) {
            setDriveItems(
              rows.map((r) => {
                const tableKey =
                  r.target_type === 'note'
                    ? `notes:${r.target_id}`
                    : r.target_type === 'reminder'
                      ? `reminders:${r.target_id}`
                      : r.target_type === 'event'
                        ? `events:${r.target_id}`
                        : '';
                const resolved = tableKey ? titles.get(tableKey) : undefined;
                return {
                  id: r.id,
                  fileName: r.name || 'Archivo de Drive',
                  targetType: r.target_type,
                  parentTitle: resolved
                    ? `${getTargetLabel(r.target_type)}: ${resolved}`
                    : r.target_type === 'legacy_unlinked'
                      ? 'Sin nota vinculada'
                      : `${getTargetLabel(r.target_type)} sin título`,
                };
              })
            );
          }
        } else if (detailKind === 'shared') {
          const nowIso = new Date().toISOString();
          const [collabRes, invRes] = await Promise.all([
            (supabase as any)
              .from('collaborations')
              .select('target_type, target_id')
              .eq('owner_id', userId),
            (supabase as any)
              .from('share_invitations')
              .select('target_type, target_id, expires_at, max_uses, uses_count')
              .eq('owner_id', userId)
              .eq('share_mode', 'collab')
              .eq('status', 'pending'),
          ]);

          if (collabRes.error) throw collabRes.error;
          if (invRes.error) throw invRes.error;

          const merged = new Map<
            string,
            { targetType: string; targetId: string; isActiveCollab: boolean }
          >();

          for (const c of collabRes.data || []) {
            if (!c?.target_type || !c?.target_id) continue;
            merged.set(`${c.target_type}:${c.target_id}`, {
              targetType: c.target_type,
              targetId: c.target_id,
              isActiveCollab: true,
            });
          }

          for (const si of invRes.data || []) {
            if (!si?.target_type || !si?.target_id) continue;
            if (si.expires_at && si.expires_at <= nowIso) continue;
            if (si.max_uses !== null && si.max_uses !== undefined && (si.uses_count ?? 0) >= si.max_uses) {
              continue;
            }
            const key = `${si.target_type}:${si.target_id}`;
            if (!merged.has(key)) {
              merged.set(key, {
                targetType: si.target_type,
                targetId: si.target_id,
                isActiveCollab: false,
              });
            }
          }

          const uniqueList = Array.from(merged.values());
          const titles = await resolveRemoteTitles(uniqueList);

          if (!cancelled) {
            setSharedItems(
              uniqueList.map((it) => {
                const tableName =
                  it.targetType === 'note'
                    ? 'notes'
                    : it.targetType === 'folder'
                      ? 'folders'
                      : it.targetType === 'reminder'
                        ? 'reminders'
                        : 'events';
                const resolved = titles.get(`${tableName}:${it.targetId}`);
                return {
                  key: `${it.targetType}:${it.targetId}`,
                  targetType: it.targetType,
                  title: resolved || `${getTargetLabel(it.targetType)} compartida`,
                  isActiveCollab: it.isActiveCollab,
                };
              })
            );
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setDetailError(err?.message || 'No se pudo cargar el detalle');
        }
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    };

    void loadDetails();
    return () => {
      cancelled = true;
    };
  }, [detailKind]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const renderTypeIcon = (targetType: string) => {
    switch (targetType) {
      case 'note':
        return <FileText className="w-4 h-4 text-purple-400" />;
      case 'folder':
        return <Folder className="w-4 h-4 text-amber-400" />;
      case 'reminder':
        return <Bell className="w-4 h-4 text-blue-400" />;
      case 'event':
        return <Calendar className="w-4 h-4 text-emerald-400" />;
      default:
        return <Share2 className="w-4 h-4 text-accent" />;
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

  const isCanceling = isPremium && (status === 'canceled' || subscription.cancel_at_period_end);

  const statusLabel =
    status === 'trialing'
      ? 'Prueba gratuita activa'
      : status === 'past_due'
        ? 'Pago pendiente (en período de gracia)'
        : isCanceling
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

      {/* Cabecera flat del plan */}
      <div className="px-4 py-3 rounded-xl bg-veyra-elevated/55 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-accent/12 text-accent flex items-center justify-center shrink-0">
            <Crown className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-veyra-text">
                {isPremium ? 'Index Pro' : 'Index Free'}
              </span>
              {isPremium && (
                <span
                  className={cn(
                    'text-[10.5px] font-semibold px-2 py-0.5 rounded-full',
                    isCanceling
                      ? 'bg-amber-500/15 text-amber-500'
                      : 'bg-accent/12 text-accent'
                  )}
                >
                  {isCanceling ? 'Cancelación programada' : 'Activo'}
                </span>
              )}
            </div>
            <p className="text-xs text-veyra-muted truncate">
              {statusLabel}
              {endDateIso
                ? ` · Vence el ${new Date(endDateIso).toLocaleDateString()}`
                : ''}
            </p>
          </div>
        </div>

        {!isPremium ? (
          <button
            type="button"
            onClick={() =>
              openUpgradeModal({
                feature: 'plan_usage_panel',
                title: 'Pasa a Index Pro',
                description:
                  'Amplía tus créditos de IA, sube hasta 300 MiB, conecta Drive sin tope y comparte recursos ilimitados.',
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:bg-accent/90 transition-colors cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Ver Index Pro</span>
          </button>
        ) : subscription.provider === 'polar' ? (
          <button
            type="button"
            disabled={openingPortal}
            onClick={async () => {
              setOpeningPortal(true);
              try {
                const { portal_url } = await createPolarPortalSession();
                window.location.assign(portal_url);
              } catch (err) {
                toast.error(
                  err instanceof Error
                    ? err.message
                    : 'No se pudo abrir el portal de facturación.'
                );
                setOpeningPortal(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-veyra-border bg-veyra-card text-veyra-text text-xs font-semibold hover:bg-veyra-elevated disabled:opacity-50 transition-colors cursor-pointer"
          >
            {openingPortal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{openingPortal ? 'Abriendo portal...' : 'Administrar facturación'}</span>
          </button>
        ) : null}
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

        {isPremium ? (
          <div className="p-3 rounded-xl bg-veyra-card/70 border border-veyra-border flex items-center gap-2.5 text-xs text-veyra-muted">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Google Drive, recursos compartidos y plantillas ilimitados en tu plan Pro.</span>
          </div>
        ) : (
          <>
            <UsageMeter
              icon={<HardDrive className="w-3.5 h-3.5 text-accent" />}
              label="Archivos de Google Drive"
              usedLabel={`${usage.drive.attached_files}`}
              limitLabel={usage.drive.max_files === null ? 'Ilimitado' : `${usage.drive.max_files}`}
              percent={drivePct}
              sublabel="Adjuntos vinculados por referencia desde tu Drive · Ver notas"
              onClick={() => setDetailKind('drive')}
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
              sublabel={`Topes: ${limits.collab_limits.note} notas/carpetas · ${limits.collab_limits.reminder} recordatorios · ${limits.collab_limits.event} eventos · Ver elementos`}
              onClick={() => setDetailKind('shared')}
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
          </>
        )}
      </div>

      {/* Sidebar lateral derecho de detalle (Drive / Compartidos) */}
      {detailKind && (
        <div className="fixed inset-0 z-[80] flex justify-end">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setDetailKind(null)}
          />
          <aside className="relative z-10 w-full max-w-md h-full bg-veyra-card border-l border-veyra-border shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
            <div className="px-5 py-4 border-b border-veyra-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-accent/15 text-accent flex items-center justify-center shrink-0">
                  {detailKind === 'drive' ? (
                    <HardDrive className="w-4 h-4" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h5 className="text-sm font-semibold text-veyra-text truncate">
                    {detailKind === 'drive' ? 'Archivos de Google Drive' : 'Recursos compartidos'}
                  </h5>
                  <p className="text-[11px] text-veyra-muted truncate">
                    {detailKind === 'drive'
                      ? 'Notas y elementos con archivos vinculados'
                      : 'Elementos que ocupan tu cupo de colaboración'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailKind(null)}
                aria-label="Cerrar panel"
                className="p-1.5 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {detailLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-veyra-muted text-xs">
                  <Loader2 className="w-5 h-5 animate-spin text-accent" />
                  <span>Cargando detalles...</span>
                </div>
              ) : detailError ? (
                <div className="py-8 text-center text-xs text-rose-500">{detailError}</div>
              ) : detailKind === 'drive' ? (
                driveItems.length === 0 ? (
                  <div className="py-12 text-center text-xs text-veyra-muted">
                    No tienes archivos de Google Drive vinculados.
                  </div>
                ) : (
                  driveItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-veyra-elevated/50 border border-veyra-border/70 flex items-center gap-3"
                    >
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                        <HardDrive className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-veyra-text truncate">
                          {item.fileName}
                        </p>
                        <p className="text-[11px] text-veyra-muted truncate mt-0.5">
                          {item.parentTitle}
                        </p>
                      </div>
                    </div>
                  ))
                )
              ) : sharedItems.length === 0 ? (
                <div className="py-12 text-center text-xs text-veyra-muted">
                  No tienes recursos compartidos activos.
                </div>
              ) : (
                sharedItems.map((item) => (
                  <div
                    key={item.key}
                    className="p-3 rounded-xl bg-veyra-elevated/50 border border-veyra-border/70 flex items-center gap-3"
                  >
                    <div className="w-8 h-8 rounded-lg bg-veyra-card border border-veyra-border flex items-center justify-center shrink-0">
                      {renderTypeIcon(item.targetType)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-veyra-text truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] flex items-center gap-1 mt-0.5">
                        {item.isActiveCollab ? (
                          <>
                            <Users className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">
                              {getTargetLabel(item.targetType)} · Colaboración activa
                            </span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3 text-amber-400" />
                            <span className="text-amber-400">
                              {getTargetLabel(item.targetType)} · Invitación pendiente
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
