import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Crown, RefreshCw } from 'lucide-react';
import { useSubscription } from '../../context/SubscriptionContext';
import { navigateTo } from '../../lib/navigation';

export const BillingReturnPage: React.FC = () => {
  const { isPremium, status, subscription, refresh } = useSubscription();
  const [checking, setChecking] = useState(true);
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const pollEntitlements = async () => {
      setChecking(true);
      // Nunca activar Pro por visitar esta URL: consultar siempre Supabase (get_entitlements)
      for (let i = 0; i < 4; i++) {
        if (cancelled) return;
        setAttempts(i + 1);
        await refresh();
        if (i < 3) {
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
      if (!cancelled) {
        setChecking(false);
      }
    };

    void pollEntitlements();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const handleManualRefresh = async () => {
    setChecking(true);
    await refresh();
    setChecking(false);
  };

  return (
    <div className="min-h-screen bg-veyra-canvas text-veyra-text flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-veyra-border bg-veyra-card p-6 space-y-5 text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-accent/15 border border-accent/30 text-accent flex items-center justify-center">
          {isPremium ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-500" />
          ) : checking ? (
            <RefreshCw className="w-6 h-6 animate-spin" />
          ) : (
            <Clock className="w-6 h-6 text-amber-500" />
          )}
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-veyra-text">
            {isPremium
              ? '¡Index Pro está activo!'
              : checking
                ? 'Confirmando tu suscripción...'
                : 'Estado de tu suscripción'}
          </h1>
          <p className="text-xs text-veyra-muted leading-relaxed">
            {isPremium
              ? 'Tus permisos Pro ya fueron confirmados desde el servidor y están listos en todos tus dispositivos.'
              : checking
                ? `Verificando confirmación del proveedor de pagos en Supabase (intento ${attempts}/4)...`
                : 'Si acabas de completar el pago, la confirmación puede tardar unos segundos en procesarse. Tu plan actual se muestra abajo.'}
          </p>
        </div>

        <div className="rounded-xl border border-veyra-border bg-veyra-card/70 p-3.5 text-left space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-veyra-muted">Plan actual:</span>
            <span className="font-semibold flex items-center gap-1 text-veyra-text">
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              {isPremium ? 'Index Pro' : 'Index Free'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-veyra-muted">Estado:</span>
            <span className="font-medium text-veyra-text">{status}</span>
          </div>
          {subscription.current_period_end && (
            <div className="flex items-center justify-between">
              <span className="text-veyra-muted">
                {subscription.cancel_at_period_end ? 'Finaliza el:' : 'Próxima renovación:'}
              </span>
              <span className="font-medium text-veyra-text">
                {new Date(subscription.current_period_end).toLocaleDateString()}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-2.5 pt-1">
          {!isPremium && (
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={checking}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-veyra-border text-xs font-medium text-veyra-text hover:bg-veyra-elevated disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>Actualizar estado</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:bg-accent/90 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a Index</span>
          </button>
        </div>
      </div>
    </div>
  );
};
