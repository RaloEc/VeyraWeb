import { useEffect, useState } from 'react';
import { liquidTarget } from '../../components/liquid-cursor';
import { flushSync } from 'react-dom';
import {
  Bell,
  BellRing,
  CheckSquare,
  Moon,
  RefreshCw,
  Sun,
  Users,
  WifiOff,
} from 'lucide-react';
import { useTheme } from '../../theme/ThemeProvider';
import { KuralyLogo } from '../../components/common/KuralyLogo';
import { IndexWordmark } from '../../components/common/IndexWordmark';
import { useUserSettings } from '../../context/UserSettingsContext';
import './landing.css';

const THEME_KEY = 'kuraly_landing_theme';
const LEGACY_THEME_KEY = 'veyra_landing_theme';

export const SIGNUP_URL = '/?auth=1&mode=signup';
export const LOGIN_URL = '/?auth=1';

function IndexMark({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold tracking-tight">
      <KuralyLogo size={size} className="block shrink-0" />
      <IndexWordmark className="text-[20px]" />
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

function FaqItem({ id, question, answer }: { id: string; question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  const panelId = `faq-panel-${id}`;
  return (
    <div className="vl-faq-item">
      <button
        type="button"
        className="vl-faq-trigger"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{question}</span>
        <span className="vl-faq-icon" aria-hidden="true">+</span>
      </button>
      <div id={panelId} className="vl-faq-panel" data-open={open}>
        <div className="vl-faq-panel-inner">
          <p>{answer}</p>
        </div>
      </div>
    </div>
  );
}

/* ---------- Composiciones editoriales ---------- */

function CollabShowcase() {
  return (
    <div className="relative pb-4 sm:pb-10 sm:pr-10">
      <div className="vl-surface overflow-hidden max-w-[380px]">
        <img
          src="/screenshots/lifestyle-collab.jpg"
          alt="Personas colaborando en tiempo real con Index"
          loading="lazy"
          className="w-full aspect-square object-cover block vl-photo-depth"
        />
      </div>

      <div className="vl-surface vl-parallax-up vl-ui-mockup relative z-10 -mt-14 mx-3 sm:mx-0 sm:mt-0 sm:absolute sm:right-0 sm:bottom-6 sm:w-[285px] p-4 text-xs grid gap-3">
        <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--vl-muted)' }}>
          <span>Roadmap Q4 · A4</span>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center -space-x-1" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full ring-1 ring-black/20" style={{ background: '#ec4899' }} />
              <span className="w-2.5 h-2.5 rounded-full ring-1 ring-black/20" style={{ background: '#3b82f6' }} />
            </span>
            <span>Pág. 1</span>
          </div>
        </div>
        <div className="font-semibold text-sm">Lanzamiento Index</div>
        <p className="pt-2 pb-3 leading-[2.25]" style={{ color: 'var(--vl-muted)' }}>
          Revisar{' '}
          <span
            className="relative inline-block px-1.5 py-0.5 rounded-sm"
            style={{ background: 'rgba(236, 72, 153, 0.16)', color: 'var(--vl-text)' }}
          >
            <span
              className="absolute left-0 top-0 bottom-0 w-[2px] rounded-full"
              style={{ background: '#ec4899' }}
            />
            <span
              className="vl-cursor-pop absolute -top-[18px] left-0 px-1.5 py-0.5 rounded-t rounded-br text-[10px] font-semibold text-white leading-none shadow-sm whitespace-nowrap"
              style={{ background: '#ec4899' }}
            >
              Sofía
            </span>
            capturas web
          </span>{' '}
          y exportar{' '}
          <span
            className="relative inline-block px-1.5 py-0.5 rounded-sm"
            style={{ background: 'rgba(59, 130, 246, 0.16)', color: 'var(--vl-text)' }}
          >
            <span
              className="absolute right-0 top-0 bottom-0 w-[2px] rounded-full"
              style={{ background: '#3b82f6' }}
            />
            <span
              className="vl-cursor-pop absolute -bottom-[18px] right-0 px-1.5 py-0.5 rounded-b rounded-tl text-[10px] font-semibold text-white leading-none shadow-sm whitespace-nowrap"
              style={{ background: '#3b82f6' }}
            >
              Ricardo
            </span>
            resumen en PDF
          </span>
          .
        </p>
      </div>

      <div className="vl-surface vl-parallax-down vl-ui-mockup relative z-20 -mt-3 ml-5 inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium sm:mt-0 sm:ml-0 sm:absolute sm:left-4 sm:bottom-0">
        <Users size={13} color="var(--vl-accent)" />
        <span>Edición colaborativa en tiempo real</span>
      </div>
    </div>
  );
}

function FocusOrganizeShowcase() {
  return (
    <div className="relative pb-4 sm:pb-8 sm:pl-12">
      <div className="vl-surface overflow-hidden max-w-[380px] sm:ml-auto">
        <img
          src="/screenshots/lifestyle-organiza.jpg"
          alt="Estudiante enfocada organizando sus clases con Index"
          loading="lazy"
          className="w-full aspect-square object-cover block vl-photo-depth"
        />
      </div>

      <div className="relative z-10 -mt-12 mx-2 grid grid-cols-2 gap-2.5 items-end sm:contents">
        <div className="vl-surface vl-parallax-down vl-ui-mockup sm:absolute sm:left-0 sm:top-6 sm:w-[215px] p-3.5 sm:p-4 grid gap-1.5 sm:gap-2">
          <div className="flex items-center justify-between text-[11px] sm:text-xs" style={{ color: 'var(--vl-muted)' }}>
            <span>Modo Enfoque</span>
            <span>25 min</span>
          </div>
          <div className="text-2xl sm:text-3xl font-mono font-semibold tracking-tight" style={{ fontVariantNumeric: 'tabular-nums' }}>
            24:15
          </div>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--vl-elevated)' }}>
            <div className="h-full w-2/3 rounded-full vl-bar-fill" style={{ background: 'var(--vl-green)' }} />
          </div>
          <div className="text-[10px] sm:text-[11px]" style={{ color: 'var(--vl-muted)' }}>
            Sincronizado en Web y Android
          </div>
        </div>

        <div className="vl-surface vl-parallax-up vl-ui-mockup sm:absolute sm:left-4 sm:bottom-0 sm:w-[225px] p-3 sm:p-3.5 text-xs grid gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-semibold">Modo Disciplina</span>
            <span className="vl-pill green">88% semana</span>
          </div>
          <div className="text-[11px] sm:text-xs" style={{ color: 'var(--vl-muted)' }}>
            7 de 8 recordatorios cumplidos
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Página Principal ---------- */

export function LandingPage() {
  const { isDark, setMode } = useTheme();
  const { updateSetting } = useUserSettings();
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) ?? localStorage.getItem(LEGACY_THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved === 'dark';
      return isDark;
    } catch { return isDark; }
  });

  useEffect(() => {
    const prev = document.title;
    document.title = 'Index — Notas, agenda y recordatorios en un solo lugar';
    return () => { document.title = prev; };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof CSS === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const supportsScrollTimeline = CSS.supports('animation-timeline: scroll()');
    const supportsViewTimeline = CSS.supports('animation-timeline: view()');

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const doc = document.documentElement;
        const max = doc.scrollHeight - window.innerHeight;
        const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
        const bar = document.querySelector<HTMLElement>('.vl-scroll-progress');
        if (bar) bar.style.setProperty('--vl-scroll-p', progress.toFixed(4));
      });
    };

    if (!supportsScrollTimeline) {
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    let observer: IntersectionObserver | null = null;
    if (!supportsViewTimeline && 'IntersectionObserver' in window) {
      const targets = document.querySelectorAll<HTMLElement>(
        '.vl-reveal, .vl-bar-fill, .vl-cursor-pop, .vl-subtask-1, .vl-subtask-2, .vl-subtask-3',
      );
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-inview');
              observer?.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
      );
      targets.forEach((el) => observer?.observe(el));
    }

    return () => {
      if (!supportsScrollTimeline) {
        window.removeEventListener('scroll', onScroll);
        if (rafId) window.cancelAnimationFrame(rafId);
      }
      observer?.disconnect();
    };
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
    const nextTheme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_KEY, nextTheme);
      localStorage.setItem('kuraly_web_theme_mode', nextTheme);
    } catch { /* noop */ }
    setMode(nextTheme, { animate: false });
    void updateSetting('themeMode', nextTheme);
  };

  const faqs = [
    ['¿Qué es Index?', 'Una plataforma de productividad personal que integra notas avanzadas, agenda, recordatorios, Pomodoro e inteligencia artificial.'],
    ['¿En qué dispositivos funciona?', 'En la web (instalable como PWA) y en Android. Tu cuenta y tus datos se sincronizan entre ambos.'],
    ['¿Puedo usarla sin conexión?', 'Sí. Index guarda tus datos en tu dispositivo (IndexedDB en web y SQLite en Android) y los sincroniza al recuperar internet.'],
    ['¿Puedo compartir mis notas?', 'Sí. Puedes invitar a otras personas a notas, carpetas, eventos o recordatorios con permiso de edición o lectura, y editar notas en tiempo real.'],
    ['¿Qué puede hacer la IA?', 'Crear y editar notas, eventos y recordatorios a partir de texto, audio o imágenes. Siempre revisas y editas la propuesta antes de guardar.'],
    ['¿Index es gratuita?', 'Sí, el plan Gratis incluye las funciones principales. El plan Pro amplía los límites de colaboración y archivos adjuntos.'],
  ];

  return (
    <div className={`vl ${dark ? 'vl-dark' : ''}`}>
      {/* TopBar estilo Index */}
      <header className="vl-nav">
        <div className="vl-container vl-nav-inner">
          <a href="#top" aria-label="Index, inicio"><IndexMark size={28} /></a>
          <nav className="vl-nav-links" aria-label="Principal">
            <a href="#funciones">Funciones</a>
            <a href="#notas">Notas</a>
            <a href="#plataformas">Plataformas</a>
            <a href="#planes">Planes</a>
            <a href="#faq">Preguntas</a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggle}
              aria-label={dark ? 'Tema claro' : 'Tema oscuro'}
              className="grid place-items-center rounded-md border w-8 h-8 cursor-pointer"
              style={{ background: 'var(--vl-surface)', color: 'var(--vl-text)' }}
            >
              {dark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <a href={LOGIN_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-ghost vl-btn-sm vl-nav-login">
              Iniciar sesión
            </a>
            <a href={SIGNUP_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-primary vl-btn-sm">
              Empezar gratis
            </a>
          </div>
        </div>
        <div className="vl-scroll-progress" aria-hidden="true" />
      </header>

      <main id="top">
        {/* Hero */}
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
                <a href={SIGNUP_URL} onClick={syncThemeBeforeAuth} {...liquidTarget} className="vl-btn vl-btn-primary">
                  Empieza gratis
                </a>
                <a href="#funciones" {...liquidTarget} className="vl-btn vl-btn-ghost">
                  Explorar funciones
                </a>
              </div>
            </div>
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
              <div className="vl-surface vl-reveal vl-reveal-delay-1 p-4 mt-6 grid gap-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Bell size={16} color="var(--vl-danger)" className="vl-bell-ring shrink-0" />
                  <span>Alarmas críticas en Android</span>
                </div>
                <p className="text-xs" style={{ color: 'var(--vl-muted)' }}>
                  Alarmas exactas a pantalla completa sobre el bloqueo, con sonidos y vibración.
                </p>
              </div>
            </div>

            <div className="relative pb-4 sm:pb-6">
              <div className="vl-surface vl-parallax-up vl-ui-mockup p-5 grid gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <CheckSquare size={14} color="var(--vl-accent)" />
                    <span>Subir informe de usabilidad</span>
                  </div>
                  <span className="vl-pill crit vl-cursor-pop">PRIORIDAD ALTA</span>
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
                    <div className="h-full w-1/3 rounded-full vl-bar-fill" style={{ background: 'var(--vl-accent)' }} />
                  </div>
                  <div className="vl-subtask-1" style={{ color: 'var(--vl-muted)', textDecoration: 'line-through' }}>
                    ✓ Revisar tabla de heurísticas
                  </div>
                  <div className="vl-subtask-2">○ Exportar a PDF en A4</div>
                  <div className="vl-subtask-3">○ Subir archivo final</div>
                </div>
              </div>

              <div className="vl-surface vl-parallax-down vl-ui-mockup relative z-10 -mt-3 ml-auto mr-3 w-fit flex items-center gap-2 px-3 py-1.5 text-xs font-medium sm:mt-0 sm:mr-0 sm:ml-0 sm:absolute sm:right-4 sm:bottom-0">
                <BellRing size={13} color="var(--vl-accent)" />
                <span>#clase · Recordatorio vinculado</span>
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
              <div className="vl-surface vl-reveal overflow-hidden flex flex-col">
                <div className="relative aspect-video overflow-hidden border-b" style={{ background: 'var(--vl-elevated)' }}>
                  <img
                    src="/screenshots/lifestyle-web.jpg"
                    alt="Persona trabajando con Index Web en su portátil"
                    loading="lazy"
                    className="w-full h-full object-cover object-center block"
                  />
                  <div className="vl-surface vl-parallax-badge vl-ui-mockup absolute left-3 bottom-6 px-3 py-2 text-xs grid gap-0.5">
                    <span className="font-semibold">Editor A4 · Web</span>
                    <span style={{ color: 'var(--vl-muted)' }}>Multipágina, KaTeX y PDF</span>
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <h3 className="text-lg">Index Web</h3>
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
                      Abrir Index Web
                    </a>
                  </div>
                </div>
              </div>

              <div className="vl-surface vl-reveal vl-reveal-delay-1 overflow-hidden flex flex-col">
                <div className="relative aspect-video overflow-hidden border-b" style={{ background: 'var(--vl-elevated)' }}>
                  <img
                    src="/screenshots/lifestyle-android.jpg"
                    alt="Usuario revisando Index en su teléfono Android"
                    loading="lazy"
                    className="w-full h-full object-cover object-center block"
                  />
                  <div className="vl-surface vl-parallax-badge vl-ui-mockup absolute left-3 bottom-6 px-3 py-2 text-xs grid gap-0.5">
                    <span className="font-semibold">Widget Hoy · Android</span>
                    <span style={{ color: 'var(--vl-muted)' }}>Alarma 15:00 · 3 pendientes</span>
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <h3 className="text-lg">Index Android</h3>
                      <span className="vl-pill">App nativa</span>
                    </div>
                    <Bullets items={[
                      'Alarmas exactas sobre pantalla de bloqueo y en modo silencio.',
                      '4 widgets nativos: Hoy, Notas, Acciones y Horario.',
                      'Horario de clases semanal y estadísticas en Modo Disciplina.',
                    ]} />
                  </div>
                  <div className="text-xs font-medium" style={{ color: 'var(--vl-muted)' }}>
                    Sincroniza con tu cuenta de Index Web.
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
              ].map((item, idx) => (
                <div
                  key={item.title}
                  className={`vl-surface vl-reveal ${idx === 1 ? 'vl-reveal-delay-1' : idx === 2 ? 'vl-reveal-delay-2' : ''} p-5 flex flex-col justify-between gap-4`}
                >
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
              <div className="vl-surface vl-reveal p-7 flex flex-col justify-between gap-6">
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
                className="vl-surface vl-reveal vl-reveal-delay-1 p-7 flex flex-col justify-between gap-6"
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
              {faqs.map(([q, a], idx) => (
                <FaqItem key={q} id={String(idx)} question={q} answer={a} />
              ))}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="vl-section">
          <div className="vl-container">
            <div className="vl-surface vl-reveal p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div>
                <h2 className="text-2xl sm:text-3xl">Organiza tus días y notas en Index.</h2>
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
            <IndexMark size={28} />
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
