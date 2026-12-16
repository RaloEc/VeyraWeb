import React, { useState, useMemo } from 'react';
import {
  LayoutDashboard,
  Users,
  BarChart3,
  Server,
  Globe,
  Settings,
  ShieldCheck,
  LogOut,
  ArrowLeft,
  Menu,
  X,
  Lock,
} from 'lucide-react';
import type { AdminPermission, AdminSectionId, StaffIdentity } from './types';
import { DashboardView } from './views/DashboardView';
import { UsersView } from './views/UsersView';
import { AnalyticsView } from './views/AnalyticsView';
import { InfrastructureView } from './views/InfrastructureView';
import { GeographyView } from './views/GeographyView';
import { SettingsStaffView } from './views/SettingsStaffView';
import { IndexWordmark } from '../../components/common/IndexWordmark';

interface AdminShellProps {
  identity: StaffIdentity;
  userEmail?: string | null;
  onSignOut: () => void;
}

interface NavItem {
  id: AdminSectionId;
  label: string;
  icon: React.ReactNode;
  anyOf: AdminPermission[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: <LayoutDashboard className="w-4 h-4" />,
    anyOf: ['dashboard.read'],
  },
  {
    id: 'users',
    label: 'Usuarios',
    icon: <Users className="w-4 h-4" />,
    anyOf: ['users.read'],
  },
  {
    id: 'analytics',
    label: 'Analítica',
    icon: <BarChart3 className="w-4 h-4" />,
    anyOf: ['analytics.read'],
  },
  {
    id: 'infrastructure',
    label: 'Infraestructura',
    icon: <Server className="w-4 h-4" />,
    anyOf: ['infra.read'],
  },
  {
    id: 'geography',
    label: 'Geografía',
    icon: <Globe className="w-4 h-4" />,
    anyOf: ['analytics.read'],
  },
  {
    id: 'settings',
    label: 'Configuración',
    icon: <Settings className="w-4 h-4" />,
    anyOf: ['staff.manage', 'audit.read'],
  },
];

export const AdminShell: React.FC<AdminShellProps> = ({ identity, userEmail, onSignOut }) => {
  const permSet = useMemo(
    () => new Set<AdminPermission>(identity.permissions || []),
    [identity.permissions],
  );

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => item.anyOf.some((p) => permSet.has(p))),
    [permSet],
  );

  const [section, setSection] = useState<AdminSectionId>(() => visibleNav[0]?.id || 'dashboard');
  const [countryFilterForUsers, setCountryFilterForUsers] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigateToUsersWithCountry = (countryCode: string) => {
    setCountryFilterForUsers(countryCode);
    setSection('users');
  };

  return (
    <div className="min-h-screen bg-veyra-canvas text-veyra-text flex">
      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-veyra-card border-r border-veyra-border flex flex-col transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 border-b border-veyra-border flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <IndexWordmark className="text-[18px] text-veyra-text" />
              <span className="text-[11px] font-display font-bold tracking-wider uppercase px-1.5 py-0.5 rounded bg-accent/15 text-accent border border-accent/25">
                ADMIN
              </span>
            </div>
            <p className="text-[11px] text-veyra-muted mt-0.5 truncate max-w-[180px]">
              {userEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-veyra-muted hover:text-veyra-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id !== 'users') setCountryFilterForUsers(null);
                  setSection(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-accent/15 text-accent border border-accent/30'
                    : 'text-veyra-muted hover:text-veyra-text hover:bg-veyra-hover border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-veyra-border space-y-2">
          <div className="px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border flex items-center justify-between text-xs">
            <span className="text-veyra-muted">Rol</span>
            <span className="uppercase font-mono font-semibold text-accent">
              {identity.role}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <a
              href="/"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs font-medium text-veyra-muted hover:text-veyra-text"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              App
            </a>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-veyra-elevated border border-veyra-border text-xs font-medium text-veyra-muted hover:text-rose-400"
              title="Cerrar sesión"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-veyra-canvas/85 backdrop-blur border-b border-veyra-border px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-veyra-card border border-veyra-border text-veyra-text"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display font-bold text-base sm:text-lg">
              {visibleNav.find((n) => n.id === section)?.label || 'Panel Administrativo'}
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              MFA AAL2
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-veyra-card border border-veyra-border text-veyra-muted">
              <Lock className="w-3 h-3" />
              Solo metadatos
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {section === 'dashboard' && <DashboardView permissions={permSet} />}
          {section === 'users' && (
            <UsersView
              permissions={permSet}
              initialCountry={countryFilterForUsers}
            />
          )}
          {section === 'analytics' && <AnalyticsView />}
          {section === 'infrastructure' && <InfrastructureView />}
          {section === 'geography' && (
            <GeographyView onSelectCountry={navigateToUsersWithCountry} />
          )}
          {section === 'settings' && <SettingsStaffView permissions={permSet} />}
        </main>
      </div>
    </div>
  );
};
