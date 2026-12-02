const cssVarColor = (varName, fallback) => {
  const base = fallback ? `var(${varName}, ${fallback})` : `var(${varName})`;
  return ({ opacityValue }) => {
    if (opacityValue !== undefined && !Number.isNaN(Number(opacityValue))) {
      const pct = Math.round(Number(opacityValue) * 10000) / 100;
      if (pct < 100) {
        return `color-mix(in srgb, ${base} ${pct}%, transparent)`;
      }
    }
    return base;
  };
};

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: cssVarColor('--accent-primary'),
          muted: cssVarColor('--accent-muted'),
          bg: 'var(--accent-bg)',
        },
        canvas: cssVarColor('--bg-main'),
        surface: cssVarColor('--bg-surface'),
        veyra: {
          canvas: cssVarColor('--bg-main'),
          card: cssVarColor('--bg-surface'),
          elevated: cssVarColor('--bg-elevated'),
          hover: cssVarColor('--bg-hover', 'rgba(255, 255, 255, 0.04)'),
          border: cssVarColor('--border-main', 'rgba(255, 255, 255, 0.10)'),
          borderSubtle: cssVarColor('--border-subtle', 'rgba(255, 255, 255, 0.06)'),
          text: cssVarColor('--text-main', '#F3F4F6'),
          muted: cssVarColor('--text-muted', '#9CA3AF'),
          subtle: cssVarColor('--text-subtle', '#6B7280'),
          teal: {
            DEFAULT: cssVarColor('--accent-primary'),
            hover: cssVarColor('--accent-muted'),
            glow: 'var(--accent-bg)',
            subtle: 'var(--accent-bg)',
          },
          priority: {
            normal: '#0D9488',
            strict: '#F59E0B',
            critical: '#E11D48',
          }
        }
      },
      borderRadius: {
        'sm': '6px',
        'md': '8px',
        'lg': '8px',
        'xl': '12px',
        'pill': '9999px',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      fontSize: {
        xs: ['var(--text-xs)', { lineHeight: '1.35' }],
        sm: ['var(--text-sm)', { lineHeight: '1.45' }],
        base: ['var(--text-base)', { lineHeight: '1.55' }],
        lg: ['var(--text-lg)', { lineHeight: '1.5' }],
        xl: ['var(--text-xl)', { lineHeight: '1.35' }],
        '2xl': ['var(--text-2xl)', { lineHeight: '1.25' }],
        '3xl': ['var(--text-3xl)', { lineHeight: '1.2' }],
        '4xl': ['var(--text-4xl)', { lineHeight: '1.15' }],
        '5xl': ['var(--text-5xl)', { lineHeight: '1.1' }],
        display: ['var(--text-display)', { lineHeight: '1.1' }],
        'heading-1': ['var(--text-h1)', { lineHeight: '1.15', letterSpacing: '-0.025em' }],
        'heading-2': ['var(--text-h2)', { lineHeight: '1.2', letterSpacing: '-0.02em' }],
        'heading-3': ['var(--text-h3)', { lineHeight: '1.3', letterSpacing: '-0.015em' }],
        'heading-4': ['var(--text-h4)', { lineHeight: '1.3', letterSpacing: '-0.01em' }],
      },
      transitionDuration: {
        DEFAULT: '150ms',
      },
      boxShadow: {
        'xs': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        'elevated': '0 4px 16px rgba(0, 0, 0, 0.12)',
        'sm': '0 1px 2px rgba(0, 0, 0, 0.05)',
      }
    },
  },
  plugins: [],
}
