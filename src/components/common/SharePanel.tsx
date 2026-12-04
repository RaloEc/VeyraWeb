import React, { useState, useEffect, useCallback } from 'react';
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
  Sparkles,
  CheckCircle2,
  RotateCcw,
  Clock,
  UserPlus,
} from 'lucide-react';
import { Button } from './Button';
import { cn } from '../../lib/utils';
import { toast } from '../../lib/toast';
import { supabase } from '../../lib/supabase';
import {
  CollaborationService,
  getCollaboratorLimit,
  type CollabRole,
  type CollabTargetType,
  type CollaboratorMember,
  type CollaborationActivity,
  type ShareInvitation,
} from '../../lib/collaborationService';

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
  { label: string; icon: React.ComponentType<{ className?: string }>; badgeClass: string }
> = {
  note: {
    label: 'Nota',
    icon: FileText,
    badgeClass: 'bg-blue-500/12 text-blue-400 border-blue-500/20',
  },
  folder: {
    label: 'Carpeta',
    icon: Folder,
    badgeClass: 'bg-amber-500/12 text-amber-400 border-amber-500/20',
  },
  reminder: {
    label: 'Recordatorio',
    icon: Bell,
    badgeClass: 'bg-violet-500/12 text-violet-400 border-violet-500/20',
  },
  event: {
    label: 'Evento',
    icon: Calendar,
    badgeClass: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/20',
  },
};

const ACTION_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }>; toneClass: string }
> = {
  added: {
    label: 'compartió o se unió',
    icon: UserPlus,
    toneClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
  },
  edited: {
    label: 'editó',
    icon: Edit3,
    toneClass: 'bg-blue-500/15 text-blue-400 border-blue-500/25',
  },
  completed: {
    label: 'completó',
    icon: CheckCircle2,
    toneClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
  },
  uncompleted: {
    label: 'reactivó',
    icon: RotateCcw,
    toneClass: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
  },
  snoozed: {
    label: 'pospuso',
    icon: Clock,
    toneClass: 'bg-violet-500/15 text-violet-400 border-violet-500/25',
  },
  deleted: {
    label: 'eliminó',
    icon: Trash2,
    toneClass: 'bg-red-500/15 text-red-400 border-red-500/25',
  },
};

const AVATAR_TONES = [
  'bg-blue-500/18 text-blue-400 border-blue-500/25',
  'bg-emerald-500/18 text-emerald-400 border-emerald-500/25',
  'bg-violet-500/18 text-violet-400 border-violet-500/25',
  'bg-amber-500/18 text-amber-400 border-amber-500/25',
  'bg-rose-500/18 text-rose-400 border-rose-500/25',
  'bg-cyan-500/18 text-cyan-400 border-cyan-500/25',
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
  const [activeTab, setActiveTab] = useState<ShareTab>('link');
  const [selectedRole, setSelectedRole] = useState<CollabRole>(
    targetType === 'reminder' ? 'viewer' : 'editor'
  );
  const [invitations, setInvitations] = useState<ShareInvitation[]>([]);
  const [collaborators, setCollaborators] = useState<CollaboratorMember[]>([]);
  const [activities, setActivities] = useState<CollaborationActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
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

  const effectiveUserId = currentUserId || resolvedUserId;
  const isOwner = !ownerId || !effectiveUserId || ownerId === effectiveUserId;
  const isLimitReached = collaborators.length >= maxCollaborators;
  const capacityPct = Math.min(100, Math.round((collaborators.length / Math.max(1, maxCollaborators)) * 100));

  const loadAll = useCallback(async () => {
    if (!isOpen || !targetId) return;
    setLoading(true);
    try {
      const limitUserId = ownerId || effectiveUserId;
      const [invs, members, acts, tier] = await Promise.all([
        isOwner ? CollaborationService.getActiveInvitations(targetType, targetId) : Promise.resolve([]),
        CollaborationService.getCollaborators(targetType, targetId),
        CollaborationService.getActivity(targetType, targetId, 30),
        limitUserId ? CollaborationService.resolveUserTier(limitUserId) : Promise.resolve('free' as const),
      ]);
      setInvitations(invs);
      setCollaborators(members);
      setActivities(acts);
      setMaxCollaborators(getCollaboratorLimit(targetType, tier));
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

  const handleCreateInvitation = async () => {
    setCreating(true);
    try {
      const { invitation, inviteUrl } = await CollaborationService.createInvitation(
        targetType,
        targetId,
        targetName || TARGET_META[targetType].label,
        selectedRole,
        true
      );
      setInvitations((prev) => [invitation, ...prev]);
      await handleCopy(inviteUrl, `url-${invitation.id}`, 'Enlace de invitación');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al generar invitación');
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeInvitation = async (id: string) => {
    try {
      await CollaborationService.revokeInvitation(id);
      setInvitations((prev) => prev.filter((inv) => inv.id !== id));
      toast.success('Invitación revocada');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al revocar invitación');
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

  const buildJoinUrl = (code: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://veyra-lake.vercel.app';
    return `${origin}/join?code=${code}`;
  };

  if (!shouldRender || typeof document === 'undefined') return null;

  const meta = TARGET_META[targetType];
  const TargetIcon = meta.icon;
  const isShared = collaborators.length > 0 || invitations.length > 0;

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
                  ? 'translate-x-0 opacity-100 md:w-[380px] md:border-l'
                  : 'translate-x-full opacity-0 pointer-events-none md:translate-x-0 md:w-0 md:border-l-0'
              )
            : cn(
                'fixed inset-0 z-50 md:inset-y-0 md:left-auto md:right-0 md:w-[380px] md:border-l',
                isVisible
                  ? 'translate-x-0 opacity-100'
                  : 'translate-x-full opacity-0 pointer-events-none'
              )
        )}
      >
        <div className="w-full md:w-[380px] h-full flex flex-col shrink-0">
        {/* Header */}
        <header className="px-4 pt-3.5 pb-3.5 border-b border-veyra-border shrink-0 bg-veyra-card">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={cn(
                  'w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5',
                  meta.badgeClass
                )}
              >
                <TargetIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-veyra-muted">
                    Compartir {meta.label}
                  </span>
                  <span className="text-veyra-subtle text-[10px]">•</span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border',
                      isShared
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-veyra-elevated text-veyra-muted border-veyra-border'
                    )}
                  >
                    <span
                      className={cn(
                        'w-1.5 h-1.5 rounded-full',
                        isShared ? 'bg-emerald-400' : 'bg-veyra-subtle'
                      )}
                    />
                    {collaborators.length > 0
                      ? `${collaborators.length + 1} personas`
                      : invitations.length > 0
                        ? 'Con enlace'
                        : 'Privado'}
                  </span>
                </div>
                <h2 className="text-[15px] font-semibold text-veyra-text truncate mt-0.5 leading-snug">
                  {targetName || `${meta.label} sin título`}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              title="Cerrar panel (Esc)"
              className="p-1.5 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Segmented Navigation */}
          <div className="grid grid-cols-3 gap-1 p-1 mt-3.5 rounded-lg bg-veyra-canvas border border-veyra-border">
            <button
              type="button"
              onClick={() => setActiveTab('link')}
              className={cn(
                'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer',
                activeTab === 'link'
                  ? 'bg-veyra-elevated text-veyra-text border border-veyra-border'
                  : 'text-veyra-muted hover:text-veyra-text border border-transparent'
              )}
            >
              <LinkIcon className={cn('w-3.5 h-3.5', activeTab === 'link' && 'text-accent')} />
              <span>Acceso</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('members')}
              className={cn(
                'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer',
                activeTab === 'members'
                  ? 'bg-veyra-elevated text-veyra-text border border-veyra-border'
                  : 'text-veyra-muted hover:text-veyra-text border border-transparent'
              )}
            >
              <Users className={cn('w-3.5 h-3.5', activeTab === 'members' && 'text-accent')} />
              <span>Miembros</span>
              <span
                className={cn(
                  'px-1.5 py-0.2 rounded-full text-[10px] font-semibold',
                  activeTab === 'members'
                    ? 'bg-accent/15 text-accent'
                    : 'bg-veyra-card text-veyra-muted'
                )}
              >
                {collaborators.length + 1}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('activity')}
              className={cn(
                'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer',
                activeTab === 'activity'
                  ? 'bg-veyra-elevated text-veyra-text border border-veyra-border'
                  : 'text-veyra-muted hover:text-veyra-text border border-transparent'
              )}
            >
              <Activity className={cn('w-3.5 h-3.5', activeTab === 'activity' && 'text-accent')} />
              <span>Actividad</span>
              {activities.length > 0 && (
                <span
                  className={cn(
                    'px-1.5 py-0.2 rounded-full text-[10px] font-semibold',
                    activeTab === 'activity'
                      ? 'bg-accent/15 text-accent'
                      : 'bg-veyra-card text-veyra-muted'
                  )}
                >
                  {activities.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 text-xs">
          {/* TAB 1: ACCESS / INVITATIONS */}
          {activeTab === 'link' && (
            <div className="space-y-4">
              {isOwner ? (
                <>
                  {/* Quick Share Builder Card */}
                  <section className="p-3.5 rounded-lg bg-veyra-card border border-veyra-border space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-accent" />
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-veyra-text">
                          Crear invitación
                        </span>
                      </div>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-semibold border',
                          isLimitReached
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-veyra-elevated text-veyra-muted border-veyra-border'
                        )}
                      >
                        {collaborators.length} / {maxCollaborators} personas
                      </span>
                    </div>

                    {/* Capacity progress bar */}
                    <div className="h-1 w-full rounded-full bg-veyra-canvas overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          isLimitReached ? 'bg-amber-400' : 'bg-accent'
                        )}
                        style={{ width: `${capacityPct}%` }}
                      />
                    </div>

                    {/* Role Selection */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRole('editor')}
                        className={cn(
                          'relative flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer',
                          selectedRole === 'editor'
                            ? 'bg-accent/12 border-accent/60 text-veyra-text'
                            : 'bg-veyra-elevated border-veyra-border text-veyra-muted hover:text-veyra-text'
                        )}
                      >
                        <div className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                          <Edit3 className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-xs text-veyra-text">Editor</p>
                          <p className="text-[10.5px] text-veyra-muted leading-tight mt-0.5">
                            Puede ver y editar
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedRole('viewer')}
                        className={cn(
                          'relative flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer',
                          selectedRole === 'viewer'
                            ? 'bg-accent/12 border-accent/60 text-veyra-text'
                            : 'bg-veyra-elevated border-veyra-border text-veyra-muted hover:text-veyra-text'
                        )}
                      >
                        <div className="w-7 h-7 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                          <Eye className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-xs text-veyra-text">Lector</p>
                          <p className="text-[10.5px] text-veyra-muted leading-tight mt-0.5">
                            Solo lectura
                          </p>
                        </div>
                      </button>
                    </div>

                    {isLimitReached && (
                      <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-2">
                        Límite alcanzado ({maxCollaborators} personas). Próximamente podrás ampliarlo con un plan superior.
                      </p>
                    )}

                    <Button
                      type="button"
                      onClick={handleCreateInvitation}
                      loading={creating}
                      disabled={isLimitReached}
                      className="w-full rounded-xl h-9 font-semibold"
                      size="sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Generar y copiar enlace</span>
                    </Button>
                  </section>

                  {/* Active Invitations */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between px-0.5">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-veyra-muted">
                        Enlaces activos ({invitations.length})
                      </h3>
                      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />}
                    </div>

                    {invitations.length === 0 ? (
                      <div className="p-5 rounded-lg border border-dashed border-veyra-border bg-veyra-card text-center space-y-1.5">
                        <div className="w-8 h-8 rounded-full bg-veyra-card border border-veyra-border flex items-center justify-center mx-auto text-veyra-muted">
                          <LinkIcon className="w-3.5 h-3.5" />
                        </div>
                        <p className="font-medium text-veyra-text text-xs">
                          Sin enlaces activos
                        </p>
                        <p className="text-[11px] text-veyra-muted max-w-[260px] mx-auto leading-relaxed">
                          Genera un enlace para invitar colaboradores desde la web o la app móvil.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {invitations.map((inv) => {
                          const joinUrl = buildJoinUrl(inv.invite_code);
                          const isUrlCopied = copiedId === `url-${inv.id}`;
                          const isCodeCopied = copiedId === `code-${inv.id}`;
                          return (
                            <div
                              key={inv.id}
                              className="p-3 rounded-lg bg-veyra-card border border-veyra-border space-y-2.5 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopy(inv.invite_code, `code-${inv.id}`, 'Código')
                                    }
                                    title="Copiar código de invitación"
                                    className="px-2 py-0.5 rounded-md bg-veyra-elevated border border-veyra-border font-mono text-[11px] font-semibold text-accent hover:border-accent/50 transition-colors cursor-pointer flex items-center gap-1"
                                  >
                                    <span>{inv.invite_code}</span>
                                    {isCodeCopied ? (
                                      <Check className="w-2.5 h-2.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-2.5 h-2.5 opacity-60" />
                                    )}
                                  </button>
                                  <span
                                    className={cn(
                                      'px-2 py-0.5 rounded-md text-[10px] font-semibold',
                                      inv.role === 'editor'
                                        ? 'bg-emerald-500/12 text-emerald-400'
                                        : 'bg-blue-500/12 text-blue-400'
                                    )}
                                  >
                                    {inv.role === 'editor' ? 'Editor' : 'Lector'}
                                  </span>
                                  {inv.created_at && (
                                    <span className="text-[10px] text-veyra-subtle">
                                      {formatRelativeTime(inv.created_at)}
                                    </span>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleRevokeInvitation(inv.id)}
                                  title="Revocar invitación"
                                  className="p-1.5 rounded-lg text-veyra-subtle hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <div className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-veyra-canvas border border-veyra-border text-[11px] text-veyra-muted font-mono truncate select-all">
                                  {joinUrl}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(joinUrl, `url-${inv.id}`, 'Enlace')}
                                  className={cn(
                                    'px-2.5 py-1.5 rounded-lg font-medium flex items-center gap-1 cursor-pointer shrink-0 transition-colors',
                                    isUrlCopied
                                      ? 'bg-emerald-500/15 text-emerald-400'
                                      : 'bg-accent/15 hover:bg-accent/25 text-accent'
                                  )}
                                >
                                  {isUrlCopied ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  <span>{isUrlCopied ? 'Copiado' : 'Copiar'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopy(inv.invite_code, `code-${inv.id}`, 'Código')
                                  }
                                  title="Copiar solo código"
                                  className="p-1.5 rounded-lg bg-veyra-elevated hover:bg-veyra-hover border border-veyra-border text-veyra-text cursor-pointer shrink-0 transition-colors"
                                >
                                  {isCodeCopied ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Share2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              ) : (
                <div className="p-4 rounded-xl bg-veyra-card border border-veyra-border space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-accent/15 text-accent flex items-center justify-center shrink-0">
                      <Shield className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-veyra-text font-semibold text-xs">
                        Acceso de colaborador
                      </p>
                      <p className="text-[11px] text-veyra-muted">
                        Solo el propietario puede generar o revocar enlaces.
                      </p>
                    </div>
                  </div>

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
                    <div className="flex items-center gap-2 pt-1">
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
                        size="sm"
                        loading={leaving}
                        onClick={handleLeave}
                        className="flex-1 bg-red-500/90 hover:bg-red-500 text-white"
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
            <div className="space-y-2.5">
              {/* Owner Card */}
              <div className="p-3 rounded-lg bg-veyra-card border border-veyra-border flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-amber-500/15 border border-amber-500/25 text-amber-400 flex items-center justify-center shrink-0">
                    <Crown className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-veyra-text truncate">
                      {isOwner ? 'Tú (Propietario)' : 'Propietario'}
                    </p>
                    <p className="text-[10.5px] text-veyra-muted">Control total del recurso</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/12 text-amber-400 text-[10px] font-semibold shrink-0">
                  Propietario
                </span>
              </div>

              {collaborators.length === 0 ? (
                <div className="p-5 rounded-lg border border-dashed border-veyra-border bg-veyra-card text-center space-y-1.5">
                  <div className="w-8 h-8 rounded-full bg-veyra-card border border-veyra-border flex items-center justify-center mx-auto text-veyra-muted">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                  <p className="font-medium text-veyra-text text-xs">
                    Aún no hay colaboradores
                  </p>
                  <p className="text-[11px] text-veyra-muted">
                    Quienes acepten tu enlace aparecerán aquí.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {collaborators.map((m) => {
                    const isSelf = Boolean(effectiveUserId && m.member_id === effectiveUserId);
                    const isBusy = updatingMemberId === m.collaboration_id;
                    return (
                      <div
                        key={m.collaboration_id}
                        className="p-3 rounded-lg bg-veyra-card border border-veyra-border flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={cn(
                              'w-8 h-8 rounded-full border flex items-center justify-center text-[11px] font-semibold shrink-0',
                              getAvatarTone(m.member_id || m.name)
                            )}
                          >
                            {getInitials(m.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-veyra-text truncate">{m.name}</p>
                              {isSelf && (
                                <span className="px-1.5 py-0.2 rounded bg-accent/15 text-accent text-[9.5px] font-semibold shrink-0">
                                  Tú
                                </span>
                              )}
                            </div>
                            {m.email && (
                              <p className="text-[10.5px] text-veyra-muted truncate">{m.email}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isOwner ? (
                            <>
                              <div className="inline-flex p-0.5 rounded-lg bg-veyra-canvas border border-veyra-border">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRoleChange(m, 'editor')}
                                  className={cn(
                                    'px-2 py-1 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer',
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
                                    'px-2 py-1 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer',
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
                                onClick={() => handleRemoveMember(m)}
                                title="Quitar acceso"
                                className="p-1.5 rounded-lg text-veyra-subtle hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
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
                                'px-2 py-0.5 rounded-md text-[10.5px] font-semibold',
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
                    );
                  })}
                </div>
              )}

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
                        size="sm"
                        loading={leaving}
                        onClick={handleLeave}
                        className="flex-1 bg-red-500/90 hover:bg-red-500 text-white"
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
            <div className="space-y-1">
              {activities.length === 0 ? (
                <div className="p-5 rounded-lg border border-dashed border-veyra-border bg-veyra-card text-center space-y-1.5">
                  <div className="w-8 h-8 rounded-full bg-veyra-card border border-veyra-border flex items-center justify-center mx-auto text-veyra-muted">
                    <Activity className="w-3.5 h-3.5" />
                  </div>
                  <p className="font-medium text-veyra-text text-xs">
                    Sin actividad reciente
                  </p>
                  <p className="text-[11px] text-veyra-muted">
                    Los cambios y colaboraciones aparecerán aquí.
                  </p>
                </div>
              ) : (
                <div className="relative pl-4 space-y-2.5 before:content-[''] before:absolute before:left-[11px] before:top-3 before:bottom-3 before:w-px before:bg-veyra-border">
                  {activities.map((act) => {
                    const actionMeta = ACTION_META[act.action] || {
                      label: act.action,
                      icon: Activity,
                      toneClass: 'bg-veyra-elevated text-veyra-muted border-veyra-border',
                    };
                    const ActionIcon = actionMeta.icon;
                    return (
                      <div key={act.id} className="relative flex items-start gap-2.5 pl-2">
                        <div
                          className={cn(
                            'absolute -left-4 top-1.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0',
                            actionMeta.toneClass
                          )}
                        >
                          <ActionIcon className="w-2.5 h-2.5" />
                        </div>
                        <div className="flex-1 min-w-0 p-2.5 rounded-lg bg-veyra-card border border-veyra-border">
                          <div className="flex items-start justify-between gap-2">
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
                            {act.created_at && (
                              <span
                                title={new Date(act.created_at).toLocaleString()}
                                className="text-[10px] text-veyra-subtle shrink-0 mt-0.5"
                              >
                                {formatRelativeTime(act.created_at)}
                              </span>
                            )}
                          </div>
                          {act.details && (
                            <p className="text-[10.5px] text-veyra-muted mt-1 truncate">
                              {act.details}
                            </p>
                          )}
                        </div>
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
