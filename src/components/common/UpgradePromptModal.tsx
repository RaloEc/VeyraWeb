import React, { useEffect, useState } from 'react';
import { Check, Crown, Sparkles, X } from 'lucide-react';
import { toast } from '../../lib/toast';
import type { UpgradePromptOptions } from '../../lib/subscriptionGuards';

export interface UpgradePromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  options: UpgradePromptOptions;
  onRequestBeta?: (feature?: string) => void;
}

const PRO_HIGHLIGHTS = [
  '400 créditos diarios de IA, edición completa de documento y multimodal sin tope mensual',
  '300 MiB en la nube + adjuntos de Google Drive ilimitados',
  'Recursos compartidos ilimitados y hasta 50 colaboradores por recurso',
  'Todos los colores de acento, PDF limpio sin marca, fórmulas en tablas y Pomodoro Sync',
];

export const UpgradePromptModal: React.FC<UpgradePromptModalProps> = ({
  isOpen,
  onClose,
  options,
  onRequestBeta,
}) => {
  const [requested, setRequested] = useState(false);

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

  if (!isOpen) return null;

  const title = options.title || 'Desbloquea Veyra Pro';
  const description =
    options.description ||
    'Pasa a Veyra Pro para ampliar tus límites diarios, desbloquear herramientas avanzadas y trabajar sin interrupciones.';

  const handleRequestBeta = () => {
    setRequested(true);
    onRequestBeta?.(options.feature);
    toast.success('Solicitud de acceso beta registrada. Te avisaremos al activar Veyra Pro.');
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="veyra-upgrade-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-veyra-border bg-veyra-surface shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="px-5 py-4 border-b border-veyra-border bg-gradient-to-r from-amber-500/10 via-accent/10 to-transparent flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id="veyra-upgrade-title" className="text-base font-bold text-veyra-text">
                  {title}
                </h3>
              </div>
              {options.usageLabel && (
                <p className="text-[11px] font-medium text-amber-600 dark:text-amber-300 mt-0.5">
                  Uso actual: {options.usageLabel}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-veyra-muted leading-relaxed">{description}</p>

          <div className="rounded-xl border border-veyra-border bg-veyra-card/70 p-3.5 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-veyra-muted flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Incluye con Veyra Pro</span>
            </p>
            <ul className="space-y-2">
              {PRO_HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs text-veyra-text">
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-veyra-border text-xs font-medium text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer"
            >
              Seguir en Free
            </button>
            <button
              type="button"
              onClick={handleRequestBeta}
              disabled={requested}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:bg-accent/90 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>{requested ? 'Solicitud enviada' : 'Próximamente · Solicitar acceso beta'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
