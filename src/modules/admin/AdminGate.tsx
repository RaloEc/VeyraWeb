import React, { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, KeyRound, Loader2, ArrowLeft, LogOut, Copy, Check } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { fetchStaffIdentity } from './adminApi';
import type { StaffIdentity } from './types';

interface AdminGateProps {
  userEmail?: string | null;
  onSignOut: () => void;
  children: (identity: StaffIdentity) => React.ReactNode;
}

export const AdminGate: React.FC<AdminGateProps> = ({ userEmail, onSignOut, children }) => {
  const [loading, setLoading] = useState(true);
  const [identity, setIdentity] = useState<StaffIdentity | null>(null);
  const [totpFactorId, setTotpFactorId] = useState<string | null>(null);
  const [enrollQr, setEnrollQr] = useState<string | null>(null);
  const [enrollSecret, setEnrollSecret] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const loadGateState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const idData = await fetchStaffIdentity();
      setIdentity(idData);

      if (idData.is_staff && !idData.mfa_verified) {
        const { data: factorsData } = await supabase.auth.mfa.listFactors();
        const verifiedTotp = factorsData?.totp?.find((f) => f.status === 'verified');
        if (verifiedTotp) {
          setTotpFactorId(verifiedTotp.id);
          setEnrollQr(null);
          setEnrollSecret(null);
        } else {
          // Clean up any stale unverified factor before enrolling a fresh one
          const unverified = factorsData?.all?.filter((f) => f.status === 'unverified') || [];
          for (const f of unverified) {
            await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => {});
          }
          const { data: enrolled, error: enrollErr } = await supabase.auth.mfa.enroll({
            factorType: 'totp',
            friendlyName: 'index Admin',
          });
          if (enrollErr) {
            setError(enrollErr.message);
          } else if (enrolled) {
            setTotpFactorId(enrolled.id);
            setEnrollQr(enrolled.totp.qr_code);
            setEnrollSecret(enrolled.totp.secret);
          }
        }
      }
    } catch {
      setIdentity({ is_staff: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGateState();
  }, [loadGateState]);

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpFactorId || code.trim().length < 6) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: verifyErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId: totpFactorId,
        code: code.trim(),
      });
      if (verifyErr) {
        setError('Código incorrecto o expirado. Verifica tu app autenticadora.');
        setSubmitting(false);
        return;
      }
      await supabase.auth.refreshSession();
      setCode('');
      await loadGateState();
    } catch (err: any) {
      setError(err?.message || 'Error verificando código MFA.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-veyra-canvas text-veyra-text flex flex-col items-center justify-center p-6">
        <Loader2 className="w-7 h-7 animate-spin text-accent mb-3" />
        <p className="text-xs text-veyra-muted uppercase tracking-wider">Verificando acceso...</p>
      </div>
    );
  }

  // Non-staff sees a neutral 404 page (never reveals /admin exists)
  if (!identity?.is_staff) {
    return (
      <div className="min-h-screen bg-veyra-canvas text-veyra-text flex flex-col items-center justify-center p-6 text-center">
        <p className="text-5xl font-bold font-mono text-veyra-subtle mb-2">404</p>
        <h1 className="text-lg font-semibold mb-1">Página no encontrada</h1>
        <p className="text-sm text-veyra-muted mb-6 max-w-sm">
          La ruta que intentas abrir no existe o no está disponible.
        </p>
        <a
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-veyra-card border border-veyra-border text-sm font-medium hover:bg-veyra-hover transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a Index
        </a>
      </div>
    );
  }

  // Staff authenticated at aal1 -> require TOTP MFA enrollment or challenge
  if (!identity.mfa_verified) {
    return (
      <div className="min-h-screen bg-veyra-canvas text-veyra-text flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-veyra-card border border-veyra-border rounded-xl p-6 shadow-elevated space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold">
                  {enrollQr ? 'Configurar MFA obligatorio' : 'Verificación en dos pasos'}
                </h1>
                <p className="text-xs text-veyra-muted">
                  {userEmail} · Rol <span className="uppercase font-semibold">{identity.role}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Cerrar sesión"
              className="p-2 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {enrollQr ? (
            <div className="space-y-3 text-xs text-veyra-muted">
              <p>
                Todo miembro del equipo debe activar autenticación TOTP (Google Authenticator,
                1Password, Authy, etc.) antes de acceder al panel operativo.
              </p>
              <div className="bg-white p-3 rounded-lg w-fit mx-auto border border-veyra-border">
                <img src={enrollQr} alt="QR MFA index Admin" className="w-44 h-44" />
              </div>
              {enrollSecret && (
                <div className="flex items-center justify-between gap-2 bg-veyra-elevated border border-veyra-border rounded-lg px-3 py-2">
                  <code className="text-[11px] font-mono text-veyra-text truncate">
                    {enrollSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(enrollSecret).catch(() => {});
                      setCopiedSecret(true);
                      setTimeout(() => setCopiedSecret(false), 1800);
                    }}
                    className="text-accent hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedSecret ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-veyra-muted">
              Ingresa el código de 6 dígitos de tu aplicación autenticadora para elevar tu sesión a
              nivel <code className="text-veyra-text">AAL2</code>.
            </p>
          )}

          <form onSubmit={handleVerifyTotp} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-veyra-muted mb-1">
                Código TOTP (6 dígitos)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-veyra-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-veyra-elevated border border-veyra-border text-sm font-mono tracking-[0.25em] text-veyra-text focus:outline-none focus:border-accent"
                  autoFocus
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || code.length < 6}
              className="w-full py-2.5 rounded-lg bg-accent text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Verificar y entrar al panel
            </button>
          </form>

          <div className="pt-2 border-t border-veyra-border flex justify-between text-xs text-veyra-subtle">
            <a href="/" className="hover:text-veyra-text">
              ← Volver a Index
            </a>
            <span>Seguridad AAL2</span>
          </div>
        </div>
      </div>
    );
  }

  return <>{children(identity)}</>;
};
