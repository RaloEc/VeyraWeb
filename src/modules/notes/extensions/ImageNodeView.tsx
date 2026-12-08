import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { NodeViewWrapper, useEditorState, type NodeViewProps } from '@tiptap/react';
import { NodeSelection } from '@tiptap/pm/state';
import { Anchor, Move } from 'lucide-react';
import { toast } from '../../../lib/toast';
import { cn } from '../../../lib/utils';
import { compressImage } from '../../../lib/image-pipeline';
import { uploadFile, isVeyraAttachmentUri, useResolvedAttachmentSrc } from '../../../lib/storage';
import { deleteNoteImage } from '../../../lib/storage-delete';
import { InlineImageCropper } from '../components/InlineImageCropper';
import {
  imageElementPosMap,
  type ImageFloatSide,
  type ImagePosMode,
  type ImageWrapMode,
} from './ImageNode';

interface DropTargetInfo {
  insertPos: number;
  lineTop: number;
  lineLeft: number;
  lineWidth: number;
  floatSide?: ImageFloatSide;
}

/**
 * Encuentra una posición válida de inserción de bloque `image` cercana a (clientX, clientY).
 */
function resolveImageDropTarget(
  editor: any,
  clientX: number,
  clientY: number,
  sourcePos: number,
  sourceSize: number,
  isFloatMode: boolean
): DropTargetInfo | null {
  const { view } = editor;
  const { state } = view;
  const { doc, schema } = state;
  const imageType = schema.nodes.image;
  if (!imageType) return null;

  const pmEl = view.dom as HTMLElement;
  const pmRect = pmEl.getBoundingClientRect();
  const floatSide: ImageFloatSide | undefined = isFloatMode
    ? clientX < pmRect.left + pmRect.width / 2
      ? 'left'
      : 'right'
    : undefined;

  const coords = view.posAtCoords({ left: clientX, top: clientY });
  if (coords && typeof coords.pos === 'number') {
    try {
      const $pos = doc.resolve(coords.pos);
      for (let d = $pos.depth; d >= 0; d--) {
        const container = $pos.node(d);
        if (d === 0 || container.type.name === 'blockquote' || container.type.name === 'listItem' || container.type.name === 'taskItem' || container.type.name === 'tableCell' || container.type.name === 'tableHeader') {
          if (d < $pos.depth) {
            const childIdx = $pos.index(d);
            const childBefore = $pos.before(d + 1);
            const childAfter = $pos.after(d + 1);
            const domNode = view.nodeDOM(childBefore) as HTMLElement | null;
            let placeBefore = true;
            let rect = pmRect;
            if (domNode && typeof domNode.getBoundingClientRect === 'function') {
              rect = domNode.getBoundingClientRect();
              placeBefore = clientY < rect.top + rect.height / 2;
            }

            const targetIdx = placeBefore ? childIdx : childIdx + 1;
            const insertPos = placeBefore ? childBefore : childAfter;
            if (container.canReplaceWith(targetIdx, targetIdx, imageType)) {
              // Evitar no-op exacto sobre sí mismo solo si no cambia de lado float
              if (!isFloatMode && (insertPos === sourcePos || insertPos === sourcePos + sourceSize)) {
                return {
                  insertPos,
                  lineTop: placeBefore ? rect.top : rect.bottom,
                  lineLeft: rect.left,
                  lineWidth: rect.width,
                  floatSide,
                };
              }
              return {
                insertPos,
                lineTop: placeBefore ? rect.top : rect.bottom,
                lineLeft: rect.left,
                lineWidth: rect.width,
                floatSide,
              };
            }
          }
        }
      }
    } catch {
      // Continuar con fallback de hijos directos
    }
  }

  // Fallback: buscar entre hijos directos del documento
  let best: DropTargetInfo | null = null;
  let bestDist = Infinity;
  let offset = 0;

  doc.forEach((child: any, childOffset: number, idx: number) => {
    const childPos = childOffset;
    const domNode = view.nodeDOM(childPos) as HTMLElement | null;
    if (domNode && typeof domNode.getBoundingClientRect === 'function' && doc.canReplaceWith(idx, idx, imageType)) {
      const r = domNode.getBoundingClientRect();
      const dTop = Math.abs(clientY - r.top);
      if (dTop < bestDist) {
        bestDist = dTop;
        best = {
          insertPos: childPos,
          lineTop: r.top,
          lineLeft: pmRect.left,
          lineWidth: pmRect.width,
          floatSide,
        };
      }
      const dBot = Math.abs(clientY - r.bottom);
      if (dBot < bestDist && doc.canReplaceWith(idx + 1, idx + 1, imageType)) {
        bestDist = dBot;
        best = {
          insertPos: childPos + child.nodeSize,
          lineTop: r.bottom,
          lineLeft: pmRect.left,
          lineWidth: pmRect.width,
          floatSide,
        };
      }
    }
    offset = childPos + child.nodeSize;
  });

  if (!best && doc.canReplaceWith(doc.childCount, doc.childCount, imageType)) {
    best = {
      insertPos: offset,
      lineTop: pmRect.bottom,
      lineLeft: pmRect.left,
      lineWidth: pmRect.width,
      floatSide,
    };
  }

  return best;
}

/**
 * Encuentra el inicio de bloque válido más cercano en la coordenada Y (para re-anclar imágenes detrás/delante del texto).
 */
function resolveAnchorBlockPos(
  editor: any,
  anchorY: number,
  sourcePos: number,
  sourceSize: number
): { insertPos: number; blockRect: DOMRect | null } {
  const { view } = editor;
  const { doc, schema } = view.state;
  const imageType = schema.nodes.image;
  const pmEl = view.dom as HTMLElement;
  const pmRect = pmEl.getBoundingClientRect();

  if (!imageType) return { insertPos: sourcePos, blockRect: null };

  let bestPos = sourcePos;
  let bestRect: DOMRect | null = null;
  let bestDist = Infinity;

  doc.forEach((_child: any, childOffset: number, idx: number) => {
    if (childOffset === sourcePos) return;
    if (!doc.canReplaceWith(idx, idx, imageType)) return;
    const domNode = view.nodeDOM(childOffset) as HTMLElement | null;
    if (!domNode || typeof domNode.getBoundingClientRect !== 'function') return;
    const r = domNode.getBoundingClientRect();
    const dist = Math.abs(anchorY - r.top);
    if (dist < bestDist) {
      bestDist = dist;
      bestPos = childOffset;
      bestRect = r;
    }
  });

  if (bestPos === sourcePos + sourceSize) {
    bestPos = sourcePos;
  }

  return { insertPos: bestPos, blockRect: bestRect || pmRect };
}

function createImageDragGhost(sourceBox: HTMLElement, clientX: number, clientY: number): HTMLElement {
  const rect = sourceBox.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = 'veyra-image-drag-ghost';
  const img = sourceBox.querySelector('img');
  if (img) {
    const cloneImg = img.cloneNode(true) as HTMLImageElement;
    cloneImg.style.width = '100%';
    cloneImg.style.height = 'auto';
    cloneImg.style.display = 'block';
    cloneImg.style.borderRadius = '6px';
    ghost.appendChild(cloneImg);
  }
  const previewW = Math.min(220, Math.max(96, rect.width * 0.65));
  ghost.style.position = 'fixed';
  ghost.style.width = `${previewW}px`;
  ghost.style.left = `${clientX - previewW / 2}px`;
  ghost.style.top = `${clientY - 24}px`;
  ghost.style.pointerEvents = 'none';
  ghost.style.zIndex = '9999';
  document.body.appendChild(ghost);
  return ghost;
}

export const ImageNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  selected,
  editor,
  getPos,
}) => {
  const { src, alt, width } = node.attrs;
  const textAlign = node.attrs.textAlign || 'center';
  const wrap: ImageWrapMode = (node.attrs.wrap as ImageWrapMode) || 'inline';
  const floatSide: ImageFloatSide = node.attrs.float === 'right' ? 'right' : 'left';
  const posMode: ImagePosMode = node.attrs.posMode === 'page' ? 'page' : 'paragraph';
  const offsetX: number = Number(node.attrs.offsetX || 0);
  const offsetY: number = Number(node.attrs.offsetY || 0);
  const distT: number = node.attrs.distT != null ? Number(node.attrs.distT) : 8;
  const distB: number = node.attrs.distB != null ? Number(node.attrs.distB) : 8;
  const distL: number = node.attrs.distL != null ? Number(node.attrs.distL) : 14;
  const distR: number = node.attrs.distR != null ? Number(node.attrs.distR) : 14;
  const zOrder: number = Number(node.attrs.zOrder || 0);

  const isInline = wrap === 'inline';
  const isTopBottom = wrap === 'topBottom';
  const isFloatWrap = wrap === 'square' || wrap === 'tight' || wrap === 'through';
  const isFreeWrap = wrap === 'behind' || wrap === 'front';

  // Resuelve `veyra-attachment://<id>` en tiempo de render sin mutar `node.attrs.src` en Yjs
  const {
    resolvedSrc,
    isLoading: isResolvingSrc,
    error: resolveError,
    refresh: refreshSignedSrc,
  } = useResolvedAttachmentSrc(src);
  const hasRetriedErrorRef = useRef(false);
  useEffect(() => {
    hasRetriedErrorRef.current = false;
  }, [src]);

  // Posición del nodo en el documento ProseMirror
  const pos = typeof getPos === 'function' ? getPos() : null;

  const isEditingCaption = useEditorState({
    editor,
    selector: (ctx) => {
      const storage = ctx.editor.storage.image;
      return typeof pos === 'number' && storage?.editingCaptionPos === pos;
    },
  });

  const isCropping = useEditorState({
    editor,
    selector: (ctx) => {
      const storage = ctx.editor.storage.image;
      return typeof pos === 'number' && storage?.croppingPos === pos;
    },
  });

  const caption: string | null = node.attrs.caption;
  const hasContent = caption != null && caption.trim() !== '';

  const [isResizing, setIsResizing] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [currentWidth, setCurrentWidth] = useState<number | null>(width || null);
  const [behindBoxHeight, setBehindBoxHeight] = useState<number>(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const imageWrapperRef = useRef<HTMLDivElement>(null);
  const behindOverlayRef = useRef<HTMLDivElement>(null);
  const captionInputRef = useRef<HTMLInputElement>(null);

  const startXRef = useRef(0);
  const startWidthPxRef = useRef(0);
  const containerWidthPxRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);
  const pendingEventRef = useRef<PointerEvent | null>(null);
  const lastPctRef = useRef<number>(width || 100);

  // Sincronizar el ancho local cuando los atributos del nodo cambian desde Yjs
  useEffect(() => {
    if (!isResizing) {
      setCurrentWidth(width || null);
      lastPctRef.current = width || 100;
    }
  }, [width, isResizing]);

  // Sincronizar estilos y data-* en el contenedor externo .react-renderer.node-image
  useLayoutEffect(() => {
    const figEl = containerRef.current;
    const outerEl = figEl?.parentElement as HTMLElement | null;
    const boxEl = imageWrapperRef.current;

    if (outerEl && typeof getPos === 'function') {
      imageElementPosMap.set(outerEl, getPos);
    }
    if (boxEl && typeof getPos === 'function') {
      imageElementPosMap.set(boxEl, getPos);
    }

    if (!outerEl) return;

    const currentPct = currentWidth || 100;
    outerEl.dataset.wrap = wrap;

    if (isInline || isTopBottom) {
      outerEl.style.float = '';
      outerEl.style.clear = 'both';
      outerEl.style.width = '100%';
      outerEl.style.height = '';
      outerEl.style.margin = '';
      outerEl.style.padding = '';
      outerEl.style.position = '';
      outerEl.style.overflow = '';
      outerEl.style.shapeOutside = '';
      outerEl.style.shapeImageThreshold = '';
      outerEl.style.shapeMargin = '';
      delete outerEl.dataset.float;
      delete outerEl.dataset.posMode;
    } else if (isFloatWrap) {
      outerEl.style.float = floatSide;
      outerEl.style.clear = 'none';
      outerEl.style.width = `${currentPct}%`;
      outerEl.style.height = '';
      outerEl.style.position = 'relative';
      outerEl.style.padding = '';
      outerEl.style.overflow = 'visible';
      outerEl.style.margin =
        floatSide === 'left'
          ? `${distT}px ${distR}px ${distB}px 0px`
          : `${distT}px 0px ${distB}px ${distL}px`;
      outerEl.dataset.float = floatSide;
      outerEl.dataset.posMode = posMode;

      if ((wrap === 'tight' || wrap === 'through') && resolvedSrc) {
        outerEl.style.shapeOutside = `url("${resolvedSrc}")`;
        outerEl.style.shapeImageThreshold = wrap === 'through' ? '0.05' : '0.18';
        outerEl.style.shapeMargin = `${Math.max(distL, distR, 6)}px`;
      } else {
        outerEl.style.shapeOutside = '';
        outerEl.style.shapeImageThreshold = '';
        outerEl.style.shapeMargin = '';
      }
    } else if (isFreeWrap) {
      outerEl.style.float = 'none';
      outerEl.style.clear = 'none';
      outerEl.style.width = '100%';
      outerEl.style.height = '0px';
      outerEl.style.margin = '0px';
      outerEl.style.padding = '0px';
      outerEl.style.overflow = 'visible';
      outerEl.style.position = posMode === 'page' ? 'static' : 'relative';
      outerEl.style.shapeOutside = '';
      outerEl.style.shapeImageThreshold = '';
      outerEl.style.shapeMargin = '';
      delete outerEl.dataset.float;
      outerEl.dataset.posMode = posMode;
    }

    return () => {
      if (outerEl) imageElementPosMap.delete(outerEl);
      if (boxEl) imageElementPosMap.delete(boxEl);
    };
  }, [
    wrap,
    floatSide,
    posMode,
    currentWidth,
    distT,
    distB,
    distL,
    distR,
    resolvedSrc,
    isInline,
    isTopBottom,
    isFloatWrap,
    isFreeWrap,
    getPos,
  ]);

  // Medir alto de la caja de imagen cuando está "Detrás del texto" para el overlay interactivo
  useEffect(() => {
    if (wrap !== 'behind' || !imageWrapperRef.current) return;
    const el = imageWrapperRef.current;
    const updateH = () => setBehindBoxHeight(el.offsetHeight);
    updateH();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateH);
    ro.observe(el);
    return () => ro.disconnect();
  }, [wrap, selected, currentWidth, resolvedSrc, caption, isEditingCaption]);

  // Focus y colocación de cursor al final cuando se activa la edición del caption
  useEffect(() => {
    if (isEditingCaption && captionInputRef.current) {
      captionInputRef.current.focus();
      const len = captionInputRef.current.value.length;
      captionInputRef.current.setSelectionRange(len, len);
    }
  }, [isEditingCaption]);

  // Salir del modo edición de caption si se pierde el foco y la selección
  useEffect(() => {
    if (!isEditingCaption) return;
    const input = captionInputRef.current;
    const hasFocus = typeof document !== 'undefined' && document.activeElement === input;
    if (!hasFocus && !selected) {
      editor.commands.clearCaptionEditing();
    }
  }, [selected, isEditingCaption, editor]);

  // Salir del modo recorte si el nodo pierde selección
  useEffect(() => {
    if (isCropping && !selected) {
      editor.commands.clearCropEditing();
    }
  }, [selected, isCropping, editor]);

  // Guardar recorte procesado
  const handleApplyCropped = async (croppedBlob: Blob) => {
    try {
      const oldSrc = src;
      const noteId = editor.storage.image?.noteId;
      if (!noteId) {
        throw new Error('No se pudo determinar la nota para subir el recorte.');
      }

      const webpBlob = await compressImage(croppedBlob);
      const uploaded = await uploadFile(webpBlob, 'note', noteId, {
        filename: `cropped_${Date.now()}.webp`,
      });

      updateAttributes({ src: uploaded.attachment_uri });

      if (oldSrc && (isVeyraAttachmentUri(oldSrc) || oldSrc.includes('attachments'))) {
        deleteNoteImage(oldSrc);
      }

      editor.commands.clearCropEditing();
      toast.success('Imagen recortada con éxito');
    } catch (err: any) {
      console.error('[ImageNodeView] Error al guardar recorte:', err);
      toast.error(err.message || 'Error al guardar la imagen recortada');
    }
  };

  const handleCancelCrop = () => {
    editor.commands.clearCropEditing();
  };

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  // Manejador de redimensión en las 4 esquinas
  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent, handle: string) => {
      e.preventDefault();
      e.stopPropagation();

      if (!imageWrapperRef.current || !containerRef.current) return;

      const pmEl = containerRef.current.closest('.ProseMirror') as HTMLElement | null;
      const outerEl = containerRef.current.parentElement;
      const cWidth =
        pmEl?.clientWidth ||
        outerEl?.parentElement?.clientWidth ||
        containerRef.current.clientWidth ||
        800;
      const imgWidth = imageWrapperRef.current.offsetWidth;

      startXRef.current = e.clientX;
      startWidthPxRef.current = imgWidth;
      containerWidthPxRef.current = cWidth;
      setIsResizing(true);

      const isRightHandle = handle.includes('e');
      const multiplier = isInline || isTopBottom ? (textAlign === 'center' ? 2 : 1) : 1;
      const startLeftPx = offsetX;

      const handlePointerMove = (moveEvent: PointerEvent) => {
        pendingEventRef.current = moveEvent;
        if (rafIdRef.current !== null) return;

        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          const currentEvent = pendingEventRef.current;
          if (!currentEvent || !imageWrapperRef.current) return;

          const deltaX = currentEvent.clientX - startXRef.current;
          const effectiveDelta = isRightHandle ? deltaX : -deltaX;
          const newWidthPx = startWidthPxRef.current + effectiveDelta * multiplier;

          let pct = (newWidthPx / containerWidthPxRef.current) * 100;
          pct = Math.max(15, Math.min(100, pct));

          if (Math.abs(pct - lastPctRef.current) >= 0.2) {
            lastPctRef.current = pct;
            if (isFloatWrap && outerEl) {
              outerEl.style.width = `${pct}%`;
            } else {
              imageWrapperRef.current.style.width = `${pct}%`;
              if (behindOverlayRef.current) {
                behindOverlayRef.current.style.width = `${pct}%`;
              }
              if (isFreeWrap && !isRightHandle) {
                const actualWidthPx = (pct / 100) * containerWidthPxRef.current;
                const shiftX = startWidthPxRef.current - actualWidthPx;
                const nextLeft = Math.round(startLeftPx + shiftX);
                imageWrapperRef.current.style.left = `${nextLeft}px`;
                if (behindOverlayRef.current) {
                  behindOverlayRef.current.style.left = `${nextLeft}px`;
                }
              }
            }
            setCurrentWidth(Math.round(pct));
            if (!editor.isDestroyed) {
              editor.view.dispatch(editor.state.tr.setMeta('imageBubbleMenu', 'updatePosition'));
            }
          }
        });
      };

      const handlePointerUp = (upEvent: PointerEvent) => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);

        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }

        const deltaX = upEvent.clientX - startXRef.current;
        const effectiveDelta = isRightHandle ? deltaX : -deltaX;
        const newWidthPx = startWidthPxRef.current + effectiveDelta * multiplier;

        let pct = (newWidthPx / containerWidthPxRef.current) * 100;
        pct = Math.max(15, Math.min(100, pct));
        const finalWidth = Math.round(pct);

        setIsResizing(false);

        if (isFloatWrap && outerEl) {
          outerEl.style.width = `${finalWidth}%`;
        } else if (imageWrapperRef.current) {
          imageWrapperRef.current.style.width = `${finalWidth}%`;
        }
        setCurrentWidth(finalWidth);

        if (isFreeWrap && !isRightHandle) {
          const actualWidthPx = (finalWidth / 100) * containerWidthPxRef.current;
          const shiftX = startWidthPxRef.current - actualWidthPx;
          updateAttributes({ width: finalWidth, offsetX: Math.round(startLeftPx + shiftX) });
        } else {
          updateAttributes({ width: finalWidth });
        }
        requestAnimationFrame(() => {
          if (!editor.isDestroyed) {
            editor.view.dispatch(editor.state.tr.setMeta('imageBubbleMenu', 'updatePosition'));
          }
        });
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    },
    [editor, isInline, isTopBottom, isFloatWrap, isFreeWrap, textAlign, offsetX, updateAttributes]
  );

  // Manejador unificado de arrastre libre (Pointer Events: ratón y pantalla táctil PWA)
  const handleMovePointerDown = useCallback(
    (startEvent: React.PointerEvent, fromMoveHandle = false) => {
      if (!editor.isEditable || isEditingCaption || isCropping) return;
      if (startEvent.pointerType === 'mouse' && startEvent.button !== 0) return;

      // En pantallas táctiles, solo iniciar arrastre desde el tirador dedicado para no romper el scroll
      if (startEvent.pointerType === 'touch' && !fromMoveHandle) return;

      const targetEl = startEvent.target as HTMLElement | null;
      if (
        !fromMoveHandle &&
        targetEl?.closest(
          '.resize-handle, .veyra-image-layout-anchor, .veyra-image-move-handle, .veyra-image-anchor-badge, button, input'
        )
      ) {
        return;
      }

      if (typeof getPos !== 'function') return;
      const sourcePos = getPos();
      if (typeof sourcePos !== 'number') return;

      const sourceNode = editor.state.doc.nodeAt(sourcePos);
      if (!sourceNode || sourceNode.type.name !== 'image') return;

      if (fromMoveHandle) {
        startEvent.preventDefault();
        startEvent.stopPropagation();
      }

      const pointerId = startEvent.pointerId;
      const startX = startEvent.clientX;
      const startY = startEvent.clientY;
      const startOffsetX = offsetX;
      const startOffsetY = offsetY;

      let draggingStarted = false;
      let ghostEl: HTMLElement | null = null;
      let dropLineEl: HTMLElement | null = null;
      let dropLabelEl: HTMLElement | null = null;
      let currentDrop: DropTargetInfo | null = null;
      let moveRaf: number | null = null;
      let latestClientX = startX;
      let latestClientY = startY;

      const clearIndicators = () => {
        if (dropLineEl) {
          dropLineEl.remove();
          dropLineEl = null;
        }
        if (dropLabelEl) {
          dropLabelEl.remove();
          dropLabelEl = null;
        }
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onPointerMove, true);
        window.removeEventListener('pointerup', onPointerUp, true);
        window.removeEventListener('pointercancel', onPointerCancel, true);
        if (moveRaf !== null) {
          cancelAnimationFrame(moveRaf);
          moveRaf = null;
        }
        clearIndicators();
        if (ghostEl) {
          ghostEl.remove();
          ghostEl = null;
        }
        document.body.classList.remove('veyra-image-dragging-active');
        setIsMoving(false);
      };

      const updateFlowDropVisuals = (cx: number, cy: number) => {
        if (ghostEl) {
          ghostEl.style.left = `${cx - ghostEl.offsetWidth / 2}px`;
          ghostEl.style.top = `${cy - 24}px`;
        }

        const resolved = resolveImageDropTarget(
          editor,
          cx,
          cy,
          sourcePos,
          sourceNode.nodeSize,
          isFloatWrap
        );
        currentDrop = resolved;

        if (!resolved) {
          clearIndicators();
          return;
        }

        if (!dropLineEl) {
          dropLineEl = document.createElement('div');
          dropLineEl.className = 'veyra-image-drop-line';
          document.body.appendChild(dropLineEl);
        }
        dropLineEl.style.left = `${resolved.lineLeft}px`;
        dropLineEl.style.width = `${Math.max(60, resolved.lineWidth)}px`;
        dropLineEl.style.top = `${resolved.lineTop - 1}px`;

        if (isFloatWrap && resolved.floatSide) {
          if (!dropLabelEl) {
            dropLabelEl = document.createElement('div');
            dropLabelEl.className = 'veyra-image-drop-badge';
            document.body.appendChild(dropLabelEl);
          }
          dropLabelEl.textContent =
            resolved.floatSide === 'left' ? 'Ajustar a la izquierda' : 'Ajustar a la derecha';
          dropLabelEl.style.top = `${Math.max(8, resolved.lineTop - 26)}px`;
          dropLabelEl.style.left =
            resolved.floatSide === 'left'
              ? `${resolved.lineLeft}px`
              : `${resolved.lineLeft + Math.max(60, resolved.lineWidth) - 135}px`;
        } else if (dropLabelEl) {
          dropLabelEl.remove();
          dropLabelEl = null;
        }
      };

      const updateFreeDragVisuals = (cx: number, cy: number) => {
        const dx = cx - startX;
        const dy = cy - startY;
        const pmEl = containerRef.current?.closest('.ProseMirror') as HTMLElement | null;
        const boxEl = imageWrapperRef.current;
        let nextX = Math.round(startOffsetX + dx);
        const nextY = Math.round(startOffsetY + dy);

        if (pmEl && boxEl) {
          const maxLeft = pmEl.clientWidth - Math.min(80, boxEl.offsetWidth);
          const minLeft = -boxEl.offsetWidth + Math.min(80, boxEl.offsetWidth);
          nextX = Math.max(minLeft, Math.min(maxLeft, nextX));
        }

        if (boxEl) {
          boxEl.style.left = `${nextX}px`;
          boxEl.style.top = `${nextY}px`;
        }
        if (behindOverlayRef.current) {
          behindOverlayRef.current.style.left = `${nextX}px`;
          behindOverlayRef.current.style.top = `${nextY}px`;
        }
        if (!editor.isDestroyed) {
          editor.view.dispatch(editor.state.tr.setMeta('imageBubbleMenu', 'updatePosition'));
        }
      };

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        latestClientX = moveEvent.clientX;
        latestClientY = moveEvent.clientY;

        if (!draggingStarted) {
          const dist = Math.hypot(latestClientX - startX, latestClientY - startY);
          if (dist < 5) return;
          draggingStarted = true;
          setIsMoving(true);
          document.body.classList.add('veyra-image-dragging-active');
          editor.commands.clearLayoutPopover();

          if (!selected) {
            editor.commands.setNodeSelection(sourcePos);
          }

          if (!isFreeWrap && imageWrapperRef.current) {
            ghostEl = createImageDragGhost(
              imageWrapperRef.current,
              latestClientX,
              latestClientY
            );
          }
        }

        moveEvent.preventDefault();

        if (isFreeWrap) {
          if (moveRaf !== null) return;
          moveRaf = requestAnimationFrame(() => {
            moveRaf = null;
            updateFreeDragVisuals(latestClientX, latestClientY);
          });
        } else {
          updateFlowDropVisuals(latestClientX, latestClientY);
        }
      };

      const onPointerUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        const didDrag = draggingStarted;
        const finalX = upEvent.clientX;
        const finalY = upEvent.clientY;
        const dropInfo = currentDrop;
        cleanup();

        if (!didDrag) return;

        const { view } = editor;
        const { state } = view;
        const freshSource = state.doc.nodeAt(sourcePos);
        if (!freshSource || freshSource.type.name !== 'image') return;

        if (isFreeWrap) {
          const boxEl = imageWrapperRef.current;
          const pmEl = containerRef.current?.closest('.ProseMirror') as HTMLElement | null;
          const outerEl = containerRef.current?.parentElement;
          const dx = finalX - startX;
          const dy = finalY - startY;
          let finalOffsetX = Math.round(startOffsetX + dx);
          let finalOffsetY = Math.round(startOffsetY + dy);

          if (pmEl && boxEl) {
            const maxLeft = pmEl.clientWidth - Math.min(80, boxEl.offsetWidth);
            const minLeft = -boxEl.offsetWidth + Math.min(80, boxEl.offsetWidth);
            finalOffsetX = Math.max(minLeft, Math.min(maxLeft, finalOffsetX));
          }

          if (posMode === 'page' || !pmEl || !outerEl || !boxEl) {
            updateAttributes({ offsetX: finalOffsetX, offsetY: finalOffsetY });
            requestAnimationFrame(() => {
              if (!editor.isDestroyed) {
                editor.view.dispatch(editor.state.tr.setMeta('imageBubbleMenu', 'updatePosition'));
              }
            });
            return;
          }

          // posMode === 'paragraph': re-anclar al bloque más cercano manteniendo posición visual exacta
          const boxRect = boxEl.getBoundingClientRect();
          const { insertPos, blockRect } = resolveAnchorBlockPos(
            editor,
            boxRect.top,
            sourcePos,
            freshSource.nodeSize
          );

          if (blockRect && insertPos !== sourcePos && insertPos !== sourcePos + freshSource.nodeSize) {
            const newOffsetX = Math.round(boxRect.left - pmEl.getBoundingClientRect().left);
            const newOffsetY = Math.round(boxRect.top - blockRect.top);
            const tr = state.tr;
            const movedNode = freshSource.type.create({
              ...freshSource.attrs,
              offsetX: newOffsetX,
              offsetY: newOffsetY,
            });
            let newPos: number;
            if (insertPos > sourcePos) {
              tr.insert(insertPos, movedNode);
              tr.delete(sourcePos, sourcePos + freshSource.nodeSize);
              newPos = insertPos - freshSource.nodeSize;
            } else {
              tr.delete(sourcePos, sourcePos + freshSource.nodeSize);
              tr.insert(insertPos, movedNode);
              newPos = insertPos;
            }
            try {
              tr.setSelection(NodeSelection.create(tr.doc, newPos));
            } catch {
              // ignore
            }
            view.dispatch(tr);
            view.focus();
          } else {
            updateAttributes({ offsetX: finalOffsetX, offsetY: finalOffsetY });
          }
          requestAnimationFrame(() => {
            if (!editor.isDestroyed) {
              editor.view.dispatch(editor.state.tr.setMeta('imageBubbleMenu', 'updatePosition'));
            }
          });
          return;
        }

        // Modo flujo (inline, topBottom, square, tight, through)
        const target =
          dropInfo ??
          resolveImageDropTarget(
            editor,
            finalX,
            finalY,
            sourcePos,
            freshSource.nodeSize,
            isFloatWrap
          );

        if (!target) return;

        const { insertPos, floatSide: nextFloatSide } = target;
        const sourceEnd = sourcePos + freshSource.nodeSize;
        const nextAttrs: Record<string, any> = { ...freshSource.attrs };

        if (isFloatWrap && nextFloatSide) {
          nextAttrs.float = nextFloatSide;
          nextAttrs.textAlign = nextFloatSide;
        }

        const freshTr = state.tr;
        if (insertPos === sourcePos || insertPos === sourceEnd) {
          if (isFloatWrap && nextFloatSide && nextFloatSide !== floatSide) {
            freshTr.setNodeMarkup(sourcePos, undefined, nextAttrs);
            freshTr.setSelection(NodeSelection.create(freshTr.doc, sourcePos));
            view.dispatch(freshTr);
            view.focus();
          }
          return;
        }

        const movedNode = freshSource.type.create(nextAttrs);
        let newPos: number;
        if (insertPos > sourcePos) {
          freshTr.insert(insertPos, movedNode);
          freshTr.delete(sourcePos, sourceEnd);
          newPos = insertPos - freshSource.nodeSize;
        } else {
          freshTr.delete(sourcePos, sourceEnd);
          freshTr.insert(insertPos, movedNode);
          newPos = insertPos;
        }

        try {
          freshTr.setSelection(NodeSelection.create(freshTr.doc, newPos));
        } catch {
          // ignore
        }

        view.dispatch(freshTr);
        view.focus();
        requestAnimationFrame(() => {
          if (!editor.isDestroyed) {
            editor.view.dispatch(editor.state.tr.setMeta('imageBubbleMenu', 'updatePosition'));
          }
        });
      };

      const onPointerCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return;
        // Restaurar posición visual si se canceló en modo libre
        if (isFreeWrap && imageWrapperRef.current) {
          imageWrapperRef.current.style.left = `${startOffsetX}px`;
          imageWrapperRef.current.style.top = `${startOffsetY}px`;
          if (behindOverlayRef.current) {
            behindOverlayRef.current.style.left = `${startOffsetX}px`;
            behindOverlayRef.current.style.top = `${startOffsetY}px`;
          }
        }
        cleanup();
        requestAnimationFrame(() => {
          if (!editor.isDestroyed) {
            editor.view.dispatch(editor.state.tr.setMeta('imageBubbleMenu', 'updatePosition'));
          }
        });
      };

      window.addEventListener('pointermove', onPointerMove, true);
      window.addEventListener('pointerup', onPointerUp, true);
      window.addEventListener('pointercancel', onPointerCancel, true);
    },
    [
      editor,
      getPos,
      isEditingCaption,
      isCropping,
      isFreeWrap,
      isFloatWrap,
      floatSide,
      posMode,
      offsetX,
      offsetY,
      selected,
      updateAttributes,
    ]
  );

  // Guardar pie de foto al perder foco en el input
  const handleCaptionBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const trimmed = e.currentTarget.value.trim();
    if (trimmed.length > 0) {
      if (trimmed !== caption) {
        updateAttributes({ caption: trimmed });
      }
    } else if (caption != null) {
      updateAttributes({ caption: null });
    }
    editor.commands.clearCaptionEditing();
  };

  const handleCaptionKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      editor.commands.clearCaptionEditing();
      editor.commands.focus();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  // Determinar dimensiones y posición de la caja de imagen
  const currentPct = currentWidth || 100;
  let marginLeft = '0%';
  if ((isInline || isTopBottom) && textAlign === 'center') {
    marginLeft = `${(100 - currentPct) / 2}%`;
  } else if ((isInline || isTopBottom) && textAlign === 'right') {
    marginLeft = `${100 - currentPct}%`;
  }

  const boxWidthStyle = isFloatWrap ? '100%' : currentWidth ? `${currentWidth}%` : '100%';
  const freeBoxStyle: React.CSSProperties = isFreeWrap
    ? {
        position: 'absolute',
        left: `${offsetX}px`,
        top: `${offsetY}px`,
        width: boxWidthStyle,
        zIndex: wrap === 'behind' ? -10 + zOrder : 15 + zOrder,
        pointerEvents: wrap === 'behind' ? 'none' : 'auto',
      }
    : {
        width: boxWidthStyle,
        marginLeft: isFloatWrap ? '0px' : marginLeft,
      };

  const renderInteractiveControls = (isOverlay: boolean) => {
    if (!selected || isEditingCaption || isCropping) return null;
    return (
      <>
        {isResizing && currentWidth && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-zinc-900 text-white text-[11px] font-medium px-2 py-0.5 rounded-full border border-zinc-700 pointer-events-none z-30 shadow-md">
            {currentWidth}%
          </div>
        )}

        {/* Tirador dedicado de movimiento (especialmente útil en PWA / móvil y modo Detrás del texto) */}
        {editor.isEditable && (
          <button
            type="button"
            contentEditable={false}
            onPointerDown={(e) => handleMovePointerDown(e, true)}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'veyra-image-move-handle',
              wrap !== 'behind' && 'is-touch-only'
            )}
            title="Arrastrar para mover la imagen"
            aria-label="Arrastrar para mover la imagen"
            style={isOverlay ? { pointerEvents: 'auto' } : undefined}
          >
            <Move size={12} />
            <span>Mover</span>
          </button>
        )}

        {/* Tiradores de redimensión en las 4 esquinas */}
        <div
          onPointerDown={(e) => handleResizePointerDown(e, 'nw')}
          className="resize-handle resize-nw"
          title="Redimensionar"
        />
        <div
          onPointerDown={(e) => handleResizePointerDown(e, 'ne')}
          className="resize-handle resize-ne"
          title="Redimensionar"
        />
        <div
          onPointerDown={(e) => handleResizePointerDown(e, 'sw')}
          className="resize-handle resize-sw"
          title="Redimensionar"
        />
        <div
          onPointerDown={(e) => handleResizePointerDown(e, 'se')}
          className="resize-handle resize-se"
          title="Redimensionar"
        />
      </>
    );
  };

  return (
    <NodeViewWrapper
      as="figure"
      ref={containerRef}
      className={cn(
        'veyra-image-node relative block w-full',
        (isInline || isTopBottom) && 'clear-both',
        selected && 'is-selected',
        isResizing && 'is-resizing',
        isMoving && 'is-moving'
      )}
      data-text-align={textAlign}
      data-wrap={wrap}
      data-float={isFloatWrap ? floatSide : undefined}
      data-pos-mode={posMode}
      data-selected={selected ? 'true' : undefined}
    >
      {/* Botón clicable sobre la esquina de la imagen cuando está "Detrás del texto" y no seleccionada */}
      {wrap === 'behind' && !selected && (
        <button
          type="button"
          contentEditable={false}
          style={{
            position: 'absolute',
            left: `${offsetX + 6}px`,
            top: `${offsetY + 6}px`,
            zIndex: 28,
            pointerEvents: 'auto',
          }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof pos === 'number') {
              editor.chain().focus().setNodeSelection(pos).run();
            }
          }}
          className="veyra-image-behind-select-btn"
          title="Seleccionar imagen detrás del texto"
          aria-label="Seleccionar imagen detrás del texto"
        >
          <Anchor size={11} />
          <span>Imagen</span>
        </button>
      )}

      {/* Indicador de ancla cuando una imagen libre está seleccionada */}
      {isFreeWrap && selected && posMode === 'paragraph' && (
        <button
          type="button"
          contentEditable={false}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (typeof pos === 'number') {
              editor.chain().focus().setNodeSelection(pos).run();
            }
          }}
          className="veyra-image-anchor-badge is-selected"
          title="Ancla de imagen (mover con el texto)"
          aria-label="Ancla de imagen"
        >
          <Anchor size={11} />
        </button>
      )}

      {isCropping ? (
        <div style={{ width: boxWidthStyle, marginLeft }} className="mr-auto">
          <InlineImageCropper
            src={resolvedSrc || src}
            alt={alt || ''}
            onApply={handleApplyCropped}
            onCancel={handleCancelCrop}
          />
        </div>
      ) : (
        <>
          <div
            ref={imageWrapperRef}
            style={freeBoxStyle}
            className={cn(
              'veyra-image-box relative group max-w-full',
              !isFreeWrap && 'mr-auto',
              !isResizing &&
                !isMoving &&
                'transition-[width,margin-left] duration-200 ease-out will-change-[width,margin-left]',
              selected &&
                wrap !== 'behind' &&
                'outline outline-1 outline-accent outline-offset-2 rounded-lg',
              selected && editor.isEditable && wrap !== 'behind' && 'cursor-grab'
            )}
            onPointerDown={(e) => {
              if (wrap !== 'behind') {
                handleMovePointerDown(e, false);
              }
            }}
            onClick={() => {
              if (wrap !== 'behind' && !selected && typeof getPos === 'function') {
                const p = getPos();
                if (typeof p === 'number') {
                  editor.commands.setNodeSelection(p);
                }
              }
            }}
          >
            {isResolvingSrc && !resolvedSrc ? (
              <div className="min-h-[120px] w-full flex items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800/60 text-xs text-zinc-500">
                Cargando imagen...
              </div>
            ) : resolveError && !resolvedSrc ? (
              <div className="min-h-[120px] w-full flex flex-col items-center justify-center gap-2 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 p-3 text-xs text-red-600 dark:text-red-400">
                <span>{resolveError}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void refreshSignedSrc();
                  }}
                  className="px-2.5 py-1 rounded bg-red-600 text-white hover:bg-red-700 transition-colors"
                >
                  Reintentar
                </button>
              </div>
            ) : (
              <img
                src={resolvedSrc || undefined}
                alt={alt || ''}
                draggable={false}
                onError={() => {
                  if (!hasRetriedErrorRef.current) {
                    hasRetriedErrorRef.current = true;
                    void refreshSignedSrc();
                  }
                }}
                className={cn(
                  'w-full h-auto block rounded-lg object-contain pointer-events-none',
                  wrap === 'behind' ? 'opacity-90' : 'shadow-sm'
                )}
              />
            )}

            {/* Para todos los modos excepto "behind", los controles viven dentro de la caja */}
            {wrap !== 'behind' && renderInteractiveControls(false)}
          </div>

          {/* Overlay interactivo sobre el texto cuando la imagen "Detrás del texto" está seleccionada */}
          {wrap === 'behind' && selected && !isEditingCaption && !isCropping && (
            <div
              ref={behindOverlayRef}
              contentEditable={false}
              style={{
                position: 'absolute',
                left: `${offsetX}px`,
                top: `${offsetY}px`,
                width: boxWidthStyle,
                height: behindBoxHeight > 0 ? `${behindBoxHeight}px` : undefined,
                zIndex: 30,
                pointerEvents: 'none',
              }}
              className="veyra-image-behind-overlay outline outline-1 outline-accent outline-offset-2 rounded-lg"
            >
              {renderInteractiveControls(true)}
            </div>
          )}

          {/* Pie de foto (Caption) para modos en flujo */}
          {!isFreeWrap &&
            (isEditingCaption ? (
              <input
                ref={captionInputRef}
                type="text"
                defaultValue={caption || ''}
                placeholder="Escribe un pie de foto..."
                onBlur={handleCaptionBlur}
                onKeyDown={handleCaptionKeyDown}
                style={{ width: boxWidthStyle, marginLeft: isFloatWrap ? '0px' : marginLeft }}
                className={cn(
                  'veyra-figcaption-input mr-auto',
                  !isResizing &&
                    'transition-[width,margin-left] duration-200 ease-out will-change-[width,margin-left]'
                )}
              />
            ) : hasContent ? (
              <figcaption
                style={{
                  width: boxWidthStyle,
                  marginLeft: isFloatWrap ? '0px' : marginLeft,
                  cursor: 'text',
                }}
                className={cn(
                  'veyra-figcaption-text mr-auto',
                  !isResizing &&
                    'transition-[width,margin-left] duration-200 ease-out will-change-[width,margin-left]'
                )}
                onClick={() => {
                  if (typeof pos === 'number') {
                    editor.commands.setCaptionEditing(pos);
                  }
                }}
              >
                {caption}
              </figcaption>
            ) : null)}
        </>
      )}
    </NodeViewWrapper>
  );
};
