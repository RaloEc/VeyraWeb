import React, { useEffect, useState } from 'react';
import { AlertCircle, ExternalLink, Loader2, X } from 'lucide-react';
import { resolveAttachmentUri } from '../../lib/storage/attachmentUriResolver';

export interface AttachmentPreviewModalProps {
  uri: string;
  title: string;
  kind: 'video' | 'pdf';
  onClose: () => void;
}

export const AttachmentPreviewModal: React.FC<AttachmentPreviewModalProps> = ({
  uri,
  title,
  kind,
  onClose,
}) => {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    resolveAttachmentUri(uri)
      .then((resolved) => {
        if (!active) return;
        setUrl(resolved);
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.message || 'No se pudo cargar la vista previa.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uri]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-veyra-card border border-veyra-border shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-veyra-border/70 shrink-0">
          <span className="text-sm font-semibold text-veyra-text truncate">{title}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-veyra-elevated text-xs font-medium text-veyra-text hover:opacity-90 transition-opacity"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Abrir</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-[260px] flex items-center justify-center bg-veyra-canvas/60 p-2 sm:p-3 overflow-hidden">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-veyra-muted py-16">
              <Loader2 className="w-6 h-6 animate-spin text-accent" />
              <span className="text-xs">
                {kind === 'video' ? 'Cargando video...' : 'Cargando documento...'}
              </span>
            </div>
          ) : error ? (
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : url && kind === 'video' ? (
            <video
              src={url}
              controls
              autoPlay
              playsInline
              className="max-w-full max-h-[75vh] rounded-xl bg-black"
            />
          ) : url && kind === 'pdf' ? (
            <iframe
              src={url}
              title={title}
              className="w-full h-[76vh] rounded-xl bg-white"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
