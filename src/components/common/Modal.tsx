import React, { useEffect, useRef, useState } from 'react';
import { Minus, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimize?: () => void;
  isMinimized?: boolean;
  title?: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl';
  placement?: 'center' | 'floating-right' | 'embedded';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  onMinimize,
  isMinimized = false,
  title,
  description,
  children,
  className,
  maxWidth = 'md',
  placement = 'center',
}) => {
  const [isMounted, setIsMounted] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isMinimized) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isMinimized, onClose]);

  useEffect(() => {
    if (placement !== 'floating-right') {
      clearCloseTimer();
      setIsMounted(isOpen);
      setIsClosing(false);
      return;
    }

    clearCloseTimer();
    if (isOpen) {
      setIsMounted(true);
      setIsClosing(false);
    } else if (isMounted) {
      setIsClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        setIsMounted(false);
        setIsClosing(false);
        closeTimerRef.current = null;
      }, 240);
    }

    return clearCloseTimer;
  }, [isOpen, isMounted, placement]);

  const maxWidths = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    '5xl': 'max-w-5xl',
  };

  const headerAndBody = (
    <>
      <div className="flex items-start justify-between mb-3 shrink-0">
        <div>
          {title && (
            <h3 className="text-heading-4 font-semibold text-veyra-text">
              {title}
            </h3>
          )}
          {description && (
            <p className="text-sm text-veyra-muted mt-0.5 leading-snug">{description}</p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onMinimize && (
            <button
              type="button"
              onClick={onMinimize}
              title="Minimizar"
              aria-label="Minimizar diálogo"
              className="text-veyra-muted hover:text-veyra-text p-1.5 rounded-lg hover:bg-veyra-card transition-colors duration-180 cursor-pointer"
            >
              <Minus className="w-5 h-5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diálogo"
            className="text-veyra-muted hover:text-veyra-text p-1.5 rounded-lg hover:bg-veyra-card transition-colors duration-180 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0 pr-1 pb-1">{children}</div>
    </>
  );

  if (placement === 'embedded') {
    if (!isOpen) return null;

    return (
      <div
        role="dialog"
        aria-modal="false"
        aria-label={title || 'Diálogo'}
        className={cn(
          'flex flex-col flex-1 min-h-0',
          className
        )}
      >
        {headerAndBody}
      </div>
    );
  }

  if (placement === 'floating-right') {
    if (!isMounted) return null;

    return (
      <aside
        role="dialog"
        aria-modal="false"
        aria-label={title || 'Diálogo'}
        onAnimationEnd={(e) => {
          if (e.target !== e.currentTarget) return;
          if (isClosing) {
            clearCloseTimer();
            setIsMounted(false);
            setIsClosing(false);
          }
        }}
        className={cn(
          'fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:w-[calc(100vw-2rem)] max-h-[calc(100vh-2rem)] origin-bottom-right rounded-xl bg-veyra-elevated/95 backdrop-blur-md border border-veyra-border ring-1 ring-black/5 dark:ring-white/5 shadow-[0_16px_42px_rgba(0,0,0,0.22)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.6)] p-4 sm:p-5 flex flex-col transition-[max-width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
          maxWidths[maxWidth],
          isClosing ? 'animate-kuraly-float-out' : 'animate-kuraly-float-in',
          className
        )}
      >
        {headerAndBody}
      </aside>
    );
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity duration-200"
        onClick={onClose}
      />

      {/* Modal Dialog Content */}
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative w-full bg-veyra-elevated border border-veyra-border rounded-xl shadow-elevated p-4 sm:p-6 z-10 transition-[max-width,transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] animate-in fade-in zoom-in-95 max-h-[92vh] flex flex-col',
          maxWidths[maxWidth],
          className
        )}
      >
        {headerAndBody}
      </div>
    </div>
  );
};

