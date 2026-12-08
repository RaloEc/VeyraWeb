import Image from '@tiptap/extension-image';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { ImageNodeView } from './ImageNodeView';

export type ImageWrapMode =
  | 'inline'
  | 'square'
  | 'tight'
  | 'through'
  | 'topBottom'
  | 'behind'
  | 'front';

export type ImageFloatSide = 'left' | 'right';
export type ImagePosMode = 'paragraph' | 'page';

export interface ImageNodeAttributes {
  src: string;
  alt?: string | null;
  title?: string | null;
  width?: number | null;
  caption?: string | null;
  textAlign?: string | null;
  wrap?: ImageWrapMode;
  float?: ImageFloatSide;
  posMode?: ImagePosMode;
  offsetX?: number;
  offsetY?: number;
  distT?: number;
  distB?: number;
  distL?: number;
  distR?: number;
  zOrder?: number;
  sheetIndex?: number | null;
}

export interface ImageStorage {
  editingCaptionPos: number | null;
  croppingPos: number | null;
  layoutPopoverPos: number | null;
  currentUserId?: string | null;
  noteId?: string | null;
}

/**
 * Mapa compartido entre nodos DOM (.react-renderer.node-image / .veyra-image-box) y getPos()
 * para resolver posiciones exactas sin depender de posAtDOM (clave para imágenes detrás del texto).
 */
export const imageElementPosMap = new WeakMap<HTMLElement, () => number | undefined>();

const VALID_WRAP_MODES = new Set<ImageWrapMode>([
  'inline',
  'square',
  'tight',
  'through',
  'topBottom',
  'behind',
  'front',
]);

function parseNumberAttr(value: string | null, fallback: number, min = -2000, max = 5000): number {
  if (value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function parseNullableIntAttr(value: string | null): number | null {
  if (value === null || value === '') return null;
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    imageCaption: {
      setCaptionEditing: (pos: number) => ReturnType;
      clearCaptionEditing: () => ReturnType;
      setCropEditing: (pos: number) => ReturnType;
      clearCropEditing: () => ReturnType;
      setLayoutPopover: (pos: number) => ReturnType;
      clearLayoutPopover: () => ReturnType;
      toggleLayoutPopover: (pos: number) => ReturnType;
    };
  }
  interface Storage {
    image: ImageStorage;
  }
}

export const ImageNode = Image.extend({
  name: 'image',

  addStorage() {
    return {
      ...this.parent?.(),
      editingCaptionPos: null as number | null,
      croppingPos: null as number | null,
      layoutPopoverPos: null as number | null,
      currentUserId: null as string | null,
      noteId: null as string | null,
    };
  },

  addCommands() {
    return {
      ...this.parent?.(),
      setCaptionEditing:
        (pos: number) =>
        ({ editor }) => {
          const prev = editor.storage.image.editingCaptionPos;
          editor.storage.image.editingCaptionPos = pos;
          editor.storage.image.croppingPos = null;
          editor.storage.image.layoutPopoverPos = null;
          editor.view.dispatch(
            editor.state.tr.setMeta('captionEditing', { from: prev, to: pos })
          );
          return true;
        },
      clearCaptionEditing:
        () =>
        ({ editor }) => {
          const prev = editor.storage.image.editingCaptionPos;
          editor.storage.image.editingCaptionPos = null;
          editor.view.dispatch(
            editor.state.tr.setMeta('captionEditing', { from: prev, to: null })
          );
          return true;
        },
      setCropEditing:
        (pos: number) =>
        ({ editor }) => {
          const prev = editor.storage.image.croppingPos;
          editor.storage.image.croppingPos = pos;
          editor.storage.image.editingCaptionPos = null;
          editor.storage.image.layoutPopoverPos = null;
          editor.view.dispatch(
            editor.state.tr.setMeta('cropEditing', { from: prev, to: pos })
          );
          return true;
        },
      clearCropEditing:
        () =>
        ({ editor }) => {
          const prev = editor.storage.image.croppingPos;
          editor.storage.image.croppingPos = null;
          editor.view.dispatch(
            editor.state.tr.setMeta('cropEditing', { from: prev, to: null })
          );
          return true;
        },
      setLayoutPopover:
        (pos: number) =>
        ({ editor }) => {
          const prev = editor.storage.image.layoutPopoverPos;
          editor.storage.image.layoutPopoverPos = pos;
          editor.view.dispatch(
            editor.state.tr.setMeta('layoutPopover', { from: prev, to: pos })
          );
          return true;
        },
      clearLayoutPopover:
        () =>
        ({ editor }) => {
          const prev = editor.storage.image.layoutPopoverPos;
          editor.storage.image.layoutPopoverPos = null;
          editor.view.dispatch(
            editor.state.tr.setMeta('layoutPopover', { from: prev, to: null })
          );
          return true;
        },
      toggleLayoutPopover:
        (pos: number) =>
        ({ editor }) => {
          const prev = editor.storage.image.layoutPopoverPos;
          const next = prev === pos ? null : pos;
          editor.storage.image.layoutPopoverPos = next;
          editor.view.dispatch(
            editor.state.tr.setMeta('layoutPopover', { from: prev, to: next })
          );
          return true;
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView);
  },

  addProseMirrorPlugins() {
    const parentPlugins = this.parent?.() ?? [];

    const selectBehindImageAtCoords = (view: any, clientX: number, clientY: number): boolean => {
      const boxes = Array.from(
        view.dom.querySelectorAll('.veyra-image-node[data-wrap="behind"] .veyra-image-box')
      ) as HTMLElement[];

      for (const box of boxes) {
        const rect = box.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          const getPos = imageElementPosMap.get(box);
          const pos = getPos?.();
          if (typeof pos === 'number') {
            const node = view.state.doc.nodeAt(pos);
            if (node && node.type.name === 'image') {
              view.dispatch(
                view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos))
              );
              view.focus();
              return true;
            }
          }
        }
      }
      return false;
    };

    const behindImagePlugin = new Plugin({
      key: new PluginKey('veyraBehindImageSelect'),
      props: {
        handleDOMEvents: {
          mousedown: (view, event) => {
            if (!event.altKey && event.target !== view.dom) return false;
            if (selectBehindImageAtCoords(view, event.clientX, event.clientY)) {
              event.preventDefault();
              return true;
            }
            return false;
          },
          dblclick: (view, event) => {
            // Si el doble clic cae en una zona vacía sobre una imagen "Detrás del texto", seleccionarla
            const target = event.target as HTMLElement | null;
            if (target && target.closest('.veyra-image-node')) return false;
            const boxes = Array.from(
              view.dom.querySelectorAll('.veyra-image-node[data-wrap="behind"] .veyra-image-box')
            ) as HTMLElement[];
            if (boxes.length === 0) return false;

            // Verificar si el puntero está realmente sobre un carácter de texto o sobre espacio vacío
            let overTextChar = false;
            if (typeof document.caretRangeFromPoint === 'function') {
              const range = document.caretRangeFromPoint(event.clientX, event.clientY);
              if (range && range.startContainer.nodeType === Node.TEXT_NODE) {
                const textNode = range.startContainer as Text;
                const charRange = document.createRange();
                const start = Math.max(0, Math.min(range.startOffset, Math.max(0, textNode.length - 1)));
                if (textNode.length > 0) {
                  charRange.setStart(textNode, start);
                  charRange.setEnd(textNode, Math.min(textNode.length, start + 1));
                  const charRect = charRange.getBoundingClientRect();
                  if (
                    event.clientX >= charRect.left - 2 &&
                    event.clientX <= charRect.right + 2 &&
                    event.clientY >= charRect.top - 2 &&
                    event.clientY <= charRect.bottom + 2
                  ) {
                    overTextChar = true;
                  }
                }
              }
            }

            if (!overTextChar && selectBehindImageAtCoords(view, event.clientX, event.clientY)) {
              event.preventDefault();
              return true;
            }
            return false;
          },
        },
      },
    });

    return [...parentPlugins, behindImagePlugin];
  },

  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const style = element.getAttribute('style') || '';
          const match = style.match(/width:\s*(\d+)%/i);
          if (match && match[1]) {
            const parsed = parseInt(match[1], 10);
            if (!isNaN(parsed) && parsed > 0 && parsed <= 100) {
              return parsed;
            }
          }
          const dataWidth = element.getAttribute('data-width');
          if (dataWidth) {
            const parsed = parseInt(dataWidth, 10);
            if (!isNaN(parsed) && parsed > 0 && parsed <= 100) {
              return parsed;
            }
          }
          const widthAttr = element.getAttribute('width');
          if (widthAttr) {
            const parsed = parseInt(widthAttr, 10);
            if (!isNaN(parsed) && parsed > 0 && parsed <= 100) {
              return parsed;
            }
          }
          return null;
        },
        renderHTML: (attributes: Record<string, any>) => {
          if (!attributes.width) {
            return {};
          }
          return {
            'data-width': String(attributes.width),
            style: `width: ${attributes.width}%;`,
          };
        },
      },
      caption: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          return element.getAttribute('data-caption') || null;
        },
        renderHTML: (attributes: Record<string, any>) => {
          if (!attributes.caption) {
            return {};
          }
          return {
            'data-caption': attributes.caption,
          };
        },
      },
      wrap: {
        default: 'inline' as ImageWrapMode,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-wrap') as ImageWrapMode | null;
          return raw && VALID_WRAP_MODES.has(raw) ? raw : 'inline';
        },
        renderHTML: (attributes: Record<string, any>) => {
          const val = attributes.wrap as ImageWrapMode | undefined;
          if (!val || val === 'inline') return {};
          return { 'data-wrap': val };
        },
      },
      float: {
        default: 'left' as ImageFloatSide,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-float');
          return raw === 'right' ? 'right' : 'left';
        },
        renderHTML: (attributes: Record<string, any>) => {
          const val = attributes.float;
          if (!val || val === 'left') return {};
          return { 'data-float': val };
        },
      },
      posMode: {
        default: 'paragraph' as ImagePosMode,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-pos-mode');
          return raw === 'page' ? 'page' : 'paragraph';
        },
        renderHTML: (attributes: Record<string, any>) => {
          const val = attributes.posMode;
          if (!val || val === 'paragraph') return {};
          return { 'data-pos-mode': val };
        },
      },
      offsetX: {
        default: 0,
        parseHTML: (element: HTMLElement) => parseNumberAttr(element.getAttribute('data-offset-x'), 0, -1000, 3000),
        renderHTML: (attributes: Record<string, any>) => {
          const val = Number(attributes.offsetX || 0);
          if (!val) return {};
          return { 'data-offset-x': String(Math.round(val)) };
        },
      },
      offsetY: {
        default: 0,
        parseHTML: (element: HTMLElement) => parseNumberAttr(element.getAttribute('data-offset-y'), 0, -2000, 10000),
        renderHTML: (attributes: Record<string, any>) => {
          const val = Number(attributes.offsetY || 0);
          if (!val) return {};
          return { 'data-offset-y': String(Math.round(val)) };
        },
      },
      distT: {
        default: 8,
        parseHTML: (element: HTMLElement) => parseNumberAttr(element.getAttribute('data-dist-t'), 8, 0, 120),
        renderHTML: (attributes: Record<string, any>) => {
          const val = attributes.distT;
          if (val == null || Number(val) === 8) return {};
          return { 'data-dist-t': String(Math.round(Number(val))) };
        },
      },
      distB: {
        default: 8,
        parseHTML: (element: HTMLElement) => parseNumberAttr(element.getAttribute('data-dist-b'), 8, 0, 120),
        renderHTML: (attributes: Record<string, any>) => {
          const val = attributes.distB;
          if (val == null || Number(val) === 8) return {};
          return { 'data-dist-b': String(Math.round(Number(val))) };
        },
      },
      distL: {
        default: 14,
        parseHTML: (element: HTMLElement) => parseNumberAttr(element.getAttribute('data-dist-l'), 14, 0, 120),
        renderHTML: (attributes: Record<string, any>) => {
          const val = attributes.distL;
          if (val == null || Number(val) === 14) return {};
          return { 'data-dist-l': String(Math.round(Number(val))) };
        },
      },
      distR: {
        default: 14,
        parseHTML: (element: HTMLElement) => parseNumberAttr(element.getAttribute('data-dist-r'), 14, 0, 120),
        renderHTML: (attributes: Record<string, any>) => {
          const val = attributes.distR;
          if (val == null || Number(val) === 14) return {};
          return { 'data-dist-r': String(Math.round(Number(val))) };
        },
      },
      zOrder: {
        default: 0,
        parseHTML: (element: HTMLElement) => parseNumberAttr(element.getAttribute('data-z-order'), 0, -5, 5),
        renderHTML: (attributes: Record<string, any>) => {
          const val = Number(attributes.zOrder || 0);
          if (!val) return {};
          return { 'data-z-order': String(Math.round(val)) };
        },
      },
      sheetIndex: {
        default: null,
        parseHTML: (element: HTMLElement) => parseNullableIntAttr(element.getAttribute('data-sheet-index')),
        renderHTML: (attributes: Record<string, any>) => {
          if (attributes.sheetIndex == null) return {};
          return { 'data-sheet-index': String(attributes.sheetIndex) };
        },
      },
    };
  },
}).configure({
  inline: false,
  allowBase64: false,
});
