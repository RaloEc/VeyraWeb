import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, ExternalLink, FilePlus2, Link2, Search, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useNotes } from '../../hooks/useNotes';

interface ShareTargetPageProps {
  userId?: string;
  onNavigateHome: () => void;
}

function extractUrlFromParams(search: string): { url: string; title: string; rawText: string } {
  const params = new URLSearchParams(search);
  const rawUrl = (params.get('url') || '').trim();
  const rawText = (params.get('text') || '').trim();
  const rawTitle = (params.get('title') || '').trim();

  let resolvedUrl = rawUrl;
  if (!resolvedUrl && rawText) {
    const match = rawText.match(/https?:\/\/[^\s]+/i);
    if (match) {
      resolvedUrl = match[0].replace(/[),.;!?]+$/, '');
    }
  }

  return {
    url: resolvedUrl,
    title: rawTitle,
    rawText,
  };
}

function detectPlatform(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('tiktok.com')) return 'TikTok';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  if (lower.includes('instagram.com')) return 'Instagram';
  if (lower.includes('twitter.com') || lower.includes('x.com')) return 'X';
  if (lower.includes('reddit.com')) return 'Reddit';
  return 'Enlace web';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildLinkHtml(url: string, label: string, comment?: string): string {
  const safeUrl = escapeHtml(url);
  const safeLabel = escapeHtml(label || url);
  const commentHtml = comment?.trim()
    ? `<p>${escapeHtml(comment.trim())}</p>`
    : '';
  return `<p><a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeLabel}</a></p>${commentHtml}`;
}

export const ShareTargetPage: React.FC<ShareTargetPageProps> = ({ userId, onNavigateHome }) => {
  const initial = useMemo(() => extractUrlFromParams(window.location.search), []);
  const [url, setUrl] = useState(initial.url);
  const [customTitle, setCustomTitle] = useState(
    initial.title || (initial.url ? `Enlace de ${detectPlatform(initial.url)}` : 'Nuevo enlace')
  );
  const [comment, setComment] = useState(
    initial.rawText && initial.rawText !== initial.url ? initial.rawText.replace(initial.url, '').trim() : ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const { allNotes, loading, createNote, saveNote } = useNotes(userId);

  const platform = useMemo(() => (url ? detectPlatform(url) : 'Enlace'), [url]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allNotes.slice(0, 20);
    return allNotes
      .filter((n) => (n.title || '').toLowerCase().includes(q) || (n.preview_text || '').toLowerCase().includes(q))
      .slice(0, 20);
  }, [allNotes, searchQuery]);

  const handleCreateNewNote = async () => {
    if (!url.trim()) {
      toast.error('Ingresa o pega un enlace válido');
      return;
    }
    if (!userId) {
      toast.error('Inicia sesión para guardar enlaces en tus notas');
      return;
    }
    setSavingId('new');
    try {
      const html = buildLinkHtml(url.trim(), customTitle.trim() || url.trim(), comment);
      await createNote(null, null, customTitle.trim() || `Enlace de ${platform}`, html);
      setSavedSuccess(true);
      toast.success('Enlace guardado en una nueva nota');
      setTimeout(() => onNavigateHome(), 900);
    } catch {
      toast.error('No se pudo crear la nota');
    } finally {
      setSavingId(null);
    }
  };

  const handleAppendToNote = async (noteId: string) => {
    if (!url.trim()) {
      toast.error('Ingresa o pega un enlace válido');
      return;
    }
    const target = allNotes.find((n) => n.id === noteId);
    if (!target) return;

    setSavingId(noteId);
    try {
      const linkHtml = buildLinkHtml(url.trim(), customTitle.trim() || url.trim(), comment);
      const existingHtml = target.content || '';
      const updatedHtml = existingHtml ? `${existingHtml}${linkHtml}` : linkHtml;
      await saveNote(noteId, { htmlContent: updatedHtml });
      setSavedSuccess(true);
      toast.success(`Guardado en "${target.title || 'Sin título'}"`);
      setTimeout(() => onNavigateHome(), 900);
    } catch {
      toast.error('No se pudo guardar en la nota');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#0E0F11] text-zinc-100 flex flex-col items-center justify-start p-4 sm:p-6">
      <div className="w-full max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver a Veyra
          </button>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <Sparkles className="w-3.5 h-3.5" />
            {platform}
          </span>
        </div>

        <div className="rounded-2xl bg-[#16181D] border border-zinc-800/80 p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
              <Link2 className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-zinc-100">Guardar enlace compartido</h1>
              <p className="text-xs text-zinc-400">Elige una nota existente o crea una nueva</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">URL del enlace</label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl bg-[#0E0F11] border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
                />
                {url && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-xl bg-zinc-800/70 hover:bg-zinc-800 text-zinc-300"
                    title="Abrir enlace"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Título</label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Título del enlace o nota"
                className="w-full rounded-xl bg-[#0E0F11] border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Nota o comentario (opcional)</label>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="¿Por qué guardas este enlace?"
                className="w-full rounded-xl bg-[#0E0F11] border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={savingId !== null || savedSuccess || !userId}
            onClick={handleCreateNewNote}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-white transition-colors"
          >
            {savedSuccess ? <Check className="w-4 h-4" /> : <FilePlus2 className="w-4 h-4" />}
            {savingId === 'new' ? 'Creando nota...' : 'Crear nueva nota con este enlace'}
          </button>

          {!userId && (
            <p className="text-xs text-amber-400 text-center">
              Debes iniciar sesión en Veyra para guardar enlaces en tus notas.
            </p>
          )}
        </div>

        {userId && (
          <div className="rounded-2xl bg-[#16181D] border border-zinc-800/80 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-zinc-200">O guardar en una nota existente</h2>
              <span className="text-xs text-zinc-500">{allNotes.length} notas</span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nota..."
                className="w-full rounded-xl bg-[#0E0F11] border border-zinc-800 pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
              {loading ? (
                <p className="text-xs text-zinc-500 py-4 text-center">Cargando notas...</p>
              ) : filteredNotes.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">No se encontraron notas</p>
              ) : (
                filteredNotes.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    disabled={savingId !== null || savedSuccess}
                    onClick={() => handleAppendToNote(note.id)}
                    className="w-full text-left rounded-xl bg-[#0E0F11] hover:bg-zinc-800/70 border border-zinc-800/70 px-3 py-2.5 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-200 truncate">
                        {note.title || 'Sin título'}
                      </p>
                      {note.preview_text && (
                        <p className="text-xs text-zinc-500 truncate">{note.preview_text}</p>
                      )}
                    </div>
                    <span className="text-xs text-indigo-400 shrink-0">
                      {savingId === note.id ? 'Guardando...' : 'Agregar'}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
