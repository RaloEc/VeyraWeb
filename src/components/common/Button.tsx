import React, { forwardRef } from 'react';
import { cn } from '../../lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading, children, disabled, ...props }, ref) => {
    const baseStyles =
      'inline-flex items-center justify-center font-medium rounded-md transition-all duration-180 focus:outline-none focus:ring-2 focus:ring-accent/50 disabled:opacity-35 disabled:saturate-50 disabled:shadow-none disabled:pointer-events-none select-none active:scale-[0.98]';

    const variants = {
      primary:
        'bg-accent text-white dark:text-[#0E0F11] hover:opacity-90 shadow-sm font-semibold',
      secondary:
        'bg-veyra-card text-veyra-text border border-veyra-border hover:bg-veyra-elevated hover:border-accent/40',
      ghost:
        'bg-transparent text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated/60',
      danger:
        'bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30 hover:bg-red-500/20',
    };

    const sizes = {
      sm: 'text-xs leading-snug px-2.5 py-1.5 min-h-8 gap-1.5',
      md: 'text-sm leading-snug px-3.5 py-2 min-h-9 gap-2',
      lg: 'text-base leading-snug px-5 py-2.5 min-h-11 gap-2.5',
      icon: 'min-h-9 min-w-9 h-9 w-9 p-0',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {loading && (
          <svg
            className="animate-spin -ml-1 mr-2 h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';

