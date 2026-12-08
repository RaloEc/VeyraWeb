export interface UpgradePromptOptions {
  feature?: string;
  title?: string;
  description?: string;
  usageLabel?: string;
}

type ProRequiredHandler = (options: UpgradePromptOptions) => void;

let tableFormulasAllowed = false;
let onProRequiredHandler: ProRequiredHandler | null = null;

export function setTableFormulasAllowed(allowed: boolean): void {
  tableFormulasAllowed = allowed;
}

export function isTableFormulasAllowed(): boolean {
  return tableFormulasAllowed;
}

export function registerProRequiredHandler(handler: ProRequiredHandler | null): void {
  onProRequiredHandler = handler;
}

export function triggerProRequired(options: UpgradePromptOptions): void {
  onProRequiredHandler?.(options);
}

export function formatBytesMiB(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  const mib = safe / (1024 * 1024);
  if (mib >= 100) return `${mib.toFixed(0)} MiB`;
  if (mib >= 10) return `${mib.toFixed(1)} MiB`;
  return `${mib.toFixed(2)} MiB`;
}
