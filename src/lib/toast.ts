import type { ReactNode } from 'react';

export type ToastType = 'default' | 'success' | 'error' | 'info' | 'warning' | 'loading';

export interface ToastAction {
  label: ReactNode;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export interface ExternalToast {
  id?: string | number;
  description?: ReactNode;
  duration?: number;
  action?: ToastAction;
  cancel?: ToastAction;
  dismissible?: boolean;
  icon?: ReactNode;
  className?: string;
  dedupeKey?: string;
  onRetry?: () => void;
  onDismiss?: (toast: ToastRecord) => void;
  onAutoClose?: (toast: ToastRecord) => void;
}

export interface ToastRecord {
  id: string;
  type: ToastType;
  title: ReactNode;
  description?: ReactNode;
  duration: number; // Infinity means persistent
  action?: ToastAction;
  cancel?: ToastAction;
  dismissible: boolean;
  icon?: ReactNode;
  className?: string;
  customRender?: (id: string) => ReactNode;
  dedupeKey?: string;
  repeatCount: number;
  createdAt: number;
  updatedAt: number;
  state: 'entering' | 'open' | 'closing';
  onDismiss?: (toast: ToastRecord) => void;
  onAutoClose?: (toast: ToastRecord) => void;
}

export type PromiseMessages<T> = {
  loading: ReactNode;
  success: ReactNode | ((data: T) => ReactNode);
  error: ReactNode | ((error: unknown) => ReactNode);
  description?: ReactNode;
  finally?: () => void;
};

type Listener = (toasts: ToastRecord[]) => void;

const MAX_TOASTS = 5;
const DEDUPE_WINDOW_MS = 4000;

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  return '';
}

/**
 * Normaliza errores técnicos crudos (red, timeout, auth, rate-limit) a mensajes claros en español.
 */
function humanizeToastError(rawTitle: ReactNode, type: ToastType): ReactNode {
  if (type !== 'error' || typeof rawTitle !== 'string') return rawTitle;
  const msg = rawTitle.trim();
  const lower = msg.toLowerCase();

  if (
    lower === 'failed to fetch' ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower === 'load failed'
  ) {
    return 'Sin conexión. Verifica tu red e inténtalo de nuevo.';
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return 'La operación tardó demasiado. Inténtalo nuevamente.';
  }
  if (lower.includes('jwt expired') || lower.includes('invalid refresh token')) {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('429')) {
    return 'Demasiadas solicitudes seguidas. Espera unos segundos.';
  }
  return msg;
}

/**
 * Calcula una duración adaptativa según tipo, longitud del texto y presencia de acciones.
 */
function computeSmartDuration(
  type: ToastType,
  title: ReactNode,
  description: ReactNode,
  hasAction: boolean,
  explicitDuration?: number
): number {
  if (typeof explicitDuration === 'number') {
    return explicitDuration;
  }
  if (type === 'loading') {
    return Infinity;
  }

  const textLen = extractText(title).length + extractText(description).length;
  let base: number;

  switch (type) {
    case 'error':
      base = 6500;
      break;
    case 'warning':
      base = 5500;
      break;
    case 'info':
      base = 4500;
      break;
    case 'success':
      // Micro-confirmaciones rápidas ("Copiado", "Duplicado", etc.)
      base = textLen > 0 && textLen <= 34 && !description && !hasAction ? 2400 : 3800;
      break;
    default:
      base = 4000;
  }

  if (textLen > 90) {
    base += Math.min(2500, (textLen - 90) * 20);
  }

  if (hasAction) {
    base = Math.max(base, 7500);
  }

  return base;
}

class SmartToastManager {
  private toasts: ToastRecord[] = [];
  private listeners = new Set<Listener>();
  private counter = 0;

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.toasts);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getToasts(): ToastRecord[] {
    return this.toasts;
  }

  private emit() {
    const snapshot = [...this.toasts];
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private nextId(): string {
    this.counter += 1;
    return `veyra-toast-${Date.now()}-${this.counter}`;
  }

  private buildAction(options?: ExternalToast): ToastAction | undefined {
    if (options?.action) return options.action;
    if (options?.onRetry) {
      const retry = options.onRetry;
      return {
        label: 'Reintentar',
        onClick: () => retry(),
      };
    }
    return undefined;
  }

  show(
    type: ToastType,
    rawTitle: ReactNode,
    options?: ExternalToast,
    customRender?: (id: string) => ReactNode
  ): string {
    const title = humanizeToastError(rawTitle, type);
    const now = Date.now();
    const action = this.buildAction(options);
    const duration = computeSmartDuration(
      type,
      title,
      options?.description,
      Boolean(action),
      options?.duration
    );

    const explicitId = options?.id !== undefined ? String(options.id) : undefined;
    const textSignature = extractText(title);
    const computedDedupeKey =
      options?.dedupeKey ??
      (!explicitId && textSignature ? `${type}:${textSignature}` : undefined);

    // 1. Si hay un id explícito activo, actualizarlo en lugar de duplicar
    if (explicitId) {
      const existingIdx = this.toasts.findIndex((t) => t.id === explicitId);
      if (existingIdx !== -1) {
        const prev = this.toasts[existingIdx];
        const updated: ToastRecord = {
          ...prev,
          type,
          title,
          description: options?.description ?? prev.description,
          duration,
          action: action ?? prev.action,
          cancel: options?.cancel ?? prev.cancel,
          dismissible: options?.dismissible ?? prev.dismissible,
          icon: options?.icon ?? prev.icon,
          className: options?.className ?? prev.className,
          customRender: customRender ?? prev.customRender,
          updatedAt: now,
          state: 'open',
          onDismiss: options?.onDismiss ?? prev.onDismiss,
          onAutoClose: options?.onAutoClose ?? prev.onAutoClose,
        };
        // Mover al frente si estaba cerrándose o en el fondo
        this.toasts = [updated, ...this.toasts.filter((t) => t.id !== explicitId)];
        this.emit();
        return explicitId;
      }
    }

    // 2. Deduplicación inteligente anti-spam para toasts idénticos recientes
    if (computedDedupeKey) {
      const dupIdx = this.toasts.findIndex(
        (t) =>
          t.state !== 'closing' &&
          t.dedupeKey === computedDedupeKey &&
          now - t.updatedAt <= DEDUPE_WINDOW_MS
      );
      if (dupIdx !== -1) {
        const prev = this.toasts[dupIdx];
        const updated: ToastRecord = {
          ...prev,
          description: options?.description ?? prev.description,
          duration,
          action: action ?? prev.action,
          repeatCount: prev.repeatCount + 1,
          updatedAt: now,
          state: 'open',
        };
        this.toasts = [updated, ...this.toasts.filter((t) => t.id !== prev.id)];
        this.emit();
        return prev.id;
      }
    }

    const id = explicitId ?? this.nextId();
    const record: ToastRecord = {
      id,
      type,
      title,
      description: options?.description,
      duration,
      action,
      cancel: options?.cancel,
      dismissible: options?.dismissible ?? true,
      icon: options?.icon,
      className: options?.className,
      customRender,
      dedupeKey: computedDedupeKey,
      repeatCount: 1,
      createdAt: now,
      updatedAt: now,
      state: 'entering',
      onDismiss: options?.onDismiss,
      onAutoClose: options?.onAutoClose,
    };

    // El nuevo toast va al frente (index 0)
    const next = [record, ...this.toasts];
    if (next.length > MAX_TOASTS) {
      this.toasts = next.slice(0, MAX_TOASTS);
    } else {
      this.toasts = next;
    }
    this.emit();

    // Pasar a 'open' en el siguiente frame para animar entrada desde starting-style
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        const idx = this.toasts.findIndex((t) => t.id === id);
        if (idx !== -1 && this.toasts[idx].state === 'entering') {
          this.toasts[idx] = { ...this.toasts[idx], state: 'open' };
          this.emit();
        }
      });
    }

    return id;
  }

  dismiss(id?: string | number, reason: 'user' | 'auto' = 'user') {
    if (id === undefined) {
      if (this.toasts.length === 0) return;
      this.toasts = this.toasts.map((t) => ({ ...t, state: 'closing' as const }));
      this.emit();
      window.setTimeout(() => {
        this.toasts = this.toasts.filter((t) => t.state !== 'closing');
        this.emit();
      }, 240);
      return;
    }

    const targetId = String(id);
    const target = this.toasts.find((t) => t.id === targetId);
    if (!target || target.state === 'closing') return;

    if (reason === 'auto') {
      target.onAutoClose?.(target);
    } else {
      target.onDismiss?.(target);
    }

    this.toasts = this.toasts.map((t) =>
      t.id === targetId ? { ...t, state: 'closing' as const } : t
    );
    this.emit();

    window.setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== targetId);
      this.emit();
    }, 240);
  }
}

export const toastManager = new SmartToastManager();

type ToastCallable = ((message: ReactNode, options?: ExternalToast) => string) & {
  success: (message: ReactNode, options?: ExternalToast) => string;
  error: (message: ReactNode, options?: ExternalToast) => string;
  info: (message: ReactNode, options?: ExternalToast) => string;
  warning: (message: ReactNode, options?: ExternalToast) => string;
  loading: (message: ReactNode, options?: ExternalToast) => string;
  message: (message: ReactNode, options?: ExternalToast) => string;
  dismiss: (id?: string | number) => void;
  custom: (render: (id: string) => ReactNode, options?: ExternalToast) => string;
  undo: (
    message: ReactNode,
    onUndo: () => void,
    options?: Omit<ExternalToast, 'action'>
  ) => string;
  promise: <T>(promise: Promise<T> | (() => Promise<T>), messages: PromiseMessages<T>) => Promise<T>;
};

const toastImpl = ((message: ReactNode, options?: ExternalToast) =>
  toastManager.show('default', message, options)) as ToastCallable;

toastImpl.success = (message, options) => toastManager.show('success', message, options);
toastImpl.error = (message, options) => toastManager.show('error', message, options);
toastImpl.info = (message, options) => toastManager.show('info', message, options);
toastImpl.warning = (message, options) => toastManager.show('warning', message, options);
toastImpl.loading = (message, options) => toastManager.show('loading', message, options);
toastImpl.message = (message, options) => toastManager.show('default', message, options);
toastImpl.dismiss = (id) => toastManager.dismiss(id, 'user');
toastImpl.custom = (render, options) => toastManager.show('default', '', options, render);
toastImpl.undo = (message, onUndo, options) =>
  toastManager.show('info', message, {
    ...options,
    duration: options?.duration ?? 8000,
    action: {
      label: 'Deshacer',
      onClick: () => onUndo(),
    },
  });

toastImpl.promise = async <T,>(
  promiseOrFn: Promise<T> | (() => Promise<T>),
  messages: PromiseMessages<T>
): Promise<T> => {
  const id = toastManager.show('loading', messages.loading, {
    description: messages.description,
    duration: Infinity,
  });

  try {
    const promise = typeof promiseOrFn === 'function' ? promiseOrFn() : promiseOrFn;
    const data = await promise;
    const successMsg =
      typeof messages.success === 'function' ? messages.success(data) : messages.success;
    toastManager.show('success', successMsg, { id });
    return data;
  } catch (err) {
    const errorMsg =
      typeof messages.error === 'function' ? messages.error(err) : messages.error;
    toastManager.show('error', errorMsg, { id });
    throw err;
  } finally {
    messages.finally?.();
  }
};

export const toast = toastImpl;
