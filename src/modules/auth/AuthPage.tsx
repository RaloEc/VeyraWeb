import React from 'react';
import { ArrowLeft, CalendarCheck, FileText, WifiOff } from 'lucide-react';
import { LoginCard } from './LoginCard';
import { KuralyLogo } from '../../components/common/KuralyLogo';
import { IndexWordmark } from '../../components/common/IndexWordmark';

const FEATURES = [
  { icon: FileText, label: 'Notas A4' },
  { icon: CalendarCheck, label: 'Agenda' },
  { icon: WifiOff, label: 'Sin conexión' },
];

export const AuthPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-veyra-canvas flex flex-col justify-between items-center px-4 py-6 sm:py-8 relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/3 w-[640px] h-[460px] bg-veyra-teal/10 rounded-full blur-[150px] pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-[360px] h-[360px] bg-veyra-teal/5 rounded-full blur-[120px] pointer-events-none" />

      <div className="hidden sm:block" aria-hidden="true" />

      <main className="relative z-10 w-full max-w-[460px] md:max-w-[1040px] my-auto">
        <div className="w-full bg-veyra-card border border-veyra-border rounded-[32px] shadow-[0_28px_80px_-20px_rgba(0,0,0,0.58)] overflow-hidden grid grid-cols-1 md:grid-cols-12 md:h-[600px]">
          {/* Panel de marca */}
          <div
            className="md:col-span-5 relative overflow-hidden text-white px-7 pt-6 pb-14 md:px-11 md:py-10 flex flex-col items-center md:items-start justify-between text-center md:text-left min-h-[270px] md:h-full"
            style={{
              background:
                'radial-gradient(95% 80% at 85% 75%, rgba(20,184,166,0.42) 0%, rgba(20,184,166,0) 60%), linear-gradient(165deg, #064E4A 0%, #0B6B63 45%, #0D9488 100%)',
            }}
          >
            {/* Malla de puntos */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none opacity-[0.14]"
              style={{
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.85) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
                maskImage: 'linear-gradient(180deg, #000 0%, transparent 65%)',
                WebkitMaskImage: 'linear-gradient(180deg, #000 0%, transparent 65%)',
              }}
            />

            {/* Orbes de luz */}
            <div aria-hidden="true" className="absolute -bottom-16 -right-12 w-52 h-52 rounded-full bg-teal-300/15 blur-2xl pointer-events-none" />
            <div aria-hidden="true" className="absolute -top-20 -left-12 w-56 h-56 rounded-full bg-teal-950/45 blur-3xl pointer-events-none" />

            {/* Ondas en capas */}
            <svg
              aria-hidden="true"
              viewBox="0 0 400 560"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <path d="M0,145 C95,95 195,205 400,120 L400,0 L0,0 Z" fill="#042F2E" fillOpacity="0.28" />
              <path d="M0,105 C110,58 220,160 400,85 L400,0 L0,0 Z" fill="#042F2E" fillOpacity="0.22" />
              <path d="M0,430 C120,372 250,480 400,400 L400,560 L0,560 Z" fill="#042F2E" fillOpacity="0.32" />
              <path d="M0,480 C130,430 270,520 400,455 L400,560 L0,560 Z" fill="#042F2E" fillOpacity="0.42" />
            </svg>

            {/* Botón Volver arriba a la izquierda dentro del panel */}
            <div className="relative z-10 w-full flex items-center justify-between gap-2">
              <a
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full bg-teal-950/45 hover:bg-teal-950/65 border border-white/20 backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-white transition-colors"
              >
                <ArrowLeft size={14} />
                <span>Volver al inicio</span>
              </a>

              <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-teal-950/40 border border-white/20 backdrop-blur-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                Espacio personal
              </span>
            </div>

            <div className="relative z-10 flex flex-col items-center md:items-start gap-4 my-auto pt-4 pb-1 md:py-6">
              <div className="relative">
                <div aria-hidden="true" className="absolute inset-0 rounded-3xl bg-white/35 dark:bg-teal-300/20 blur-xl scale-90 transition-colors" />
                <div className="relative w-20 h-20 md:w-28 md:h-28 rounded-3xl bg-veyra-card shadow-[0_16px_34px_-8px_rgba(0,0,0,0.48)] ring-4 ring-white/25 dark:ring-white/15 flex items-center justify-center transition-colors">
                  <KuralyLogo className="w-14 h-14 md:w-20 md:h-20" />
                </div>
              </div>
              <div>
                <IndexWordmark
                  className="text-3xl md:text-[42px] md:leading-[1.08] text-white dark:text-white drop-shadow-sm"
                  dotClassName="bg-[#2DD4BF]"
                />
                <p className="text-sm md:text-base text-white/90 mt-2 max-w-[28ch] leading-relaxed">
                  Notas, agenda y recordatorios conectados en un solo lugar.
                </p>
              </div>
            </div>

            <ul className="hidden md:flex relative z-10 flex-wrap gap-2.5">
              {FEATURES.map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-full bg-teal-950/35 border border-white/20 backdrop-blur-sm px-3.5 py-1.5 text-[13px] font-medium text-white"
                >
                  <Icon size={14} />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          {/* Panel del formulario */}
          <div className="md:col-span-7 relative z-10 -mt-7 md:mt-0 rounded-t-[32px] md:rounded-none bg-veyra-card px-7 pt-8 pb-8 md:px-14 md:py-11 flex items-center justify-center shadow-[0_-10px_30px_-12px_rgba(0,0,0,0.35)] md:shadow-none md:h-full">
            <LoginCard embedded />
          </div>
        </div>
      </main>

      <footer className="relative z-10 mt-6 pt-1 text-center text-xs text-veyra-subtle space-y-1.5">
        <p>Index — Notas, Recordatorios y Agenda en Tiempo Real</p>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-veyra-muted">
          <a href="/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">
            Política de Privacidad
          </a>
          <span aria-hidden="true">•</span>
          <a href="/terms" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">
            Términos de Servicio
          </a>
          <span aria-hidden="true">•</span>
          <a href="/delete-account" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">
            Eliminar cuenta
          </a>
        </div>
      </footer>
    </div>
  );
};
