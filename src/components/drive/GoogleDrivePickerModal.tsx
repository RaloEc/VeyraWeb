import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  File,
  FileText,
  Folder,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  iconLink?: string;
  thumbnailLink?: string;
}

interface FolderBreadcrumb {
  id: string;
  name: string;
}

export interface GoogleDrivePickerModalProps {
  open: boolean;
  accessToken: string;
  onCancel: () => void;
  onConfirm: (fileIds: string[]) => void;
}

const FOLDER_MIME = 'application/vnd.google-apps.folder';

function isUnsupportedGoogleNative(mimeType: string): boolean {
  return mimeType.startsWith('application/vnd.google-apps.') && mimeType !== FOLDER_MIME;
}

function getFileIcon(mimeType: string) {
  if (mimeType === FOLDER_MIME) {
    return <Folder className="w-5 h-5 text-amber-400 shrink-0" />;
  }
  if (mimeType.startsWith('image/')) {
    return <ImageIcon className="w-5 h-5 text-emerald-400 shrink-0" />;
  }
  if (
    mimeType.includes('document') ||
    mimeType.includes('pdf') ||
    mimeType.includes('text') ||
    mimeType.includes('presentation') ||
    mimeType.includes('spreadsheet')
  ) {
    return <FileText className="w-5 h-5 text-blue-400 shrink-0" />;
  }
  return <File className="w-5 h-5 text-veyra-muted shrink-0" />;
}

function formatFileSize(sizeStr?: string): string {
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DriveThumbnail({
  file,
  className,
}: {
  file: DriveFileItem;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (file.thumbnailLink && !failed) {
    return (
      <img
        src={file.thumbnailLink}
        alt={file.name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={cn('object-cover bg-veyra-canvas', className)}
      />
    );
  }

  return (
    <div className={cn('flex items-center justify-center bg-veyra-elevated/80', className)}>
      {getFileIcon(file.mimeType)}
    </div>
  );
}

export const GoogleDrivePickerModal: React.FC<GoogleDrivePickerModalProps> = ({
  open,
  accessToken,
  onCancel,
  onConfirm,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [breadcrumbs, setBreadcrumbs] = useState<FolderBreadcrumb[]>([
    { id: 'root', name: 'Mi unidad' },
  ]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const currentFolder = breadcrumbs[breadcrumbs.length - 1];

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchFiles = useCallback(async () => {
    if (!open || !accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const clauses = ['trashed = false'];
      if (debouncedQuery) {
        const escaped = debouncedQuery.replace(/'/g, "\\'");
        clauses.push(`name contains '${escaped}'`);
      } else {
        clauses.push(`'${currentFolder.id}' in parents`);
      }

      const params = new URLSearchParams({
        q: clauses.join(' and '),
        fields: 'files(id,name,mimeType,modifiedTime,size,iconLink,thumbnailLink)',
        orderBy: 'folder,modifiedTime desc',
        pageSize: '60',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });

      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!res.ok) {
        throw new Error(`No se pudieron cargar tus archivos (${res.status}).`);
      }

      const json = (await res.json()) as { files?: DriveFileItem[] };
      setFiles(Array.isArray(json.files) ? json.files : []);
    } catch (err: any) {
      setError(err?.message || 'Error al conectar con Google Drive.');
    } finally {
      setLoading(false);
    }
  }, [open, accessToken, currentFolder.id, debouncedQuery]);

  useEffect(() => {
    void fetchFiles();
  }, [fetchFiles]);

  if (!open) return null;

  const toggleSelect = (file: DriveFileItem) => {
    if (file.mimeType === FOLDER_MIME) {
      setSearchQuery('');
      setBreadcrumbs((prev) => [...prev, { id: file.id, name: file.name }]);
      return;
    }
    if (isUnsupportedGoogleNative(file.mimeType)) {
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(file.id)) next.delete(file.id);
      else next.add(file.id);
      return next;
    });
  };

  const handleBack = () => {
    if (breadcrumbs.length <= 1) return;
    setBreadcrumbs((prev) => prev.slice(0, -1));
  };

  const handleConfirm = () => {
    if (selectedIds.size === 0) return;
    onConfirm(Array.from(selectedIds));
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Seleccionar archivos de Google Drive"
      onClick={onCancel}
    >
      <div
        className="w-full sm:max-w-3xl lg:max-w-5xl max-h-[88vh] sm:max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-veyra-card border border-veyra-border shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-veyra-border/70 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {breadcrumbs.length > 1 && !debouncedQuery && (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Volver"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-veyra-text truncate">
                {debouncedQuery ? 'Resultados de búsqueda' : currentFolder.name}
              </h2>
              <p className="text-[0.6875rem] text-veyra-muted truncate">Google Drive</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-veyra-muted hover:text-veyra-text hover:bg-veyra-elevated transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Buscador y cambio de vista */}
        <div className="px-4 py-2.5 border-b border-veyra-border/50 shrink-0 flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-veyra-elevated border border-veyra-border focus-within:border-accent/60 transition-colors min-w-0">
            <Search className="w-4 h-4 text-veyra-muted shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar en Google Drive..."
              className="flex-1 bg-transparent text-xs text-veyra-text placeholder:text-veyra-muted outline-none min-w-0"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-veyra-muted hover:text-veyra-text cursor-pointer"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center p-0.5 rounded-xl bg-veyra-elevated border border-veyra-border shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Vista cuadrícula"
              className={cn(
                'p-1.5 rounded-lg transition-colors cursor-pointer',
                viewMode === 'grid'
                  ? 'bg-veyra-card text-accent shadow-sm'
                  : 'text-veyra-muted hover:text-veyra-text'
              )}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Vista lista"
              className={cn(
                'p-1.5 rounded-lg transition-colors cursor-pointer',
                viewMode === 'list'
                  ? 'bg-veyra-card text-accent shadow-sm'
                  : 'text-veyra-muted hover:text-veyra-text'
              )}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Lista / Cuadrícula de archivos */}
        <div className="flex-1 overflow-y-auto px-3 py-2.5">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2 text-veyra-muted">
              <Loader2 className="w-5 h-5 animate-spin text-accent" />
              <span className="text-xs">Cargando archivos...</span>
            </div>
          ) : error ? (
            <div className="m-2 flex items-start gap-2 px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center px-6">
              <Folder className="w-8 h-8 text-veyra-muted/50 mb-2" />
              <p className="text-xs text-veyra-muted">
                {debouncedQuery
                  ? 'No se encontraron archivos con ese nombre.'
                  : 'Esta carpeta está vacía.'}
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
              {files.map((file) => {
                const isFolder = file.mimeType === FOLDER_MIME;
                const isUnsupported = isUnsupportedGoogleNative(file.mimeType);
                const isSelected = selectedIds.has(file.id);
                const sizeLabel = formatFileSize(file.size);

                return (
                  <button
                    key={file.id}
                    type="button"
                    disabled={isUnsupported}
                    onClick={() => toggleSelect(file)}
                    className={cn(
                      'group relative flex flex-col rounded-xl overflow-hidden text-left transition-all border',
                      isUnsupported
                        ? 'opacity-55 cursor-not-allowed bg-veyra-elevated/25 border-veyra-border/40'
                        : isSelected
                          ? 'cursor-pointer bg-accent/10 border-accent/60 ring-1 ring-accent/40'
                          : 'cursor-pointer bg-veyra-elevated/40 border-veyra-border/60 hover:border-veyra-border hover:bg-veyra-elevated/80'
                    )}
                  >
                    <div className="relative w-full aspect-[4/3] overflow-hidden bg-veyra-canvas/60">
                      <DriveThumbnail file={file} className="w-full h-full" />
                      {isUnsupported ? (
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-[0.6rem] font-semibold text-amber-300 border border-amber-400/30">
                          No soportado
                        </span>
                      ) : !isFolder ? (
                        <div
                          className={cn(
                            'absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center border shadow-sm transition-colors',
                            isSelected
                              ? 'bg-accent border-accent text-white'
                              : 'border-white/50 bg-black/40 text-transparent'
                          )}
                        >
                          <Check className="w-3 h-3" />
                        </div>
                      ) : null}
                    </div>
                    <div className="px-2.5 py-2 min-w-0">
                      <div className="text-[0.72rem] font-medium text-veyra-text truncate">
                        {file.name}
                      </div>
                      <div className="text-[0.65rem] text-veyra-muted truncate">
                        {isFolder
                          ? 'Carpeta'
                          : isUnsupported
                            ? 'Archivo nativo de Google'
                            : sizeLabel || 'Archivo'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1">
              {files.map((file) => {
                const isFolder = file.mimeType === FOLDER_MIME;
                const isUnsupported = isUnsupportedGoogleNative(file.mimeType);
                const isSelected = selectedIds.has(file.id);
                const sizeLabel = formatFileSize(file.size);

                return (
                  <button
                    key={file.id}
                    type="button"
                    disabled={isUnsupported}
                    onClick={() => toggleSelect(file)}
                    className={cn(
                      'w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition-colors',
                      isUnsupported
                        ? 'opacity-55 cursor-not-allowed border border-transparent'
                        : isSelected
                          ? 'cursor-pointer bg-accent/15 border border-accent/40'
                          : 'cursor-pointer hover:bg-veyra-elevated border border-transparent'
                    )}
                  >
                    <DriveThumbnail
                      file={file}
                      className="w-10 h-10 rounded-lg border border-veyra-border/50 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-veyra-text truncate">
                        {file.name}
                      </div>
                      <div className="text-[0.6875rem] text-veyra-muted">
                        {isFolder
                          ? 'Carpeta'
                          : isUnsupported
                            ? 'No soportado'
                            : sizeLabel || 'Archivo'}
                      </div>
                    </div>
                    {isUnsupported ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-500/10 text-[0.6rem] font-semibold text-amber-300 border border-amber-400/25 shrink-0">
                        No soportado
                      </span>
                    ) : !isFolder ? (
                      <div
                        className={cn(
                          'w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition-colors',
                          isSelected
                            ? 'bg-accent border-accent text-white'
                            : 'border-veyra-border bg-veyra-canvas'
                        )}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-veyra-border/70 bg-veyra-canvas/40 shrink-0">
          <span className="text-xs text-veyra-muted truncate">
            {selectedIds.size === 0
              ? 'Selecciona uno o más archivos'
              : `${selectedIds.size} ${selectedIds.size === 1 ? 'archivo seleccionado' : 'archivos seleccionados'}`}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 rounded-xl bg-veyra-elevated text-xs font-medium text-veyra-muted hover:text-veyra-text transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleConfirm}
              className="px-3.5 py-1.5 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
            >
              Adjuntar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
