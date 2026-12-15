import { supabase } from './supabase';
import { trackUsage } from '../services/telemetryService';
import type { Database } from '../types/database';

export type CollabTargetType = 'note' | 'folder' | 'reminder' | 'event';
export type CollabRole = 'editor' | 'viewer';
export type ResourceUserRole = 'owner' | 'editor' | 'viewer';
export type SubscriptionTier = 'free' | 'premium';
export type CollaborationAction =
  | 'completed'
  | 'uncompleted'
  | 'snoozed'
  | 'edited'
  | 'added'
  | 'deleted';

export const COLLABORATOR_LIMITS: Record<SubscriptionTier, Record<CollabTargetType, number>> = {
  free: {
    reminder: 5,
    event: 10,
    note: 5,
    folder: 5,
  },
  premium: {
    reminder: 30,
    event: 50,
    note: 50,
    folder: 50,
  },
};

export const FREE_MAX_SHARED_RESOURCES = 5;

export type CollaborationLimitCode =
  | 'COLLABORATOR_LIMIT_EXCEEDED'
  | 'SHARED_RESOURCES_LIMIT_EXCEEDED';

export class CollaborationLimitError extends Error {
  readonly code: CollaborationLimitCode;

  constructor(message: string, code: CollaborationLimitCode) {
    super(message);
    this.name = 'CollaborationLimitError';
    this.code = code;
  }
}

export function getCollaboratorLimit(
  targetType: CollabTargetType,
  tier: SubscriptionTier = 'free'
): number {
  return COLLABORATOR_LIMITS[tier]?.[targetType] ?? COLLABORATOR_LIMITS.free[targetType];
}

export type ShareInvitation = Database['public']['Tables']['share_invitations']['Row'];
export type CollaborationActivity = Database['public']['Tables']['collaboration_activity']['Row'];

export interface CollaboratorMember {
  collaboration_id: string;
  member_id: string;
  email?: string;
  name: string;
  role: CollabRole;
  joined_at: string | null;
}

export interface ResourceOwnerInfo {
  id: string;
  name: string;
  email?: string;
  avatar_url?: string | null;
}

function extractUserDisplayName(
  user: { email?: string | null; user_metadata?: Record<string, any> },
  fallback = 'Usuario'
): string {
  const customName =
    typeof user.user_metadata?.settings?.userName === 'string'
      ? user.user_metadata.settings.userName.trim()
      : '';
  return (
    customName ||
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    (user.email ? user.email.split('@')[0] : fallback)
  );
}

async function resolveActorName(): Promise<{ userId: string; actorName: string } | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  return { userId: user.id, actorName: extractUserDisplayName(user, 'Usuario') };
}

export const CollaborationService = {
  async resolveUserTier(userId: string): Promise<SubscriptionTier> {
    if (!userId) return 'free';
    try {
      const { data } = await supabase
        .from('profiles')
        .select('is_premium')
        .eq('id', userId)
        .maybeSingle();
      return data?.is_premium ? 'premium' : 'free';
    } catch {
      return 'free';
    }
  },

  async getCollaboratorCount(
    targetType: CollabTargetType,
    targetId: string
  ): Promise<number> {
    try {
      const { count, error } = await supabase
        .from('collaborations')
        .select('id', { count: 'exact', head: true })
        .eq('target_type', targetType)
        .eq('target_id', targetId);
      if (error || typeof count !== 'number') return 0;
      return count;
    } catch {
      return 0;
    }
  },

  async createInvitation(
    targetType: CollabTargetType,
    targetId: string,
    targetName: string,
    role: CollabRole = targetType === 'reminder' ? 'viewer' : 'editor',
    isPublicMembers = true,
    options?: {
      expiresInHours?: number | null;
      maxUses?: number | null;
      shareMode?: 'collab' | 'copy';
    }
  ): Promise<{ invitation: ShareInvitation; inviteUrl: string }> {
    const actor = await resolveActorName();
    if (!actor) {
      throw new Error('Debes iniciar sesión para compartir recursos');
    }

    const shareMode = options?.shareMode ?? 'collab';
    const [tier, currentCount] = await Promise.all([
      this.resolveUserTier(actor.userId),
      this.getCollaboratorCount(targetType, targetId),
    ]);
    const limit = getCollaboratorLimit(targetType, tier);
    if (shareMode === 'collab' && currentCount >= limit) {
      const resourceLabel = targetType === 'reminder' ? 'recordatorio' : 'recurso';
      throw new CollaborationLimitError(
        `Has alcanzado el límite de ${limit} personas para este ${resourceLabel}.`,
        'COLLABORATOR_LIMIT_EXCEEDED',
      );
    }

    const payload: Database['public']['Tables']['share_invitations']['Insert'] & {
      share_mode?: 'collab' | 'copy';
    } = {
      owner_id: actor.userId,
      target_type: targetType,
      target_id: targetId,
      target_name: targetName,
      role,
      is_public_members: isPublicMembers,
      status: 'pending',
      share_mode: shareMode,
      ...(options?.expiresInHours === null
        ? { expires_at: null }
        : typeof options?.expiresInHours === 'number' && options.expiresInHours > 0
          ? { expires_at: new Date(Date.now() + options.expiresInHours * 3600 * 1000).toISOString() }
          : {}),
      max_uses:
        typeof options?.maxUses === 'number' && options.maxUses > 0 ? options.maxUses : null,
    };

    const { data, error } = await supabase
      .from('share_invitations')
      .insert(payload as Database['public']['Tables']['share_invitations']['Insert'])
      .select('*')
      .single();

    if (error || !data) {
      const msg = error?.message || '';
      if (msg.includes('SHARED_RESOURCES_LIMIT_EXCEEDED')) {
        throw new CollaborationLimitError(
          `Has alcanzado el límite de ${FREE_MAX_SHARED_RESOURCES} recursos compartidos activos en el plan Free.`,
          'SHARED_RESOURCES_LIMIT_EXCEEDED',
        );
      }
      if (msg.includes('COLLABORATOR_LIMIT_EXCEEDED')) {
        throw new CollaborationLimitError(
          `Has alcanzado el límite de ${limit} colaboradores para este recurso.`,
          'COLLABORATOR_LIMIT_EXCEEDED',
        );
      }
      throw new Error(error?.message || 'No se pudo crear la invitación');
    }

    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://veyra-lake.vercel.app';
    const inviteUrl = `${origin}/join?code=${data.invite_code}`;

    this.logActivity(
      targetType,
      targetId,
      'added',
      targetName,
      `${actor.actorName} compartió este elemento`
    ).catch(() => {});

    trackUsage('collaboration', 'share');
    return { invitation: data, inviteUrl };
  },

  async getActiveInvitations(
    targetType: CollabTargetType,
    targetId: string
  ): Promise<ShareInvitation[]> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('share_invitations')
      .select('*')
      .eq('owner_id', user.id)
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    const now = Date.now();
    return data.filter((inv) => {
      const notExpired = !inv.expires_at || new Date(inv.expires_at).getTime() > now;
      const hasUsesLeft =
        inv.max_uses === null || inv.max_uses === undefined || (inv.uses_count ?? 0) < inv.max_uses;
      return notExpired && hasUsesLeft;
    });
  },

  async revokeInvitation(invitationId: string): Promise<boolean> {
    const { error } = await supabase
      .from('share_invitations')
      .update({ status: 'revoked' })
      .eq('id', invitationId);

    if (error) {
      throw new Error(error.message || 'No se pudo revocar la invitación');
    }
    return true;
  },

  async getOwnerInfo(
    targetType: CollabTargetType,
    targetId: string,
    ownerId?: string | null
  ): Promise<ResourceOwnerInfo | null> {
    try {
      const { data, error } = await (supabase as any).rpc('get_resource_owner_info', {
        p_target_type: targetType,
        p_target_id: targetId,
        p_owner_id: ownerId || null,
      });

      if (!error && data && typeof data === 'object' && data.id) {
        return {
          id: String(data.id),
          name: String(data.name || 'Propietario'),
          email: data.email ? String(data.email) : undefined,
          avatar_url: data.avatar_url ? String(data.avatar_url) : null,
        };
      }
    } catch {
      // Fallback below
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user && (!ownerId || user.id === ownerId)) {
        const displayName = extractUserDisplayName(user, 'Propietario');
        return {
          id: user.id,
          name: displayName,
          email: user.email || undefined,
          avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture || null,
        };
      }
    } catch {
      // ignore
    }

    return null;
  },

  async getCollaborators(
    targetType: CollabTargetType,
    targetId: string
  ): Promise<CollaboratorMember[]> {
    const { data: collabs, error } = await supabase
      .from('collaborations')
      .select('id, target_type, target_id, owner_id, member_id, role, joined_at')
      .eq('target_type', targetType)
      .eq('target_id', targetId);

    if (error || !collabs || collabs.length === 0) return [];

    const memberIds = collabs.map((c) => c.member_id);
    const nameMap = new Map<string, string>();
    const emailMap = new Map<string, string>();

    try {
      const { data: activities } = await supabase
        .from('collaboration_activity')
        .select('actor_id, actor_name')
        .in('actor_id', memberIds)
        .not('actor_name', 'is', null)
        .order('created_at', { ascending: false })
        .limit(100);

      if (activities) {
        for (const act of activities) {
          if (act.actor_name && !nameMap.has(act.actor_id)) {
            nameMap.set(act.actor_id, act.actor_name);
            if (act.actor_name.includes('@') && !emailMap.has(act.actor_id)) {
              emailMap.set(act.actor_id, act.actor_name);
            }
          }
        }
      }
    } catch {
      // non-critical
    }

    try {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, email')
        .in('id', memberIds);

      if (profiles) {
        for (const p of profiles) {
          if (p.email) emailMap.set(p.id, p.email);
        }
      }
    } catch {
      // RLS may limit profile reads
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user && memberIds.includes(user.id)) {
      const myName = extractUserDisplayName(user);
      if (myName) nameMap.set(user.id, myName);
      if (user.email) emailMap.set(user.id, user.email);
    }

    return collabs.map((c) => {
      const rawName = nameMap.get(c.member_id);
      const email = emailMap.get(c.member_id);
      let displayName = rawName;
      if (displayName && displayName.includes('@')) {
        const prefix = displayName.split('@')[0];
        displayName = prefix.charAt(0).toUpperCase() + prefix.slice(1);
      }
      if (!displayName && email && email.includes('@')) {
        const prefix = email.split('@')[0];
        displayName = prefix.charAt(0).toUpperCase() + prefix.slice(1);
      }
      if (!displayName) displayName = 'Colaborador';

      return {
        collaboration_id: c.id,
        member_id: c.member_id,
        email,
        name: displayName,
        role: (c.role as CollabRole) || 'editor',
        joined_at: c.joined_at,
      };
    });
  },

  async updateRole(
    collaborationId: string,
    role: CollabRole,
    options?: {
      targetType?: CollabTargetType;
      targetId?: string;
      memberId?: string;
    }
  ): Promise<boolean> {
    let updated = false;

    if (collaborationId) {
      const res = await supabase
        .from('collaborations')
        .update({ role })
        .eq('id', collaborationId)
        .select('id');
      if (!res.error && res.data && res.data.length > 0) {
        updated = true;
      }
    }

    if (!updated && collaborationId) {
      const { error: rpcErr } = await supabase.rpc('update_collaboration_role', {
        p_collaboration_id: collaborationId,
        p_role: role,
      });
      if (!rpcErr) updated = true;
    }

    if (!updated && options?.targetType && options?.targetId && options?.memberId) {
      const { error: rpcErr2 } = await supabase.rpc('update_collaboration_role_by_member', {
        p_target_type: options.targetType,
        p_target_id: options.targetId,
        p_member_id: options.memberId,
        p_role: role,
      });
      if (!rpcErr2) updated = true;
    }

    if (!updated) {
      throw new Error('No se pudo actualizar el rol del colaborador');
    }

    return true;
  },

  async revokeAccess(collaborationId: string): Promise<boolean> {
    const { error } = await supabase
      .from('collaborations')
      .delete()
      .eq('id', collaborationId);

    if (error) {
      throw new Error(error.message || 'No se pudo revocar el acceso');
    }
    return true;
  },

  async leaveCollaboration(targetType: CollabTargetType, targetId: string): Promise<boolean> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('No autenticado');

    const { error } = await supabase
      .from('collaborations')
      .delete()
      .match({ target_type: targetType, target_id: targetId, member_id: user.id });

    if (error) {
      throw new Error(error.message || 'No se pudo abandonar el recurso compartido');
    }
    return true;
  },

  async logActivity(
    targetType: CollabTargetType,
    targetId: string,
    action: CollaborationAction,
    itemTitle?: string,
    details?: string
  ): Promise<void> {
    const actor = await resolveActorName();
    if (!actor) return;

    try {
      await supabase.from('collaboration_activity').insert({
        target_type: targetType,
        target_id: targetId,
        actor_id: actor.userId,
        actor_name: actor.actorName,
        action,
        item_title: itemTitle || null,
        details: details || null,
      });
    } catch (err) {
      console.warn('[CollaborationService] Error logging activity:', err);
    }
  },

  async getActivity(
    targetType: CollabTargetType,
    targetId: string,
    limit = 30
  ): Promise<CollaborationActivity[]> {
    const { data, error } = await supabase
      .from('collaboration_activity')
      .select('*')
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error || !data) return [];
    return data;
  },

  async notifyChange(params: {
    targetType: CollabTargetType;
    targetId: string;
    action: CollaborationAction;
    itemTitle: string;
    details?: string;
    skipActivityLog?: boolean;
  }): Promise<void> {
    try {
      const actor = await resolveActorName();
      if (!actor) return;

      await supabase.functions.invoke('collab-notify', {
        body: {
          targetType: params.targetType,
          targetId: params.targetId,
          actorId: actor.userId,
          actorName: actor.actorName,
          action: params.action,
          itemTitle: params.itemTitle,
          details: params.details,
          skipActivityLog: Boolean(params.skipActivityLog),
        },
      });
    } catch (err) {
      console.warn('[CollaborationService] Error invoking collab-notify:', err);
    }
  },

  async getUserRoleForResource(
    targetType: CollabTargetType,
    targetId: string,
    ownerId?: string | null,
    currentUserId?: string | null
  ): Promise<ResourceUserRole> {
    if (!currentUserId) return 'viewer';
    if (ownerId && ownerId === currentUserId) return 'owner';

    try {
      const { data: directCollab } = await supabase
        .from('collaborations')
        .select('owner_id, role')
        .eq('target_type', targetType)
        .eq('target_id', targetId)
        .eq('member_id', currentUserId)
        .maybeSingle();

      if (directCollab) {
        if (directCollab.owner_id === currentUserId) return 'owner';
        return directCollab.role === 'viewer' ? 'viewer' : 'editor';
      }

      if (targetType === 'note') {
        const { data: noteRow } = await supabase
          .from('notes')
          .select('user_id, folder_id')
          .eq('id', targetId)
          .maybeSingle();

        if (noteRow?.user_id === currentUserId) return 'owner';

        if (noteRow?.folder_id) {
          const { data: folderCollab } = await supabase
            .from('collaborations')
            .select('owner_id, role')
            .eq('target_type', 'folder')
            .eq('target_id', noteRow.folder_id)
            .eq('member_id', currentUserId)
            .maybeSingle();

          if (folderCollab) {
            if (folderCollab.owner_id === currentUserId) return 'owner';
            return folderCollab.role === 'viewer' ? 'viewer' : 'editor';
          }
        }
      }
    } catch (err) {
      console.warn('[CollaborationService] Error checking resource role:', err);
    }

    return ownerId ? 'viewer' : 'owner';
  },
};
