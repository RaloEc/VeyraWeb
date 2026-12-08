import TaskItem from '@tiptap/extension-task-item';
import { TextSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/core';

/**
 * Mapa de cada elemento <li> de taskItem a su función getPos() de Tiptap,
 * para resolver posiciones exactas en ProseMirror sin depender de posAtDOM.
 */
const taskItemGetPosMap = new WeakMap<HTMLElement, () => number | undefined>();

function createDragGhost(sourceLi: HTMLElement, clientX: number, clientY: number): HTMLElement {
  const rect = sourceLi.getBoundingClientRect();
  const ghost = sourceLi.cloneNode(true) as HTMLElement;
  ghost.classList.remove('is-dragging', 'is-drop-before', 'is-drop-after');
  ghost.classList.add('veyra-task-drag-ghost');

  const isLightSheet =
    Boolean(sourceLi.closest('.sheet-light-mode')) ||
    (!document.documentElement.classList.contains('dark') &&
      !sourceLi.closest('.sheet-dark-mode'));
  if (isLightSheet) {
    ghost.classList.add('is-light');
  }

  ghost.style.position = 'fixed';
  ghost.style.left = `${rect.left}px`;
  ghost.style.top = `${rect.top}px`;
  ghost.style.width = `${rect.width}px`;
  ghost.style.pointerEvents = 'none';
  ghost.style.zIndex = '9999';
  ghost.style.margin = '0';
  ghost.dataset.offsetX = String(clientX - rect.left);
  ghost.dataset.offsetY = String(clientY - rect.top);
  document.body.appendChild(ghost);
  return ghost;
}

function resolveBestTargetLi(
  clientX: number,
  clientY: number,
  editor: Editor,
  sourcePos: number,
  sourceEnd: number
): { element: HTMLElement; targetPos: number; position: 'before' | 'after' } | null {
  const isValidTarget = (li: HTMLElement): number | null => {
    if (!editor.view.dom.contains(li)) return null;
    const targetPos = taskItemGetPosMap.get(li)?.();
    if (typeof targetPos !== 'number') return null;
    if (targetPos >= sourcePos && targetPos < sourceEnd) return null;
    return targetPos;
  };

  // 1. Intentar por elemento directo bajo el puntero
  const elUnder = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
  let directLi = elUnder?.closest('li') as HTMLElement | null;
  while (directLi && !taskItemGetPosMap.has(directLi)) {
    directLi = directLi.parentElement?.closest('li') as HTMLElement | null;
  }
  if (directLi) {
    const targetPos = isValidTarget(directLi);
    if (targetPos !== null) {
      const rect = directLi.getBoundingClientRect();
      const position: 'before' | 'after' =
        clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      return { element: directLi, targetPos, position };
    }
  }

  // 2. Fallback por coordenada Y dentro del contenedor de lista bajo el puntero (para huecos/padding)
  const targetWrapper = elUnder?.closest('.veyra-task-list-wrapper:not(.is-nested)') as HTMLElement | null;
  if (!targetWrapper || !editor.view.dom.contains(targetWrapper)) return null;

  const wrapperRect = targetWrapper.getBoundingClientRect();
  if (clientY < wrapperRect.top - 24 || clientY > wrapperRect.bottom + 24) {
    return null;
  }

  const allLis = (Array.from(targetWrapper.querySelectorAll('li')) as HTMLElement[]).filter((li) =>
    taskItemGetPosMap.has(li)
  );

  let best: { element: HTMLElement; targetPos: number; distance: number; position: 'before' | 'after' } | null = null;

  for (const li of allLis) {
    const targetPos = isValidTarget(li);
    if (targetPos === null) continue;

    const rect = li.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    const distance = Math.abs(clientY - midY);
    const position: 'before' | 'after' = clientY < midY ? 'before' : 'after';

    if (!best || distance < best.distance) {
      best = { element: li, targetPos, distance, position };
    }
  }

  return best
    ? { element: best.element, targetPos: best.targetPos, position: best.position }
    : null;
}

function moveTaskItem(
  editor: Editor,
  sourcePos: number,
  targetPos: number,
  position: 'before' | 'after'
) {
  const { view } = editor;
  const { state } = view;
  const sourceNode = state.doc.nodeAt(sourcePos);
  const targetNode = state.doc.nodeAt(targetPos);

  if (
    !sourceNode ||
    !targetNode ||
    sourceNode.type.name !== 'taskItem' ||
    targetNode.type.name !== 'taskItem'
  ) {
    return;
  }

  const sourceEnd = sourcePos + sourceNode.nodeSize;
  if (targetPos >= sourcePos && targetPos < sourceEnd) {
    return;
  }

  const insertPos = position === 'before' ? targetPos : targetPos + targetNode.nodeSize;
  if (insertPos === sourcePos || insertPos === sourceEnd) {
    return;
  }

  // Si es la única tarea de su lista origen, eliminar la lista origen completa para no dejar un taskList vacío inválido
  let deleteFrom = sourcePos;
  let deleteTo = sourceEnd;
  try {
    const $source = state.doc.resolve(sourcePos);
    const parentList = $source.parent;
    if (parentList && parentList.type.name === 'taskList' && parentList.childCount === 1) {
      deleteFrom = $source.before($source.depth);
      deleteTo = $source.after($source.depth);
    }
  } catch {
    // Mantener deleteFrom/deleteTo del taskItem
  }

  const tr = state.tr;
  let newItemPos: number;

  if (insertPos > sourcePos) {
    tr.insert(insertPos, sourceNode);
    tr.delete(deleteFrom, deleteTo);
    newItemPos = insertPos - (deleteTo - deleteFrom);
  } else {
    tr.delete(deleteFrom, deleteTo);
    tr.insert(insertPos, sourceNode);
    newItemPos = insertPos;
  }

  try {
    const safePos = Math.min(tr.doc.content.size, newItemPos + 2);
    tr.setSelection(TextSelection.near(tr.doc.resolve(safePos)));
  } catch {
    // Ignorar si no se puede resolver la selección
  }

  view.dispatch(tr);
  view.focus();
}

export const CustomTaskItem = TaskItem.extend({
  addNodeView() {
    const parentNodeView = this.parent?.();

    return (props) => {
      const nodeView = parentNodeView?.(props);
      if (!nodeView || !nodeView.dom) {
        return nodeView as any;
      }

      const listItem = nodeView.dom as HTMLElement;
      const { editor, getPos } = props;

      if (typeof getPos === 'function') {
        taskItemGetPosMap.set(listItem, getPos);
      }

      const dragHandle = document.createElement('span');
      dragHandle.className = 'veyra-task-drag-handle';
      dragHandle.contentEditable = 'false';
      dragHandle.title = 'Arrastrar para reordenar';
      dragHandle.setAttribute('aria-label', 'Arrastrar para reordenar');
      dragHandle.innerHTML =
        '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="3.5" r="1.3"/><circle cx="10.5" cy="3.5" r="1.3"/><circle cx="5.5" cy="8" r="1.3"/><circle cx="10.5" cy="8" r="1.3"/><circle cx="5.5" cy="12.5" r="1.3"/><circle cx="10.5" cy="12.5" r="1.3"/></svg>';

      const handlePointerDown = (startEvent: PointerEvent) => {
        if (!editor.isEditable || typeof getPos !== 'function') return;
        if (startEvent.pointerType === 'mouse' && startEvent.button !== 0) return;

        const sourcePos = getPos();
        if (typeof sourcePos !== 'number') return;

        const sourceNode = editor.state.doc.nodeAt(sourcePos);
        if (!sourceNode || sourceNode.type.name !== 'taskItem') return;

        startEvent.preventDefault();
        startEvent.stopPropagation();

        const pointerId = startEvent.pointerId;
        const startX = startEvent.clientX;
        const startY = startEvent.clientY;
        const sourceEnd = sourcePos + sourceNode.nodeSize;

        let isDragging = false;
        let ghostEl: HTMLElement | null = null;
        let dropLine: HTMLElement | null = null;
        let dropTarget: {
          element: HTMLElement;
          targetPos: number;
          position: 'before' | 'after';
        } | null = null;

        const clearIndicator = () => {
          dropTarget = null;
          if (dropLine) {
            dropLine.remove();
            dropLine = null;
          }
        };

        const cleanup = () => {
          window.removeEventListener('pointermove', onPointerMove, true);
          window.removeEventListener('pointerup', onPointerUp, true);
          window.removeEventListener('pointercancel', onPointerCancel, true);
          clearIndicator();
          listItem.classList.remove('is-dragging');
          document.body.classList.remove('veyra-task-dragging-active');
          if (ghostEl) {
            ghostEl.remove();
            ghostEl = null;
          }
        };

        const onPointerMove = (moveEvent: PointerEvent) => {
          if (moveEvent.pointerId !== pointerId) return;

          if (!isDragging) {
            const dist = Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY);
            if (dist < 5) return;
            isDragging = true;
            listItem.classList.add('is-dragging');
            document.body.classList.add('veyra-task-dragging-active');
            ghostEl = createDragGhost(listItem, moveEvent.clientX, moveEvent.clientY);
          }

          moveEvent.preventDefault();

          if (ghostEl) {
            const offsetX = Number(ghostEl.dataset.offsetX || 0);
            const offsetY = Number(ghostEl.dataset.offsetY || 0);
            ghostEl.style.left = `${moveEvent.clientX - offsetX}px`;
            ghostEl.style.top = `${moveEvent.clientY - offsetY}px`;
          }

          const resolved = resolveBestTargetLi(
            moveEvent.clientX,
            moveEvent.clientY,
            editor,
            sourcePos,
            sourceEnd
          );

          if (!resolved) {
            clearIndicator();
            return;
          }

          if (
            dropTarget &&
            dropTarget.element === resolved.element &&
            dropTarget.position === resolved.position
          ) {
            return;
          }

          clearIndicator();
          const r = resolved.element.getBoundingClientRect();
          dropLine = document.createElement('div');
          dropLine.className = 'veyra-task-drop-line';
          dropLine.style.left = `${r.left}px`;
          dropLine.style.width = `${r.width}px`;
          dropLine.style.top = `${(resolved.position === 'before' ? r.top : r.bottom) - 1}px`;
          document.body.appendChild(dropLine);
          dropTarget = resolved;
        };

        const onPointerUp = (upEvent: PointerEvent) => {
          if (upEvent.pointerId !== pointerId) return;
          const finalDrop =
            dropTarget ??
            (isDragging
              ? resolveBestTargetLi(
                  upEvent.clientX,
                  upEvent.clientY,
                  editor,
                  sourcePos,
                  sourceEnd
                )
              : null);
          const didDrag = isDragging;
          cleanup();

          if (didDrag && finalDrop) {
            moveTaskItem(
              editor,
              sourcePos,
              finalDrop.targetPos,
              finalDrop.position
            );
          }
        };

        const onPointerCancel = (cancelEvent: PointerEvent) => {
          if (cancelEvent.pointerId !== pointerId) return;
          cleanup();
        };

        window.addEventListener('pointermove', onPointerMove, true);
        window.addEventListener('pointerup', onPointerUp, true);
        window.addEventListener('pointercancel', onPointerCancel, true);
      };

      dragHandle.addEventListener('pointerdown', handlePointerDown);

      listItem.insertBefore(dragHandle, listItem.firstChild);

      const originalDestroy = nodeView.destroy?.bind(nodeView);
      nodeView.destroy = () => {
        taskItemGetPosMap.delete(listItem);
        dragHandle.removeEventListener('pointerdown', handlePointerDown);
        originalDestroy?.();
      };

      return nodeView;
    };
  },
});
