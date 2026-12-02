import { useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  Bell,
  BellRing,
  CalendarDays,
  CheckSquare,
  FileText,
  Folder,
  Moon,
  NotebookPen,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Timer,
  Users,
  WifiOff,
} from 'lucide-react';
import { useTheme } from '../../theme/ThemeProvider';
import { useUserSettings } from '../../context/UserSettingsContext';
import './landing.css';

const THEME_KEY = 'kuraly_landing_theme';
const LEGACY_THEME_KEY = 'veyra_landing_theme';

export const SIGNUP_URL = '/?auth=1&mode=signup';
export const LOGIN_URL = '/?auth=1';

function KuralyMark({ size = 26 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold text-base tracking-tight">
      <span
        className="grid place-items-center rounded-md"
        style={{ width: size, height: size, background: 'var(--vl-accent)' }}
      >
        <svg width={size * 0.65} height={size * 0.65} viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <path d="M28 32 L50 72 L72 32" stroke="#fff" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="50" cy="40" r="6" fill="#fff" />
        </svg>
      </span>
      <span className="font-display font-semibold tracking-[-0.02em]">Kuraly</span>
    </span>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="vl-list">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

/* ---------- Preview interactivo con la interfaz real de Kuraly ---------- */

type ShellTab = 'agenda' | 'notas' | 'ia' | 'android';

function InteractiveAppShell({ onAuthClick }: { onAuthClick: () => void }) {
  const [tab, setTab] = useState<ShellTab>('agenda');

  const sidebarItems = [
    { time: '09:00', title: 'Tomar Vitamina D #salud', tag: 'ALTA', crit: true },
    { time: '10:00', title: 'Reunión de planificación Q4', sub: 'Google Meet · #trabajo' },
    { time: '15:00', title: 'Subir informe de usabilidad', sub: '1/3 · IHM #clase', tag: 'ALTA', crit: true },
    { time: '18:30', title: 'Preparar slides Q4', sub: '1/2 · #trabajo' },
  ];

  const tabs: { id: ShellTab; label: string; icon: ReactNode }[] = [
    { id: 'agenda', label: 'Dashboard', icon: <CalendarDays size={13} /> },
    { id: 'notas', label: 'Nota A4', icon: <FileText size={13} /> },
    { id: 'ia', label: 'Asistente IA', icon: <Sparkles size={13} /> },
    { id: 'android', label: 'Android', icon: <Bell size={13} /> },
  ];

  return (
    <div className="vl-surface overflow-hidden mt-8">
      {/* Barra superior estilo TopBar de Kuraly */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b"
        style={{ background: 'var(--vl-surface)' }}
      >
        <div className="flex items-center gap-2 overflow-x-auto">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--vl-accent-soft)' : 'transparent',
                  color: active ? 'var(--vl-accent)' : 'var(--vl-muted)',
                }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden sm:flex items-center gap-2">
          <span className="vl-pill green">
            <Timer size={11} /> 24:15
          </span>
          <span className="vl-pill">
            <Search size={11} /> Ctrl K
          </span>
        </div>
      </div>

      {/* Cuerpo Split-Pane estilo AppLayout */}
      <div className="vl-shell">
        {/* Sidebar izquierda */}
        <aside
          className="p-3.5 border-b lg:border-b-0 lg:border-r flex flex-col justify-between gap-4"
          style={{ background: 'var(--vl-surface)' }}
        >
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg" style={{ background: 'var(--vl-elevated)' }}>
              <button
                type="button"
                onClick={() => setTab('notas')}
                className="py-1.5 rounded-md text-xs font-medium cursor-pointer"
                style={{
                  background: tab === 'notas' ? 'var(--vl-surface)' : 'transparent',
                  color: tab === 'notas' ? 'var(--vl-text)' : 'var(--vl-muted)',
                }}
              >
                Notas (5)
              </button>
              <button
                type="button"
                onClick={() => setTab('agenda')}
                className="py-1.5 rounded-md text-xs font-medium cursor-pointer"
                style={{
                  background: tab !== 'notas' ? 'var(--vl-surface)' : 'transparent',
                  color: tab !== 'notas' ? 'var(--vl-text)' : 'var(--vl-muted)',
                }}
              >
                Agenda (9)
              </button>
            </div>

            <div className="vl-micro px-1">Hoy · 4 actividades</div>

            <div className="grid gap-2">
              {sidebarItems.map((item) => (
                <div
                  key={item.title}
                  className="rounded-lg p-2.5 border text-left"
                  style={{ background: 'var(--vl-bg)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium leading-snug">{item.title}</span>
                    {item.tag && <span className="vl-pill crit text-[10px] shrink-0">{item.tag}</span>}
                  </div>
                  <div className="text-[11px] mt-1" style={{ color: 'var(--vl-muted)' }}>
                    {item.time} {item.sub ? `· ${item.sub}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2.5 border-t text-xs" style={{ color: 'var(--vl-muted)' }}>
            <span>Sincronizado</span>
            <a href={SIGNUP_URL} onClick={onAuthClick} className="font-medium" style={{ color: 'var(--vl-accent)' }}>
              Abrir app
            </a>
          </div>
        </aside>

        {/* Panel derecho dinámico */}
        <div className="p-5 sm:p-7 flex flex-col justify-between" style={{ background: 'var(--vl-bg)' }}>
          {tab === 'agenda' && (
            <div className="grid gap-5">
              <div>
                <div className="text-xs" style={{ color: 'var(--vl-muted)' }}>Domingo, 29 de noviembre</div>
                <h3 className="text-2xl mt-1">Tu día, en un solo lugar</h3>
              </div>

              <div className="vl-surface p-4 grid gap-2">
                <div className="vl-micro">Bloc rápido</div>
                <p className="text-xs" style={{ color: 'var(--vl-muted)' }}>
                  Revisar tabla de heurísticas antes de la entrega de las 15:00 y exportar resumen en PDF A4.
                </p>
              </div>

              <div className="grid gap-2">
                <div className="vl-micro">Cuadernos inteligentes · #clase</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="vl-surface p-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Folder size={13} color="var(--vl-accent)" />
                      <span>Interacción Hombre Máquina</span>
                    </div>
                    <p className="text-xs mt-1.5" style={{ color: 'var(--vl-muted)' }}>
                      Principios de Usabilidad y Heurísticas de Nielsen · A4
                    </p>
                  </div>
                  <div className="vl-surface p-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Folder size={13} color="var(--vl-accent)" />
                      <span>Presupuesto y Finanzas TI</span>
                    </div>
                    <p className="text-xs mt-1.5" style={{ color: 'var(--vl-muted)' }}>
                      Fórmulas de VAN, TIR y Flujo de Caja · KaTeX
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'notas' && (
            <div className="grid gap-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-xs" style={{ color: 'var(--vl-muted)' }}>
                  Clases / Interacción Hombre Máquina
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="vl-pill accent">Formato A4</span>
                  <span className="vl-pill">Sofía editando</span>
                </div>
              </div>

              <div className="vl-surface p-5 grid gap-3">
                <h3 className="text-lg">Evaluación Financiera de Proyectos TI</h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--vl-muted)' }}>
                  Para determinar si una inversión tecnológica es viable, calculamos el{' '}
                  <span className="px-1 rounded" style={{ background: 'rgba(236,72,153,0.14)', color: 'var(--vl-text)' }}>
                    Valor Actual Neto (VAN)
                  </span>{' '}
                  con formato matemático KaTeX y exportación directa a PDF.
                </p>
                <div className="vl-elevated p-3 text-center text-sm" style={{ fontFamily: 'serif', fontStyle: 'italic' }}>
                  VAN = −I₀ + Σ CFₜ / (1 + r)ᵗ
                </div>
                <div className="grid grid-cols-3 gap-px rounded-md overflow-hidden border" style={{ background: 'var(--vl-border)' }}>
                  {['Escenario', 'Inversión', 'Estado', 'Conservador', '$4,500', 'Viable', 'Esperado', '$4,500', 'Recomendado'].map((cell, i) => (
                    <div
                      key={i}
                      className="px-2.5 py-1.5 text-xs"
                      style={{ background: 'var(--vl-surface)', fontWeight: i < 3 ? 600 : 400 }}
                    >
                      {cell}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'ia' && (
            <div className="grid gap-4">
              <div className="flex items-center justify-between">
                <div className="vl-micro">Crear con Kuraly · IA multimodal</div>
                <span className="vl-pill accent">Texto · Audio · Imagen</span>
              </div>

              <div className="vl-surface p-4 text-xs">
                <div className="vl-micro mb-1.5">Instrucción</div>
                «Recuérdame estudiar estadística mañana a las 18:00 y crea una nota con los temas de intervalos de confianza».
              </div>

              <div className="grid gap-2">
                <div className="vl-surface p-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <Bell size={14} color="var(--vl-accent)" />
                    <span className="font-medium">Recordatorio · Mañana 18:00 · Estudiar estadística</span>
                  </div>
                  <span className="vl-pill green">Listo</span>
                </div>
                <div className="vl-surface p-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <NotebookPen size={14} color="var(--vl-accent)" />
                    <span className="font-medium">Nota · Temas de intervalos de confianza</span>
                  </div>
                  <span className="vl-pill green">Listo</span>
                </div>
              </div>
            </div>
          )}

          {tab === 'android' && (
            <div className="grid gap-4">
              <div className="flex items-center justify-between">
                <div className="vl-micro">Exclusivo en Android</div>
                <span className="vl-pill crit">Alarma exacta</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="vl-surface p-4 grid gap-2.5">
                  <span className="vl-pill crit" style={{ justifySelf: 'start' }}>Pantalla completa</span>
                  <div className="text-sm font-semibold">Tomar Vitamina D #salud</div>
                  <p className="text-xs" style={{ color: 'var(--vl-muted)' }}>
                    Suena aunque el teléfono esté en silencio o bloqueado.
                  </p>
                  <div
                    className="rounded-md text-center text-white text-xs font-medium py-2 mt-1"
                    style={{ background: 'var(--vl-accent)' }}
                  >
                    Desliza para confirmar
                  </div>
                </div>

                <div className="vl-surface p-4 grid gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">4 Widgets nativos</span>
                    <span className="vl-pill green">88% racha</span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--vl-muted)' }}>
                    Hoy, Notas, Acciones rápidas y Horario de clases directo en tu escritorio, más estadísticas en Modo Disciplina.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Composiciones editoriales ---------- */

function CollabShowcase() {
  return (
    <div className="relative pb-10 sm:pr-10">
      <div className="vl-surface overflow-hidden max-w-[380px]">
        <img
          src="/screenshots/lifestyle-collab.jpg"
          alt="Personas colaborando en tiempo real con Kuraly"
          loading="lazy"
          className="w-full aspect-square object-cover block"
        />
      </div>

      <div className="vl-surface mt-4 sm:mt-0 sm:absolute sm:right-0 sm:bottom-6 sm:w-[270px] p-4 text-xs grid gap-2.5">
        <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--vl-muted)' }}>
          <span>Roadmap Q4 · A4</span>
          <span>Pág. 1</span>
        </div>
        <div className="font-semibold text-sm">Lanzamiento Kuraly</div>
        <p className="leading-relaxed" style={{ color: 'var(--vl-muted)' }}>
          Revisar{' '}
          <span
            className="relative inline-block px-1 rounded"
            style={{ background: 'rgba(236, 72, 153, 0.14)', color: 'var(--vl-text)' }}
          >
            <span
              className="absolute -top-4 left-0 px-1.5 py-0.5 rounded text-[10px] font-semibold text-white leading-none"
              style={{ background: '#ec4899' }}
            >
              Sofía
            </span>
            capturas web
          </span>{' '}
          y exportar{' '}
          <span
            className="relative inline-block px-1 rounded"
            style={{ background: 'rgba(59, 130, 246, 0.16)', color: 'var(--vl-text)' }}
          >
            <span
              className="absolute -bottom-4 right-0 px-1.5 py-0.5 rounded text-[10px] font-semibold text-white leading-none"
              style={{ background: '#3b82f6' }}
            >
              Ricardo
            </span>
            resumen en PDF
          </span>
          .
        </p>
        <div className="flex items-center gap-2 pt-2 border-t text-[11px]" style={{ color: 'var(--vl-muted)' }}>
          <span className="inline-block w-1.5 h-3.5 rounded-sm" style={{ background: '#10b981' }} />
          <span>
            <strong style={{ color: '#10b981', fontWeight: 600 }}>Ana</strong> está escribiendo...
          </span>
        </div>
      </div>

      <div className="vl-surface inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium mt-3 sm:mt-0 sm:absolute sm:left-4 sm:bottom-0">
        <Users size={13} color="var(--vl-accent)" />
        <span>Edición colaborativa en tiempo real</span>
      </div>
    </div>
  );
}

function FocusOrganizeShowcase() {
  return (
    <div className="relative pb-8 sm:pl-12">
      <div className="vl-surface overflow-hidden max-w-[380px] sm:ml-auto">
        <img
          src="/screenshots/lifestyle-organiza.jpg"
          alt="Estudiante enfocada organizando sus clases con Kuraly"
          loading="lazy"
          className="w-full aspect-square object-cover block"
        />
      </div>

      <div className="vl-surface mt-4 sm:mt-0 sm:absolute sm:left-0 sm:top-6 sm:w-[215px] p-4 grid gap-2">
        <div className="flex items-center justify-between text-xs" style={{ color: 'var(--vl-muted)' }}>
          <span>Modo Enfoque</span>
          <span>25 min</span>
        </div>
        <div className="text-3xl font-mono font-semibold tracking-tight" style={{ fontVariantNumeric: 'tabular-nums' }}>
          24:15
        </div>
        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--vl-elevated)' }}>
          <div className="h-full w-2/3 rounded-full" style={{ background: 'var(--vl-green)' }} />
        </div>
        <div className="text-[11px]" style={{ color: 'var(--vl-muted)' }}>
          Sincronizado en Web y Android
        </div>
      </div>

      <div className="vl-surface mt-3 sm:mt-0 sm:absolute sm:left-4 sm:bottom-0 sm:w-[225px] p-3.5 text-xs grid gap-1.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Modo Disciplina</span>
          <span className="vl-pill green">88% semana</span>
        </div>
        <div style={{ color: 'var(--vl-muted)' }}>
          7 de 8 recordatorios cumplidos
        </div>
      </div>
    </div>
  );
}

/* ---------- Página Principal ---------- */

export function LandingPage() {
  const { setMode } = useTheme();
  const { updateSetting } = useUserSettings();
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) ?? localStorage.getItem(LEGACY_THEME_KEY);
      return saved === 'dark';
    } catch { return false; }
  });

  useEffect(() => {
    const prev = document.title;
    document.title = 'Kuraly — Notas, agenda y recordatorios en un solo lugar';
    return () => { document.title = prev; };
  }, []);

  const toggle = () => {
    const next = !dark;
    const nextTheme = next ? 'dark' : 'light';
    const apply = () => {
      flushSync(() => {
        setDark(next);
      });
      try {
        localStorage.setItem(THEME_KEY, nextTheme);
        localStorage.setItem('kuraly_web_theme_mode', nextTheme);
      } catch { /* noop */ }
      setMode(nextTheme, { animate: false });
      void updateSetting('themeMode', nextTheme);
    };

    if (typeof document !== 'undefined' && 'startViewTransition' in document) {
      const docWithVT = document as Document & {
        startViewTransition: (cb: () => void) => { finished: Promise<void> };
      };
      docWithVT.startViewTransition(apply);
    } else {
      apply();
    }
  };

  const syncThemeBeforeAuth = () => {
    try {
      if (localStorage.getItem('kuraly_web_theme_mode') === null && localStorage.getItem('veyra_web_theme_mode') === null) {
        void updateSetting('themeMode', dark ? 'dark' : 'light');
      }
    } catch { /* noop */ }
  };

  const faqs = [
    ['¿Qué es Kuraly?', 'Una plataforma de productividad personal que integra notas avanzadas, agenda, recordatorios, Pomodoro e inteligencia artificial.'],
    ['¿En qué dispositivos funciona?', 'En la web (instalable como PWA) y en Android. Tu cuenta y tus datos se sincronizan entre ambos.'],
    ['¿Puedo usarla sin conexión?', 'Sí. Kuraly guarda tus datos en tu dispositivo (IndexedDB en web y SQLite en Android) y los sincroniza al recuperar internet.'],
    ['¿Puedo compartir mis notas?', 'Sí. Puedes invitar a otras personas a notas, carpetas, eventos o recordatorios con permiso de edición o lectura, y editar notas en tiempo real.'],
    ['¿Qué puede hacer la IA?', 'Crear y editar notas, eventos y recordatorios a partir de texto, audio o imágenes. Siempre revisas y editas la propuesta antes de guardar.'],
    ['¿Kuraly es gratuita?', 'Sí, el plan Gratis incluye las funciones principales. El plan Pro amplía los límites de colaboración y archivos adjuntos.'],
  ];

  return (
    <div className={`vl ${dark ? 'vl-dark' : ''}`}>
      {/* TopBar estilo Kuraly */}
      <header className="vl-nav">
        <div className="vl-container vl-nav-inner">
          <a href="#top" aria-label="Kuraly, inicio"><KuralyMark /></a>
          <nav className="vl-nav-links" aria-label="Principal">
            <a href="#funciones">Funciones</a>
            <a href="#notas">Notas</a>
            <a href="#plataformas">Plataformas</a>
            <a href="#planes">Planes</a>
            <a href="#faq">Preguntas</a>
          </nav>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggle}
              aria-label={dark ? 'Tema claro' : 'Tema oscuro'}
              className="grid place-items-center rounded-md border w-8 h-8 cursor-pointer"
              style={{ background: 'var(--vl-surface)', color: 'var(--vl-text)' }}
            >
              {dark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <a href={LOGIN_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-ghost vl-btn-sm hidden sm:inline-flex">
              Iniciar sesión
            </a>
            <a href={SIGNUP_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-primary vl-btn-sm">
              Empezar gratis
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero con interfaz interactiva de Kuraly */}
        <section className="vl-hero">
          <div className="vl-container">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div>
                <h1 className="vl-h1">
                  Organiza todo lo que tienes <span style={{ color: 'var(--vl-accent)' }}>en mente.</span>
                </h1>
                <p className="vl-lead">
                  Notas avanzadas, calendario y recordatorios conectados en un solo espacio. Planifica tus días, escribe sin límites y cumple tus pendientes.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a href={SIGNUP_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-primary">
                  Empieza gratis
                </a>
                <a href="#funciones" className="vl-btn vl-btn-ghost">
                  Explorar funciones
                </a>
              </div>
            </div>

            <InteractiveAppShell onAuthClick={syncThemeBeforeAuth} />
          </div>
        </section>

        {/* Agenda y Recordatorios */}
        <section id="funciones" className="vl-section">
          <div className="vl-container grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="vl-micro mb-3">Agenda y recordatorios</div>
              <h2 className="vl-h2">Un calendario que sí te avisa.</h2>
              <Bullets items={[
                'Calendario mensual, semanal y diario con recurrencias.',
                'Recordatorios con subtareas, prioridades y niveles de control.',
                'Detección de recordatorios médicos (#salud) con aviso escalado.',
                'Eventos vinculados a notas mediante Cuadernos Inteligentes (#clase).',
              ]} />
              <div className="vl-surface p-4 mt-6 grid gap-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Bell size={16} color="var(--vl-danger)" />
                  <span>Alarmas críticas en Android</span>
                </div>
                <p className="text-xs" style={{ color: 'var(--vl-muted)' }}>
                  Alarmas exactas a pantalla completa sobre el bloqueo, con sonidos y vibración.
                </p>
              </div>
            </div>

            <div className="vl-surface p-5 grid gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <CheckSquare size={14} color="var(--vl-accent)" />
                  <span>Subir informe de usabilidad</span>
                </div>
                <span className="vl-pill crit">PRIORIDAD ALTA</span>
              </div>
              <p className="text-xs" style={{ color: 'var(--vl-muted)' }}>
                Exportar la nota multipágina a PDF y subir al aula virtual.
              </p>
              <div className="vl-elevated p-3 grid gap-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="vl-micro">Subtareas (1/3)</span>
                  <span style={{ color: 'var(--vl-muted)' }}>33%</span>
                </div>
                <div className="h-1 rounded-full overflow-hidden" style={{ background: 'var(--vl-surface)' }}>
                  <div className="h-full w-1/3 rounded-full" style={{ background: 'var(--vl-accent)' }} />
                </div>
                <div style={{ color: 'var(--vl-muted)', textDecoration: 'line-through' }}>✓ Revisar tabla de heurísticas</div>
                <div>○ Exportar a PDF en A4</div>
                <div>○ Subir archivo final</div>
              </div>
            </div>
          </div>
        </section>

        {/* Notas y Colaboración */}
        <section id="notas" className="vl-section">
          <div className="vl-container grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="order-2 lg:order-1">
              <CollabShowcase />
            </div>
            <div className="order-1 lg:order-2">
              <div className="vl-micro mb-3">Notas y colaboración</div>
              <h2 className="vl-h2">Desde una nota rápida hasta un documento A4.</h2>
              <Bullets items={[
                'Notas multipágina con formato A4, encabezados y pies de página.',
                'Imágenes, tablas, bloques de código y matemáticas con KaTeX.',
                'Vídeos de YouTube, marcadores enriquecidos y plantillas.',
                'Exportación a PDF con vista previa y márgenes configurables.',
                'Colaboración en tiempo real con permisos de edición o lectura.',
              ]} />
            </div>
          </div>
        </section>

        {/* Enfoque e IA */}
        <section className="vl-section">
          <div className="vl-container grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="vl-micro mb-3">Enfoque e inteligencia artificial</div>
              <h2 className="vl-h2">Menos organizarte, más avanzar.</h2>
              <Bullets items={[
                'Asistente IA por texto, audio o imagen para crear eventos, notas y horarios.',
                'Comando /ia dentro de cualquier nota para redactar o editar.',
                'Temporizador Pomodoro sincronizado entre Web y Android.',
                'Modo Disciplina en Android para medir tu cumplimiento.',
              ]} />
            </div>
            <FocusOrganizeShowcase />
          </div>
        </section>

        {/* Plataformas y Sincronización */}
        <section id="plataformas" className="vl-section">
          <div className="vl-container">
            <div className="vl-micro mb-3">Plataformas</div>
            <h2 className="vl-h2">Web, Android y todo sincronizado.</h2>
            <p className="vl-lead">Empieza en un dispositivo y continúa en otro, con o sin conexión.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-8">
              <div className="vl-surface overflow-hidden flex flex-col">
                <div className="relative aspect-video overflow-hidden border-b" style={{ background: 'var(--vl-elevated)' }}>
                  <img
                    src="/screenshots/lifestyle-web.jpg"
                    alt="Persona trabajando con Kuraly Web en su portátil"
                    loading="lazy"
                    className="w-full h-full object-cover object-center block"
                  />
                  <div className="vl-surface absolute left-3 bottom-3 px-3 py-2 text-xs grid gap-0.5">
                    <span className="font-semibold">Editor A4 · Web</span>
                    <span style={{ color: 'var(--vl-muted)' }}>Multipágina, KaTeX y PDF</span>
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <h3 className="text-lg">Kuraly Web</h3>
                      <span className="vl-pill">PWA instalable</span>
                    </div>
                    <Bullets items={[
                      'Editor completo: multipágina A4, KaTeX, tablas y código.',
                      'Exportación a PDF con vista previa y márgenes.',
                      'Adjuntos desde Google Drive y almacenamiento local.',
                    ]} />
                  </div>
                  <div>
                    <a href={SIGNUP_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-ghost vl-btn-sm">
                      Abrir Kuraly Web
                    </a>
                  </div>
                </div>
              </div>

              <div className="vl-surface overflow-hidden flex flex-col">
                <div className="relative aspect-video overflow-hidden border-b" style={{ background: 'var(--vl-elevated)' }}>
                  <img
                    src="/screenshots/lifestyle-android.jpg"
                    alt="Usuario revisando Kuraly en su teléfono Android"
                    loading="lazy"
                    className="w-full h-full object-cover object-center block"
                  />
                  <div className="vl-surface absolute left-3 bottom-3 px-3 py-2 text-xs grid gap-0.5">
                    <span className="font-semibold">Widget Hoy · Android</span>
                    <span style={{ color: 'var(--vl-muted)' }}>Alarma 15:00 · 3 pendientes</span>
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <h3 className="text-lg">Kuraly Android</h3>
                      <span className="vl-pill">App nativa</span>
                    </div>
                    <Bullets items={[
                      'Alarmas exactas sobre pantalla de bloqueo y en modo silencio.',
                      '4 widgets nativos: Hoy, Notas, Acciones y Horario.',
                      'Horario de clases semanal y estadísticas en Modo Disciplina.',
                    ]} />
                  </div>
                  <div className="text-xs font-medium" style={{ color: 'var(--vl-muted)' }}>
                    Sincroniza con tu cuenta de Kuraly Web.
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-5">
              {[
                {
                  icon: <WifiOff size={16} />,
                  title: 'Funciona sin conexión',
                  desc: 'Tus notas, eventos y recordatorios se guardan primero en tu dispositivo.',
                  meta: 'IndexedDB en Web · SQLite en Android',
                },
                {
                  icon: <RefreshCw size={16} />,
                  title: 'Sincronización automática',
                  desc: 'Al recuperar internet, los cambios pendientes se suben sin que tengas que hacer nada.',
                  meta: 'Cola local en segundo plano',
                },
                {
                  icon: <BellRing size={16} />,
                  title: 'Alertas coordinadas',
                  desc: 'Si completas un recordatorio en la web, la alarma se descarta también en Android.',
                  meta: 'Web ↔ Android en tiempo real',
                },
              ].map((item) => (
                <div key={item.title} className="vl-surface p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div
                      className="w-8 h-8 rounded-md border grid place-items-center mb-3"
                      style={{ background: 'var(--vl-elevated)', color: 'var(--vl-accent)' }}
                    >
                      {item.icon}
                    </div>
                    <h3 className="text-lg font-semibold mb-1.5">{item.title}</h3>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--vl-muted)' }}>
                      {item.desc}
                    </p>
                  </div>
                  <div className="text-xs font-medium pt-3 border-t" style={{ color: 'var(--vl-muted)' }}>
                    {item.meta}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Planes */}
        <section id="planes" className="vl-section">
          <div className="vl-container">
            <div className="vl-micro mb-3">Planes</div>
            <h2 className="vl-h2">Empieza gratis. Crece cuando lo necesites.</h2>
            <p className="vl-lead">
              Todas las herramientas esenciales incluidas desde el primer día. Pasa a Pro cuando trabajes con archivos pesados o equipos más grandes.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-8 max-w-[900px]">
              <div className="vl-surface p-7 flex flex-col justify-between gap-6">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-xl">Gratis</h3>
                    <span className="text-xl font-semibold">$0</span>
                  </div>
                  <p className="text-sm leading-relaxed mt-2" style={{ color: 'var(--vl-muted)' }}>
                    Para organizar tus clases, tareas y notas personales sin límite de tiempo.
                  </p>
                  <Bullets items={[
                    'Notas A4, calendario, recordatorios normales y críticos.',
                    'Asistente IA, Pomodoro y trabajo sin conexión.',
                    'Sincronización entre Web y Android.',
                    'Adjuntos de hasta 3 MB y colaboración básica (10–20 personas).',
                  ]} />
                </div>
                <a href={SIGNUP_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-ghost w-full">
                  Empezar gratis
                </a>
              </div>

              <div
                className="vl-surface p-7 flex flex-col justify-between gap-6"
                style={{ borderColor: 'var(--vl-accent)', borderWidth: '1.5px' }}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-xl">Pro</h3>
                    <span className="vl-pill accent">Más capacidad</span>
                  </div>
                  <p className="text-sm leading-relaxed mt-2" style={{ color: 'var(--vl-muted)' }}>
                    Pensado para proyectos compartidos, documentos pesados y seguimiento avanzado.
                  </p>
                  <Bullets items={[
                    'Todo lo incluido en el plan Gratis.',
                    'Archivos multimedia de hasta 100 MB en alta calidad.',
                    'Hasta 50 colaboradores en notas y carpetas compartidas.',
                    'Exportación de historial y estadísticas de cumplimiento.',
                  ]} />
                </div>
                <a href={SIGNUP_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-primary w-full">
                  Crear cuenta Pro
                </a>
              </div>
            </div>
            <p className="text-sm mt-4" style={{ color: 'var(--vl-muted)' }}>
              No necesitas tarjeta de crédito para comenzar en el plan Gratis.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="vl-section">
          <div className="vl-container" style={{ maxWidth: 820 }}>
            <div className="vl-micro mb-3">Preguntas frecuentes</div>
            <h2 className="vl-h2">Resolvemos tus dudas.</h2>
            <div className="mt-6">
              {faqs.map(([q, a]) => (
                <details key={q}><summary>{q}</summary><p>{a}</p></details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="vl-section">
          <div className="vl-container">
            <div className="vl-surface p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div>
                <h2 className="text-2xl sm:text-3xl">Organiza tus días y notas en Kuraly.</h2>
                <p className="text-sm mt-2" style={{ color: 'var(--vl-muted)' }}>
                  Disponible en Web y Android, listo para funcionar sin conexión.
                </p>
              </div>
              <a href={SIGNUP_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-primary shrink-0">
                Crear cuenta gratis
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="vl-footer">
        <div className="vl-container flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <KuralyMark size={22} />
            <span>· Notas, agenda y recordatorios.</span>
          </div>
          <div className="vl-footer-links">
            <a href={LOGIN_URL} onClick={syncThemeBeforeAuth}>Iniciar sesión</a>
            <a href="/privacy">Privacidad</a>
            <a href="/terms">Términos</a>
            <a href="/delete-account">Eliminar cuenta</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;
