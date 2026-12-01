import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Bell, BellRing, Moon, NotebookPen, RefreshCw, Sun, Users, WifiOff } from 'lucide-react';
import { useTheme } from '../../theme/ThemeProvider';
import { useUserSettings } from '../../context/UserSettingsContext';
import './landing.css';

const THEME_KEY = 'veyra_landing_theme';

export const SIGNUP_URL = '/?auth=1&mode=signup';
export const LOGIN_URL = '/?auth=1';

function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold text-[18px] tracking-tight">
      <span
        className="grid place-items-center rounded-lg"
        style={{ width: size, height: size, background: 'var(--vl-accent)' }}
      >
        <svg width={size * 0.66} height={size * 0.66} viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <path d="M28 32 L50 72 L72 32" stroke="#fff" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="50" cy="40" r="6" fill="#fff" />
        </svg>
      </span>
      Veyra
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

/* ---------- Capturas reales y maquetas pendientes ---------- */

function CalendarShowcase() {
  const days = [
    { d: 'L', n: '30', dot: '#3b82f6' },
    { d: 'M', n: '1', dot: '#10b981' },
    { d: 'X', n: '2', dot: '#ec4899' },
    { d: 'J', n: '3', dot: '#ef4444' },
    { d: 'V', n: '4', dot: '#8b5cf6' },
    { d: 'S', n: '5' },
    { d: 'D', n: '6' },
  ];
  const items = [
    { time: '09:00', title: 'Tomar Vitamina D #salud', meta: 'Diario · Aviso médico', crit: true },
    { time: '10:00', title: 'Reunión de planificación Q4', meta: 'Google Meet · #trabajo' },
    { time: '15:00', title: 'Subir informe de usabilidad', meta: '1 de 3 subtareas · #clase', crit: true },
  ];

  return (
    <div className="vl-card p-5 grid gap-4">
      <div className="flex items-center justify-between">
        <strong className="text-base font-semibold">Semana · Nov – Dic</strong>
        <span className="vl-pill">Mes · Semana · Día</span>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center">
        {days.map((day, i) => (
          <div
            key={day.n}
            className="rounded-xl py-2 grid justify-items-center gap-1"
            style={{
              background: i === 0 ? 'var(--vl-accent)' : 'var(--vl-bg-alt)',
              color: i === 0 ? '#fff' : 'var(--vl-text)',
            }}
          >
            <span className="text-[11px]" style={{ opacity: i === 0 ? 0.85 : 0.6 }}>{day.d}</span>
            <span className="text-sm font-semibold">{day.n}</span>
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: i === 0 ? '#fff' : day.dot || 'transparent' }}
            />
          </div>
        ))}
      </div>

      <div className="grid gap-2.5">
        {items.map((item) => (
          <div
            key={item.title}
            className="flex items-center gap-3 rounded-xl p-3 border"
            style={{ background: 'var(--vl-bg-alt)' }}
          >
            <span className="text-xs font-medium w-10 shrink-0" style={{ color: 'var(--vl-muted)' }}>
              {item.time}
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{item.title}</div>
              <div className="text-xs truncate" style={{ color: 'var(--vl-muted)' }}>{item.meta}</div>
            </div>
            {item.crit && <span className="vl-pill crit shrink-0">Crítico</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function CollabShowcase() {
  return (
    <div className="relative pb-10 sm:pr-12">
      <div className="vl-card overflow-hidden max-w-[380px]">
        <img
          src="/screenshots/lifestyle-collab.jpg"
          alt="Personas colaborando en tiempo real con Veyra"
          loading="lazy"
          className="w-full aspect-square object-cover block"
        />
      </div>

      {/* Tarjeta compacta con cursores colaborativos (ubicada abajo a la derecha para no tapar los rostros) */}
      <div
        className="vl-card mt-4 sm:mt-0 sm:absolute sm:right-0 sm:bottom-6 sm:w-[270px] p-4 text-xs grid gap-2.5"
      >
        <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--vl-muted)' }}>
          <span>Roadmap Q4 · A4</span>
          <span>Pág. 1</span>
        </div>
        <div className="font-semibold text-sm">Lanzamiento Veyra</div>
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
            style={{ background: 'rgba(59, 130, 246, 0.14)', color: 'var(--vl-text)' }}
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

      <div
        className="vl-card inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium mt-3 sm:mt-0 sm:absolute sm:left-4 sm:bottom-0"
      >
        <Users size={14} color="var(--vl-accent)" />
        <span>Edición colaborativa en tiempo real</span>
      </div>
    </div>
  );
}

function FocusOrganizeShowcase() {
  return (
    <div className="relative pb-8 sm:pl-12">
      <div className="vl-card overflow-hidden max-w-[380px] sm:ml-auto">
        <img
          src="/screenshots/lifestyle-organiza.jpg"
          alt="Estudiante enfocada organizando sus clases con Veyra"
          loading="lazy"
          className="w-full aspect-square object-cover block"
        />
      </div>

      {/* Tarjeta compacta de Pomodoro arriba a la izquierda (sobre el fondo de la ventana, sin tapar el rostro) */}
      <div className="vl-card mt-4 sm:mt-0 sm:absolute sm:left-0 sm:top-6 sm:w-[210px] p-4 grid gap-2">
        <div className="flex items-center justify-between text-xs" style={{ color: 'var(--vl-muted)' }}>
          <span>Modo Enfoque</span>
          <span>25 min</span>
        </div>
        <div className="text-3xl font-semibold tracking-tight" style={{ fontVariantNumeric: 'tabular-nums' }}>
          24:15
        </div>
        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--vl-bg-alt)' }}>
          <div className="h-full w-2/3 rounded-full" style={{ background: 'var(--vl-accent)' }} />
        </div>
        <div className="text-[11px]" style={{ color: 'var(--vl-muted)' }}>
          Sincronizado en Web y Android
        </div>
      </div>

      {/* Tarjeta compacta de Modo Disciplina / #clase abajo a la izquierda */}
      <div className="vl-card mt-3 sm:mt-0 sm:absolute sm:left-4 sm:bottom-0 sm:w-[225px] p-3.5 text-xs grid gap-1.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Modo Disciplina</span>
          <span className="vl-pill">88% semana</span>
        </div>
        <div style={{ color: 'var(--vl-muted)' }}>
          7 de 8 recordatorios cumplidos
        </div>
      </div>
    </div>
  );
}

function HeroShowcase() {
  const agenda = [
    { time: '09:00', title: 'Tomar Vitamina D', tag: '#salud', crit: true },
    { time: '10:00', title: 'Reunión Q4', tag: '#trabajo' },
    { time: '15:00', title: 'Informe de usabilidad', tag: '#clase', crit: true },
  ];

  return (
    <div className="vl-card vl-window">
      <div className="vl-window-bar items-center justify-between">
        <div className="flex items-center gap-1.5">
          <i className="vl-dot" />
          <i className="vl-dot" />
          <i className="vl-dot" />
        </div>
        <div className="flex items-center gap-2 text-[11px] font-medium" style={{ color: 'var(--vl-muted)' }}>
          <span>24:15 · Enfoque</span>
          <span>·</span>
          <span>Sincronizado</span>
        </div>
      </div>

      <div className="p-5 grid gap-4">
        <div className="flex items-center justify-between">
          <strong className="text-base font-semibold">Hoy · Domingo 29</strong>
          <span className="vl-pill">3 actividades</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {/* Columna Agenda */}
          <div className="sm:col-span-3 grid gap-2">
            {agenda.map((item) => (
              <div
                key={item.title}
                className="flex items-center gap-2.5 rounded-xl p-2.5 border"
                style={{ background: 'var(--vl-bg-alt)' }}
              >
                <span className="text-[11px] font-medium w-9 shrink-0" style={{ color: 'var(--vl-muted)' }}>
                  {item.time}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">{item.title}</div>
                  <div className="text-[11px]" style={{ color: 'var(--vl-muted)' }}>{item.tag}</div>
                </div>
                {item.crit && <span className="vl-pill crit text-[10px]">Crítico</span>}
              </div>
            ))}
          </div>

          {/* Columna Nota A4 vinculada */}
          <div
            className="sm:col-span-2 rounded-xl p-3 border flex flex-col justify-between gap-2"
            style={{ background: 'var(--vl-bg-alt)' }}
          >
            <div>
              <div className="text-[10px] font-medium" style={{ color: 'var(--vl-muted)' }}>
                Nota · Formato A4
              </div>
              <div className="text-xs font-semibold mt-0.5">Usabilidad IHM</div>
              <div className="mt-2 rounded-lg p-2 text-center text-xs" style={{ background: 'var(--vl-surface)', fontFamily: 'serif', fontStyle: 'italic' }}>
                T = a + b log₂(2D/W)
              </div>
            </div>
            <div className="text-[10px] flex items-center justify-between pt-2 border-t" style={{ color: 'var(--vl-muted)' }}>
              <span>Sofía editando</span>
              <span>PDF</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PhoneMock() {
  return (
    <div className="vl-card p-2.5 rounded-3xl" style={{ width: 160 }}>
      <div className="rounded-2xl p-3 grid gap-2" style={{ background: 'var(--vl-bg-alt)' }}>
        <div className="vl-pill crit" style={{ justifySelf: 'start' }}>Alarma</div>
        <div className="text-xs font-semibold">Tomar medicamento</div>
        <div className="text-[11px]" style={{ color: 'var(--vl-muted)' }}>13:30 · Pantalla completa</div>
        <div className="rounded-full text-center text-white text-[11px] py-2" style={{ background: 'var(--vl-accent)' }}>
          Desliza para confirmar
        </div>
      </div>
    </div>
  );
}

function AIMock() {
  return (
    <div className="vl-card p-6">
      <div className="rounded-2xl p-4" style={{ background: 'var(--vl-bg-alt)' }}>
        <div className="text-xs mb-1.5" style={{ color: 'var(--vl-muted)' }}>Tú</div>
        «Recuérdame estudiar matemáticas mañana a las 16:00 y crea una nota con los temas a repasar».
      </div>
      <div className="grid gap-2 mt-4">
        <div className="flex items-center gap-3 rounded-xl p-3 border">
          <Bell size={18} color="var(--vl-accent)" />
          <span className="flex-1 font-medium">Recordatorio · Mañana 16:00</span>
        </div>
        <div className="flex items-center gap-3 rounded-xl p-3 border">
          <NotebookPen size={18} color="var(--vl-accent)" />
          <span className="flex-1 font-medium">Nota · Temas a repasar</span>
        </div>
      </div>
    </div>
  );
}

/* ---------- Página ---------- */

export function LandingPage() {
  const { setMode } = useTheme();
  const { updateSetting } = useUserSettings();
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem(THEME_KEY) === 'dark'; } catch { return false; }
  });

  useEffect(() => {
    const prev = document.title;
    document.title = 'Veyra — Notas, agenda y recordatorios en un solo lugar';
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
        localStorage.setItem('veyra_web_theme_mode', nextTheme);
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
      if (localStorage.getItem('veyra_web_theme_mode') === null) {
        void updateSetting('themeMode', dark ? 'dark' : 'light');
      }
    } catch { /* noop */ }
  };

  const faqs = [
    ['¿Qué es Veyra?', 'Una plataforma de productividad personal que integra notas, agenda, recordatorios, Pomodoro e inteligencia artificial.'],
    ['¿En qué dispositivos funciona?', 'En la web (instalable como PWA) y en Android. Tu cuenta y tus datos se sincronizan entre ambos.'],
    ['¿Puedo usarla sin conexión?', 'Sí. Veyra guarda tus datos en el dispositivo y los sincroniza cuando recuperas la conexión.'],
    ['¿Puedo compartir mis notas?', 'Sí. Puedes invitar a otras personas a notas, carpetas, eventos o recordatorios con permiso de edición o lectura, y editar notas en tiempo real.'],
    ['¿Qué puede hacer la IA?', 'Crear y editar notas, eventos y recordatorios a partir de texto, audio o imágenes. Siempre puedes revisar y editar la propuesta antes de guardar.'],
    ['¿Veyra es gratuita?', 'Puedes empezar gratis. Algunos límites, como los de colaboración, son mayores en el plan Pro.'],
  ];

  return (
    <div className={`vl ${dark ? 'vl-dark' : ''}`}>
      {/* Nav */}
      <header className="vl-nav">
        <div className="vl-container vl-nav-inner">
          <a href="#top" aria-label="Veyra, inicio"><Logo /></a>
          <nav className="vl-nav-links" aria-label="Principal">
            <a href="#funciones">Funciones</a>
            <a href="#plataformas">Plataformas</a>
            <a href="#planes">Planes</a>
            <a href="#faq">Preguntas</a>
          </nav>
          <div className="flex items-center gap-3">
            <button onClick={toggle} aria-label={dark ? 'Tema claro' : 'Tema oscuro'} className="grid place-items-center rounded-full border w-10 h-10 cursor-pointer" style={{ background: 'var(--vl-surface)', color: 'var(--vl-text)' }}>
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <a href={LOGIN_URL} onClick={syncThemeBeforeAuth} className="text-sm font-medium hidden sm:inline" style={{ color: 'var(--vl-muted)' }}>Iniciar sesión</a>
            <a href={SIGNUP_URL} onClick={syncThemeBeforeAuth} className="vl-btn vl-btn-primary vl-btn-sm">Empezar gratis</a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="vl-hero">
          <div className="vl-container vl-hero-grid">
            <div>
              <h1 className="vl-h1">Organiza todo lo que tienes <span className="vl-accent-text">en mente.</span></h1>
              <p className="vl-lead">
                Tus notas, recordatorios y calendario en un solo lugar. Planifica tus días,
                escribe tus ideas y mantén el enfoque.
              </p>
              <div className="flex flex-wrap gap-3 mt-8">
                <a href={SIGNUP_URL} className="vl-btn vl-btn-primary">Empieza gratis</a>
                <a href="#funciones" className="vl-btn vl-btn-ghost">Ver funciones</a>
              </div>
              <p className="text-sm mt-4" style={{ color: 'var(--vl-muted)' }}>
                Disponible en web y Android. Funciona sin conexión.
              </p>
            </div>
            <div className="vl-mock">
              <HeroShowcase />
              <div className="hidden sm:block absolute -right-3 -bottom-10" aria-hidden="true"><PhoneMock /></div>
            </div>
          </div>
        </section>

        {/* Pilares */}
        <section id="funciones" className="vl-section">
          <div className="vl-container">
            <h2 className="vl-h2">Organiza, crea y avanza en un solo lugar.</h2>
            <div className="vl-grid-3">
              {[
                { t: 'Organiza', d: 'Controla tus actividades, eventos y pendientes con calendario y recordatorios.' },
                { t: 'Crea', d: 'Escribe desde apuntes rápidos hasta documentos completos en formato A4.' },
                { t: 'Avanza', d: 'Mantén el enfoque con Pomodoro y crea tareas con ayuda de la IA.' },
              ].map((p) => (
                <div key={p.t} className="vl-card p-6 h-full">
                  <h3 className="text-xl mb-2">{p.t}</h3>
                  <p style={{ color: 'var(--vl-muted)' }}>{p.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Agenda */}
        <section className="vl-section vl-alt">
          <div className="vl-container vl-grid-2">
            <div>
              <h2 className="vl-h2">Un calendario que sí te avisa.</h2>
              <Bullets items={[
                'Calendario mensual, semanal y diario.',
                'Recordatorios con subtareas, prioridades y recurrencias.',
                'Alertas normales y críticas.',
                'Eventos vinculados a notas y recordatorios.',
                'Detección de recordatorios médicos con aviso escalado a colaboradores.',
              ]} />
              <div className="vl-card p-5 mt-6" role="note">
                <strong className="flex items-center gap-2 font-semibold"><Bell size={18} color="var(--vl-danger)" /> Alarmas críticas en Android</strong>
                <p className="mt-2 text-sm" style={{ color: 'var(--vl-muted)' }}>
                  Alarmas exactas, pantalla completa sobre el bloqueo, sonidos y vibración.
                </p>
              </div>
            </div>
            <CalendarShowcase />
          </div>
        </section>

        {/* Notas */}
        <section className="vl-section">
          <div className="vl-container vl-grid-2 vl-reverse">
            <CollabShowcase />
            <div>
              <h2 className="vl-h2">Desde una nota rápida hasta un documento completo.</h2>
              <Bullets items={[
                'Notas multipágina con formato A4, encabezados y pies de página.',
                'Imágenes, tablas, código con resaltado y matemáticas (KaTeX).',
                'Vídeos de YouTube y enlaces enriquecidos.',
                'Plantillas, carpetas y exportación a PDF.',
                'Colaboración en tiempo real con permisos de edición o lectura.',
              ]} />
            </div>
          </div>
        </section>

        {/* IA */}
        <section className="vl-section vl-alt">
          <div className="vl-container vl-grid-2">
            <div>
              <h2 className="vl-h2">Dilo como quieras. Veyra lo prepara.</h2>
              <p className="vl-lead">Describe lo que necesitas por texto, audio o imagen y Veyra crea o modifica tus notas, eventos y recordatorios.</p>
              <Bullets items={[
                'Crea varias acciones a la vez, incluido un horario desde una imagen.',
                'Comando /ia dentro de cualquier nota.',
                'Revisas y editas la propuesta antes de guardar.',
              ]} />
            </div>
            <AIMock />
          </div>
        </section>

        {/* Enfoque */}
        <section className="vl-section">
          <div className="vl-container vl-grid-2 vl-reverse">
            <FocusOrganizeShowcase />
            <div>
              <h2 className="vl-h2">Menos organizarte, más hacer.</h2>
              <Bullets items={[
                'Pomodoro con ciclos de trabajo y descanso personalizables.',
                'Sincronizado entre tus dispositivos.',
                'Modo Disciplina en Android para medir tu cumplimiento de recordatorios.',
              ]} />
            </div>
          </div>
        </section>

        {/* Plataformas */}
        <section id="plataformas" className="vl-section vl-alt">
          <div className="vl-container">
            <h2 className="vl-h2">Web, Android y todo sincronizado.</h2>
            <p className="vl-lead">Empieza en un dispositivo y continúa en otro, con o sin conexión.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-10">
              <div className="vl-card overflow-hidden flex flex-col">
                <div className="relative aspect-video overflow-hidden border-b" style={{ background: 'var(--vl-bg-alt)' }}>
                  <img
                    src="/screenshots/lifestyle-web.jpg"
                    alt="Persona trabajando con Veyra Web en su portátil"
                    loading="lazy"
                    className="w-full h-full object-cover object-center block"
                  />
                  <div
                    className="vl-card absolute left-3 bottom-3 px-3 py-2 text-xs grid gap-0.5"
                  >
                    <span className="font-semibold">Editor A4 · Web</span>
                    <span style={{ color: 'var(--vl-muted)' }}>Multipágina, KaTeX y PDF</span>
                  </div>
                </div>
                <div className="p-7 flex-1 flex flex-col justify-between gap-6">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <h3 className="text-xl">Veyra Web</h3>
                      <span className="vl-pill">PWA instalable</span>
                    </div>
                    <p className="text-sm" style={{ color: 'var(--vl-muted)' }}>
                      Pensada para trabajar en pantalla grande con documentos largos y organización detallada.
                    </p>
                    <Bullets items={[
                      'Editor completo: multipágina A4, KaTeX, tablas y código.',
                      'Exportación a PDF con vista previa y márgenes.',
                      'Adjuntos desde Google Drive y almacenamiento local en el navegador.',
                    ]} />
                  </div>
                  <div>
                    <a href={SIGNUP_URL} className="vl-btn vl-btn-ghost vl-btn-sm">Abrir Veyra Web</a>
                  </div>
                </div>
              </div>

              <div className="vl-card overflow-hidden flex flex-col">
                <div className="relative aspect-video overflow-hidden border-b" style={{ background: 'var(--vl-bg-alt)' }}>
                  <img
                    src="/screenshots/lifestyle-android.jpg"
                    alt="Usuario revisando Veyra en su teléfono Android"
                    loading="lazy"
                    className="w-full h-full object-cover object-center block"
                  />
                  <div
                    className="vl-card absolute left-3 bottom-3 px-3 py-2 text-xs grid gap-0.5"
                  >
                    <span className="font-semibold">Widget Hoy · Android</span>
                    <span style={{ color: 'var(--vl-muted)' }}>Alarma 15:00 · 3 pendientes</span>
                  </div>
                </div>
                <div className="p-7 flex-1 flex flex-col justify-between gap-6">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <h3 className="text-xl">Veyra Android</h3>
                      <span className="vl-pill">App nativa</span>
                    </div>
                    <p className="text-sm" style={{ color: 'var(--vl-muted)' }}>
                      Diseñada para el día a día, las clases y los recordatorios que no pueden fallar.
                    </p>
                    <Bullets items={[
                      'Alarmas exactas sobre pantalla de bloqueo y en modo silencio.',
                      '4 widgets nativos en escritorio: Hoy, Notas, Acciones y Horario.',
                      'Horario de clases semanal y estadísticas en Modo Disciplina.',
                    ]} />
                  </div>
                  <div className="text-xs font-medium" style={{ color: 'var(--vl-muted)' }}>
                    Sincroniza con tu cuenta de Veyra Web.
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-5">
              {[
                {
                  icon: <WifiOff size={18} />,
                  title: 'Funciona sin conexión',
                  desc: 'Tus notas, eventos y recordatorios se guardan primero en tu dispositivo.',
                  meta: 'IndexedDB en Web · SQLite en Android',
                },
                {
                  icon: <RefreshCw size={18} />,
                  title: 'Sincronización automática',
                  desc: 'Al recuperar internet, los cambios pendientes se suben sin que tengas que hacer nada.',
                  meta: 'Cola local en segundo plano',
                },
                {
                  icon: <BellRing size={18} />,
                  title: 'Alertas coordinadas',
                  desc: 'Si completas un recordatorio en la web, la alarma se descarta también en Android.',
                  meta: 'Web ↔ Android en tiempo real',
                },
              ].map((item) => (
                <div key={item.title} className="vl-card p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div
                      className="w-9 h-9 rounded-lg border grid place-items-center mb-4"
                      style={{ background: 'var(--vl-bg-alt)', color: 'var(--vl-accent)' }}
                    >
                      {item.icon}
                    </div>
                    <h3 className="text-base mb-1.5">{item.title}</h3>
                    <p className="text-sm" style={{ color: 'var(--vl-muted)' }}>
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
            <h2 className="vl-h2">Empieza gratis. Crece cuando lo necesites.</h2>
            <p className="vl-lead">
              Todas las herramientas esenciales incluidas desde el primer día. Pasa a Pro cuando trabajes con archivos pesados o equipos más grandes.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-10 max-w-[920px]">
              <div className="vl-card p-8 flex flex-col justify-between gap-8">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-2xl">Gratis</h3>
                    <span className="text-2xl font-semibold">$0</span>
                  </div>
                  <p className="text-sm mt-2" style={{ color: 'var(--vl-muted)' }}>
                    Para organizar tus clases, tareas y notas personales sin límite de tiempo.
                  </p>
                  <Bullets items={[
                    'Notas A4, calendario, recordatorios normales y críticos.',
                    'Asistente IA, Pomodoro y trabajo sin conexión.',
                    'Sincronización entre Web y Android.',
                    'Adjuntos de hasta 3 MB y colaboración básica (hasta 10–20 personas).',
                  ]} />
                </div>
                <a href={SIGNUP_URL} className="vl-btn vl-btn-ghost w-full">Empezar gratis</a>
              </div>

              <div
                className="vl-card p-8 flex flex-col justify-between gap-8"
                style={{ borderColor: 'var(--vl-accent)', borderWidth: '1.5px' }}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-2xl">Pro</h3>
                    <span className="vl-pill" style={{ background: 'var(--vl-accent-soft)', color: 'var(--vl-accent)' }}>
                      Más capacidad
                    </span>
                  </div>
                  <p className="text-sm mt-2" style={{ color: 'var(--vl-muted)' }}>
                    Pensado para proyectos compartidos, documentos pesados y seguimiento avanzado.
                  </p>
                  <Bullets items={[
                    'Todo lo incluido en el plan Gratis.',
                    'Archivos multimedia de hasta 100 MB en alta calidad.',
                    'Hasta 50 colaboradores en notas y carpetas compartidas.',
                    'Exportación de historial y estadísticas de cumplimiento.',
                  ]} />
                </div>
                <a href={SIGNUP_URL} className="vl-btn vl-btn-primary w-full">Crear cuenta Pro</a>
              </div>
            </div>
            <p className="text-xs mt-4" style={{ color: 'var(--vl-muted)' }}>
              No necesitas tarjeta de crédito para comenzar en el plan Gratis.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="vl-section vl-alt">
          <div className="vl-container" style={{ maxWidth: 800 }}>
            <h2 className="vl-h2">Preguntas frecuentes</h2>
            <div className="mt-8">
              {faqs.map(([q, a]) => (
                <details key={q}><summary>{q}</summary><p>{a}</p></details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="vl-section">
          <div className="vl-container">
            <div className="vl-cta">
              <h2 className="text-3xl sm:text-5xl">Organiza tus días y notas en Veyra.</h2>
              <a href={SIGNUP_URL} className="vl-btn">Crear cuenta gratis</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="vl-footer">
        <div className="vl-container flex flex-wrap items-center justify-between gap-6">
          <div className="grid gap-2">
            <Logo size={24} />
            <span>© {new Date().getFullYear()} Veyra. Notas, agenda y recordatorios.</span>
          </div>
          <div className="vl-footer-links">
            <a href={LOGIN_URL}>Iniciar sesión</a>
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
