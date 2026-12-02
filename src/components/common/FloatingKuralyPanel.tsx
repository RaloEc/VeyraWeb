import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Sparkles, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface FloatingKuralyPanelProps {
  isOpen: boolean;
  isMinimized?: boolean;
  isExpanded: boolean;
  onOpen?: () => void;
  onRestore?: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Botón flotante en la esquina inferior derecha que hace morph fluido
 * hacia el panel "Crear con Kuraly" (y viceversa al cerrar o minimizar).
 */
export const FloatingKuralyPanel: React.FC<FloatingKuralyPanelProps> = ({
  isOpen,
  isMinimized = false,
  isExpanded,
  onOpen,
  onRestore,
  onClose,
  children,
}) => {
  const [isMounted, setIsMounted] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const [isMinimizing, setIsMinimizing] = useState(false);
  const [isPanelHidden, setIsPanelHidden] = useState(isMinimized);

  const closeTimerRef = useRef<number | null>(null);
  const minimizeTimerRef = useRef<number | null>(null);
  const prevMinimizedRef = useRef(isMinimized);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const clearMinimizeTimer = () => {
    if (minimizeTimerRef.current !== null) {
      window.clearTimeout(minimizeTimerRef.current);
      minimizeTimerRef.current = null;
    }
  };

  useEffect(() => {
    clearCloseTimer();

    if (isOpen) {
      setIsMounted(true);
      setIsClosing(false);
    } else if (isMounted) {
      setIsClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        setIsMounted(false);
        setIsClosing(false);
        setIsMinimizing(false);
        closeTimerRef.current = null;
      }, 240);
    }

    return clearCloseTimer;
  }, [isOpen, isMounted]);

  useEffect(() => {
    const prevMinimized = prevMinimizedRef.current;
    prevMinimizedRef.current = isMinimized;

    if (!isOpen) {
      clearMinimizeTimer();
      setIsMinimizing(false);
      setIsPanelHidden(false);
      return;
    }

    if (isMinimized && !prevMinimized) {
      clearMinimizeTimer();
      setIsMinimizing(true);
      setIsPanelHidden(false);
      minimizeTimerRef.current = window.setTimeout(() => {
        setIsMinimizing(false);
        setIsPanelHidden(true);
        minimizeTimerRef.current = null;
      }, 230);
    } else if (!isMinimized && prevMinimized) {
      clearMinimizeTimer();
      setIsMinimizing(false);
      setIsPanelHidden(false);
    }

    return clearMinimizeTimer;
  }, [isMinimized, isOpen]);

  if (!isMounted) {
    if (!onOpen) return null;

    return (
      <button
        type="button"
        onClick={onOpen}
        title="Crear con Kuraly IA (Texto, Voz o Imagen)"
        aria-label="Crear con Kuraly"
        className="fixed bottom-4 right-4 z-50 origin-bottom-right flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-accent text-white dark:text-black shadow-[0_10px_28px_rgba(0,0,0,0.24)] hover:brightness-110 active:scale-[0.97] text-xs font-semibold transition-[filter,transform] duration-150 cursor-pointer animate-kuraly-fab-in select-none"
      >
        <Sparkles className="w-4 h-4 shrink-0" />
        <span>Crear con Kuraly</span>
      </button>
    );
  }

  const isExitingPanel = isClosing || isMinimizing;
  const showMinimizedBar = isMinimized && !isMinimizing && isPanelHidden;

  return (
    <>
      <aside
        aria-label="Crear con Kuraly"
        onAnimationEnd={(e) => {
          if (e.target !== e.currentTarget) return;

          if (isClosing) {
            clearCloseTimer();
            setIsMounted(false);
            setIsClosing(false);
            setIsMinimizing(false);
          } else if (isMinimizing) {
            clearMinimizeTimer();
            setIsMinimizing(false);
            setIsPanelHidden(true);
          }
        }}
        className={cn(
          'fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:w-full max-h-[calc(100vh-2rem)] origin-bottom-right rounded-xl bg-veyra-card/95 backdrop-blur-md border border-veyra-border ring-1 ring-black/5 dark:ring-white/5 shadow-[0_16px_42px_rgba(0,0,0,0.22)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.6)] p-4 flex flex-col transition-[max-width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isExpanded ? 'sm:max-w-[560px]' : 'sm:max-w-[440px]',
          isExitingPanel ? 'animate-kuraly-float-out' : 'animate-kuraly-float-in',
          isPanelHidden && 'hidden'
        )}
      >
        {children}
      </aside>

      {showMinimizedBar && (
        <div
          onAnimationEnd={(e) => {
            if (isClosing && e.target === e.currentTarget) {
              clearCloseTimer();
              setIsMounted(false);
              setIsClosing(false);
            }
          }}
          className={cn(
            'fixed bottom-4 right-4 z-50 flex items-center gap-2 pl-3 pr-1.5 py-1.5 origin-bottom-right rounded-xl bg-veyra-card/95 backdrop-blur-md border border-veyra-border ring-1 ring-black/5 dark:ring-white/5 shadow-[0_12px_32px_rgba(0,0,0,0.24)] select-none',
            isClosing ? 'animate-kuraly-float-out' : 'animate-kuraly-fab-in'
          )}
        >
          <button
            type="button"
            onClick={onRestore}
            title="Restaurar Crear con Kuraly"
            className="flex items-center gap-2 text-xs font-semibold text-veyra-text hover:text-accent transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" />
            <span>Crear con Kuraly</span>
            {isExpanded && (
              <span
                className="w-2 h-2 rounded-full bg-accent animate-pulse"
                title="Propuesta lista"
              />
            )}
          </button>
          <div className="w-[1px] h-4 bg-veyra-border/70 mx-0.5" />
          <button
            type="button"
            onClick={onRestore}
            title="Expandir"
            aria-label="Expandir Crear con Kuraly"
            className="w-7 h-7 rounded-lg hover:bg-veyra-elevated flex items-center justify-center text-veyra-muted hover:text-veyra-text transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Cerrar"
            aria-label="Cerrar Crear con Kuraly"
            className="w-7 h-7 rounded-lg hover:bg-veyra-elevated flex items-center justify-center text-veyra-muted hover:text-veyra-text transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
