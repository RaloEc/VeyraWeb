import React, { useState } from 'react';
import { Mail, Lock, ArrowRight, ShieldCheck, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { GoogleIcon } from '../../components/common/GoogleIcon';
import { KuralyLogo } from '../../components/common/KuralyLogo';
import { AUTH_INTENT_STORAGE_KEY } from '../../lib/googleDriveIntegration';
import { AUTH_CALLBACK_ERROR_KEY } from './AuthCallbackPage';
import { supabase } from '../../lib/supabase';

export interface LoginCardProps {
  onSuccess?: () => void;
  embedded?: boolean;
}

export const LoginCard: React.FC<LoginCardProps> = ({ onSuccess, embedded = false }) => {
  const [isSignUp, setIsSignUp] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mode') === 'signup',
  );
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [hasSwitchedMode, setHasSwitchedMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const callbackError = sessionStorage.getItem(AUTH_CALLBACK_ERROR_KEY);
      if (callbackError) {
        sessionStorage.removeItem(AUTH_CALLBACK_ERROR_KEY);
        return callbackError;
      }
    } catch { /* noop */ }
    return null;
  });
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      setErrorMsg(null);
      setInfoMsg(null);
      sessionStorage.removeItem(AUTH_INTENT_STORAGE_KEY);

      const redirectTo = window.location.origin.includes('localhost')
        ? `${window.location.origin}/auth/callback`
        : 'https://veyra-lake.vercel.app/auth/callback';

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
        },
      });
      if (error) throw error;
    } catch (err: unknown) {
      console.error('[LoginCard] Google OAuth error:', err);
      setErrorMsg((err as Error).message || 'No se pudo iniciar sesión con Google.');
      setGoogleLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setErrorMsg('Por favor ingresa tu correo electrónico.');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);
      setInfoMsg(null);

      const redirectUrl = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: redirectUrl,
      });

      if (error) throw error;

      setInfoMsg('Te hemos enviado un enlace a tu correo para restablecer tu contraseña.');
    } catch (err: unknown) {
      console.error('[LoginCard] Reset password error:', err);
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMsg('Por favor completa todos los campos.');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);
      setInfoMsg(null);

      if (isSignUp) {
        const { error, data } = await supabase.auth.signUp({
          email,
          password,
        });
        if (error) throw error;
        if (data.session) {
          const { error: consentError } = await (supabase.rpc as any)('record_user_consent', {
            age_verified: true,
          });
          if (consentError) {
            console.warn('[LoginCard] record_user_consent warning:', consentError);
          }
          onSuccess?.();
        } else {
          setInfoMsg('¡Cuenta creada! Revisa tu correo o inicia sesión con tus credenciales.');
          setIsSignUp(false);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        onSuccess?.();
      }
    } catch (err: unknown) {
      console.error('[LoginCard] Auth error:', err);
      const message = (err as Error).message;
      if (message.includes('Invalid login credentials')) {
        setErrorMsg('Credenciales inválidas. Verifica tu correo y contraseña.');
      } else {
        setErrorMsg(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (signUp: boolean) => {
    setHasSwitchedMode(true);
    setIsSignUp(signUp);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const modeKey = isForgotPassword ? 'forgot' : isSignUp ? 'signup' : 'login';
  const sweepClass = hasSwitchedMode ? 'auth-sweep-ltr' : '';

  return (
    <div
      className={
        embedded
          ? 'w-full max-w-[430px] min-h-[440px] flex flex-col justify-center'
          : 'w-full max-w-[450px] min-h-[480px] flex flex-col justify-center bg-veyra-card border border-veyra-border rounded-2xl p-7 sm:p-8 shadow-elevated'
      }
    >
      <div key={modeKey} className={`flex flex-col items-center text-center mb-6 ${sweepClass}`}>
        {!embedded && (
          <div className="w-16 h-16 rounded-2xl bg-veyra-elevated border border-veyra-border flex items-center justify-center mb-3.5 shadow-sm">
            <KuralyLogo size={48} className="w-12 h-12" />
          </div>
        )}
        <h1 className="font-display text-2xl sm:text-[32px] font-extrabold tracking-tight text-veyra-text leading-tight">
          {isForgotPassword
            ? 'Recuperar contraseña'
            : isSignUp
            ? 'Crear cuenta'
            : 'Bienvenido'}
        </h1>
        <p className="text-sm sm:text-[15px] text-veyra-muted mt-1.5 leading-snug">
          {isForgotPassword
            ? 'Te enviaremos un enlace de acceso a tu correo'
            : isSignUp
            ? 'Regístrate para empezar en Kuraly'
            : 'Inicia sesión para continuar en Kuraly'}
        </p>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs sm:text-sm leading-snug">
          {errorMsg}
        </div>
      )}

      {infoMsg && (
        <div className="mb-4 p-3 rounded-xl bg-accent/10 border border-accent/20 text-accent text-xs flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{infoMsg}</span>
        </div>
      )}

      {isForgotPassword ? (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <Input
            label="Correo electrónico"
            type="email"
            placeholder="tu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            icon={<Mail className="w-4 h-4" />}
            className="rounded-xl py-3 bg-veyra-elevated/40 hover:border-accent/40"
            required
          />

          <Button
            type="submit"
            loading={loading}
            className="w-full mt-2 rounded-xl min-h-12 text-[15px] bg-gradient-to-r from-teal-600 to-teal-500 dark:from-teal-400 dark:to-teal-300 shadow-lg shadow-teal-600/25 hover:opacity-100 hover:shadow-teal-600/40 hover:-translate-y-px"
            size="md"
          >
            <span>Enviar enlace</span>
            <ArrowRight className="w-4 h-4" />
          </Button>

          <button
            type="button"
            onClick={() => {
              setIsForgotPassword(false);
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className="w-full flex items-center justify-center gap-1.5 text-xs text-veyra-muted hover:text-veyra-text transition-colors mt-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver al inicio de sesión</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <Input
            label="Correo electrónico"
            type="email"
            placeholder="tu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            icon={<Mail className="w-4 h-4" />}
            className="rounded-xl py-3 bg-veyra-elevated/40 hover:border-accent/40"
            required
          />

          <div>
            <Input
              label="Contraseña"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              icon={<Lock className="w-4 h-4" />}
              className="rounded-xl py-3 bg-veyra-elevated/40 hover:border-accent/40"
              rightAction={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="p-1 text-veyra-subtle hover:text-veyra-text transition-colors rounded cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
              required
            />

            {/* Contenedor de altura fija para evitar cambios de tamaño al alternar modo */}
            <div className="h-12 flex items-center mt-1.5 overflow-hidden">
              <div key={modeKey} className={`w-full ${sweepClass} ${hasSwitchedMode ? 'auth-sweep-delay-1' : ''}`}>
                {isSignUp ? (
                  <p className="text-xs text-veyra-muted leading-[1.4] text-left">
                    Al crear una cuenta, aceptas nuestros{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent hover:underline font-medium"
                    >
                      Términos de Servicio
                    </a>{' '}
                    y reconoces la recepción de nuestra{' '}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent hover:underline font-medium"
                    >
                      Política de Privacidad
                    </a>
                    .
                  </p>
                ) : (
                  <div className="w-full text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setHasSwitchedMode(true);
                        setIsForgotPassword(true);
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-xs text-veyra-muted hover:text-accent transition-colors cursor-pointer"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <Button
            type="submit"
            loading={loading}
            disabled={googleLoading}
            className="w-full rounded-xl min-h-12 text-[15px] bg-gradient-to-r from-teal-600 to-teal-500 dark:from-teal-400 dark:to-teal-300 shadow-lg shadow-teal-600/25 hover:opacity-100 hover:shadow-teal-600/40 hover:-translate-y-px"
            size="md"
          >
            <span key={modeKey} className={`inline-flex items-center gap-2 ${sweepClass} ${hasSwitchedMode ? 'auth-sweep-delay-2' : ''}`}>
              <span>{isSignUp ? 'Crear cuenta' : 'Iniciar Sesión'}</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </Button>
        </form>
      )}

      {!isForgotPassword && (
        <>
          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-veyra-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase tracking-wider">
              <span className="bg-veyra-card px-2.5 text-veyra-subtle font-medium">
                o continúa con
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="md"
            loading={googleLoading}
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="w-full rounded-xl min-h-12 text-[15px]"
          >
            {!googleLoading && <GoogleIcon className="w-4 h-4 shrink-0" />}
            <span>Continuar con Google</span>
          </Button>

          <p key={modeKey} className={`mt-5 text-center text-xs sm:text-[13px] text-veyra-muted ${sweepClass} ${hasSwitchedMode ? 'auth-sweep-delay-3' : ''}`}>
            {isSignUp ? '¿Ya tienes cuenta?' : '¿No tienes cuenta?'}{' '}
            <button
              type="button"
              onClick={() => switchMode(!isSignUp)}
              className="font-semibold text-accent hover:underline cursor-pointer"
            >
              {isSignUp ? 'Iniciar sesión' : 'Crear cuenta'}
            </button>
          </p>
        </>
      )}
    </div>
  );
};
