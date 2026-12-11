import React, { useEffect, useState } from 'react';
import { Check, Crown, ExternalLink, Loader2, X } from 'lucide-react';
import { toast } from '../../lib/toast';
import type { UpgradePromptOptions } from '../../lib/subscriptionGuards';
import { createPolarCheckoutSession, type PolarPlanInterval } from '../../lib/polarBilling';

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
}) => {
  const [selectedPlan, setSelectedPlan] = useState<PolarPlanInterval>('yearly');
  const [loadingCheckout, setLoadingCheckout] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loadingCheckout) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, loadingCheckout]);

  if (!isOpen) return null;

  const rawTitle = options.title || 'Desbloquea Index Pro';
  const title = rawTitle.replace(/Veyra/gi, 'Index');
  const rawDescription =
    options.description ||
    'Pasa a Index Pro para ampliar tus límites diarios, desbloquear herramientas avanzadas y trabajar sin interrupciones.';
  const description = rawDescription.replace(/Veyra/gi, 'Index');

  const handleStartCheckout = async () => {
    setLoadingCheckout(true);
    setErrorMsg(null);
    try {
      const { checkout_url } = await createPolarCheckoutSession(selectedPlan);
      window.location.assign(checkout_url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar el checkout.';
      setErrorMsg(msg);
      toast.error(msg);
      setLoadingCheckout(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={() => {
          if (!loadingCheckout) onClose();
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="index-upgrade-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-veyra-border bg-veyra-card overflow-hidden"
      >
        {/* Header flat opaco */}
        <div className="px-5 py-4 border-b border-veyra-border bg-veyra-elevated flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-accent/12 text-accent flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="index-upgrade-title" className="text-sm font-semibold text-veyra-text truncate">
                {title}
              </h3>
              {options.usageLabel ? (
                <p className="text-[11px] text-veyra-muted truncate mt-0.5">
                  Uso actual: {options.usageLabel}
                </p>
              ) : (
                <p className="text-[11px] text-veyra-muted truncate mt-0.5">
                  Elige tu plan de suscripción
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loadingCheckout}
            className="p-1.5 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer disabled:opacity-40"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-veyra-muted leading-relaxed">{description}</p>

          {/* Selector flat Mensual / Anual */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedPlan('monthly')}
              disabled={loadingCheckout}
              className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                selectedPlan === 'monthly'
                  ? 'border-accent bg-accent/10'
                  : 'border-veyra-border bg-veyra-canvas hover:bg-veyra-elevated'
              }`}
            >
              <div className="text-xs font-semibold text-veyra-text">Mensual</div>
              <div className="text-base font-bold text-veyra-text mt-1 tabular-nums">
                $4.99 <span className="text-[11px] font-normal text-veyra-muted">/ mes</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPlan('yearly')}
              disabled={loadingCheckout}
              className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                selectedPlan === 'yearly'
                  ? 'border-accent bg-accent/10'
                  : 'border-veyra-border bg-veyra-canvas hover:bg-veyra-elevated'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-semibold text-veyra-text">Anual</span>
                <span className="px-1.5 py-0.5 rounded-md bg-accent/15 text-accent text-[10px] font-semibold">
                  -33%
                </span>
              </div>
              <div className="text-base font-bold text-veyra-text mt-1 tabular-nums">
                $39.99 <span className="text-[11px] font-normal text-veyra-muted">/ año</span>
              </div>
            </button>
          </div>

          {/* Beneficios incluidos flat opaco */}
          <div className="rounded-xl bg-veyra-elevated border border-veyra-border p-3.5 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-veyra-muted">
              Incluye con Index Pro
            </p>
            <ul className="space-y-2">
              {PRO_HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs text-veyra-text leading-snug">
                  <Check className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={loadingCheckout}
              className="px-3.5 py-2 rounded-lg border border-veyra-border bg-veyra-card text-xs font-medium text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer disabled:opacity-40"
            >
              Seguir en Free
            </button>
            <button
              type="button"
              onClick={handleStartCheckout}
              disabled={loadingCheckout}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:bg-accent/90 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loadingCheckout ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5" />
              )}
              <span>{loadingCheckout ? 'Abriendo checkout...' : 'Continuar a pago'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
