import TaskList from '@tiptap/extension-task-list';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { Fragment, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { TaskListNodeView } from './TaskListNodeView';

const taskListReorderPluginKey = new PluginKey('veyraTaskListReorder');

export const CustomTaskList = TaskList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      title: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-title') || '',
        renderHTML: (attributes) => {
          if (!attributes.title) {
            return {};
          }
          return {
            'data-title': attributes.title,
          };
        },
      },
      completedCollapsed: {
        default: true,
        parseHTML: (element) => element.getAttribute('data-completed-collapsed') !== 'false',
        renderHTML: (attributes) => {
          if (attributes.completedCollapsed === false) {
            return {
              'data-completed-collapsed': 'false',
            };
          }
          return {};
        },
      },
      collapsed: {
        default: false,
        parseHTML: (element) => element.getAttribute('data-list-collapsed') === 'true',
        renderHTML: (attributes) =>
          attributes.collapsed ? { 'data-list-collapsed': 'true' } : {},
      },
    };
  },

  addProseMirrorPlugins() {
    const parentPlugins = this.parent?.() ?? [];

    const reorderPlugin = new Plugin({
      key: taskListReorderPluginKey,
      appendTransaction(transactions, _oldState, newState) {
        const docChanged = transactions.some((t) => t.docChanged);
        if (!docChanged) return null;

        const shouldSkip = transactions.some(
          (t) =>
            Boolean(t.getMeta('y-sync$')) ||
            Boolean(t.getMeta('history$')) ||
            Boolean(t.getMeta('veyra-task-reorder'))
        );
        if (shouldSkip) return null;

        const listsToReorder: Array<{ pos: number; node: ProseMirrorNode }> = [];

        newState.doc.descendants((node, pos, parent) => {
          if (node.type.name !== 'taskList') return true;
          // Solo agrupar automáticamente listas de nivel superior (no sublistas anidadas)
          if (parent && parent.type.name === 'taskItem') return false;

          let seenChecked = false;
          let needsReorder = false;

          node.forEach((child) => {
            if (child.type.name !== 'taskItem') return;
            if (child.attrs.checked) {
              seenChecked = true;
            } else if (seenChecked) {
              needsReorder = true;
            }
          });

          if (needsReorder) {
            listsToReorder.push({ pos, node });
          }

          return false;
        });

        if (listsToReorder.length === 0) return null;

        const tr = newState.tr;
        tr.setMeta('veyra-task-reorder', true);

        // Aplicar de atrás hacia adelante para no desplazar posiciones anteriores
        for (let i = listsToReorder.length - 1; i >= 0; i--) {
          const { pos, node } = listsToReorder[i];
          const pending: ProseMirrorNode[] = [];
          const completed: ProseMirrorNode[] = [];

          node.forEach((child) => {
            if (child.type.name === 'taskItem' && child.attrs.checked) {
              completed.push(child);
            } else {
              pending.push(child);
            }
          });

          const newContent = Fragment.fromArray([...pending, ...completed]);
          tr.replaceWith(pos + 1, pos + node.nodeSize - 1, newContent);
        }

        // Si el cursor quedó dentro de un taskItem completado (oculto), moverlo al área visible
        try {
          const { $from } = tr.selection;
          for (let d = $from.depth; d > 0; d--) {
            const ancestor = $from.node(d);
            if (ancestor.type.name === 'taskItem' && ancestor.attrs.checked) {
              const parentList = d > 1 ? $from.node(d - 1) : null;
              const grandParent = d > 2 ? $from.node(d - 2) : null;
              if (
                parentList?.type.name === 'taskList' &&
                (!grandParent || grandParent.type.name !== 'taskItem')
              ) {
                const listPos = $from.before(d - 1);
                let firstPendingPos: number | null = null;
                let offset = 0;
                parentList.forEach((child) => {
                  if (
                    firstPendingPos === null &&
                    child.type.name === 'taskItem' &&
                    !child.attrs.checked
                  ) {
                    firstPendingPos = listPos + 1 + offset + 2;
                  }
                  offset += child.nodeSize;
                });

                if (firstPendingPos !== null) {
                  tr.setSelection(TextSelection.near(tr.doc.resolve(firstPendingPos)));
                } else {
                  const afterListPos = Math.min(
                    tr.doc.content.size,
                    listPos + parentList.nodeSize
                  );
                  tr.setSelection(TextSelection.near(tr.doc.resolve(afterListPos)));
                }
              }
              break;
            }
          }
        } catch {
          // Ignorar si no se puede ajustar la selección
        }

        return tr;
      },
      props: {
        handleKeyDown(view, event) {
          if (
            event.key !== 'ArrowDown' ||
            event.shiftKey ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
          ) {
            return false;
          }

          const { state } = view;
          const { $from, empty } = state.selection;
          if (!empty || !view.endOfTextblock('down')) return false;

          // Verificar si estamos en el último taskItem pendiente antes de tareas completadas ocultas
          for (let d = $from.depth; d > 0; d--) {
            const node = $from.node(d);
            if (node.type.name === 'taskItem' && !node.attrs.checked) {
              const parentList = d > 1 ? $from.node(d - 1) : null;
              const grandParent = d > 2 ? $from.node(d - 2) : null;
              if (
                parentList?.type.name === 'taskList' &&
                (!grandParent || grandParent.type.name !== 'taskItem')
              ) {
                const indexInList = $from.index(d - 1);
                const nextChild =
                  indexInList + 1 < parentList.childCount
                    ? parentList.child(indexInList + 1)
                    : null;

                if (nextChild && nextChild.type.name === 'taskItem' && nextChild.attrs.checked) {
                  const afterListPos = $from.after(d - 1);
                  if (afterListPos < state.doc.content.size) {
                    const tr = state.tr.setSelection(
                      TextSelection.near(state.doc.resolve(afterListPos))
                    );
                    view.dispatch(tr.scrollIntoView());
                  }
                  return true;
                }
              }
              break;
            }
          }

          return false;
        },
      },
    });

    return [...parentPlugins, reorderPlugin];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TaskListNodeView, {
      stopEvent: ({ event }) => {
        const rawTarget = event.target;
        const target =
          rawTarget instanceof Element
            ? rawTarget
            : rawTarget instanceof Node
              ? rawTarget.parentElement
              : null;
        if (!target) return false;
        return Boolean(
          target.closest(
            '.veyra-task-list-header, .veyra-task-list-empty-pending, .veyra-task-list-completed-section'
          )
        );
      },
    });
  },
});
