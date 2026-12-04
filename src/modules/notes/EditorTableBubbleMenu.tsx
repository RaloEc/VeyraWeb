import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { Editor } from '@tiptap/react';
import { findParentNode } from '@tiptap/core';
import {
  Rows,
  Columns,
  Trash2,
  Palette,
  Combine,
  Split,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Plus,
  Minus,
  ChevronDown,
  ArrowRight,
  ArrowDown,
  TableProperties,
  Check,
  Copy,
  CopyPlus,
  BookmarkPlus,
  X,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';
import {
  getTableSelectionInfo,
  mergeWithRightCell,
  mergeWithBelowCell,
  copyTableToClipboard,
  duplicateTable,
} from './extensions/TableExtensions';
import {
  cancelCellFormula,
  commitCellFormula,
  getSmartAutoSumRange,
  previewFormulaInActiveTable,
  startCellFormulaEdit,
  tableFormulaPluginKey,
  updateDraftFormulaFromBar,
  type TableFormulaPluginState,
} from './extensions/TableFormulaPlugin';

export interface EditorTableBubbleMenuProps {
  editor: Editor | null;
  onSaveTableAsTemplate?: () => void;
}

const CELL_COLORS = [
  { label: 'Sin fondo', value: null, bgClass: 'bg-transparent border-dashed border-slate-400 dark:border-zinc-500' },
  { label: 'Azul suave (Word)', value: '#dbeafe', bgClass: 'bg-blue-100 dark:bg-blue-950/60' },
  { label: 'Celeste', value: '#cffafe', bgClass: 'bg-cyan-100 dark:bg-cyan-950/60' },
  { label: 'Verde suave', value: '#dcfce7', bgClass: 'bg-emerald-100 dark:bg-emerald-950/60' },
  { label: 'Ámbar suave', value: '#fef3c7', bgClass: 'bg-amber-100 dark:bg-amber-950/60' },
  { label: 'Púrpura suave', value: '#f3e8ff', bgClass: 'bg-purple-100 dark:bg-purple-950/60' },
  { label: 'Rosa suave', value: '#ffe4e6', bgClass: 'bg-rose-100 dark:bg-rose-950/60' },
  { label: 'Gris suave', value: '#f1f5f9', bgClass: 'bg-slate-200/80 dark:bg-zinc-800' },
];

const TABLE_PRESETS = [
  { id: 'default', label: 'Estándar', desc: 'Cuadrícula clásica y prolija con bordes completos' },
  { id: 'minimal', label: 'Minimalista', desc: 'Solo líneas horizontales sutiles (estilo Notion/Docs)' },
  { id: 'striped', label: 'Cebra', desc: 'Filas alternadas en tonos suaves para fácil lectura' },
  { id: 'borderless', label: 'Sin bordes', desc: 'Diseño limpio sin líneas, resalta al posar el cursor' },
  { id: 'compact', label: 'Compacta', desc: 'Menos relleno entre celdas para tablas con muchos datos' },
];

const BORDER_COLORS = [
  { label: 'Predeterminado', value: null, bgClass: 'bg-slate-300 dark:bg-zinc-600' },
  { label: 'Gris sutil', value: '#e2e8f0', bgClass: 'bg-slate-200 dark:bg-zinc-700' },
  { label: 'Gris oscuro', value: '#64748b', bgClass: 'bg-slate-500 dark:bg-zinc-400' },
  { label: 'Índigo / Acento', value: '#6366f1', bgClass: 'bg-indigo-500' },
  { label: 'Azul suave', value: '#93c5fd', bgClass: 'bg-blue-300' },
  { label: 'Verde suave', value: '#86efac', bgClass: 'bg-emerald-300' },
  { label: 'Ámbar suave', value: '#fde047', bgClass: 'bg-amber-300' },
  { label: 'Rojo suave', value: '#fca5a5', bgClass: 'bg-rose-300' },
];

const FORMULA_PRESETS = [
  { id: 'sum', label: 'SUMA', syntax: '=SUMA(A1:A5)', desc: 'Suma celdas o rangos', snippet: '=SUMA(' },
  { id: 'avg', label: 'PROMEDIO', syntax: '=PROMEDIO(A1:A5)', desc: 'Media aritmética', snippet: '=PROMEDIO(' },
  { id: 'sub', label: 'RESTA', syntax: '=RESTA(A1, B1)', desc: 'Resta valores en orden', snippet: '=RESTA(' },
  { id: 'product', label: 'PRODUCTO', syntax: '=PRODUCTO(A1:A5)', desc: 'Multiplica valores', snippet: '=PRODUCTO(' },
  { id: 'min', label: 'MIN', syntax: '=MIN(A1:A5)', desc: 'Valor mínimo', snippet: '=MIN(' },
  { id: 'max', label: 'MAX', syntax: '=MAX(A1:A5)', desc: 'Valor máximo', snippet: '=MAX(' },
  { id: 'count', label: 'CONTAR', syntax: '=CONTAR(A1:A5)', desc: 'Cuenta celdas numéricas', snippet: '=CONTAR(' },
  { id: 'counta', label: 'CONTARA', syntax: '=CONTARA(A1:A5)', desc: 'Cuenta celdas no vacías', snippet: '=CONTARA(' },
  { id: 'sumif', label: 'SUMAR.SI', syntax: '=SUMAR.SI(A1:A5, ">0")', desc: 'Suma con condición', snippet: '=SUMAR.SI(' },
  { id: 'countif', label: 'CONTAR.SI', syntax: '=CONTAR.SI(A1:A5, ">0")', desc: 'Cuenta con condición', snippet: '=CONTAR.SI(' },
  { id: 'if', label: 'SI', syntax: '=SI(A1>0, "OK", "No")', desc: 'Condición lógica', snippet: '=SI(' },
  { id: 'and', label: 'Y', syntax: '=Y(A1>0, B1>0)', desc: 'Verdadero si todo se cumple', snippet: '=Y(' },
  { id: 'or', label: 'O', syntax: '=O(A1>0, B1>0)', desc: 'Verdadero si algo se cumple', snippet: '=O(' },
  { id: 'not', label: 'NO', syntax: '=NO(A1>0)', desc: 'Invierte condición lógica', snippet: '=NO(' },
  { id: 'abs', label: 'ABS', syntax: '=ABS(A1)', desc: 'Valor absoluto', snippet: '=ABS(' },
  { id: 'round', label: 'REDONDEAR', syntax: '=REDONDEAR(A1, 2)', desc: 'Redondea a N decimales', snippet: '=REDONDEAR(' },
  { id: 'custom', label: 'Escribir fórmula (=)', syntax: '=A1+B1', desc: 'Expresión libre con clics', snippet: '=' },
];

export const EditorTableBubbleMenu: React.FC<EditorTableBubbleMenuProps> = ({
  editor,
  onSaveTableAsTemplate,
}) => {
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const [colorCoords, setColorCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isStyleMenuOpen, setIsStyleMenuOpen] = useState(false);
  const [styleCoords, setStyleCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isMergeMenuOpen, setIsMergeMenuOpen] = useState(false);
  const [mergeCoords, setMergeCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isFxMenuOpen, setIsFxMenuOpen] = useState(false);
  const [fxCoords, setFxCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [formulaState, setFormulaState] = useState<TableFormulaPluginState | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; isSticky: boolean } | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const colorBtnRef = useRef<HTMLButtonElement>(null);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const styleBtnRef = useRef<HTMLButtonElement>(null);
  const styleMenuRef = useRef<HTMLDivElement>(null);
  const mergeBtnRef = useRef<HTMLButtonElement>(null);
  const mergeMenuRef = useRef<HTMLDivElement>(null);
  const fxBtnRef = useRef<HTMLButtonElement>(null);
  const fxMenuRef = useRef<HTMLDivElement>(null);
  const formulaBarRef = useRef<HTMLDivElement>(null);
  const formulaInputRef = useRef<HTMLInputElement>(null);
  const deleteTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isColorMenuOpenRef = useRef(isColorMenuOpen);
  isColorMenuOpenRef.current = isColorMenuOpen;
  const isStyleMenuOpenRef = useRef(isStyleMenuOpen);
  isStyleMenuOpenRef.current = isStyleMenuOpen;
  const isMergeMenuOpenRef = useRef(isMergeMenuOpen);
  isMergeMenuOpenRef.current = isMergeMenuOpen;
  const isFxMenuOpenRef = useRef(isFxMenuOpen);
  isFxMenuOpenRef.current = isFxMenuOpen;

  const updateColorPosition = useCallback(() => {
    if (!colorBtnRef.current) return;
    const rect = colorBtnRef.current.getBoundingClientRect();
    const popoverWidth = 190;
    const margin = 10;
    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - margin) {
      left = window.innerWidth - popoverWidth - margin;
    }
    if (left < margin) left = margin;

    setColorCoords({
      top: rect.bottom + 6,
      left,
    });
  }, []);

  const updateStylePosition = useCallback(() => {
    if (!styleBtnRef.current) return;
    const rect = styleBtnRef.current.getBoundingClientRect();
    const popoverWidth = 240;
    const margin = 10;
    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - margin) {
      left = window.innerWidth - popoverWidth - margin;
    }
    if (left < margin) left = margin;

    setStyleCoords({
      top: rect.bottom + 6,
      left,
    });
  }, []);

  const updateMergePosition = useCallback(() => {
    if (!mergeBtnRef.current) return;
    const rect = mergeBtnRef.current.getBoundingClientRect();
    const popoverWidth = 220;
    const margin = 10;
    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - margin) {
      left = window.innerWidth - popoverWidth - margin;
    }
    if (left < margin) left = margin;

    setMergeCoords({
      top: rect.bottom + 6,
      left,
    });
  }, []);

  const updateFxPosition = useCallback(() => {
    if (!fxBtnRef.current) return;
    const rect = fxBtnRef.current.getBoundingClientRect();
    const popoverWidth = 244;
    const margin = 10;
    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - margin) {
      left = window.innerWidth - popoverWidth - margin;
    }
    if (left < margin) left = margin;

    setFxCoords({
      top: rect.bottom + 6,
      left,
    });
  }, []);

  /**
   * Calcula la posición flotante del menú:
   * - En reposo: arriba de la tabla.
   * - Al hacer scroll (tabla grande): sticky flotante justo debajo de la barra de herramientas del editor.
   * - Al salir de la vista: se oculta automáticamente.
   */
  const updateMenuPosition = useCallback(() => {
    if (!editor || editor.isDestroyed) {
      setMenuPos(null);
      setFormulaState(null);
      return;
    }

    const currentFormulaState = tableFormulaPluginKey.getState(editor.state) ?? null;
    setFormulaState(currentFormulaState);

    const isSubmenuOpen =
      isColorMenuOpenRef.current ||
      isStyleMenuOpenRef.current ||
      isMergeMenuOpenRef.current ||
      isFxMenuOpenRef.current;
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    const isFocusInsideTableMenu = Boolean(
      activeEl &&
        (menuRef.current?.contains(activeEl) ||
          colorMenuRef.current?.contains(activeEl) ||
          styleMenuRef.current?.contains(activeEl) ||
          mergeMenuRef.current?.contains(activeEl) ||
          fxMenuRef.current?.contains(activeEl) ||
          formulaBarRef.current?.contains(activeEl))
    );

    if (!editor.isFocused && !isSubmenuOpen && !isFocusInsideTableMenu && !currentFormulaState?.editing) {
      setMenuPos(null);
      return;
    }

    const isTableActive = editor.isActive('table');
    if (!isTableActive && !isSubmenuOpen) {
      setMenuPos(null);
      return;
    }

    try {
      const tableParent = findParentNode((node) => node.type.name === 'table')(editor.state.selection);
      if (!tableParent) {
        if (!isColorMenuOpenRef.current && !isStyleMenuOpenRef.current && !isMergeMenuOpenRef.current) {
          setMenuPos(null);
        }
        return;
      }

      const domNode = editor.view.nodeDOM(tableParent.pos);
      const tableElement =
        domNode instanceof HTMLElement
          ? (domNode.tagName.toLowerCase() === 'table' ? domNode : domNode.querySelector('table') || domNode)
          : null;

      if (!tableElement) {
        setMenuPos(null);
        return;
      }

      const scrollContainer = editor.view.dom.closest('.overflow-y-auto') as HTMLElement | null;
      const containerRect = scrollContainer
        ? scrollContainer.getBoundingClientRect()
        : {
            top: 0,
            bottom: window.innerHeight,
            left: 0,
            right: window.innerWidth,
            width: window.innerWidth,
            height: window.innerHeight,
          };
      const tableRect = tableElement.getBoundingClientRect();

      // Margen superior para evitar solapar la barra de herramientas del editor
      const minStickyTop = containerRect.top + 8;

      // Si la tabla salió completamente de la vista por arriba o por abajo
      if (tableRect.bottom <= minStickyTop + 24 || tableRect.top >= containerRect.bottom - 20) {
        setMenuPos(null);
        return;
      }

      const menuEl = menuRef.current;
      const menuHeight = menuEl ? menuEl.offsetHeight : 38;
      const menuWidth = menuEl ? menuEl.offsetWidth : 580;

      // Posición normal: 8px encima de la tabla
      const normalTop = tableRect.top - menuHeight - 8;
      // Posición máxima: no descender más allá de la última fila de la tabla
      const maxTop = tableRect.bottom - menuHeight - 8;

      let top: number;
      let isSticky = false;

      if (normalTop >= minStickyTop) {
        // La parte superior de la tabla está en la vista: el menú se posa sobre la tabla
        top = normalTop;
        isSticky = false;
      } else {
        // La tabla es muy grande y su inicio se desplazó arriba: se queda flotando ("sticky")
        // justo debajo de la barra de herramientas sin superponerse a ella
        top = Math.min(minStickyTop, maxTop);
        isSticky = true;
      }

      // Centrado respecto al ancho de la tabla, acotado dentro de los bordes visibles
      const tableCenter = tableRect.left + tableRect.width / 2;
      let left = tableCenter - menuWidth / 2;
      const minLeft = containerRect.left + 16;
      const maxLeft = containerRect.right - menuWidth - 16;
      left = Math.max(minLeft, Math.min(left, maxLeft));

      setMenuPos({
        top: Math.round(top),
        left: Math.round(left),
        isSticky,
      });
    } catch {
      setMenuPos(null);
    }
  }, [editor]);

  // Escuchar scroll del contenedor del editor, resize y cambios de selección
  useEffect(() => {
    if (!editor) return;

    const scrollContainer = editor.view.dom.closest('.overflow-y-auto') as HTMLElement | null;

    let rafId: number | null = null;
    const onScrollOrUpdate = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        updateMenuPosition();
      });
    };

    if (scrollContainer) {
      scrollContainer.addEventListener('scroll', onScrollOrUpdate, { passive: true });
    }
    window.addEventListener('scroll', onScrollOrUpdate, { passive: true });
    window.addEventListener('resize', onScrollOrUpdate, { passive: true });

    editor.on('selectionUpdate', onScrollOrUpdate);
    editor.on('update', onScrollOrUpdate);
    editor.on('focus', onScrollOrUpdate);
    editor.on('blur', onScrollOrUpdate);

    onScrollOrUpdate();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (scrollContainer) {
        scrollContainer.removeEventListener('scroll', onScrollOrUpdate);
      }
      window.removeEventListener('scroll', onScrollOrUpdate);
      window.removeEventListener('resize', onScrollOrUpdate);
      editor.off('selectionUpdate', onScrollOrUpdate);
      editor.off('update', onScrollOrUpdate);
      editor.off('focus', onScrollOrUpdate);
      editor.off('blur', onScrollOrUpdate);
    };
  }, [editor, updateMenuPosition]);

  // Actualizar la posición de los submenús emergentes si el menú principal se desplaza
  useEffect(() => {
    if (isColorMenuOpen) updateColorPosition();
    if (isStyleMenuOpen) updateStylePosition();
    if (isMergeMenuOpen) updateMergePosition();
    if (isFxMenuOpen) updateFxPosition();
  }, [
    menuPos,
    isColorMenuOpen,
    isStyleMenuOpen,
    isMergeMenuOpen,
    isFxMenuOpen,
    updateColorPosition,
    updateStylePosition,
    updateMergePosition,
    updateFxPosition,
  ]);

  // Cierra menús desplegables al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        colorMenuRef.current &&
        !colorMenuRef.current.contains(target) &&
        colorBtnRef.current &&
        !colorBtnRef.current.contains(target)
      ) {
        setIsColorMenuOpen(false);
      }
      if (
        styleMenuRef.current &&
        !styleMenuRef.current.contains(target) &&
        styleBtnRef.current &&
        !styleBtnRef.current.contains(target)
      ) {
        setIsStyleMenuOpen(false);
      }
      if (
        mergeMenuRef.current &&
        !mergeMenuRef.current.contains(target) &&
        mergeBtnRef.current &&
        !mergeBtnRef.current.contains(target)
      ) {
        setIsMergeMenuOpen(false);
      }
      if (
        fxMenuRef.current &&
        !fxMenuRef.current.contains(target) &&
        fxBtnRef.current &&
        !fxBtnRef.current.contains(target)
      ) {
        setIsFxMenuOpen(false);
      }
    };
    if (isColorMenuOpen || isStyleMenuOpen || isMergeMenuOpen || isFxMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isColorMenuOpen, isStyleMenuOpen, isMergeMenuOpen, isFxMenuOpen]);

  const handleToggleColorMenu = () => {
    if (!isColorMenuOpen) {
      updateColorPosition();
      setIsStyleMenuOpen(false);
      setIsMergeMenuOpen(false);
      setIsFxMenuOpen(false);
      setIsColorMenuOpen(true);
    } else {
      setIsColorMenuOpen(false);
    }
  };

  const handleToggleStyleMenu = () => {
    if (!isStyleMenuOpen) {
      updateStylePosition();
      setIsColorMenuOpen(false);
      setIsMergeMenuOpen(false);
      setIsFxMenuOpen(false);
      setIsStyleMenuOpen(true);
    } else {
      setIsStyleMenuOpen(false);
    }
  };

  const handleToggleMergeMenu = () => {
    if (!isMergeMenuOpen) {
      updateMergePosition();
      setIsColorMenuOpen(false);
      setIsStyleMenuOpen(false);
      setIsFxMenuOpen(false);
      setIsMergeMenuOpen(true);
    } else {
      setIsMergeMenuOpen(false);
    }
  };

  const handleToggleFxMenu = () => {
    if (!isFxMenuOpen) {
      updateFxPosition();
      setIsColorMenuOpen(false);
      setIsStyleMenuOpen(false);
      setIsMergeMenuOpen(false);
      setIsFxMenuOpen(true);
    } else {
      setIsFxMenuOpen(false);
    }
  };

  const handleApplyFormulaPreset = (presetId: string, snippet: string) => {
    if (!editor) return;
    let initial = snippet;
    if (presetId === 'sum') {
      const smartRange = getSmartAutoSumRange(editor);
      if (smartRange) {
        initial = `=SUM(${smartRange})`;
      }
    }
    setIsFxMenuOpen(false);
    startCellFormulaEdit(editor, initial, 'bar');
    requestAnimationFrame(() => {
      const inputEl = formulaInputRef.current;
      if (inputEl) {
        inputEl.focus();
        const len = inputEl.value.length;
        inputEl.setSelectionRange(len, len);
      }
    });
  };

  const handleSetCellColor = (color: string | null) => {
    if (!editor) return;
    editor.chain().focus().setCellAttribute('backgroundColor', color).run();
    setIsColorMenuOpen(false);
  };

  // Helper para leer atributos de la tabla actual
  const currentTableAttrs = (() => {
    if (!editor) return { tableStyle: 'default', borderColor: null, tableAlign: 'left' as 'left' | 'center' | 'right' };
    try {
      const tableParent = findParentNode((node) => node.type.name === 'table')(editor.state.selection);
      if (tableParent && tableParent.node.attrs) {
        return {
          tableStyle: tableParent.node.attrs.tableStyle || 'default',
          borderColor: tableParent.node.attrs.borderColor || null,
          tableAlign: (tableParent.node.attrs.tableAlign || 'left') as 'left' | 'center' | 'right',
        };
      }
    } catch {
      // ignore
    }
    return { tableStyle: 'default', borderColor: null, tableAlign: 'left' as 'left' | 'center' | 'right' };
  })();

  const handleSetTableAlign = (align: 'left' | 'center' | 'right') => {
    if (!editor) return;
    try {
      const tableParent = findParentNode((node) => node.type.name === 'table')(editor.state.selection);
      if (!tableParent) return;

      const { tr } = editor.state;
      tr.setNodeMarkup(tableParent.pos, undefined, {
        ...tableParent.node.attrs,
        tableAlign: align,
      });
      editor.view.dispatch(tr);
    } catch {
      // fallback
    }
  };

  const handleSetTableStyle = (styleId: string) => {
    if (!editor) return;
    try {
      const tableParent = findParentNode((node) => node.type.name === 'table')(editor.state.selection);
      if (!tableParent) return;

      const { tr } = editor.state;
      tr.setNodeMarkup(tableParent.pos, undefined, {
        ...tableParent.node.attrs,
        tableStyle: styleId,
      });
      editor.view.dispatch(tr);
    } catch {
      // fallback
    }
  };

  const handleSetBorderColor = (color: string | null) => {
    if (!editor) return;
    try {
      const tableParent = findParentNode((node) => node.type.name === 'table')(editor.state.selection);
      if (!tableParent) return;

      const { tr } = editor.state;
      tr.setNodeMarkup(tableParent.pos, undefined, {
        ...tableParent.node.attrs,
        borderColor: color,
      });
      editor.view.dispatch(tr);
    } catch {
      // fallback
    }
  };

  const handleDeleteTable = () => {
    if (!editor) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      if (deleteTimeoutRef.current) clearTimeout(deleteTimeoutRef.current);
      deleteTimeoutRef.current = setTimeout(() => setConfirmDelete(false), 2500);
      return;
    }
    editor.chain().focus().deleteTable().run();
    setConfirmDelete(false);
  };

  const tableInfo = getTableSelectionInfo(editor);
  const selectedCellCount = tableInfo.colspan * tableInfo.rowspan;

  const handleMergeSelection = () => {
    if (!editor) return;
    editor.chain().focus().mergeCells().run();
    setIsMergeMenuOpen(false);
  };

  const handleSplitCell = () => {
    if (!editor || !tableInfo.canSplit) return;
    editor.chain().focus().splitCell().run();
  };

  const handleCopyTable = async () => {
    if (!editor) return;
    const ok = await copyTableToClipboard(editor);
    if (ok) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleDuplicateTable = () => {
    if (!editor) return;
    duplicateTable(editor);
  };

  const activeEditing = formulaState?.editing ?? null;
  const activeCoord = activeEditing?.cellCoord ?? formulaState?.activeCellCoord ?? null;
  const activeBarValue = activeEditing
    ? activeEditing.draftFormula
    : formulaState?.activeCellFormula ?? '';
  const showFormulaBar = Boolean(activeEditing || formulaState?.activeCellFormula);
  const liveFormulaPreview =
    activeEditing && activeBarValue.trim().startsWith('=')
      ? previewFormulaInActiveTable(editor, activeBarValue)
      : null;

  useEffect(() => {
    if (!menuPos) return;
    const raf = requestAnimationFrame(() => updateMenuPosition());
    return () => cancelAnimationFrame(raf);
  }, [showFormulaBar, updateMenuPosition]);

  if (!editor) return null;

  return (
    <>
      {menuPos &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              zIndex: 40,
            }}
            className="flex flex-col items-start gap-1.5"
          >
            <div
              className={cn(
                'flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-slate-800 dark:text-zinc-100 text-xs select-none transition-all duration-75',
                menuPos.isSticky && 'border-accent/50 shadow-2xl ring-1 ring-accent/20'
              )}
            >
        {/* Botón Combinar Celdas */}
        {tableInfo.canMergeSelection ? (
          // Estado A: Varias celdas seleccionadas -> Botón primario sólido, perfecto y unificado
          <button
            ref={mergeBtnRef}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleMergeSelection}
            title={`Combinar las ${selectedCellCount} celdas seleccionadas`}
            className="h-7 px-2.5 rounded-lg font-medium text-xs bg-accent text-white hover:bg-accent/90 shadow-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shrink-0"
          >
            <Combine className="w-3.5 h-3.5" />
            <span>Combinar</span>
            {selectedCellCount > 1 && (
              <span className="text-[10px] bg-white/25 px-1.5 py-0.5 rounded-md font-bold leading-none">
                {selectedCellCount}
              </span>
            )}
          </button>
        ) : (
          // Estado B: 1 celda seleccionada -> Botón elegante con menú desplegable integrado
          <button
            ref={mergeBtnRef}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleToggleMergeMenu}
            title="Opciones para combinar con celda adyacente"
            className={cn(
              'h-7 px-2 rounded-lg font-medium text-xs transition-colors flex items-center gap-1 cursor-pointer shrink-0',
              isMergeMenuOpen
                ? 'bg-accent/20 text-accent font-semibold'
                : 'bg-accent/10 text-accent hover:bg-accent/20'
            )}
          >
            <Combine className="w-3.5 h-3.5" />
            <span>Combinar</span>
            <ChevronDown
              className={cn(
                'w-3 h-3 opacity-70 transition-transform duration-150',
                isMergeMenuOpen && 'rotate-180'
              )}
            />
          </button>
        )}

        {/* Botón Dividir Celda */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          disabled={!tableInfo.canSplit}
          onClick={handleSplitCell}
          title={
            tableInfo.canSplit
              ? 'Dividir celda combinada (Separar en celdas normales)'
              : 'Esta celda no está combinada. Solo se pueden dividir celdas previamente unidas.'
          }
          className={cn(
            'h-7 px-2 rounded-lg font-medium text-xs transition-colors flex items-center gap-1 shrink-0',
            tableInfo.canSplit
              ? 'bg-accent/15 text-accent hover:bg-accent/25 cursor-pointer shadow-xs'
              : 'text-veyra-subtle cursor-not-allowed opacity-40'
          )}
        >
          <Split className="w-3.5 h-3.5" />
          <span>Dividir</span>
        </button>

        <div className="w-[1px] h-4 bg-veyra-border mx-0.5 shrink-0" />

        {/* Filas: Agregar y Eliminar */}
        <div className="inline-flex items-center gap-0.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addRowBefore().run()}
            title="Añadir fila arriba"
            className="h-7 w-7 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          >
            <div className="relative">
              <Rows className="w-3.5 h-3.5" />
              <Plus className="w-2 h-2 text-accent absolute -top-1 -right-1 font-bold" />
            </div>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addRowAfter().run()}
            title="Añadir fila abajo (o pulsa Ctrl+Enter / Shift+Enter)"
            className="h-7 w-7 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          >
            <div className="relative">
              <Rows className="w-3.5 h-3.5" />
              <Plus className="w-2 h-2 text-accent absolute -bottom-1 -right-1 font-bold" />
            </div>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteRow().run()}
            title="Eliminar fila actual"
            className="h-7 w-7 rounded-lg text-veyra-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          >
            <div className="relative">
              <Rows className="w-3.5 h-3.5" />
              <Minus className="w-2 h-2 text-rose-500 absolute -bottom-1 -right-1 font-bold" />
            </div>
          </button>
        </div>

        <div className="w-[1px] h-4 bg-veyra-border mx-0.5 shrink-0" />

        {/* Columnas: Agregar y Eliminar */}
        <div className="inline-flex items-center gap-0.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addColumnBefore().run()}
            title="Añadir columna a la izquierda"
            className="h-7 w-7 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          >
            <div className="relative">
              <Columns className="w-3.5 h-3.5" />
              <Plus className="w-2 h-2 text-accent absolute -top-1 -left-1 font-bold" />
            </div>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addColumnAfter().run()}
            title="Añadir columna a la derecha"
            className="h-7 w-7 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          >
            <div className="relative">
              <Columns className="w-3.5 h-3.5" />
              <Plus className="w-2 h-2 text-accent absolute -top-1 -right-1 font-bold" />
            </div>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteColumn().run()}
            title="Eliminar columna actual"
            className="h-7 w-7 rounded-lg text-veyra-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          >
            <div className="relative">
              <Columns className="w-3.5 h-3.5" />
              <Minus className="w-2 h-2 text-rose-500 absolute -bottom-1 -right-1 font-bold" />
            </div>
          </button>
        </div>

        <div className="w-[1px] h-4 bg-veyra-border mx-0.5 shrink-0" />

        {/* Color de Fondo de Celda */}
        <button
          ref={colorBtnRef}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleToggleColorMenu}
          title="Color de fondo de celda(s)"
          className={cn(
            'h-7 px-1.5 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center gap-1 shrink-0',
            isColorMenuOpen && 'bg-black/10 dark:bg-white/10 text-veyra-text'
          )}
        >
          <Palette className="w-3.5 h-3.5" />
          <ChevronDown className="w-2.5 h-2.5" />
        </button>

        {/* Estilo y Bordes de Tabla */}
        <button
          ref={styleBtnRef}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleToggleStyleMenu}
          title="Personalizar estilo y bordes de la tabla"
          className={cn(
            'h-7 px-2 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center gap-1 shrink-0',
            isStyleMenuOpen && 'bg-black/10 dark:bg-white/10 text-veyra-text'
          )}
        >
          <TableProperties className="w-3.5 h-3.5 text-accent" />
          <span className="text-[11px] font-medium hidden sm:inline">Estilo</span>
          <ChevronDown className="w-2.5 h-2.5 opacity-70" />
        </button>

        {/* Encabezado toggle */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleHeaderRow().run()}
          title="Alternar fila de encabezado"
          className="h-7 px-2 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center font-bold text-[11px] shrink-0"
        >
          TH
        </button>

        <div className="w-[1px] h-4 bg-veyra-border mx-0.5 shrink-0" />

        {/* Posición de la tabla (Izquierda, Centro, Derecha) */}
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] border border-veyra-border/40">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleSetTableAlign('left')}
            title="Alinear tabla a la izquierda"
            className={cn(
              'h-6 w-6 rounded-md transition-colors cursor-pointer flex items-center justify-center shrink-0',
              currentTableAttrs.tableAlign === 'left'
                ? 'bg-accent text-white shadow-xs'
                : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
            )}
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleSetTableAlign('center')}
            title="Centrar tabla en la página"
            className={cn(
              'h-6 w-6 rounded-md transition-colors cursor-pointer flex items-center justify-center shrink-0',
              currentTableAttrs.tableAlign === 'center'
                ? 'bg-accent text-white shadow-xs'
                : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
            )}
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleSetTableAlign('right')}
            title="Alinear tabla a la derecha"
            className={cn(
              'h-6 w-6 rounded-md transition-colors cursor-pointer flex items-center justify-center shrink-0',
              currentTableAttrs.tableAlign === 'right'
                ? 'bg-accent text-white shadow-xs'
                : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
            )}
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="w-[1px] h-4 bg-veyra-border mx-0.5 shrink-0" />

        {/* Alineación rápida del texto de celda */}
        <div className="inline-flex items-center gap-0.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
            title="Alinear texto de celda a la izquierda"
            className="h-7 w-7 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
            title="Centrar texto de celda"
            className="h-7 w-7 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
            title="Alinear texto de celda a la derecha"
            className={cn(
              'h-7 w-7 rounded-lg transition-colors cursor-pointer flex items-center justify-center shrink-0',
              editor.isActive({ textAlign: 'right' })
                ? 'bg-accent/15 text-accent'
                : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
            )}
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign('justify').run()}
            title="Justificar texto de celda"
            className={cn(
              'h-7 w-7 rounded-lg transition-colors cursor-pointer flex items-center justify-center shrink-0',
              editor.isActive({ textAlign: 'justify' })
                ? 'bg-accent/15 text-accent'
                : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
            )}
          >
            <AlignJustify className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="w-[1px] h-4 bg-veyra-border mx-0.5 shrink-0" />

        {/* Copiar y Duplicar tabla */}
        <div className="inline-flex items-center gap-0.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleCopyTable}
            title="Copiar tabla completa al portapapeles (HTML y texto)"
            className="h-7 px-1.5 rounded-lg text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center gap-1 shrink-0"
          >
            {isCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span className="text-[11px] font-medium hidden sm:inline">
              {isCopied ? 'Copiada' : 'Copiar'}
            </span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleDuplicateTable}
            title="Duplicar tabla inmediatamente debajo"
            className="h-7 w-7 rounded-lg text-veyra-muted hover:text-accent hover:bg-accent/10 transition-colors cursor-pointer flex items-center justify-center shrink-0"
          >
            <CopyPlus className="w-3.5 h-3.5" />
          </button>
          {onSaveTableAsTemplate && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onSaveTableAsTemplate}
              title="Guardar esta tabla como plantilla reutilizable"
              className="h-7 w-7 rounded-lg text-veyra-muted hover:text-accent hover:bg-accent/10 transition-colors cursor-pointer flex items-center justify-center shrink-0"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-accent" />
            </button>
          )}
        </div>

        <div className="w-[1px] h-4 bg-veyra-border mx-0.5 shrink-0" />

        {/* Botón de Fórmulas (fx) */}
        <button
          ref={fxBtnRef}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleToggleFxMenu}
          title="Insertar o editar fórmula tipo Excel (=SUM, =PROMEDIO, =A1+B1...)"
          className={cn(
            'h-7 px-2 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shrink-0 font-serif italic font-semibold text-xs',
            isFxMenuOpen || showFormulaBar
              ? 'bg-accent/15 text-accent'
              : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
          )}
        >
          <span>fx</span>
          <ChevronDown
            className={cn(
              'w-3 h-3 opacity-70 transition-transform duration-150 not-italic',
              isFxMenuOpen && 'rotate-180'
            )}
          />
        </button>

        <div className="w-[1px] h-4 bg-veyra-border mx-0.5 shrink-0" />

        {/* Eliminar tabla con confirmación */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleDeleteTable}
          title={confirmDelete ? 'Haz clic para confirmar eliminar tabla' : 'Eliminar tabla completa'}
          className={cn(
            'h-7 px-2 rounded-lg transition-all cursor-pointer flex items-center gap-1 shrink-0',
            confirmDelete
              ? 'bg-rose-500/20 text-rose-500 font-medium px-2.5'
              : 'text-veyra-muted hover:text-rose-500 hover:bg-rose-500/10'
          )}
        >
          <Trash2 className="w-3.5 h-3.5" />
          {confirmDelete && <span className="text-[10px]">¿Eliminar?</span>}
        </button>
            </div>

            {/* Barra de fórmula compacta cuando editas o seleccionas celda con fórmula */}
            {showFormulaBar && (
              <div
                ref={formulaBarRef}
                className="w-full min-w-[320px] max-w-[600px] flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-lg text-xs text-slate-800 dark:text-zinc-100"
              >
                {activeCoord && (
                  <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent font-mono text-[11px] font-bold shrink-0">
                    {activeCoord}
                  </span>
                )}
                <span className="font-serif italic font-semibold text-veyra-muted text-xs shrink-0 select-none">
                  fx
                </span>
                <input
                  ref={formulaInputRef}
                  data-formula-bar-input="true"
                  type="text"
                  value={activeBarValue}
                  placeholder="=SUM(A1:A5) o haz clic en celdas..."
                  onFocus={() => {
                    if (!activeEditing) {
                      startCellFormulaEdit(
                        editor,
                        formulaState?.activeCellFormula || '=',
                        'bar'
                      );
                    }
                  }}
                  onChange={(e) => {
                    updateDraftFormulaFromBar(editor, e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitCellFormula(editor, e.currentTarget.value);
                      editor.commands.focus();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelCellFormula(editor);
                    }
                  }}
                  className="flex-1 min-w-0 bg-transparent font-mono text-[11.5px] text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none"
                />

                {liveFormulaPreview !== null && (
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded font-mono text-[10.5px] font-semibold shrink-0 max-w-[110px] truncate',
                      liveFormulaPreview.startsWith('#')
                        ? 'bg-rose-500/15 text-rose-500'
                        : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
                    )}
                    title={`Vista previa: ${liveFormulaPreview}`}
                  >
                    = {liveFormulaPreview}
                  </span>
                )}

                {activeEditing && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        commitCellFormula(editor, formulaInputRef.current?.value);
                        editor.commands.focus();
                      }}
                      title="Confirmar fórmula (Enter)"
                      className="w-6 h-6 rounded-md bg-accent text-white dark:text-black flex items-center justify-center hover:opacity-90 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => cancelCellFormula(editor)}
                      title="Cancelar (Esc)"
                      className="w-6 h-6 rounded-md text-veyra-muted hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>,
          document.body
        )}

      {/* Popover menú de funciones (fx) */}
      {isFxMenuOpen &&
        createPortal(
          <div
            ref={fxMenuRef}
            style={{
              position: 'fixed',
              top: `${fxCoords.top}px`,
              left: `${fxCoords.left}px`,
              zIndex: 9999,
            }}
            className="p-2 w-[244px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-1 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold text-accent uppercase tracking-wider flex items-center justify-between">
              <span>Funciones de tabla</span>
              {activeCoord && (
                <span className="font-mono text-[10px] text-veyra-muted">{activeCoord}</span>
              )}
            </div>
            <div className="space-y-0.5 max-h-[260px] overflow-y-auto pr-0.5">
              {FORMULA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleApplyFormulaPreset(preset.id, preset.snippet)}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-100 leading-tight">
                      {preset.label}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-400 leading-tight mt-0.5 truncate">
                      {preset.desc}
                    </div>
                  </div>
                  <code className="text-[10px] font-mono text-accent ml-2 shrink-0">
                    {preset.syntax}
                  </code>
                </button>
              ))}
            </div>
            <div className="h-[1px] bg-veyra-border my-1" />
            <div className="px-2 py-0.5 text-[10px] text-veyra-muted leading-snug">
              Tip: escribe <code className="font-mono text-accent">=</code> en cualquier celda y haz clic o arrastra sobre otras celdas para calcular.
            </div>
          </div>,
          document.body
        )}

      {/* Popover menú de combinación de celdas */}
      {isMergeMenuOpen &&
        createPortal(
          <div
            ref={mergeMenuRef}
            style={{
              position: 'fixed',
              top: `${mergeCoords.top}px`,
              left: `${mergeCoords.left}px`,
              zIndex: 9999,
            }}
            className="p-2 w-[220px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-1 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold text-accent uppercase tracking-wider">
              Combinar celdas
            </div>

            {/* Opción 1: Combinar con la celda de la derecha */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              disabled={!tableInfo.canMergeRight}
              onClick={() => {
                mergeWithRightCell(editor);
                setIsMergeMenuOpen(false);
              }}
              className={cn(
                'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors text-left',
                tableInfo.canMergeRight
                  ? 'hover:bg-black/5 dark:hover:bg-white/5 text-veyra-text cursor-pointer font-medium'
                  : 'opacity-40 cursor-not-allowed text-veyra-subtle'
              )}
            >
              <div className="flex items-center gap-2">
                <ArrowRight className="w-3.5 h-3.5 text-accent" />
                <span>Unir con la derecha</span>
              </div>
              <span className="text-[10px] text-veyra-muted font-mono">Columna</span>
            </button>

            {/* Opción 2: Combinar con la celda inferior */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              disabled={!tableInfo.canMergeBelow}
              onClick={() => {
                mergeWithBelowCell(editor);
                setIsMergeMenuOpen(false);
              }}
              className={cn(
                'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors text-left',
                tableInfo.canMergeBelow
                  ? 'hover:bg-black/5 dark:hover:bg-white/5 text-veyra-text cursor-pointer font-medium'
                  : 'opacity-40 cursor-not-allowed text-veyra-subtle'
              )}
            >
              <div className="flex items-center gap-2">
                <ArrowDown className="w-3.5 h-3.5 text-accent" />
                <span>Unir con la de abajo</span>
              </div>
              <span className="text-[10px] text-veyra-muted font-mono">Fila</span>
            </button>

            <div className="h-[1px] bg-veyra-border my-1" />

            <div className="px-2 py-0.5 text-[10px] text-veyra-muted leading-snug">
              💡 Tip: Arrastra el cursor sobre dos o más celdas para seleccionarlas y combinarlas con 1 clic.
            </div>
          </div>,
          document.body
        )}

      {/* Popover paleta de fondo de celda */}
      {isColorMenuOpen &&
        createPortal(
          <div
            ref={colorMenuRef}
            style={{
              position: 'fixed',
              top: `${colorCoords.top}px`,
              left: `${colorCoords.left}px`,
              zIndex: 9999,
            }}
            className="p-2 w-[190px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-1.5 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="px-1 text-[10px] font-semibold text-veyra-muted uppercase tracking-wider">
              Fondo de celda
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {CELL_COLORS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSetCellColor(item.value)}
                  title={item.label}
                  className={cn(
                    'w-8 h-8 rounded-lg border border-veyra-border flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer',
                    item.bgClass
                  )}
                >
                  {item.value === null && (
                    <div className="w-4 h-[1.5px] bg-rose-500 rotate-45" />
                  )}
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}

      {/* Popover menú de estilos de tabla y bordes */}
      {isStyleMenuOpen &&
        createPortal(
          <div
            ref={styleMenuRef}
            style={{
              position: 'fixed',
              top: `${styleCoords.top}px`,
              left: `${styleCoords.left}px`,
              zIndex: 9999,
            }}
            className="p-2.5 w-[250px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-2 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
          >
            <div>
              <div className="px-1 pb-1 text-[10px] font-bold text-accent uppercase tracking-wider">
                Estilo de tabla
              </div>
              <div className="space-y-0.5 max-h-[260px] overflow-y-auto pr-0.5">
                {TABLE_PRESETS.map((preset) => {
                  const isActive = currentTableAttrs.tableStyle === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSetTableStyle(preset.id)}
                      className={cn(
                        'w-full flex items-center justify-between px-2 py-1.5 rounded-lg transition-colors text-left cursor-pointer',
                        isActive
                          ? 'bg-accent/15 text-accent font-semibold'
                          : 'hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200'
                      )}
                    >
                      <div>
                        <div className="text-[12px] font-medium leading-tight">{preset.label}</div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 leading-tight mt-0.5">
                          {preset.desc}
                        </div>
                      </div>
                      {isActive && <Check className="w-3.5 h-3.5 shrink-0 text-accent ml-1.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-[1px] bg-slate-200 dark:bg-zinc-800 my-1" />

            <div>
              <div className="px-1 pb-1 text-[10px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                Alineación de la tabla
              </div>
              <div className="grid grid-cols-3 gap-1 pt-0.5">
                {[
                  { id: 'left', label: 'Izquierda', icon: AlignLeft },
                  { id: 'center', label: 'Centro', icon: AlignCenter },
                  { id: 'right', label: 'Derecha', icon: AlignRight },
                ].map((item) => {
                  const isActive = currentTableAttrs.tableAlign === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSetTableAlign(item.id as 'left' | 'center' | 'right')}
                      className={cn(
                        'flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg border text-xs transition-all cursor-pointer',
                        isActive
                          ? 'border-accent bg-accent/15 text-accent font-semibold'
                          : 'border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[10px] leading-none">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-[1px] bg-slate-200 dark:bg-zinc-800 my-1" />

            <div>
              <div className="px-1 pb-1 text-[10px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                Color de bordes
              </div>
              <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                {BORDER_COLORS.map((border) => {
                  const isCurrent =
                    (border.value === null && currentTableAttrs.borderColor === null) ||
                    currentTableAttrs.borderColor === border.value;
                  return (
                    <button
                      key={border.label}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSetBorderColor(border.value)}
                      title={border.label}
                      className={cn(
                        'w-8 h-8 rounded-lg border flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer relative',
                        border.bgClass,
                        isCurrent
                          ? 'ring-2 ring-accent ring-offset-1 ring-offset-white dark:ring-offset-[#18181b] border-accent'
                          : 'border-slate-300 dark:border-zinc-700'
                      )}
                    >
                      {isCurrent && (
                        <Check className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
