import React, { useState } from 'react';
import {
  KeyRound,
  ClipboardPaste,
  ArrowRight,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { toast } from '../../../../lib/toast';
import { WidgetCard } from '../WidgetCard';
import { cn } from '../../../../lib/utils';

interface JoinWithCodeWidgetProps {
  compact?: boolean;
  onJoinedResource?: (result: {
    targetType?: string;
    targetId?: string;
    targetName?: string;
    isBatch?: boolean;
  }) => Promise<void> | void;
}

function extractInviteCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('code=')) {
    const match = trimmed.match(/[?&]code=([a-zA-Z0-9_-]+)/);
    if (match?.[1]) return match[1].trim().toLowerCase();
  }
  return trimmed.toLowerCase();
}

function getResourceLabel(targetType?: string): string {
  switch (targetType) {
    case 'note':
      return 'nota';
    case 'folder':
      return 'carpeta';
    case 'event':
      return 'evento';
    case 'reminder':
      return 'recordatorio';
    default:
      return 'recurso';
  }
}

export const JoinWithCodeWidget: React.FC<JoinWithCodeWidgetProps> = ({
  compact = false,
  onJoinedResource,
}) => {
  const [rawCode, setRawCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitCode = async (valueToSubmit: string) => {
    const cleanCode = extractInviteCode(valueToSubmit);
    if (!cleanCode) {
      setErrorMsg('Ingresa o pega un código de invitación.');
      return;
    }

    setIsJoining(true);
    setErrorMsg(null);

    try {
      const { data, error } = await supabase.rpc('accept_share_invitation', {
        p_invite_code: cleanCode,
      });

      if (error) {
        const message = error.message || 'No se pudo unir con ese código';
        setErrorMsg(message);
        toast.error(message);
        return;
      }

      const payload = (data || {}) as {
        target_type?: string;
        target_id?: string;
        target_name?: string;
        is_batch?: boolean;
        share_mode?: 'collab' | 'copy';
      };

      const label = getResourceLabel(payload.target_type);
      const isCopy = payload.share_mode === 'copy';
      toast.success(
        isCopy
          ? payload.target_name
            ? `Copia independiente guardada: "${payload.target_name}"`
            : `Copia independiente de ${label} guardada`
          : payload.target_name
            ? `Te uniste a ${label}: "${payload.target_name}"`
            : `Te uniste al ${label} compartido`
      );

      setRawCode('');
      setErrorMsg(null);

      await onJoinedResource?.({
        targetType: payload.target_type,
        targetId: payload.target_id,
        targetName: payload.target_name,
        isBatch: Boolean(payload.is_batch),
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Error inesperado al validar el código';
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setIsJoining(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isJoining) return;
    void submitCode(rawCode);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text?.trim()) {
        toast.info('El portapapeles está vacío');
        return;
      }
      const extracted = extractInviteCode(text);
      setRawCode(extracted);
      setErrorMsg(null);
    } catch {
      toast.error('No se pudo leer el portapapeles');
    }
  };

  if (compact) {
    return (
      <form onSubmit={handleSubmit} className="w-full md:w-[310px] lg:w-[330px]">
        <div
          className={cn(
            'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-colors',
            'bg-white/90 dark:bg-veyra-card/80 [.amoled_&]:bg-black',
            'border-black/[0.08] dark:border-veyra-border [.amoled_&]:border-white/[0.12]',
            'focus-within:border-accent/70 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none'
          )}
        >
          <KeyRound className="w-3.5 h-3.5 text-veyra-muted shrink-0" />
          <input
            type="text"
            value={rawCode}
            onChange={(e) => {
              setRawCode(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Unirse con código..."
            disabled={isJoining}
            aria-label="Código o enlace de invitación"
            className="flex-1 min-w-0 bg-transparent text-xs text-veyra-text placeholder:text-veyra-subtle font-mono focus:outline-none disabled:opacity-60"
          />

          <button
            type="button"
            onClick={handlePaste}
            disabled={isJoining}
            title="Pegar del portapapeles"
            aria-label="Pegar código del portapapeles"
            className="p-1 rounded-md text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
          </button>

          <button
            type="submit"
            disabled={isJoining || !rawCode.trim()}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer shrink-0',
              rawCode.trim()
                ? 'bg-accent text-white dark:text-[#0E0F11] hover:opacity-90'
                : 'bg-veyra-elevated [.amoled_&]:bg-white/[0.06] text-veyra-subtle cursor-not-allowed opacity-60'
            )}
          >
            {isJoining ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <ArrowRight className="w-3 h-3" />
            )}
            <span>{isJoining ? 'Uniendo...' : 'Unirse'}</span>
          </button>
        </div>

        {errorMsg && (
          <p className="flex items-center gap-1 text-[11px] text-red-400 mt-1 px-1">
            <AlertCircle className="w-3 h-3 shrink-0" />
            <span className="truncate">{errorMsg}</span>
          </p>
        )}
      </form>
    );
  }

  return (
    <WidgetCard
      title="Unirse con código"
      subtitle="Notas, eventos y recordatorios"
      icon={<KeyRound className="w-3.5 h-3.5" />}
      iconClassName="text-veyra-muted"
    >
      <form onSubmit={handleSubmit} className="space-y-1.5">
        <div className="flex items-center gap-2 border-b border-veyra-border/80 focus-within:border-accent/70 pb-2 transition-colors">
          <input
            type="text"
            value={rawCode}
            onChange={(e) => {
              setRawCode(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Pega el código o enlace de invitación..."
            disabled={isJoining}
            aria-label="Código o enlace de invitación"
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-veyra-text placeholder:text-veyra-subtle font-mono focus:outline-none disabled:opacity-60"
          />

          <button
            type="button"
            onClick={handlePaste}
            disabled={isJoining}
            title="Pegar del portapapeles"
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pegar</span>
          </button>

          <button
            type="submit"
            disabled={isJoining || !rawCode.trim()}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer shrink-0',
              rawCode.trim()
                ? 'bg-accent text-white dark:text-[#0E0F11] hover:opacity-90'
                : 'bg-veyra-elevated text-veyra-subtle cursor-not-allowed opacity-60'
            )}
          >
            {isJoining ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ArrowRight className="w-3.5 h-3.5" />
            )}
            <span>{isJoining ? 'Uniendo...' : 'Unirse'}</span>
          </button>
        </div>

        {errorMsg && (
          <p className="flex items-center gap-1.5 text-[11px] text-red-400 pt-0.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </p>
        )}
      </form>
    </WidgetCard>
  );
};
