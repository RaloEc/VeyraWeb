import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { useAuth } from './hooks/useAuth';
import { AuthPage } from './modules/auth/AuthPage';
import { AuthCallbackPage } from './modules/auth/AuthCallbackPage';
import { GoogleDriveCallbackPage } from './modules/auth/GoogleDriveCallbackPage';
import { ResetPasswordPage } from './modules/auth/ResetPasswordPage';
import { JoinPage } from './modules/join/JoinPage';
import { BillingReturnPage } from './modules/billing/BillingReturnPage';
import { LandingPage } from './modules/landing/LandingPage';
import { PrivacyPolicyPage, TermsPage, DeleteAccountPage } from './modules/legal/LegalPages';
import { ShareTargetPage } from './components/share/ShareTargetPage';
import { AppLayout } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { KuralyLogo } from './components/common/KuralyLogo';
import { ThemeProvider } from './theme/ThemeProvider';
import { GlobalLiquidCursor } from './components/liquid-cursor';
import { UserSettingsProvider, useUserSettings } from './context/UserSettingsContext';
import { SubscriptionProvider } from './context/SubscriptionContext';
import { PomodoroProvider } from './context/PomodoroContext';
import { toast } from './lib/toast';
import { VeyraToaster } from './components/common/VeyraToaster';
import { PushService } from './lib/pushService';
import { startWebTelemetrySession } from './services/telemetryService';

const AdminApp = lazy(() => import('./modules/admin/AdminApp'));

function AppContent() {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window === 'undefined') return '/';
    return window.location.pathname;
  });

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleCallbackComplete = useCallback(() => {
    if (typeof window !== 'undefined') {
      setCurrentPath(window.location.pathname || '/');
    } else {
      setCurrentPath('/');
    }
  }, []);

  // /auth/google-drive/callback route - Separate Google Drive OAuth flow
  // Rendered before useAuth() so the OAuth popup never triggers getUser()/signOut() races.
  if (currentPath.startsWith('/auth/google-drive/callback')) {
    return (
      <ErrorBoundary>
        <GoogleDriveCallbackPage onComplete={handleCallbackComplete} />
      </ErrorBoundary>
    );
  }

  return (
    <AuthenticatedAppContent
      currentPath={currentPath}
      handleCallbackComplete={handleCallbackComplete}
    />
  );
}

function AuthenticatedAppContent({
  currentPath,
  handleCallbackComplete,
}: {
  currentPath: string;
  handleCallbackComplete: () => void;
}) {
  const { user, profile, loading, signOut } = useAuth();
  const [suspendedOverride, setSuspendedOverride] = useState(false);

  const userId = user?.id;

  useEffect(() => {
    if (loading || !userId) return;
    return startWebTelemetrySession(userId);
  }, [loading, userId]);

  useEffect(() => {
    const onSuspended = () => setSuspendedOverride(true);
    window.addEventListener('veyra:account-suspended', onSuspended);
    return () => window.removeEventListener('veyra:account-suspended', onSuspended);
  }, []);

  useEffect(() => {
    if (loading || !userId || typeof window === 'undefined') return;
    const promptKey = `kuraly_prompt_notifications_${userId}`;
    const legacyPromptKey = `veyra_prompt_notifications_${userId}`;
    try {
      const hasPrompt = localStorage.getItem(promptKey) === '1' || localStorage.getItem(legacyPromptKey) === '1';
      if (!hasPrompt) return;
      localStorage.removeItem(promptKey);
      localStorage.removeItem(legacyPromptKey);
    } catch {
      return;
    }

    if (!('Notification' in window) || Notification.permission === 'granted') return;

    toast.info('Activa las notificaciones', {
      id: 'kuraly-enable-notifications-prompt',
      description: 'Habilita los avisos para recibir alertas de tus recordatorios y eventos a tiempo.',
      duration: 12000,
      action: {
        label: 'Activar',
        onClick: async () => {
          try {
            if (PushService.isSupported()) {
              const res = await PushService.subscribe(userId);
              if (res.success) {
                toast.success('Notificaciones activadas correctamente.');
              } else if (res.error) {
                toast.error(res.error);
              }
            } else {
              const perm = await Notification.requestPermission();
              if (perm === 'granted') {
                toast.success('Notificaciones activadas correctamente.');
              } else if (perm === 'denied') {
                toast.error('Permiso de notificaciones denegado en el navegador.');
              }
            }
          } catch {
            toast.error('No se pudieron activar las notificaciones.');
          }
        },
      },
    });
  }, [loading, userId]);

  // /auth/callback route - Supabase Auth OAuth & linkIdentity callback
  if (currentPath.startsWith('/auth/callback')) {
    return (
      <ErrorBoundary>
        <AuthCallbackPage onComplete={handleCallbackComplete} />
      </ErrorBoundary>
    );
  }

  // /reset-password route or recovery hash
  if (currentPath.startsWith('/reset-password') || (typeof window !== 'undefined' && window.location.hash.includes('type=recovery'))) {
    return (
      <ErrorBoundary>
        <ResetPasswordPage />
      </ErrorBoundary>
    );
  }

  // /join route - Accessible with or without active user session
  if (currentPath.startsWith('/join')) {
    return (
      <ErrorBoundary>
        <JoinPage currentUser={user} />
      </ErrorBoundary>
    );
  }

  // /share route - PWA Web Share Target handler
  if (currentPath.startsWith('/share')) {
    return (
      <ErrorBoundary>
        <ShareTargetPage
          userId={user?.id}
          onNavigateHome={() => {
            window.location.href = '/';
          }}
        />
      </ErrorBoundary>
    );
  }

  // /billing/return route - Polar checkout/portal return page
  if (currentPath.startsWith('/billing/return')) {
    return (
      <ErrorBoundary>
        <BillingReturnPage />
      </ErrorBoundary>
    );
  }

  // Public legal & account deletion routes (accessible without authentication)
  if (currentPath.startsWith('/privacy')) {
    return (
      <ErrorBoundary>
        <PrivacyPolicyPage />
      </ErrorBoundary>
    );
  }

  if (currentPath.startsWith('/terms')) {
    return (
      <ErrorBoundary>
        <TermsPage />
      </ErrorBoundary>
    );
  }

  if (currentPath.startsWith('/delete-account')) {
    return (
      <ErrorBoundary>
        <DeleteAccountPage />
      </ErrorBoundary>
    );
  }

  // Loading Splash Screen
  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 rounded-md bg-surface border border-veyra-border flex items-center justify-center mb-4">
          <KuralyLogo className="w-8 h-8" />
        </div>
        <p className="text-xs font-medium text-veyra-muted tracking-wider uppercase">
          Iniciando Index...
        </p>
      </div>
    );
  }

  // Not authenticated -> public landing at "/" (unless ?auth=1 or /admin), otherwise Auth Page
  if (!user) {
    const showAuth =
      currentPath !== '/' ||
      (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('auth'));
    return showAuth ? <AuthPage /> : <LandingPage />;
  }

  // /admin route (lazy-loaded; regular users never download AdminApp bundle)
  if (currentPath === '/admin' || currentPath.startsWith('/admin/')) {
    return (
      <ErrorBoundary>
        <Suspense
          fallback={
            <div className="min-h-screen bg-veyra-canvas flex items-center justify-center text-xs text-veyra-muted">
              Cargando...
            </div>
          }
        >
          <AdminApp user={user} onSignOut={signOut} />
        </Suspense>
      </ErrorBoundary>
    );
  }

  // Suspended account gate
  if (profile?.status === 'suspended' || suspendedOverride) {
    return (
      <div className="min-h-screen bg-veyra-canvas text-veyra-text flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-veyra-card border border-rose-500/30 rounded-xl p-6 text-center space-y-4">
          <h1 className="text-lg font-bold text-rose-400">Cuenta suspendida</h1>
          <p className="text-sm text-veyra-muted">
            Tu cuenta ha sido suspendida temporalmente por un administrador.
            {profile?.suspended_reason ? ` Motivo: ${profile.suspended_reason}` : ''}
          </p>
          <p className="text-xs text-veyra-subtle">
            Si consideras que es un error, contacta a{' '}
            <a href="mailto:soporte@kuraly.app" className="text-accent hover:underline">
              soporte@kuraly.app
            </a>
            .
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="px-4 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs font-semibold hover:bg-veyra-hover"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  // Authenticated -> Show Main App Layout with ErrorBoundary
  return (
    <ErrorBoundary>
      <AppLayout user={user} profile={profile} onSignOut={signOut} />
    </ErrorBoundary>
  );
}

function LiquidCursorWithSettings() {
  const { settings } = useUserSettings();
  return (
    <GlobalLiquidCursor
      enabled={settings.liquidCursorEnabled}
      goo={settings.liquidCursorGoo}
      size={settings.liquidCursorSize}
      opacity={settings.liquidCursorOpacity / 100}
      morph={settings.liquidCursorMorph}
    />
  );
}

export function App() {
  return (
    <ThemeProvider>
      <UserSettingsProvider>
        <LiquidCursorWithSettings />
        <SubscriptionProvider>
          <PomodoroProvider>
            <AppContent />
          </PomodoroProvider>
        </SubscriptionProvider>
        <VeyraToaster />
      </UserSettingsProvider>
    </ThemeProvider>
  );
}

export default App;
