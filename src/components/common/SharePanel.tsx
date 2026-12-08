import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Share2,
  Link as LinkIcon,
  Copy,
  Check,
  Users,
  Activity,
  Trash2,
  Loader2,
  Shield,
  LogOut,
  Plus,
  Eye,
  Edit3,
  Crown,
  FileText,
  Folder,
  Bell,
  Calendar,
  CheckCircle2,
  RotateCcw,
  Clock,
  UserPlus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Button } from './Button';
import { cn } from '../../lib/utils';
import { toast } from '../../lib/toast';
import { supabase } from '../../lib/supabase';
import {
  CollaborationService,
  CollaborationLimitError,
  getCollaboratorLimit,
  type CollabRole,
  type CollabTargetType,
  type CollaboratorMember,
  type CollaborationActivity,
  type ResourceOwnerInfo,
  type ShareInvitation,
} from '../../lib/collaborationService';
import { useSubscription } from '../../context/SubscriptionContext';
import {
  DEFAULT_ESCALATION_DELAY_MINUTES,
  ESCALATION_DELAY_OPTIONS_MINUTES,
} from '../../lib/reminderEscalation';
import { localDB } from '../../lib/db/local-db';
import { Lock } from 'lucide-react';

export interface SharePanelProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: CollabTargetType;
  targetId: string;
  targetName: string;
  ownerId?: string | null;
  currentUserId?: string | null;
  onLeftCollaboration?: () => void;
  /** 'docked' (default): panel lateral acoplado en flujo sin sobreponerse; 'overlay': panel lateral plano sin flotación */
  layout?: 'docked' | 'overlay';
}

type ShareTab = 'link' | 'members' | 'activity';

const TARGET_META: Record<
  CollabTargetType,
  { label: string; icon: React.ComponentType<{ className?: string }>; toneClass: string }
> = {
  note: {
    label: 'Nota',
    icon: FileText,
    toneClass: 'text-blue-400 bg-blue-500/12',
  },
  folder: {
    label: 'Carpeta',
    icon: Folder,
    toneClass: 'text-amber-400 bg-amber-500/12',
  },
  reminder: {
    label: 'Recordatorio',
    icon: Bell,
    toneClass: 'text-violet-400 bg-violet-500/12',
  },
  event: {
    label: 'Evento',
    icon: Calendar,
    toneClass: 'text-emerald-400 bg-emerald-500/12',
  },
};

const ACTION_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }>; toneClass: string }
> = {
  added: {
    label: 'compartió o se unió',
    icon: UserPlus,
    toneClass: 'text-emerald-400 bg-emerald-500/12',
  },
  edited: {
    label: 'editó',
    icon: Edit3,
    toneClass: 'text-blue-400 bg-blue-500/12',
  },
  completed: {
    label: 'completó',
    icon: CheckCircle2,
    toneClass: 'text-emerald-400 bg-emerald-500/12',
  },
  uncompleted: {
    label: 'reactivó',
    icon: RotateCcw,
    toneClass: 'text-amber-400 bg-amber-500/12',
  },
  snoozed: {
    label: 'pospuso',
    icon: Clock,
    toneClass: 'text-violet-400 bg-violet-500/12',
  },
  deleted: {
    label: 'eliminó',
    icon: Trash2,
    toneClass: 'text-red-400 bg-red-500/12',
  },
};

const AVATAR_TONES = [
  'bg-blue-500/15 text-blue-400',
  'bg-emerald-500/15 text-emerald-400',
  'bg-violet-500/15 text-violet-400',
  'bg-amber-500/15 text-amber-400',
  'bg-rose-500/15 text-rose-400',
  'bg-cyan-500/15 text-cyan-400',
];

function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function formatRelativeTime(isoDate?: string | null): string {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Ahora';
  if (diffMin < 60) return `Hace ${diffMin}m`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays}d`;
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function formatExpiry(expiresAt?: string | null): string {
  if (!expiresAt) return 'Sin caducidad';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expirado';
  const diffHours = Math.ceil(diffMs / 3600000);
  if (diffHours < 24) return `Expira en ${diffHours}h`;
  const diffDays = Math.ceil(diffHours / 24);
  return `Expira en ${diffDays}d`;
}

type ExpiryOption = '24' | '168' | '720' | 'never';
type MaxUsesOption = 'unlimited' | '1' | '5' | '10' | '25';

export const SharePanel: React.FC<SharePanelProps> = ({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetName,
  ownerId,
  currentUserId,
  onLeftCollaboration,
  layout = 'docked',
}) => {
  const {
    isPremium,
    limits,
    usage: subscriptionUsage,
    refresh: refreshSubscription,
    openUpgradeModal,
  } = useSubscription();
  const [escalationEnabled, setEscalationEnabled] = useState(false);
  const [escalationDelayMin, setEscalationDelayMin] = useState<number>(
    DEFAULT_ESCALATION_DELAY_MINUTES
  );
  const [savingEscalation, setSavingEscalation] = useState(false);
  const [activeTab, setActiveTab] = useState<ShareTab>('link');
  const [shareMode, setShareMode] = useState<'collab' | 'copy'>('collab');
  const [selectedRole, setSelectedRole] = useState<CollabRole>(
    targetType === 'reminder' ? 'viewer' : 'editor'
  );
  const [expiryOption, setExpiryOption] = useState<ExpiryOption>('168');
  const [maxUsesOption, setMaxUsesOption] = useState<MaxUsesOption>('unlimited');
  const [invitations, setInvitations] = useState<ShareInvitation[]>([]);
  const [collaborators, setCollaborators] = useState<CollaboratorMember[]>([]);
  const [ownerInfo, setOwnerInfo] = useState<ResourceOwnerInfo | null>(null);
  const [activities, setActivities] = useState<CollaborationActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [resolvedUserId, setResolvedUserId] = useState<string | null>(currentUserId || null);
  const [maxCollaborators, setMaxCollaborators] = useState<number>(() =>
    getCollaboratorLimit(targetType, 'free')
  );

  useEffect(() => {
    if (currentUserId) return;
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active) setResolvedUserId(data.user?.id || null);
    });
    return () => {
      active = false;
    };
  }, [currentUserId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    setSelectedRole(targetType === 'reminder' ? 'viewer' : 'editor');
    setExpiryOption('168');
    setMaxUsesOption('unlimited');
    setInvitations([]);
    setCollaborators([]);
    setOwnerInfo(null);
    setActivities([]);
    setHasLoadedOnce(false);
    setConfirmLeave(false);
    setConfirmRevokeId(null);
    setConfirmRemoveId(null);
    setCopiedId(null);
    setMemberSearch('');
  }, [targetType, targetId]);

  const effectiveUserId = currentUserId || resolvedUserId;
  const isOwner = !ownerId || !effectiveUserId || ownerId === effectiveUserId;
  const isLimitReached = collaborators.length >= maxCollaborators;
  const capacityPct = Math.min(
    100,
    Math.round((collaborators.length / Math.max(1, maxCollaborators)) * 100)
  );

  const loadAll = useCallback(async () => {
    if (!isOpen || !targetId) return;
    setLoading(true);
    try {
      const limitUserId = ownerId || effectiveUserId;
      const [invs, members, ownerData, acts, tier, reminderEscalation] = await Promise.all([
        isOwner ? CollaborationService.getActiveInvitations(targetType, targetId) : Promise.resolve([]),
        CollaborationService.getCollaborators(targetType, targetId),
        CollaborationService.getOwnerInfo(targetType, targetId, ownerId),
        CollaborationService.getActivity(targetType, targetId, 30),
        limitUserId ? CollaborationService.resolveUserTier(limitUserId) : Promise.resolve('free' as const),
        targetType === 'reminder'
          ? supabase
              .from('reminders')
              .select('escalation_enabled, escalation_delay_minutes')
              .eq('id', targetId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      setInvitations(invs);
      setCollaborators(members);
      setOwnerInfo(ownerData);
      setActivities(acts);
      setMaxCollaborators(getCollaboratorLimit(targetType, tier));
      if (targetType === 'reminder') {
        const remoteEsc = reminderEscalation?.data as
          | { escalation_enabled?: boolean | null; escalation_delay_minutes?: number | null }
          | null;
        if (remoteEsc) {
          setEscalationEnabled(Boolean(remoteEsc.escalation_enabled));
          setEscalationDelayMin(
            typeof remoteEsc.escalation_delay_minutes === 'number' &&
              remoteEsc.escalation_delay_minutes > 0
              ? remoteEsc.escalation_delay_minutes
              : DEFAULT_ESCALATION_DELAY_MINUTES
          );
        } else {
          const localRem = await localDB.reminders.get(targetId);
          setEscalationEnabled(Boolean(localRem?.escalation_enabled));
          setEscalationDelayMin(
            typeof localRem?.escalation_delay_minutes === 'number' &&
              localRem.escalation_delay_minutes > 0
              ? localRem.escalation_delay_minutes
              : DEFAULT_ESCALATION_DELAY_MINUTES
          );
        }
      }
      setHasLoadedOnce(true);
    } catch (err) {
      console.warn('[SharePanel] Error loading sharing state:', err);
    } finally {
      setLoading(false);
    }
  }, [isOpen, targetType, targetId, isOwner, ownerId, effectiveUserId]);

  useEffect(() => {
    if (isOpen) {
      loadAll();
    }
  }, [isOpen, targetType, targetId, loadAll]);

  // Real-time updates when collaborators join, leave, or have their role changed
  useEffect(() => {
    if (!isOpen || !targetId) return;
    const channel = supabase
      .channel(`share-panel-collab-${targetType}-${targetId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'collaborations',
          filter: `target_id=eq.${targetId}`,
        },
        () => {
          void loadAll();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'collaboration_activity',
          filter: `target_id=eq.${targetId}`,
        },
        () => {
          void loadAll();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isOpen, targetType, targetId, loadAll]);

  const handleCopy = async (text: string, id: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success(`${label} copiado al portapapeles`);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      toast.error('No se pudo copiar al portapapeles');
    }
  };

  const buildJoinUrl = (code: string) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://veyra-lake.vercel.app';
    return `${origin}/join?code=${code}`;
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async (joinUrl: string, code: string) => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: `Compartir ${TARGET_META[targetType].label}: ${targetName}`,
        text: `Únete en Veyra con el código ${code}`,
        url: joinUrl,
      });
    } catch {
      // User cancelled native share sheet
    }
  };

  const handleUpdateEscalation = async (nextEnabled: boolean, nextDelayMin: number) => {
    if (targetType !== 'reminder' || !targetId) return;
    const prevEnabled = escalationEnabled;
    const prevDelayMin = escalationDelayMin;
    setEscalationEnabled(nextEnabled);
    setEscalationDelayMin(nextDelayMin);
    setSavingEscalation(true);
    const nowMs = Date.now();
    try {
      await localDB.reminders.update(targetId, {
        escalation_enabled: nextEnabled,
        escalation_delay_minutes: nextDelayMin,
        last_modified_ms: nowMs,
      });
      const { error } = await supabase
        .from('reminders')
        .update({
          escalation_enabled: nextEnabled,
          escalation_delay_minutes: nextDelayMin,
          last_modified_ms: nowMs,
        })
        .eq('id', targetId);
      if (error) throw error;
      toast.success(
        nextEnabled
          ? `Retardo para colaboradores activado (${nextDelayMin} min)`
          : 'Retardo para colaboradores desactivado'
      );
      void CollaborationService.logActivity(
        'reminder',
        targetId,
        'edited',
        targetName || 'Recordatorio',
        nextEnabled
          ? `Activó retardo para colaboradores (${nextDelayMin} min)`
          : 'Desactivó retardo para colaboradores'
      ).then(() => void loadAll());
    } catch (err) {
      console.warn('[SharePanel] Error updating escalation delay:', err);
      setEscalationEnabled(prevEnabled);
      setEscalationDelayMin(prevDelayMin);
      toast.error('No se pudo guardar el retardo para colaboradores');
    } finally {
      setSavingEscalation(false);
    }
  };

  const handleCreateInvitation = async () => {
    setCreating(true);
    try {
      const expiresInHours = expiryOption === 'never' ? null : Number(expiryOption);
      const maxUses = maxUsesOption === 'unlimited' ? null : Number(maxUsesOption);
      const { invitation, inviteUrl } = await CollaborationService.createInvitation(
        targetType,
        targetId,
        targetName || TARGET_META[targetType].label,
        selectedRole,
        true,
        { expiresInHours, maxUses, shareMode }
      );
      setInvitations((prev) => [invitation, ...prev]);
      void refreshSubscription();
      await handleCopy(inviteUrl, `url-${invitation.id}`, 'Enlace de invitación');
    } catch (err: unknown) {
      if (err instanceof CollaborationLimitError) {
        void refreshSubscription();
        openUpgradeModal({
          feature: 'collaboration',
          title:
            err.code === 'SHARED_RESOURCES_LIMIT_EXCEEDED'
              ? 'Límite de recursos compartidos alcanzado'
              : 'Límite de colaboradores alcanzado',
          description: err.message,
          usageLabel:
            err.code === 'SHARED_RESOURCES_LIMIT_EXCEEDED' &&
            subscriptionUsage.collaboration.max_shared_resources !== null
              ? `${subscriptionUsage.collaboration.active_shared_resources} / ${subscriptionUsage.collaboration.max_shared_resources} recursos compartidos activos`
              : `${collaborators.length} / ${maxCollaborators} colaboradores`,
        });
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Error al generar invitación');
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeInvitation = async (id: string) => {
    setRevokingId(id);
    try {
      await CollaborationService.revokeInvitation(id);
      setInvitations((prev) => prev.filter((inv) => inv.id !== id));
      setConfirmRevokeId(null);
      void refreshSubscription();
      toast.success('Invitación revocada');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al revocar invitación');
    } finally {
      setRevokingId(null);
    }
  };

  const handleRoleChange = async (member: CollaboratorMember, newRole: CollabRole) => {
    if (member.role === newRole) return;
    setUpdatingMemberId(member.collaboration_id);
    try {
      await CollaborationService.updateRole(member.collaboration_id, newRole, {
        targetType,
        targetId,
        memberId: member.member_id,
      });
      setCollaborators((prev) =>
        prev.map((m) =>
          m.collaboration_id === member.collaboration_id ? { ...m, role: newRole } : m
        )
      );
      toast.success(`Permiso actualizado a ${newRole === 'editor' ? 'Editor' : 'Lector'}`);
      void CollaborationService.logActivity(
        targetType,
        targetId,
        'edited',
        targetName || TARGET_META[targetType].label,
        `Cambió el rol de ${member.name} a ${newRole === 'editor' ? 'Editor' : 'Lector'}`
      ).then(() => void loadAll());
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar el rol');
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleRemoveMember = async (member: CollaboratorMember) => {
    setUpdatingMemberId(member.collaboration_id);
    try {
      await CollaborationService.revokeAccess(member.collaboration_id);
      setCollaborators((prev) =>
        prev.filter((m) => m.collaboration_id !== member.collaboration_id)
      );
      setConfirmRemoveId(null);
      void refreshSubscription();
      toast.success(`Se quitó el acceso a ${member.name}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo quitar al miembro');
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleLeave = async () => {
    setLeaving(true);
    try {
      await CollaborationService.leaveCollaboration(targetType, targetId);
      toast.success('Has salido del recurso compartido');
      onLeftCollaboration?.();
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo abandonar el recurso');
    } finally {
      setLeaving(false);
    }
  };

  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }

    setIsVisible(false);
    const timer = window.setTimeout(() => {
      setShouldRender(false);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const activeInvitationForRole = useMemo(
    () =>
      invitations.find((inv) =>
        shareMode === 'copy'
          ? inv.share_mode === 'copy'
          : (inv.share_mode ?? 'collab') === 'collab' && inv.role === selectedRole
      ) ?? null,
    [invitations, selectedRole, shareMode]
  );

  const filteredCollaborators = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return collaborators;
    return collaborators.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.email && m.email.toLowerCase().includes(q))
    );
  }, [collaborators, memberSearch]);

  if (!shouldRender || typeof document === 'undefined') return null;

  const meta = TARGET_META[targetType];
  const TargetIcon = meta.icon;
  const isShared = collaborators.length > 0 || invitations.length > 0;
  const isInitialLoading = loading && !hasLoadedOnce;

  const statusLabel = isInitialLoading
    ? 'Sincronizando...'
    : collaborators.length > 0
      ? `${collaborators.length + 1} personas`
      : invitations.length > 0
        ? 'Con enlace activo'
        : 'Privado';

  const panelContent = (
    <>
      {layout === 'overlay' && (
        <div
          className={cn(
            'fixed inset-0 z-40 bg-black/50 transition-opacity duration-250 ease-out',
            isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          )}
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        role="complementary"
        aria-label={`Compartir ${meta.label}`}
        aria-hidden={!isVisible}
        className={cn(
          'flex flex-col bg-veyra-canvas border-veyra-border overflow-hidden select-none',
          'transition-[width,transform,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]',
          layout === 'docked'
            ? cn(
                'fixed inset-0 z-50 md:static md:z-auto md:shrink-0 md:h-full',
                isVisible
                  ? 'translate-x-0 opacity-100 md:w-[376px] md:border-l'
                  : 'translate-x-full opacity-0 pointer-events-none md:translate-x-0 md:w-0 md:border-l-0'
              )
            : cn(
                'fixed inset-0 z-50 md:inset-y-0 md:left-auto md:right-0 md:w-[376px] md:border-l',
                isVisible
                  ? 'translate-x-0 opacity-100'
                  : 'translate-x-full opacity-0 pointer-events-none'
              )
        )}
      >
        <div className="w-full md:w-[376px] h-full flex flex-col shrink-0">
          {/* Flat Header */}
          <header className="px-4 pt-3.5 pb-0 border-b border-veyra-border shrink-0">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={cn(
                    'w-8 h-8 rounded-md flex items-center justify-center shrink-0 mt-0.5',
                    meta.toneClass
                  )}
                >
                  <TargetIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-veyra-text truncate leading-snug">
                    {targetName || `${meta.label} sin título`}
                  </h2>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-veyra-muted">
                    <span>Compartir {meta.label.toLowerCase()}</span>
                    <span className="text-veyra-subtle">•</span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 font-medium',
                        isInitialLoading
                          ? 'text-veyra-muted'
                          : isShared
                            ? 'text-emerald-400'
                            : 'text-veyra-muted'
                      )}
                    >
                      <span
                        className={cn(
                          'w-1.5 h-1.5 rounded-full',
                          isInitialLoading
                            ? 'bg-veyra-subtle animate-pulse'
                            : isShared
                              ? 'bg-emerald-400'
                              : 'bg-veyra-subtle'
                        )}
                      />
                      {statusLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={loadAll}
                  disabled={loading}
                  title="Actualizar estado"
                  aria-label="Actualizar estado"
                  className="p-1.5 rounded-md text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  title="Cerrar panel (Esc)"
                  aria-label="Cerrar panel"
                  className="p-1.5 rounded-md text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Flat Underline Tabs */}
            <nav className="flex items-center gap-1 mt-2.5 -mb-px" aria-label="Secciones de compartir">
              <button
                type="button"
                onClick={() => setActiveTab('link')}
                className={cn(
                  'relative flex-1 flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium transition-colors cursor-pointer border-b-2',
                  activeTab === 'link'
                    ? 'border-accent text-veyra-text'
                    : 'border-transparent text-veyra-muted hover:text-veyra-text'
                )}
              >
                <LinkIcon className={cn('w-3.5 h-3.5', activeTab === 'link' && 'text-accent')} />
                <span>Acceso</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className={cn(
                  'relative flex-1 flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium transition-colors cursor-pointer border-b-2',
                  activeTab === 'members'
                    ? 'border-accent text-veyra-text'
                    : 'border-transparent text-veyra-muted hover:text-veyra-text'
                )}
              >
                <Users className={cn('w-3.5 h-3.5', activeTab === 'members' && 'text-accent')} />
                <span>Miembros</span>
                <span
                  className={cn(
                    'text-[10.5px] font-semibold tabular-nums',
                    activeTab === 'members' ? 'text-accent' : 'text-veyra-subtle'
                  )}
                >
                  {collaborators.length + 1}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('activity')}
                className={cn(
                  'relative flex-1 flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium transition-colors cursor-pointer border-b-2',
                  activeTab === 'activity'
                    ? 'border-accent text-veyra-text'
                    : 'border-transparent text-veyra-muted hover:text-veyra-text'
                )}
              >
                <Activity className={cn('w-3.5 h-3.5', activeTab === 'activity' && 'text-accent')} />
                <span>Actividad</span>
                {activities.length > 0 && (
                  <span
                    className={cn(
                      'text-[10.5px] font-semibold tabular-nums',
                      activeTab === 'activity' ? 'text-accent' : 'text-veyra-subtle'
                    )}
                  >
                    {activities.length >= 30 ? '30+' : activities.length}
                  </span>
                )}
              </button>
            </nav>
          </header>

          {/* Scrollable Flat Content */}
          <div className="flex-1 overflow-y-auto px-4 pt-4 pb-20 text-xs">
            {/* TAB 1: ACCESS / INVITATIONS */}
            {activeTab === 'link' && (
              <div className="space-y-5">
                {isInitialLoading ? (
                  <div className="space-y-3 animate-pulse">
                    <div className="h-8 rounded-md bg-veyra-elevated/60" />
                    <div className="h-9 rounded-md bg-veyra-elevated/60" />
                    <div className="h-14 rounded-md bg-veyra-elevated/40 mt-4" />
                  </div>
                ) : isOwner ? (
                  <>
                    {/* Flat Invite Section */}
                    <section className="space-y-3 pb-4 border-b border-veyra-border/70">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-veyra-subtle">
                          Invitar por enlace
                        </span>
                        <span
                          className={cn(
                            'text-[11px] font-medium tabular-nums',
                            isLimitReached ? 'text-amber-400' : 'text-veyra-muted'
                          )}
                        >
                          {collaborators.length} / {maxCollaborators}
                        </span>
                      </div>

                      {!isPremium && subscriptionUsage.collaboration.max_shared_resources !== null && (
                        <div className="flex items-center justify-between gap-2 rounded-md bg-veyra-elevated/50 px-2.5 py-1.5 text-[11px]">
                          <span className="text-veyra-muted">Recursos compartidos activos</span>
                          <button
                            type="button"
                            onClick={() =>
                              openUpgradeModal({
                                feature: 'collaboration',
                                title: 'Colaboración ilimitada con Veyra Pro',
                                description:
                                  'Comparte todos tus recursos sin tope de 5 activos y amplía el límite de colaboradores por elemento.',
                                usageLabel: `${subscriptionUsage.collaboration.active_shared_resources} / ${subscriptionUsage.collaboration.max_shared_resources} recursos compartidos`,
                              })
                            }
                            className={cn(
                              'font-semibold tabular-nums cursor-pointer hover:underline',
                              subscriptionUsage.collaboration.active_shared_resources >=
                                subscriptionUsage.collaboration.max_shared_resources
                                ? 'text-amber-400'
                                : 'text-veyra-text'
                            )}
                          >
                            {subscriptionUsage.collaboration.active_shared_resources} /{' '}
                            {subscriptionUsage.collaboration.max_shared_resources}
                          </button>
                        </div>
                      )}

                      {collaborators.length > 0 && (
                        <div className="h-1 w-full rounded-full bg-veyra-elevated overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-300',
                              isLimitReached ? 'bg-amber-400' : 'bg-accent'
                            )}
                            style={{ width: `${capacityPct}%` }}
                          />
                        </div>
                      )}

                      {/* Flat Segmented Mode / Role Selector */}
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-3 p-0.5 rounded-md bg-veyra-elevated/80">
                          <button
                            type="button"
                            onClick={() => {
                              setShareMode('collab');
                              setSelectedRole('editor');
                            }}
                            className={cn(
                              'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-xs font-medium transition-colors cursor-pointer',
                              shareMode === 'collab' && selectedRole === 'editor'
                                ? 'bg-veyra-card text-veyra-text shadow-xs'
                                : 'text-veyra-muted hover:text-veyra-text'
                            )}
                          >
                            <Edit3
                              className={cn(
                                'w-3.5 h-3.5',
                                shareMode === 'collab' && selectedRole === 'editor'
                                  ? 'text-emerald-400'
                                  : 'text-veyra-muted'
                              )}
                            />
                            <span>Editor</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setShareMode('collab');
                              setSelectedRole('viewer');
                            }}
                            className={cn(
                              'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-xs font-medium transition-colors cursor-pointer',
                              shareMode === 'collab' && selectedRole === 'viewer'
                                ? 'bg-veyra-card text-veyra-text shadow-xs'
                                : 'text-veyra-muted hover:text-veyra-text'
                            )}
                          >
                            <Eye
                              className={cn(
                                'w-3.5 h-3.5',
                                shareMode === 'collab' && selectedRole === 'viewer'
                                  ? 'text-blue-400'
                                  : 'text-veyra-muted'
                              )}
                            />
                            <span>Lector</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setShareMode('copy')}
                            className={cn(
                              'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-xs font-medium transition-colors cursor-pointer',
                              shareMode === 'copy'
                                ? 'bg-veyra-card text-veyra-text shadow-xs'
                                : 'text-veyra-muted hover:text-veyra-text'
                            )}
                          >
                            <Copy
                              className={cn(
                                'w-3.5 h-3.5',
                                shareMode === 'copy' ? 'text-cyan-400' : 'text-veyra-muted'
                              )}
                            />
                            <span>Copia</span>
                          </button>
                        </div>

                        <p className="text-[11px] text-veyra-muted px-0.5">
                          {shareMode === 'copy'
                            ? 'Quien abra el enlace recibirá una copia independiente. Sus cambios no alterarán tu original.'
                            : selectedRole === 'editor'
                              ? 'Quien abra el enlace podrá ver y editar este elemento.'
                              : 'Quien abra el enlace solo tendrá acceso de lectura.'}
                        </p>
                      </div>

                      {/* Expiration & Usage Limit */}
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span className="text-[10.5px] font-medium text-veyra-muted flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Caducidad
                          </span>
                          <select
                            value={expiryOption}
                            onChange={(e) => setExpiryOption(e.target.value as ExpiryOption)}
                            className="w-full h-7 px-2 rounded bg-veyra-elevated/70 border border-veyra-border/80 text-[11px] text-veyra-text focus:outline-none focus:border-accent/60 cursor-pointer"
                          >
                            <option value="24">24 horas</option>
                            <option value="168">7 días</option>
                            <option value="720">30 días</option>
                            <option value="never">Sin caducidad</option>
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[10.5px] font-medium text-veyra-muted flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            Límite de usos
                          </span>
                          <select
                            value={maxUsesOption}
                            onChange={(e) => setMaxUsesOption(e.target.value as MaxUsesOption)}
                            className="w-full h-7 px-2 rounded bg-veyra-elevated/70 border border-veyra-border/80 text-[11px] text-veyra-text focus:outline-none focus:border-accent/60 cursor-pointer"
                          >
                            <option value="unlimited">Ilimitado</option>
                            <option value="1">1 uso</option>
                            <option value="5">5 usos</option>
                            <option value="10">10 usos</option>
                            <option value="25">25 usos</option>
                          </select>
                        </label>
                      </div>

                      {isLimitReached && (
                        <p className="text-[11px] text-amber-400 py-1">
                          Límite alcanzado ({maxCollaborators} personas). Próximamente podrás ampliarlo con un plan superior.
                        </p>
                      )}

                      {activeInvitationForRole &&
                      expiryOption === '168' &&
                      maxUsesOption === 'unlimited' ? (
                        <div className="flex items-center gap-2 pt-0.5">
                          <Button
                            type="button"
                            onClick={() =>
                              handleCopy(
                                buildJoinUrl(activeInvitationForRole.invite_code),
                                `quick-${activeInvitationForRole.id}`,
                                'Enlace de invitación'
                              )
                            }
                            className="flex-1 rounded-md h-8 font-semibold"
                            size="sm"
                          >
                            {copiedId === `quick-${activeInvitationForRole.id}` ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Enlace copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>
                                  Copiar enlace ({shareMode === 'copy' ? 'Copia' : selectedRole === 'editor' ? 'Editor' : 'Lector'})
                                </span>
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            loading={creating}
                            disabled={shareMode === 'collab' && isLimitReached}
                            onClick={handleCreateInvitation}
                            title="Generar un enlace nuevo"
                            className="h-8 px-2.5 rounded-md shrink-0 text-veyra-muted hover:text-veyra-text"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Nuevo</span>
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          onClick={handleCreateInvitation}
                          loading={creating}
                          disabled={shareMode === 'collab' && isLimitReached}
                          className="w-full rounded-md h-8 font-semibold"
                          size="sm"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Generar y copiar enlace</span>
                        </Button>
                      )}
                    </section>

                    {/* Collaborator Alert Delay (Reminders only) */}
                    {targetType === 'reminder' && (
                      <section className="space-y-2.5 pb-4 border-b border-veyra-border/70">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-veyra-subtle">
                                Retardo para colaboradores
                              </span>
                            </div>
                            <p className="text-[11px] text-veyra-muted leading-snug">
                              {escalationEnabled
                                ? `Tú recibes la alerta a la hora exacta; los colaboradores esperan ${escalationDelayMin} min por si confirmas a tiempo.`
                                : 'Los colaboradores reciben la alerta al mismo tiempo que tú.'}
                            </p>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={escalationEnabled}
                            aria-label="Aplicar retardo a colaboradores"
                            disabled={savingEscalation}
                            onClick={() =>
                              void handleUpdateEscalation(!escalationEnabled, escalationDelayMin)
                            }
                            className={cn(
                              'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors',
                              escalationEnabled
                                ? 'bg-accent border-accent'
                                : 'bg-veyra-elevated border-veyra-border'
                            )}
                          >
                            <span
                              className={cn(
                                'pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform',
                                escalationEnabled ? 'translate-x-4' : 'translate-x-0.5'
                              )}
                            />
                          </button>
                        </div>

                        {escalationEnabled && (
                          <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                            {ESCALATION_DELAY_OPTIONS_MINUTES.map((mins) => {
                              const isLocked =
                                !limits.escalation_custom_enabled &&
                                mins !== DEFAULT_ESCALATION_DELAY_MINUTES;
                              const effectiveDelay = limits.escalation_custom_enabled
                                ? escalationDelayMin
                                : DEFAULT_ESCALATION_DELAY_MINUTES;
                              const active = effectiveDelay === mins;
                              return (
                                <button
                                  key={mins}
                                  type="button"
                                  disabled={savingEscalation}
                                  onClick={() => {
                                    if (isLocked) {
                                      openUpgradeModal({
                                        feature: 'escalation_custom',
                                        title: 'Escalación configurable con Veyra Pro',
                                        description:
                                          'En Free el margen estándar es de 3 minutos. Con Veyra Pro puedes ajustar el tiempo de espera antes de alertar a colaboradores.',
                                      });
                                      return;
                                    }
                                    void handleUpdateEscalation(true, mins);
                                  }}
                                  className={cn(
                                    'py-1.5 px-2 rounded-md border text-[11px] font-medium text-center transition-colors cursor-pointer flex items-center justify-center gap-1',
                                    active
                                      ? 'bg-accent/12 border-accent text-accent font-semibold'
                                      : 'bg-veyra-elevated/40 border-veyra-border text-veyra-muted hover:text-veyra-text'
                                  )}
                                >
                                  <span>{mins} min</span>
                                  {isLocked && <Lock className="w-2.5 h-2.5 opacity-70" />}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    )}

                    {/* Flat Active Invitations List */}
                    <section className="space-y-2">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-veyra-subtle">
                        Enlaces de invitación activos ({invitations.length})
                      </h3>

                      {invitations.length === 0 ? (
                        <div className="py-8 text-center space-y-1.5">
                          <LinkIcon className="w-5 h-5 text-veyra-subtle mx-auto" />
                          <p className="font-medium text-veyra-text text-xs">
                            Sin enlaces activos
                          </p>
                          <p className="text-[11px] text-veyra-muted max-w-[240px] mx-auto leading-relaxed">
                            Genera un enlace arriba para invitar colaboradores desde la web o la app móvil.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-veyra-border/60">
                          {invitations.map((inv) => {
                            const joinUrl = buildJoinUrl(inv.invite_code);
                            const isUrlCopied = copiedId === `url-${inv.id}`;
                            const isCodeCopied = copiedId === `code-${inv.id}`;
                            const isConfirmingRevoke = confirmRevokeId === inv.id;
                            const isRevoking = revokingId === inv.id;

                            return (
                              <div key={inv.id} className="py-2.5 first:pt-1 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                    <span
                                      className={cn(
                                        'px-1.5 py-0.5 rounded text-[10px] font-semibold',
                                        inv.share_mode === 'copy'
                                          ? 'bg-cyan-500/12 text-cyan-400'
                                          : inv.role === 'editor'
                                            ? 'bg-emerald-500/12 text-emerald-400'
                                            : 'bg-blue-500/12 text-blue-400'
                                      )}
                                    >
                                      {inv.share_mode === 'copy'
                                        ? 'Copia'
                                        : inv.role === 'editor'
                                          ? 'Editor'
                                          : 'Lector'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopy(inv.invite_code, `code-${inv.id}`, 'Código')
                                      }
                                      title="Copiar código"
                                      className="font-mono text-[11px] font-semibold text-veyra-text hover:text-accent transition-colors cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <span>{inv.invite_code}</span>
                                      {isCodeCopied ? (
                                        <Check className="w-2.5 h-2.5 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-2.5 h-2.5 text-veyra-subtle" />
                                      )}
                                    </button>
                                  </div>

                                  {isConfirmingRevoke ? (
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        disabled={isRevoking}
                                        onClick={() => setConfirmRevokeId(null)}
                                        className="px-2 py-0.5 rounded text-[10.5px] font-medium text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover cursor-pointer"
                                      >
                                        No
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isRevoking}
                                        onClick={() => handleRevokeInvitation(inv.id)}
                                        className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-red-500/15 text-red-400 hover:bg-red-500/25 cursor-pointer inline-flex items-center gap-1"
                                      >
                                        {isRevoking && (
                                          <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                        )}
                                        Revocar
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-0.5 shrink-0">
                                      {canNativeShare && (
                                        <button
                                          type="button"
                                          onClick={() => handleNativeShare(joinUrl, inv.invite_code)}
                                          title="Compartir enlace"
                                          className="p-1 rounded text-veyra-subtle hover:text-veyra-text hover:bg-veyra-hover transition-colors cursor-pointer"
                                        >
                                          <Share2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setConfirmRevokeId(inv.id)}
                                        title="Revocar invitación"
                                        className="p-1 rounded text-veyra-subtle hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <span className="flex-1 min-w-0 text-[11px] text-veyra-muted font-mono truncate select-all">
                                    {joinUrl}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(joinUrl, `url-${inv.id}`, 'Enlace')}
                                    className={cn(
                                      'px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer shrink-0 transition-colors',
                                      isUrlCopied
                                        ? 'bg-emerald-500/15 text-emerald-400'
                                        : 'text-accent hover:bg-accent/12'
                                    )}
                                  >
                                    {isUrlCopied ? (
                                      <Check className="w-3 h-3" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                    <span>{isUrlCopied ? 'Copiado' : 'Copiar'}</span>
                                  </button>
                                </div>

                                <div className="flex items-center gap-2 text-[10.5px] text-veyra-subtle">
                                  <span>{formatExpiry(inv.expires_at)}</span>
                                  <span>•</span>
                                  <span>
                                    {inv.max_uses !== null && inv.max_uses !== undefined
                                      ? `${inv.uses_count ?? 0} / ${inv.max_uses} ${inv.max_uses === 1 ? 'uso' : 'usos'}`
                                      : inv.uses_count > 0
                                        ? `${inv.uses_count} ${inv.uses_count === 1 ? 'uso' : 'usos'} (ilimitado)`
                                        : 'Usos ilimitados'}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </>
                ) : (
                  <div className="space-y-4 py-1">
                    {(() => {
                      const myMembership = collaborators.find(
                        (m) => m.member_id === effectiveUserId
                      );
                      const myRole = myMembership?.role;
                      return (
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-md bg-accent/12 text-accent flex items-center justify-center shrink-0">
                            <Shield className="w-4 h-4" />
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-veyra-text font-semibold text-xs">
                                Acceso de colaborador
                              </p>
                              {myRole && (
                                <span
                                  className={cn(
                                    'px-1.5 py-0.5 rounded text-[10px] font-semibold',
                                    myRole === 'editor'
                                      ? 'bg-emerald-500/12 text-emerald-400'
                                      : 'bg-blue-500/12 text-blue-400'
                                  )}
                                >
                                  Tu rol: {myRole === 'editor' ? 'Editor' : 'Lector'}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-veyra-muted leading-relaxed">
                              Solo el propietario puede generar o revocar enlaces de invitación.
                            </p>
                          </div>
                        </div>
                      );
                    })()}

                    {!confirmLeave ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmLeave(true)}
                        className="w-full"
                      >
                        <LogOut className="w-3.5 h-3.5 text-red-400" />
                        <span>Abandonar recurso compartido</span>
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setConfirmLeave(false)}
                          className="flex-1"
                        >
                          Cancelar
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={leaving}
                          onClick={handleLeave}
                          className="flex-1"
                        >
                          Confirmar salida
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: MEMBERS */}
            {activeTab === 'members' && (
              <div className="space-y-3">
                {collaborators.length >= 5 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-veyra-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Buscar miembro..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-md bg-veyra-elevated/60 border border-veyra-border/80 text-xs text-veyra-text placeholder:text-veyra-subtle focus:outline-none focus:border-accent/60"
                    />
                  </div>
                )}

                <div className="divide-y divide-veyra-border/60">
                  {/* Owner Row */}
                  <div className="py-2.5 first:pt-0 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {ownerInfo?.avatar_url ? (
                        <img
                          src={ownerInfo.avatar_url}
                          alt={ownerInfo.name}
                          className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-amber-500/30"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center text-[10.5px] font-semibold shrink-0">
                          {ownerInfo?.name ? (
                            getInitials(ownerInfo.name)
                          ) : (
                            <Crown className="w-3.5 h-3.5" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-veyra-text truncate">
                            {ownerInfo?.name || (isOwner ? 'Tú' : 'Propietario')}
                          </p>
                          {isOwner && (
                            <span className="px-1 py-0.2 rounded bg-accent/15 text-accent text-[9.5px] font-semibold shrink-0">
                              Tú
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-veyra-muted truncate">
                          {ownerInfo?.email || 'Control total del recurso'}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/12 text-amber-400 text-[10px] font-semibold shrink-0">
                      <Crown className="w-2.5 h-2.5" />
                      <span>Propietario</span>
                    </span>
                  </div>

                  {collaborators.length === 0 ? (
                    <div className="py-8 text-center space-y-1.5">
                      <Users className="w-5 h-5 text-veyra-subtle mx-auto" />
                      <p className="font-medium text-veyra-text text-xs">
                        Aún no hay colaboradores
                      </p>
                      <p className="text-[11px] text-veyra-muted">
                        Quienes acepten tu enlace aparecerán aquí.
                      </p>
                    </div>
                  ) : filteredCollaborators.length === 0 ? (
                    <p className="text-center text-veyra-muted py-6 text-[11px]">
                      No se encontraron miembros con &ldquo;{memberSearch}&rdquo;.
                    </p>
                  ) : (
                    filteredCollaborators.map((m) => {
                      const isSelf = Boolean(effectiveUserId && m.member_id === effectiveUserId);
                      const isBusy = updatingMemberId === m.collaboration_id;
                      const isConfirmingRemove = confirmRemoveId === m.collaboration_id;

                      return (
                        <div key={m.collaboration_id} className="py-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={cn(
                                  'w-7 h-7 rounded-full flex items-center justify-center text-[10.5px] font-semibold shrink-0',
                                  getAvatarTone(m.member_id || m.name)
                                )}
                              >
                                {getInitials(m.name)}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="font-semibold text-veyra-text truncate">{m.name}</p>
                                  {isSelf && (
                                    <span className="px-1 py-0.2 rounded bg-accent/15 text-accent text-[9.5px] font-semibold shrink-0">
                                      Tú
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10.5px] text-veyra-muted truncate">
                                  {m.email ||
                                    (m.joined_at
                                      ? `Se unió ${formatRelativeTime(m.joined_at).toLowerCase()}`
                                      : 'Colaborador')}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {isOwner ? (
                                <>
                                  <div className="inline-flex p-0.5 rounded bg-veyra-elevated/80">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleRoleChange(m, 'editor')}
                                      className={cn(
                                        'px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer',
                                        m.role === 'editor'
                                          ? 'bg-emerald-500/18 text-emerald-400 font-semibold'
                                          : 'text-veyra-muted hover:text-veyra-text'
                                      )}
                                    >
                                      Editor
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleRoleChange(m, 'viewer')}
                                      className={cn(
                                        'px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer',
                                        m.role === 'viewer'
                                          ? 'bg-blue-500/18 text-blue-400 font-semibold'
                                          : 'text-veyra-muted hover:text-veyra-text'
                                      )}
                                    >
                                      Lector
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      setConfirmRemoveId(
                                        isConfirmingRemove ? null : m.collaboration_id
                                      )
                                    }
                                    title="Quitar acceso"
                                    className={cn(
                                      'p-1 rounded transition-colors cursor-pointer',
                                      isConfirmingRemove
                                        ? 'text-red-400 bg-red-500/15'
                                        : 'text-veyra-subtle hover:text-red-400 hover:bg-red-500/10'
                                    )}
                                  >
                                    {isBusy ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </>
                              ) : (
                                <span
                                  className={cn(
                                    'px-2 py-0.5 rounded text-[10.5px] font-semibold',
                                    m.role === 'editor'
                                      ? 'bg-emerald-500/12 text-emerald-400'
                                      : 'bg-blue-500/12 text-blue-400'
                                  )}
                                >
                                  {m.role === 'editor' ? 'Editor' : 'Lector'}
                                </span>
                              )}
                            </div>
                          </div>

                          {isConfirmingRemove && isOwner && (
                            <div className="flex items-center justify-between gap-2 pl-9 pt-1">
                              <span className="text-[11px] text-veyra-muted">
                                ¿Quitar acceso a {m.name}?
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmRemoveId(null)}
                                  className="px-2 py-0.5 rounded text-[10.5px] font-medium text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRemoveMember(m)}
                                  className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-red-500/15 text-red-400 hover:bg-red-500/25 cursor-pointer"
                                >
                                  Quitar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {!isOwner && (
                  <div className="pt-2">
                    {!confirmLeave ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmLeave(true)}
                        className="w-full"
                      >
                        <LogOut className="w-3.5 h-3.5 text-red-400" />
                        <span>Abandonar este recurso</span>
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setConfirmLeave(false)}
                          className="flex-1"
                        >
                          Cancelar
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={leaving}
                          onClick={handleLeave}
                          className="flex-1"
                        >
                          Confirmar salida
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: ACTIVITY */}
            {activeTab === 'activity' && (
              <div>
                {activities.length === 0 ? (
                  <div className="py-8 text-center space-y-1.5">
                    <Activity className="w-5 h-5 text-veyra-subtle mx-auto" />
                    <p className="font-medium text-veyra-text text-xs">
                      Sin actividad reciente
                    </p>
                    <p className="text-[11px] text-veyra-muted">
                      Los cambios y colaboraciones aparecerán aquí.
                    </p>
                  </div>
                ) : (
                  <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-veyra-border/70">
                    {activities.map((act) => {
                      const actionMeta = ACTION_META[act.action] || {
                        label: act.action,
                        icon: Activity,
                        toneClass: 'bg-veyra-elevated text-veyra-muted',
                      };
                      const ActionIcon = actionMeta.icon;
                      return (
                        <div key={act.id} className="relative flex items-start justify-between gap-2">
                          <div
                            className={cn(
                              'absolute -left-5 top-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ring-2 ring-veyra-canvas',
                              actionMeta.toneClass
                            )}
                          >
                            <ActionIcon className="w-2.5 h-2.5" />
                          </div>
                          <div className="min-w-0 flex-1 pl-1.5">
                            <p className="text-veyra-text leading-snug">
                              <span className="font-semibold">
                                {act.actor_name || 'Colaborador'}
                              </span>{' '}
                              <span className="text-veyra-muted">{actionMeta.label}</span>
                              {act.item_title ? (
                                <span className="font-medium text-veyra-text">
                                  {' '}
                                  &ldquo;{act.item_title}&rdquo;
                                </span>
                              ) : null}
                            </p>
                            {act.details && (
                              <p className="text-[10.5px] text-veyra-muted mt-0.5 truncate">
                                {act.details}
                              </p>
                            )}
                          </div>
                          {act.created_at && (
                            <span
                              title={new Date(act.created_at).toLocaleString()}
                              className="text-[10px] text-veyra-subtle shrink-0 mt-0.5"
                            >
                              {formatRelativeTime(act.created_at)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );

  return layout === 'overlay' ? createPortal(panelContent, document.body) : panelContent;
};
