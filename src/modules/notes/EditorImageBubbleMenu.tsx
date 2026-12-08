import React, { useState, useRef } from 'react';
import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { NodeSelection } from '@tiptap/pm/state';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  Subtitles,
  ImagePlus,
  Download,
  Trash2,
  Crop,
  Loader2,
  AlertCircle,
  Copy,
  Scissors,
  Anchor,
  Pin,
  ArrowUpToLine,
  ArrowDownToLine,
  RotateCcw,
} from 'lucide-react';
import type { ImageFloatSide, ImagePosMode, ImageWrapMode } from './extensions/ImageNode';
import { toast } from '../../lib/toast';
import { cn } from '../../lib/utils';
import { compressImage, isGif } from '../../lib/image-pipeline';
import { uploadFile, isVeyraAttachmentUri, resolveAttachmentUri } from '../../lib/storage';
import { deleteNoteImage } from '../../lib/storage-delete';
import { copyImageToClipboard } from './utils/clipboardImageUtils';

export interface EditorImageBubbleMenuProps {
  editor: Editor | null;
  currentUserId?: string | null;
  noteId?: string | null;
}

const shouldShowImageBubbleMenu = ({ editor }: { editor: Editor }) => {
  if (!editor || editor.isDestroyed || !editor.isActive('image')) return false;
  const storage = editor.storage.image;
  if (storage?.croppingPos != null) return false;
  return true;
};

const MiniWrapIcon: React.FC<{ mode: 'inline' | 'behind' | 'front' }> = ({ mode }) => {
  const lineColor = '#38bdf8';
  if (mode === 'behind') {
    return (
      <svg width="15" height="15" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M11 21V15.5a5 5 0 0 1 10 0V21"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <line x1="4" y1="7" x2="28" y2="7" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="4" y1="16" x2="28" y2="16" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="4" y1="25" x2="28" y2="25" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (mode === 'front') {
    return (
      <svg width="15" height="15" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <line x1="4" y1="7" x2="28" y2="7" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="4" y1="16" x2="9" y2="16" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="23" y1="16" x2="28" y2="16" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="4" y1="25" x2="28" y2="25" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M11 21V15.5a5 5 0 0 1 10 0V21"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M6 19.5V15a6 6 0 0 1 12 0v4.5"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <line x1="20" y1="18.5" x2="27" y2="18.5" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="5" y1="25" x2="27" y2="25" stroke={lineColor} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
};

export const EditorImageBubbleMenu: React.FC<EditorImageBubbleMenuProps> = ({
  editor,
  currentUserId,
  noteId,
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const imageAttrs = useEditorState({
    editor,
    selector: (ctx) => {
      if (!ctx.editor || ctx.editor.isDestroyed || !ctx.editor.isActive('image')) {
        return {
          src: undefined,
          width: null,
          textAlign: 'center',
          caption: null,
          wrap: 'inline' as ImageWrapMode,
          float: 'left' as ImageFloatSide,
          posMode: 'paragraph' as ImagePosMode,
          offsetX: 0,
          offsetY: 0,
          zOrder: 0,
        };
      }
      const attrs = ctx.editor.getAttributes('image');
      return {
        src: attrs.src as string | undefined,
        width: attrs.width ?? null,
        textAlign: (attrs.textAlign as string | undefined) || 'center',
        caption: attrs.caption ?? null,
        wrap: ((attrs.wrap as ImageWrapMode) || 'inline') as ImageWrapMode,
        float: (attrs.float === 'right' ? 'right' : 'left') as ImageFloatSide,
        posMode: (attrs.posMode === 'page' ? 'page' : 'paragraph') as ImagePosMode,
        offsetX: Number(attrs.offsetX || 0),
        offsetY: Number(attrs.offsetY || 0),
        zOrder: Number(attrs.zOrder || 0),
      };
    },
  });

  if (!editor || !imageAttrs) return null;

  const currentSrc = imageAttrs.src as string | undefined;
  const rawWidth = imageAttrs.width;
  const currentWidth = rawWidth != null && !isNaN(Number(rawWidth)) ? Number(rawWidth) : null;
  const currentWrap = imageAttrs.wrap;
  const isFloatWrap =
    currentWrap === 'square' || currentWrap === 'tight' || currentWrap === 'through';
  const isFreeWrap = currentWrap === 'behind' || currentWrap === 'front';
  const currentAlign = isFloatWrap
    ? imageAttrs.float
    : (imageAttrs.textAlign as string | undefined) || 'center';
  const isImageGif = currentSrc ? isGif(currentSrc) : false;
  const hasMoved = imageAttrs.offsetX !== 0 || imageAttrs.offsetY !== 0;

  const presets = [25, 50, 75, 100];

  const syncBubblePosition = () => {
    requestAnimationFrame(() => {
      if (!editor.isDestroyed) {
        editor.view.dispatch(editor.state.tr.setMeta('imageBubbleMenu', 'updatePosition'));
      }
    });
  };

  const handleSetWidth = (pct: number) => {
    editor.chain().focus().updateAttributes('image', { width: pct }).run();
    syncBubblePosition();
  };

  const handleSetAlign = (align: 'left' | 'center' | 'right') => {
    if (isFloatWrap) {
      if (align === 'center') {
        editor.chain().focus().updateAttributes('image', { wrap: 'inline', textAlign: 'center' }).run();
      } else {
        editor.chain().focus().updateAttributes('image', { float: align, textAlign: align }).run();
      }
      syncBubblePosition();
      return;
    }
    if (isFreeWrap) {
      const pmWidth = editor.view.dom.clientWidth || 720;
      const pct = currentWidth || 50;
      const imgWidth = (pct / 100) * pmWidth;
      let nextOffsetX = 0;
      if (align === 'center') {
        nextOffsetX = Math.max(0, Math.round((pmWidth - imgWidth) / 2));
      } else if (align === 'right') {
        nextOffsetX = Math.max(0, Math.round(pmWidth - imgWidth));
      }
      editor.chain().focus().updateAttributes('image', { offsetX: nextOffsetX, textAlign: align }).run();
      syncBubblePosition();
      return;
    }
    editor.chain().focus().setTextAlign(align).run();
    syncBubblePosition();
  };

  const handleSelectWrap = (nextWrap: 'inline' | 'behind' | 'front') => {
    const nextIsFree = nextWrap === 'behind' || nextWrap === 'front';
    const updates: Record<string, any> = { wrap: nextWrap };

    if (nextIsFree) {
      if (!currentWidth || currentWidth > 70) {
        updates.width = 50;
      }
      if (!isFreeWrap) {
        const selectedFig = editor.view.dom.querySelector('.veyra-image-node.is-selected') as HTMLElement | null;
        const boxEl = selectedFig?.querySelector('.veyra-image-box') as HTMLElement | null;
        const outerEl = selectedFig?.parentElement as HTMLElement | null;
        const pmEl = editor.view.dom as HTMLElement;
        const refEl = imageAttrs.posMode === 'page' ? pmEl : outerEl;
        if (boxEl && refEl) {
          const boxRect = boxEl.getBoundingClientRect();
          const refRect = refEl.getBoundingClientRect();
          updates.offsetX = Math.round(boxRect.left - refRect.left);
          updates.offsetY = Math.round(imageAttrs.posMode === 'page' ? boxRect.top - refRect.top : 0);
        }
      }
    } else {
      updates.offsetX = 0;
      updates.offsetY = 0;
    }

    editor.chain().focus().updateAttributes('image', updates).run();
    syncBubblePosition();
  };

  const handleTogglePosMode = () => {
    const nextMode: ImagePosMode = imageAttrs.posMode === 'page' ? 'paragraph' : 'page';
    const selectedFig = editor.view.dom.querySelector('.veyra-image-node.is-selected') as HTMLElement | null;
    const outerEl = selectedFig?.parentElement as HTMLElement | null;
    const pmEl = editor.view.dom as HTMLElement;
    if (outerEl && pmEl) {
      const outerRect = outerEl.getBoundingClientRect();
      const pmRect = pmEl.getBoundingClientRect();
      const deltaX = outerRect.left - pmRect.left;
      const deltaY = outerRect.top - pmRect.top;
      if (nextMode === 'page') {
        editor
          .chain()
          .focus()
          .updateAttributes('image', {
            posMode: 'page',
            offsetX: Math.round(imageAttrs.offsetX + deltaX),
            offsetY: Math.round(imageAttrs.offsetY + deltaY),
          })
          .run();
        syncBubblePosition();
        return;
      }
      editor
        .chain()
        .focus()
        .updateAttributes('image', {
          posMode: 'paragraph',
          offsetX: Math.round(imageAttrs.offsetX - deltaX),
          offsetY: Math.round(imageAttrs.offsetY - deltaY),
        })
        .run();
      syncBubblePosition();
      return;
    }
    editor.chain().focus().updateAttributes('image', { posMode: nextMode }).run();
    syncBubblePosition();
  };

  const { selection } = editor.state;
  const isSelectedNode = selection instanceof NodeSelection;
  const isEditingCaption =
    isSelectedNode && editor.storage.image?.editingCaptionPos === selection.from;
  const hasCaptionContent =
    imageAttrs.caption != null && String(imageAttrs.caption).trim() !== '';
  const isCaptionActive = isEditingCaption || hasCaptionContent;

  const handleToggleCaption = () => {
    const { selection: curSel } = editor.state;
    if (!(curSel instanceof NodeSelection)) return;
    const isEditing = editor.storage.image?.editingCaptionPos === curSel.from;
    if (isEditing) {
      editor.commands.clearCaptionEditing();
    } else {
      editor.commands.setCaptionEditing(curSel.from);
    }
    syncBubblePosition();
  };

  const handleStartCrop = () => {
    const { selection: curSel } = editor.state;
    if (!(curSel instanceof NodeSelection)) return;
    editor.commands.setCropEditing(curSel.from);
  };

  const handleReplaceClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const activeNoteId = noteId || editor.storage.image?.noteId;
    if (!file || !activeNoteId || !currentUserId) return;

    try {
      setIsUploading(true);
      const oldSrc = currentSrc;
      const isAnimation = isGif(file.name) || file.type.includes('gif');
      const fileToUpload: File | Blob = isAnimation ? file : await compressImage(file);
      const filename = `replaced_${Date.now()}.${isAnimation ? 'gif' : 'webp'}`;
      const uploaded = await uploadFile(fileToUpload, 'note', activeNoteId, { filename });
      editor.chain().focus().updateAttributes('image', { src: uploaded.attachment_uri }).run();

      if (oldSrc && (isVeyraAttachmentUri(oldSrc) || oldSrc.includes('attachments'))) {
        deleteNoteImage(oldSrc);
      }
      toast.success('Imagen reemplazada con éxito');
    } catch (err: any) {
      console.error('[EditorImageBubbleMenu] Error reemplazando imagen:', err);
      toast.error(err.message || 'Error al reemplazar la imagen');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownload = async () => {
    if (!currentSrc) return;
    try {
      const downloadUrl = await resolveAttachmentUri(currentSrc);
      const response = await fetch(downloadUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `imagen_${Date.now()}.${blob.type.includes('webp') ? 'webp' : 'jpg'}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Descarga iniciada');
    } catch {
      toast.error('No se pudo descargar la imagen');
    }
  };

  const handleCopyImage = async () => {
    if (!currentSrc) return;
    try {
      const resolvedUrl = await resolveAttachmentUri(currentSrc);
      const ok = await copyImageToClipboard(resolvedUrl);
      if (ok) {
        toast.success('Imagen copiada al portapapeles');
      } else {
        toast.error('No se pudo copiar la imagen');
      }
    } catch {
      toast.error('No se pudo copiar la imagen');
    }
  };

  const handleCutImage = async () => {
    if (!currentSrc) return;
    try {
      const resolvedUrl = await resolveAttachmentUri(currentSrc);
      const ok = await copyImageToClipboard(resolvedUrl);
      if (ok) {
        editor.chain().focus().deleteSelection().run();
        toast.success('Imagen cortada al portapapeles');
      } else {
        toast.error('No se pudo cortar la imagen');
      }
    } catch {
      toast.error('No se pudo cortar la imagen');
    }
  };

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      if (deleteTimeoutRef.current) clearTimeout(deleteTimeoutRef.current);
      deleteTimeoutRef.current = setTimeout(() => {
        setConfirmDelete(false);
      }, 2500);
      return;
    }

    if (deleteTimeoutRef.current) clearTimeout(deleteTimeoutRef.current);
    setConfirmDelete(false);

    const oldSrc = currentSrc;
    editor.chain().focus().deleteSelection().run();

    if (oldSrc && (isVeyraAttachmentUri(oldSrc) || oldSrc.includes('attachments'))) {
      deleteNoteImage(oldSrc);
    }

    toast.success('Imagen eliminada');
  };

  const iconBtnClass = (active = false) =>
    cn(
      'p-1 rounded-md transition-colors cursor-pointer flex items-center justify-center',
      active
        ? 'text-accent bg-accent/15 font-semibold'
        : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
    );

  const getImageBoxVirtualElement = () => {
    if (!editor || editor.isDestroyed) return null;
    const selectedFig = editor.view.dom.querySelector(
      '.veyra-image-node.is-selected'
    ) as HTMLElement | null;
    const boxEl = selectedFig?.querySelector('.veyra-image-box') as HTMLElement | null;
    if (!boxEl) return null;
    const boxRect = boxEl.getBoundingClientRect();
    if (boxRect.width === 0 && boxRect.height === 0) return null;
    const getUnionRect = () => {
      const bRect = boxEl.getBoundingClientRect();
      const captionEl = selectedFig?.querySelector(
        '.veyra-figcaption-input, .veyra-figcaption-text'
      ) as HTMLElement | null;
      if (!captionEl) return bRect;
      const cRect = captionEl.getBoundingClientRect();
      if (cRect.width === 0 && cRect.height === 0) return bRect;
      const top = Math.min(bRect.top, cRect.top);
      const bottom = Math.max(bRect.bottom, cRect.bottom);
      const left = Math.min(bRect.left, cRect.left);
      const right = Math.max(bRect.right, cRect.right);
      return new DOMRect(left, top, right - left, bottom - top);
    };
    return {
      getBoundingClientRect: getUnionRect,
      getClientRects: () => boxEl.getClientRects(),
    };
  };

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="imageBubbleMenu"
      shouldShow={shouldShowImageBubbleMenu}
      getReferencedVirtualElement={getImageBoxVirtualElement}
      options={{ placement: 'top', offset: 10 }}
      className="flex flex-col gap-1 p-1.5 rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl z-50 text-slate-800 dark:text-zinc-100 text-xs select-none max-w-[95vw]"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Fila 1: Diseño (En línea / Detrás / Delante) + Alineación + Posición libre */}
      <div className="flex items-center gap-0.5 flex-wrap">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSelectWrap('inline')}
          title="En línea con el texto"
          className={cn(
            'px-1.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-medium',
            currentWrap === 'inline'
              ? 'text-accent bg-accent/15 font-semibold'
              : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
          )}
        >
          <MiniWrapIcon mode="inline" />
          <span>En línea</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSelectWrap('behind')}
          title="Detrás del texto"
          className={cn(
            'px-1.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-medium',
            currentWrap === 'behind'
              ? 'text-accent bg-accent/15 font-semibold'
              : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
          )}
        >
          <MiniWrapIcon mode="behind" />
          <span>Detrás</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSelectWrap('front')}
          title="Delante del texto"
          className={cn(
            'px-1.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-medium',
            currentWrap === 'front'
              ? 'text-accent bg-accent/15 font-semibold'
              : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
          )}
        >
          <MiniWrapIcon mode="front" />
          <span>Delante</span>
        </button>

        <div className="w-[1px] h-3.5 bg-veyra-border mx-1 shrink-0" />

        {/* Alineación */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSetAlign('left')}
          title="Alinear a la izquierda"
          className={iconBtnClass(currentAlign === 'left')}
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSetAlign('center')}
          title="Centrar"
          className={iconBtnClass(currentAlign === 'center')}
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSetAlign('right')}
          title="Alinear a la derecha"
          className={iconBtnClass(currentAlign === 'right')}
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>

        {isFreeWrap && (
          <>
            <div className="w-[1px] h-3.5 bg-veyra-border mx-1 shrink-0" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleTogglePosMode}
              title={
                imageAttrs.posMode === 'page'
                  ? 'Fijo en la página (clic para mover con el texto)'
                  : 'Mover con el texto (clic para fijar en la página)'
              }
              className={cn(
                'px-1.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-medium',
                imageAttrs.posMode === 'page'
                  ? 'text-accent bg-accent/15 font-semibold'
                  : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
              )}
            >
              {imageAttrs.posMode === 'page' ? (
                <Pin className="w-3 h-3" />
              ) : (
                <Anchor className="w-3 h-3" />
              )}
              <span className="hidden sm:inline">
                {imageAttrs.posMode === 'page' ? 'Fijo' : 'Con texto'}
              </span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .updateAttributes('image', { zOrder: Math.min(5, imageAttrs.zOrder + 1) })
                  .run()
              }
              title="Traer al frente"
              className={iconBtnClass(false)}
            >
              <ArrowUpToLine className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .updateAttributes('image', { zOrder: Math.max(-5, imageAttrs.zOrder - 1) })
                  .run()
              }
              title="Enviar atrás"
              className={iconBtnClass(false)}
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
            </button>

            {hasMoved && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  editor.chain().focus().updateAttributes('image', { offsetX: 0, offsetY: 0 }).run();
                  syncBubblePosition();
                }}
                title="Restablecer posición"
                className={iconBtnClass(false)}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        )}
      </div>

      {/* Fila 2: Tamaño + Acciones */}
      <div className="flex items-center gap-0.5 pt-1 border-t border-slate-200/70 dark:border-zinc-800/90 flex-wrap">
        {presets.map((pct) => {
          const activeWidth = currentWidth != null ? currentWidth : 100;
          const isSelected = activeWidth === pct;
          return (
            <button
              key={pct}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleSetWidth(pct)}
              className={cn(
                'px-1.5 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                isSelected
                  ? 'text-accent bg-accent/15 font-semibold'
                  : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
              )}
              title={`Ajustar a ${pct}%`}
            >
              {pct}%
            </button>
          );
        })}

        <div className="w-[1px] h-3.5 bg-veyra-border mx-1 shrink-0" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleToggleCaption}
          title={hasCaptionContent ? 'Editar pie de foto' : 'Añadir pie de foto'}
          className={iconBtnClass(isCaptionActive)}
        >
          <Subtitles className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          disabled={isUploading}
          onClick={handleReplaceClick}
          title="Reemplazar imagen"
          className={cn(iconBtnClass(false), 'disabled:opacity-40')}
        >
          {isUploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
          ) : (
            <ImagePlus className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleDownload}
          title="Descargar imagen"
          className={iconBtnClass(false)}
        >
          <Download className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleCopyImage}
          title="Copiar imagen (Ctrl+C)"
          className={iconBtnClass(false)}
        >
          <Copy className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleCutImage}
          title="Cortar imagen (Ctrl+X)"
          className={iconBtnClass(false)}
        >
          <Scissors className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          disabled={isImageGif}
          onClick={handleStartCrop}
          title={isImageGif ? 'GIFs no admiten recorte' : 'Recortar imagen'}
          className={cn(
            iconBtnClass(false),
            isImageGif && 'text-veyra-subtle cursor-not-allowed opacity-40'
          )}
        >
          <Crop className="w-3.5 h-3.5" />
        </button>

        {isImageGif && (
          <span
            className="text-[10px] text-amber-500/90 dark:text-amber-400/80 px-1 flex items-center gap-0.5"
            title="Los GIFs animados no admiten recorte"
          >
            <AlertCircle className="w-3 h-3" /> GIF
          </span>
        )}

        <div className="w-[1px] h-3.5 bg-veyra-border mx-1 shrink-0" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleDelete}
          title={confirmDelete ? 'Haz clic para confirmar eliminación' : 'Eliminar imagen'}
          className={cn(
            'p-1 rounded-md transition-all cursor-pointer flex items-center gap-1',
            confirmDelete
              ? 'bg-red-500/20 text-red-600 dark:text-red-400 font-medium px-2'
              : 'text-veyra-muted hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10'
          )}
        >
          <Trash2 className="w-3.5 h-3.5" />
          {confirmDelete && <span className="text-[10px]">¿Eliminar?</span>}
        </button>
      </div>
    </BubbleMenu>
  );
};
