import React from 'react';
import { Crown } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ProBadgeProps {
  size?: 'xs' | 'sm';
  label?: string;
  className?: string;
}

export const ProBadge: React.FC<ProBadgeProps> = ({
  size = 'xs',
  label = 'Pro',
  className,
}) => {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-semibold tracking-wide uppercase border select-none shrink-0',
        'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
        size === 'xs' ? 'px-1.5 py-0.5 text-[9.5px] leading-none' : 'px-2 py-0.5 text-[10.5px] leading-tight',
        className
      )}
    >
      <Crown className={size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
      <span>{label}</span>
    </span>
  );
};
