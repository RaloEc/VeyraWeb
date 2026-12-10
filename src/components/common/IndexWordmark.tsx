import React from 'react';
import { cn } from '../../lib/utils';

export interface IndexWordmarkProps {
  className?: string;
  dotClassName?: string;
}

/**
 * Wordmark oficial de Index:
 * - Space Grotesk Bold (700)
 * - Minúsculas ("index") con tracking -0.03em
 * - Punto de la "i" en teal (#116b67 light / #2DD4BF dark)
 * - Texto grafito (#18181B) en light mode, blanco hueso (#FAFAFA) en dark mode
 */
export const IndexWordmark: React.FC<IndexWordmarkProps> = ({ className, dotClassName }) => (
  <span
    className={cn(
      'inline-flex items-baseline font-bold tracking-[-0.03em] leading-none select-none',
      'text-[#18181B] dark:text-[#FAFAFA]',
      className
    )}
    style={{ fontFamily: '"Space Grotesk", sans-serif' }}
  >
    <span className="relative inline-block">
      <span aria-hidden="true">ı</span>
      <span
        aria-hidden="true"
        className={cn(
          'absolute left-1/2 -translate-x-1/2 top-[0.06em] w-[0.19em] h-[0.19em] rounded-full',
          'bg-[#116b67] dark:bg-[#2DD4BF]',
          dotClassName
        )}
      />
    </span>
    <span>ndex</span>
  </span>
);
