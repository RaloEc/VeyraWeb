import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize2, Sparkles, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface FloatingKuralyPanelProps {
  isOpen: boolean;
  isMinimized?: boolean;
  isExpanded: boolean;
  morphKey?: string;
  maxWidthClass?: string;
  rightOffsetClass?: string;
  hideTrigger?: boolean;
  minimizedTitle?: string;
  hasDraftIndicator?: boolean;
  onOpen?: () => void;
  onRestore?: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Botón flotante en la esquina inferior derecha que hace morph fluido
 * hacia el panel "Crear con Index" (y viceversa al cerrar o minimizar).
 */
export const FloatingKuralyPanel: React.FC<FloatingKuralyPanelProps> = ({
  isOpen,
  isMinimized = false,
  isExpanded,
  morphKey,
  maxWidthClass,
  rightOffsetClass = 'right-4',
  hideTrigger = false,
  minimizedTitle,
  hasDraftIndicator = false,
  onOpen,
  onRestore,
  onClose,
  children,
}) => {
  const [isMounted, setIsMounted] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const [isMinimizing, setIsMinimizing] = useState(false);
  const [isPanelHidden, setIsPanelHidden] = useState(isMinimized);

  const asideRef = useRef<HTMLElement | null>(null);
  const lastHeightRef = useRef<number>(0);
  const prevMorphKeyRef = useRef<string | undefined>(morphKey);
  const isHeightAnimatingRef = useRef(false);
  const heightTimerRef = useRef<number | null>(null);

  const closeTimerRef = useRef<number | null>(null);
  const minimizeTimerRef = useRef<number | null>(null);
  const prevMinimizedRef = useRef(isMinimized);

  const clearHeightTimer = () => {
    if (heightTimerRef.current !== null) {
      window.clearTimeout(heightTimerRef.current);
      heightTimerRef.current = null;
    }
  };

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

  useEffect(() => {
    const el = asideRef.current;
    if (!el || !isMounted || isPanelHidden || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      if (isHeightAnimatingRef.current) return;
      const entry = entries[0];
      if (entry && entry.borderBoxSize?.length) {
        lastHeightRef.current = entry.borderBoxSize[0].blockSize;
      } else {
        lastHeightRef.current = el.getBoundingClientRect().height;
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [isMounted, isPanelHidden]);

  useLayoutEffect(() => {
    const prevKey = prevMorphKeyRef.current;
    prevMorphKeyRef.current = morphKey;

    if (!morphKey || prevKey === morphKey || !isMounted || isPanelHidden) return;

    const el = asideRef.current;
    const prevHeight = lastHeightRef.current;
    if (!el || prevHeight <= 0) return;

    clearHeightTimer();
    isHeightAnimatingRef.current = true;

    el.style.transition = 'none';
    el.style.height = 'auto';
    const targetHeight = Math.min(el.getBoundingClientRect().height, window.innerHeight - 32);

    el.style.height = `${prevHeight}px`;
    el.style.overflow = 'hidden';
    void el.offsetHeight;

    el.style.transition =
      'height 320ms cubic-bezier(0.22, 1, 0.36, 1), max-width 320ms cubic-bezier(0.22, 1, 0.36, 1)';
    el.style.height = `${targetHeight}px`;

    const finish = () => {
      clearHeightTimer();
      isHeightAnimatingRef.current = false;
      el.style.height = '';
      el.style.overflow = '';
      el.style.transition = '';
      lastHeightRef.current = el.getBoundingClientRect().height;
    };

    heightTimerRef.current = window.setTimeout(finish, 340);
    return clearHeightTimer;
  }, [morphKey, isMounted, isPanelHidden]);

  if (!isMounted) {
    if (!onOpen || hideTrigger) return null;

    return (
      <button
        type="button"
        onClick={onOpen}
        title="Crear con Index IA (Texto, Voz o Imagen)"
        aria-label="Crear con Index"
        className={cn(
          'fixed bottom-4 z-50 origin-bottom-right flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-accent text-white dark:text-black shadow-[0_10px_28px_rgba(0,0,0,0.24)] hover:brightness-110 active:scale-[0.97] text-xs font-semibold transition-[right,filter,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer animate-kuraly-fab-in select-none',
          rightOffsetClass
        )}
      >
        <Sparkles className="w-4 h-4 shrink-0" />
        <span>Crear con Index</span>
      </button>
    );
  }

  const isExitingPanel = isClosing || isMinimizing;
  const showMinimizedBar = isMinimized && !isMinimizing && isPanelHidden;

  return (
    <>
      <aside
        ref={asideRef}
        aria-label="Crear con Index"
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
          'fixed bottom-4 left-4 sm:left-auto z-50 sm:w-[calc(100vw-2rem)] max-h-[calc(100vh-2rem)] origin-bottom-right rounded-xl bg-veyra-card/95 backdrop-blur-md border border-veyra-border ring-1 ring-black/5 dark:ring-white/5 shadow-[0_16px_42px_rgba(0,0,0,0.22)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.6)] p-4 flex flex-col transition-[right,max-width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
          rightOffsetClass,
          maxWidthClass || (isExpanded ? 'sm:max-w-[600px]' : 'sm:max-w-[500px]'),
          isExitingPanel ? 'animate-kuraly-float-out' : 'animate-kuraly-float-in',
          isPanelHidden && 'hidden'
        )}
      >
        <div
          key={morphKey || 'default'}
          className={cn(
            'flex flex-col flex-1 min-h-0',
            morphKey && 'animate-kuraly-content-morph'
          )}
        >
          {children}
        </div>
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
            'fixed bottom-4 z-50 flex items-center gap-2 pl-3 pr-1.5 py-1.5 origin-bottom-right rounded-xl bg-veyra-card/95 backdrop-blur-md border border-veyra-border ring-1 ring-black/5 dark:ring-white/5 shadow-[0_12px_32px_rgba(0,0,0,0.24)] transition-[right] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] select-none',
            rightOffsetClass,
            isClosing ? 'animate-kuraly-float-out' : 'animate-kuraly-fab-in'
          )}
        >
          <button
            type="button"
            onClick={onRestore}
            title={`Restaurar ${minimizedTitle || 'Crear con Index'}`}
            className="flex items-center gap-2 text-xs font-semibold text-veyra-text hover:text-accent transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" />
            <span>{minimizedTitle || 'Crear con Index'}</span>
            {(isExpanded || hasDraftIndicator) && (
              <span
                className="w-2 h-2 rounded-full bg-accent animate-pulse"
                title={hasDraftIndicator ? 'Borrador guardado' : 'Propuesta lista'}
              />
            )}
          </button>
          <div className="w-[1px] h-4 bg-veyra-border/70 mx-0.5" />
          <button
            type="button"
            onClick={onRestore}
            title="Expandir"
            aria-label="Expandir Crear con Index"
            className="w-7 h-7 rounded-lg hover:bg-veyra-elevated flex items-center justify-center text-veyra-muted hover:text-veyra-text transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Cerrar"
            aria-label="Cerrar Crear con Index"
            className="w-7 h-7 rounded-lg hover:bg-veyra-elevated flex items-center justify-center text-veyra-muted hover:text-veyra-text transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
