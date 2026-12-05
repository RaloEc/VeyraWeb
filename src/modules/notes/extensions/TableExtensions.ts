import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import { findParentNode, type Editor } from '@tiptap/core';
import { selectedRect, CellSelection, mergeCells, TableMap } from '@tiptap/pm/tables';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { DOMSerializer } from '@tiptap/pm/model';
import { toast } from '../../../lib/toast';
import { createTableFormulaPlugin, handleTableFormulaEnterKey, handleTableFormulaTabKey } from './TableFormulaPlugin';

function createSharedCellAttributes() {
  return {
    backgroundColor: {
      default: null,
      parseHTML: (element: HTMLElement) =>
        element.style.backgroundColor || element.getAttribute('data-background-color') || null,
      renderHTML: (attributes: Record<string, any>) => {
        if (!attributes.backgroundColor) {
          return {};
        }
        return {
          style: `background-color: ${attributes.backgroundColor};`,
          'data-background-color': attributes.backgroundColor,
        };
      },
    },
    formula: {
      default: null,
      parseHTML: (element: HTMLElement) => element.getAttribute('data-formula') || null,
      renderHTML: (attributes: Record<string, any>) => {
        if (!attributes.formula) {
          return {};
        }
        return {
          'data-formula': attributes.formula,
          'data-is-formula': 'true',
        };
      },
    },
    numberFormat: {
      default: null,
      parseHTML: (element: HTMLElement) => element.getAttribute('data-number-format') || null,
      renderHTML: (attributes: Record<string, any>) => {
        if (!attributes.numberFormat || attributes.numberFormat === 'general') {
          return {};
        }
        return { 'data-number-format': attributes.numberFormat };
      },
    },
    numberDecimals: {
      default: null,
      parseHTML: (element: HTMLElement) => {
        const raw = element.getAttribute('data-number-decimals');
        if (raw === null) return null;
        const parsed = Number.parseInt(raw, 10);
        return Number.isFinite(parsed) ? parsed : null;
      },
      renderHTML: (attributes: Record<string, any>) => {
        if (typeof attributes.numberDecimals !== 'number') {
          return {};
        }
        return { 'data-number-decimals': String(attributes.numberDecimals) };
      },
    },
    currencySymbol: {
      default: null,
      parseHTML: (element: HTMLElement) => element.getAttribute('data-currency-symbol') || null,
      renderHTML: (attributes: Record<string, any>) => {
        if (attributes.currencySymbol) {
          return { 'data-currency-symbol': attributes.currencySymbol };
        }
        if (attributes.numberFormat === 'currency' || attributes.numberFormat === 'accounting') {
          return { 'data-currency-symbol': '$' };
        }
        return {};
      },
    },
  };
}

export const CustomTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...createSharedCellAttributes(),
    };
  },
});

export const CustomTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...createSharedCellAttributes(),
    };
  },
});

export const CustomTableRow = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      height: {
        default: null,
        parseHTML: (element: HTMLElement) =>
          element.style.height || element.getAttribute('data-row-height') || null,
        renderHTML: (attributes: Record<string, any>) => {
          if (!attributes.height) {
            return {};
          }
          return {
            style: `height: ${attributes.height};`,
            'data-row-height': attributes.height,
          };
        },
      },
    };
  },
});

export const rowResizingPluginKey = new PluginKey('rowResizing');

/**
 * Plugin de ProseMirror que permite arrastrar el borde inferior de una fila
 * para ajustar su altura arriba y abajo (Row Resizing).
 */
export function createRowResizingPlugin() {
  let activeHandle: {
    trElement: HTMLTableRowElement;
    rowPos: number;
    startHeight: number;
    startY: number;
    scale: number;
    edge: 'top' | 'bottom';
    initialHeightAttr: string | null;
    lastDispatchedAttr: string | null;
    rafId: number | null;
    pendingHeightAttr: string | null | undefined;
  } | null = null;

  let indicatorLine: HTMLDivElement | null = null;
  let hoveredTr: HTMLTableRowElement | null = null;

  function ensureIndicator() {
    if (!indicatorLine) {
      indicatorLine = document.createElement('div');
      indicatorLine.className = 'veyra-row-resize-guide';
      indicatorLine.style.position = 'fixed';
      indicatorLine.style.height = '2px';
      indicatorLine.style.backgroundColor = 'var(--accent-primary, #6366f1)';
      indicatorLine.style.zIndex = '99999';
      indicatorLine.style.pointerEvents = 'none';
      indicatorLine.style.display = 'none';
      document.body.appendChild(indicatorLine);
    }
    return indicatorLine;
  }

  function resolveRowPos(view: any, tr: HTMLTableRowElement): number | null {
    try {
      const pos = view.posAtDOM(tr, 0);
      const $pos = view.state.doc.resolve(pos);
      for (let d = $pos.depth; d >= 0; d--) {
        if ($pos.node(d).type.name === 'tableRow') {
          return $pos.before(d);
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  function getTargetRowFromEvent(
    view: any,
    event: MouseEvent
  ): { tr: HTMLTableRowElement; rowPos: number; edge: 'top' | 'bottom' } | null {
    const target = event.target as HTMLElement | null;
    if (!target) return null;

    const cell = target.closest('td, th') as HTMLTableCellElement | null;
    if (!cell) return null;

    const table = cell.closest('table.veyra-table');
    if (!table) return null;

    const tr = cell.closest('tr') as HTMLTableRowElement | null;
    if (!tr) return null;

    const rect = cell.getBoundingClientRect();
    // Prioridad al redimensionador de columna si está en los bordes laterales
    if (event.clientX >= rect.right - 8 || event.clientX <= rect.left + 4) return null;

    const isNearBottom = event.clientY >= rect.bottom - 5 && event.clientY <= rect.bottom + 4;
    const isNearTop = event.clientY >= rect.top - 4 && event.clientY <= rect.top + 5;

    if (isNearBottom) {
      const rowPos = resolveRowPos(view, tr);
      if (rowPos !== null) return { tr, rowPos, edge: 'bottom' };
    }

    if (isNearTop) {
      // Si hay una fila arriba, redimensionar la fila superior desde su borde inferior (comportamiento Excel)
      const prevTr = tr.previousElementSibling;
      if (prevTr instanceof HTMLTableRowElement) {
        const prevRowPos = resolveRowPos(view, prevTr);
        if (prevRowPos !== null) return { tr: prevTr, rowPos: prevRowPos, edge: 'bottom' };
      }
      // En la primera fila, permitir ajustar desde su borde superior
      const rowPos = resolveRowPos(view, tr);
      if (rowPos !== null) return { tr, rowPos, edge: 'top' };
    }

    return null;
  }

  function setResizeCursor(view: any, active: boolean) {
    document.body.style.cursor = active ? 'row-resize' : '';
    if (view?.dom instanceof HTMLElement) {
      view.dom.style.cursor = active ? 'row-resize' : '';
    }
  }

  function dispatchRowHeight(view: any, rowPos: number, heightAttr: string | null, addToHistory: boolean) {
    try {
      const node = view.state.doc.nodeAt(rowPos);
      if (node && node.type.name === 'tableRow' && node.attrs?.height !== heightAttr) {
        const trTx = view.state.tr.setNodeMarkup(rowPos, null, {
          ...node.attrs,
          height: heightAttr,
        });
        if (!addToHistory) {
          trTx.setMeta('addToHistory', false);
        }
        view.dispatch(trTx);
      }
    } catch (err) {
      console.error('Error aplicando altura de fila:', err);
    }
  }

  return new Plugin({
    key: rowResizingPluginKey,
    view() {
      return {
        destroy() {
          if (indicatorLine && indicatorLine.parentNode) {
            indicatorLine.parentNode.removeChild(indicatorLine);
          }
          indicatorLine = null;
        },
      };
    },
    props: {
      handleDOMEvents: {
        mousemove(view, event) {
          if (activeHandle) return false;
          if (!view.editable) return false;

          const rowInfo = getTargetRowFromEvent(view, event);
          if (rowInfo) {
            hoveredTr = rowInfo.tr;
            setResizeCursor(view, true);
          } else if (hoveredTr) {
            hoveredTr = null;
            setResizeCursor(view, false);
          }
          return false;
        },
        mouseleave(view) {
          if (!activeHandle && hoveredTr) {
            hoveredTr = null;
            setResizeCursor(view, false);
          }
          return false;
        },
        dblclick(view, event) {
          if (!view.editable) return false;
          const rowInfo = getTargetRowFromEvent(view, event);
          if (!rowInfo) return false;

          event.preventDefault();
          dispatchRowHeight(view, rowInfo.rowPos, null, true);
          return true;
        },
        mousedown(view, event) {
          if (!view.editable || event.button !== 0) return false;

          const rowInfo = getTargetRowFromEvent(view, event);
          if (!rowInfo) return false;

          const { tr, rowPos, edge } = rowInfo;
          const rect = tr.getBoundingClientRect();
          const unscaledHeight = tr.offsetHeight || rect.height;
          const scale = unscaledHeight > 0 ? rect.height / unscaledHeight : 1;
          const rowNode = view.state.doc.nodeAt(rowPos);
          const initialHeightAttr = (rowNode?.attrs?.height as string | null | undefined) ?? null;

          activeHandle = {
            trElement: tr,
            rowPos,
            startHeight: unscaledHeight,
            startY: event.clientY,
            scale: scale > 0 ? scale : 1,
            edge,
            initialHeightAttr,
            lastDispatchedAttr: initialHeightAttr,
            rafId: null,
            pendingHeightAttr: undefined,
          };

          const indicator = ensureIndicator();
          indicator.style.display = 'block';
          indicator.style.top = `${edge === 'top' ? rect.top : rect.bottom}px`;
          indicator.style.left = `${rect.left}px`;
          indicator.style.width = `${rect.width}px`;

          setResizeCursor(view, true);
          document.body.style.userSelect = 'none';

          const onWindowMouseMove = (e: MouseEvent) => {
            if (!activeHandle) return;
            e.preventDefault();
            const rawDelta = (e.clientY - activeHandle.startY) / activeHandle.scale;
            const deltaY = activeHandle.edge === 'top' ? -rawDelta : rawDelta;
            const minHeight = 24;
            const newHeight = Math.max(minHeight, Math.round(activeHandle.startHeight + deltaY));
            const heightAttr = newHeight <= 28 ? null : `${newHeight}px`;

            activeHandle.pendingHeightAttr = heightAttr;
            if (activeHandle.rafId === null) {
              activeHandle.rafId = requestAnimationFrame(() => {
                if (!activeHandle) return;
                activeHandle.rafId = null;
                const targetAttr = activeHandle.pendingHeightAttr;
                if (targetAttr !== undefined && targetAttr !== activeHandle.lastDispatchedAttr) {
                  activeHandle.lastDispatchedAttr = targetAttr;
                  dispatchRowHeight(view, activeHandle.rowPos, targetAttr, false);
                }
                const liveDom = view.nodeDOM(activeHandle.rowPos);
                const liveTr = liveDom instanceof HTMLTableRowElement ? liveDom : activeHandle.trElement;
                const curRect = liveTr.getBoundingClientRect();
                indicator.style.top = `${activeHandle.edge === 'top' ? curRect.top : curRect.bottom}px`;
                indicator.style.left = `${curRect.left}px`;
                indicator.style.width = `${curRect.width}px`;
              });
            }
          };

          const onWindowMouseUp = (e: MouseEvent) => {
            window.removeEventListener('mousemove', onWindowMouseMove);
            window.removeEventListener('mouseup', onWindowMouseUp);

            setResizeCursor(view, false);
            document.body.style.userSelect = '';
            indicator.style.display = 'none';

            if (!activeHandle) return;
            if (activeHandle.rafId !== null) {
              cancelAnimationFrame(activeHandle.rafId);
              activeHandle.rafId = null;
            }

            const rawDelta = (e.clientY - activeHandle.startY) / activeHandle.scale;
            const deltaY = activeHandle.edge === 'top' ? -rawDelta : rawDelta;
            const minHeight = 24;
            const newHeight = Math.max(minHeight, Math.round(activeHandle.startHeight + deltaY));
            const finalHeightAttr = newHeight <= 28 ? null : `${newHeight}px`;

            const { rowPos, initialHeightAttr, lastDispatchedAttr } = activeHandle;
            activeHandle = null;
            hoveredTr = null;

            if (Math.abs(rawDelta) < 2) {
              if (lastDispatchedAttr !== initialHeightAttr) {
                dispatchRowHeight(view, rowPos, initialHeightAttr, false);
              }
              return;
            }

            // Registrar un único paso limpio en el historial de deshacer
            if (lastDispatchedAttr !== initialHeightAttr) {
              dispatchRowHeight(view, rowPos, initialHeightAttr, false);
            }
            dispatchRowHeight(view, rowPos, finalHeightAttr, true);
          };

          window.addEventListener('mousemove', onWindowMouseMove);
          window.addEventListener('mouseup', onWindowMouseUp);

          event.preventDefault();
          event.stopPropagation();
          return true;
        },
      },
    },
  });
}

/**
 * Mueve el cursor a la celda inmediatamente superior o inferior en la misma columna.
 */
export function moveSelectionToAdjacentRow(
  editor: Editor,
  direction: 'up' | 'down'
): boolean {
  const { state, view } = editor;
  const { $from } = state.selection;

  let tablePos = -1;
  let tableNode = null as ReturnType<typeof state.doc.nodeAt>;
  let cellPos = -1;

  for (let d = $from.depth; d >= 0; d--) {
    const node = $from.node(d);
    if (cellPos === -1 && (node.type.name === 'tableCell' || node.type.name === 'tableHeader')) {
      cellPos = $from.before(d);
    } else if (node.type.name === 'table') {
      tablePos = $from.before(d);
      tableNode = node;
      break;
    }
  }

  if (tablePos === -1 || !tableNode || cellPos === -1) return false;

  const map = TableMap.get(tableNode);
  const tableStart = tablePos + 1;
  const cellRelOffset = cellPos - tableStart;
  const rect = map.findCell(cellRelOffset);

  const targetRow = direction === 'down' ? rect.bottom : rect.top - 1;
  if (targetRow < 0 || targetRow >= map.height) {
    // En el borde superior o inferior de la tabla: consumir la tecla sin insertar salto de línea
    return true;
  }

  const targetRelOffset = map.map[targetRow * map.width + rect.left];
  const targetCellPos = tableStart + targetRelOffset;
  const targetCellNode = tableNode.nodeAt(targetRelOffset);
  if (!targetCellNode) return true;

  const endAnchor = Math.max(targetCellPos + 1, targetCellPos + targetCellNode.nodeSize - 1);
  const $target = state.doc.resolve(endAnchor);
  const selection = TextSelection.near($target, -1);

  const tr = state.tr.setSelection(selection).scrollIntoView();
  view.dispatch(tr);
  return true;
}

export const CustomTable = Table.extend({
  addAttributes() {
    return {
      tableStyle: {
        default: 'default',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-table-style') || 'default',
        renderHTML: (attributes: Record<string, any>) => {
          if (!attributes.tableStyle || attributes.tableStyle === 'default') {
            return {};
          }
          return {
            'data-table-style': attributes.tableStyle,
          };
        },
      },
      borderColor: {
        default: null,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-border-color') || null,
        renderHTML: (attributes: Record<string, any>) => {
          if (!attributes.borderColor) {
            return {};
          }
          return {
            'data-border-color': attributes.borderColor,
            style: `--table-custom-border: ${attributes.borderColor};`,
          };
        },
      },
      tableAlign: {
        default: 'left',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-table-align') || element.getAttribute('align') || 'left',
        renderHTML: (attributes: Record<string, any>) => {
          const align = attributes.tableAlign || 'left';
          return {
            'data-table-align': align,
            align: align,
          };
        },
      },
    };
  },
  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Tab: () => {
        if (handleTableFormulaTabKey(this.editor.view)) {
          return true;
        }
        return this.editor.commands.goToNextCell();
      },
      Enter: () => {
        if (handleTableFormulaEnterKey(this.editor.view, false)) {
          return true;
        }
        if (this.editor.isActive('table')) {
          return moveSelectionToAdjacentRow(this.editor, 'down');
        }
        return false;
      },
      'Mod-Enter': () => {
        if (this.editor.isActive('table')) {
          return this.editor.commands.splitBlock() || this.editor.commands.setHardBreak();
        }
        return false;
      },
      'Shift-Enter': () => {
        if (handleTableFormulaEnterKey(this.editor.view, true)) {
          return true;
        }
        if (this.editor.isActive('table')) {
          return moveSelectionToAdjacentRow(this.editor, 'up');
        }
        return false;
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      createTableFormulaPlugin(),
      createRowResizingPlugin(),
      ...(this.parent?.() || []),
    ];
  },
}).configure({
  resizable: true,
  allowTableNodeSelection: true,
  HTMLAttributes: {
    class: 'veyra-table',
  },
});

/**
 * Obtiene información detallada sobre el estado de la celda y selección actual en la tabla.
 */
export function getTableSelectionInfo(editor: Editor | null) {
  if (!editor || !editor.isActive('table')) {
    return {
      isInTable: false,
      isCellSelection: false,
      canMergeSelection: false,
      canMergeRight: false,
      canMergeBelow: false,
      canSplit: false,
      isMergedCell: false,
      colspan: 1,
      rowspan: 1,
      tableAlign: 'left' as 'left' | 'center' | 'right',
    };
  }

  const { state } = editor.view;
  const sel = state.selection;
  const isCellSelection = sel instanceof CellSelection;

  let canMergeSelection = false;
  let canMergeRight = false;
  let canMergeBelow = false;
  let canSplit = false;
  let isMergedCell = false;
  let colspan = 1;
  let rowspan = 1;

  try {
    canMergeSelection = isCellSelection && sel.$anchorCell.pos !== sel.$headCell.pos && editor.can().mergeCells();
    canSplit = editor.can().splitCell();

    const rect = selectedRect(state);
    const { map } = rect;

    colspan = rect.right - rect.left;
    rowspan = rect.bottom - rect.top;

    if (colspan > 1 || rowspan > 1) {
      isMergedCell = true;
    }

    if (rect.right < map.width) {
      canMergeRight = true;
    }

    if (rect.bottom < map.height) {
      canMergeBelow = true;
    }
  } catch {
    // Si la selección no se encuentra en un rectángulo de tabla válido
  }

  let tableAlign: 'left' | 'center' | 'right' = 'left';
  try {
    const tableParent = findParentNode((node: any) => node.type.name === 'table')(state.selection);
    if (tableParent?.node?.attrs?.tableAlign) {
      tableAlign = tableParent.node.attrs.tableAlign;
    }
  } catch {
    // ignore
  }

  return {
    isInTable: true,
    isCellSelection,
    canMergeSelection,
    canMergeRight,
    canMergeBelow,
    canSplit,
    isMergedCell,
    colspan,
    rowspan,
    tableAlign,
  };
}

/**
 * Combina la celda actual con la celda situada inmediatamente a su derecha.
 */
export function mergeWithRightCell(editor: Editor): boolean {
  if (!editor) return false;
  const { state, dispatch } = editor.view;
  try {
    const rect = selectedRect(state);
    const { map, table, tableStart } = rect;
    if (rect.right >= map.width) return false;

    const anchorPos = tableStart + map.positionAt(rect.top, rect.left, table);
    const targetPos = tableStart + map.positionAt(rect.top, rect.right, table);

    const sel = CellSelection.create(state.doc, anchorPos, targetPos);
    const tr = state.tr.setSelection(sel);
    const nextState = state.apply(tr);
    return mergeCells(nextState, dispatch);
  } catch (err) {
    console.error('Error al combinar con celda derecha:', err);
    return false;
  }
}

/**
 * Combina la celda actual con la celda situada inmediatamente debajo.
 */
export function mergeWithBelowCell(editor: Editor): boolean {
  if (!editor) return false;
  const { state, dispatch } = editor.view;
  try {
    const rect = selectedRect(state);
    const { map, table, tableStart } = rect;
    if (rect.bottom >= map.height) return false;

    const anchorPos = tableStart + map.positionAt(rect.top, rect.left, table);
    const targetPos = tableStart + map.positionAt(rect.bottom, rect.left, table);

    const sel = CellSelection.create(state.doc, anchorPos, targetPos);
    const tr = state.tr.setSelection(sel);
    const nextState = state.apply(tr);
    return mergeCells(nextState, dispatch);
  } catch (err) {
    console.error('Error al combinar con celda inferior:', err);
    return false;
  }
}

/**
 * Copia la tabla actual completa al portapapeles en formato HTML enriquecido
 * y texto plano tabular (TSV).
 */
export async function copyTableToClipboard(editor: Editor): Promise<boolean> {
  if (!editor || editor.isDestroyed) return false;
  try {
    const tableParent = findParentNode((node: any) => node.type.name === 'table')(editor.state.selection);
    if (!tableParent) return false;

    // 1. Serializar el nodo de la tabla a HTML limpio usando el schema de ProseMirror
    const serializer = DOMSerializer.fromSchema(editor.schema);
    const domNode = serializer.serializeNode(tableParent.node);
    const tempDiv = document.createElement('div');
    tempDiv.appendChild(domNode);
    const html = tempDiv.innerHTML;

    // 2. Generar representación en texto plano tabulado (TSV)
    const textRows: string[] = [];
    tableParent.node.forEach((rowNode) => {
      if (rowNode.type.name === 'tableRow') {
        const cellTexts: string[] = [];
        rowNode.forEach((cellNode) => {
          cellTexts.push(cellNode.textContent.trim().replace(/\r?\n+/g, ' '));
        });
        textRows.push(cellTexts.join('\t'));
      }
    });
    const plainText = textRows.join('\n');

    // 3. Escribir al portapapeles con text/html y text/plain
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.ClipboardItem) {
      try {
        const blobHtml = new Blob([html], { type: 'text/html' });
        const blobText = new Blob([plainText], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': blobHtml,
            'text/plain': blobText,
          }),
        ]);
        toast.success('Tabla copiada al portapapeles');
        return true;
      } catch (err) {
        console.warn('Fallback a writeText al copiar tabla:', err);
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(plainText);
      toast.success('Tabla copiada al portapapeles');
      return true;
    }
    return false;
  } catch (err) {
    console.error('Error al copiar tabla:', err);
    toast.error('No se pudo copiar la tabla');
    return false;
  }
}

/**
 * Duplica la tabla actual completa justo debajo de sí misma.
 */
export function duplicateTable(editor: Editor): boolean {
  if (!editor || editor.isDestroyed) return false;
  try {
    const tableParent = findParentNode((node: any) => node.type.name === 'table')(editor.state.selection);
    if (!tableParent) return false;

    const insertPos = tableParent.pos + tableParent.node.nodeSize;
    const { tr } = editor.state;
    tr.insert(insertPos, tableParent.node);
    editor.view.dispatch(tr);
    toast.success('Tabla duplicada');
    return true;
  } catch (err) {
    console.error('Error al duplicar tabla:', err);
    toast.error('No se pudo duplicar la tabla');
    return false;
  }
}

/**
 * Selecciona todas las celdas de la tabla actual como un CellSelection rectangular.
 */
export function selectAllTableCells(editor: Editor): boolean {
  if (!editor || editor.isDestroyed) return false;
  try {
    const tableParent = findParentNode((node: any) => node.type.name === 'table')(editor.state.selection);
    if (!tableParent) return false;

    const table = tableParent.node;
    const map = TableMap.get(table);
    if (!map || map.map.length === 0) return false;

    const tableStart = tableParent.pos + 1;
    const firstCellPos = tableStart + map.map[0];
    const lastCellPos = tableStart + map.map[map.map.length - 1];

    const sel = CellSelection.create(editor.state.doc, firstCellPos, lastCellPos);
    editor.view.dispatch(editor.state.tr.setSelection(sel));
    return true;
  } catch (err) {
    console.error('Error al seleccionar celdas de la tabla:', err);
    return false;
  }
}
