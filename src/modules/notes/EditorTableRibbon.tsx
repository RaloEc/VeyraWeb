import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { Editor } from '@tiptap/react';
import { findParentNode } from '@tiptap/core';
import { createPortal } from 'react-dom';
import {
  Trash2,
  Palette,
  Combine,
  Split,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  TableProperties,
  Check,
  Copy,
  CopyPlus,
  BookmarkPlus,
  X,
  Table as TableIcon,
  Rows,
  Columns,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  getTableSelectionInfo,
  mergeWithRightCell,
  mergeWithBelowCell,
  copyTableToClipboard,
  duplicateTable,
} from './extensions/TableExtensions';
import {
  adjustNumberDecimalsInSelection,
  applyNumberFormatToSelection,
  cancelCellFormula,
  commitCellFormula,
  getActiveCellNumberFormat,
  getSmartAutoSumRange,
  previewFormulaInActiveTable,
  startCellFormulaEdit,
  updateDraftFormulaFromBar,
  type TableFormulaPluginState,
} from './extensions/TableFormulaPlugin';
import {
  CURRENCY_PRESETS,
  NUMBER_FORMAT_OPTIONS,
} from './utils/tableNumberFormat';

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

const EXTRA_FORMULAS = [
  { id: 'product', label: 'PRODUCTO', syntax: '=PRODUCTO(A1:A5)', desc: 'Multiplica valores', snippet: '=PRODUCTO(' },
  { id: 'min', label: 'MIN', syntax: '=MIN(A1:A5)', desc: 'Valor mínimo', snippet: '=MIN(' },
  { id: 'max', label: 'MAX', syntax: '=MAX(A1:A5)', desc: 'Valor máximo', snippet: '=MAX(' },
  { id: 'count', label: 'CONTAR', syntax: '=CONTAR(A1:A5)', desc: 'Cuenta celdas numéricas', snippet: '=CONTAR(' },
  { id: 'abs', label: 'ABS', syntax: '=ABS(A1)', desc: 'Valor absoluto', snippet: '=ABS(' },
  { id: 'round', label: 'REDONDEAR', syntax: '=REDONDEAR(A1; 2)', desc: 'Redondea a N decimales', snippet: '=REDONDEAR(' },
  { id: 'if', label: 'SI', syntax: '=SI(A1>0; "OK"; "No")', desc: 'Condición lógica', snippet: '=SI(' },
  { id: 'custom', label: 'Escribir fórmula (=)', syntax: '=A1+B1', desc: 'Expresión libre con clics', snippet: '=' },
];

export interface EditorTableRibbonSectionProps {
  editor: Editor | null;
  sectionRef?: React.RefObject<HTMLDivElement | null>;
  onSaveTableAsTemplate?: () => void;
  onFocusFormulaBar?: () => void;
}

/**
 * Sección contextual de Tabla integrada directamente en la misma cinta de EditorToolbar.
 * Solo se muestra cuando el cursor está enfocado en una tabla.
 */
export const EditorTableRibbonSection: React.FC<EditorTableRibbonSectionProps> = ({
  editor,
  sectionRef,
  onSaveTableAsTemplate,
  onFocusFormulaBar: _onFocusFormulaBar,
}) => {
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const [colorCoords, setColorCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isStyleMenuOpen, setIsStyleMenuOpen] = useState(false);
  const [styleCoords, setStyleCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isMergeMenuOpen, setIsMergeMenuOpen] = useState(false);
  const [mergeCoords, setMergeCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isDeleteMenuOpen, setIsDeleteMenuOpen] = useState(false);
  const [deleteCoords, setDeleteCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isFxMenuOpen, setIsFxMenuOpen] = useState(false);
  const [fxCoords, setFxCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isNumFmtMenuOpen, setIsNumFmtMenuOpen] = useState(false);
  const [numFmtCoords, setNumFmtCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isCurrencyMenuOpen, setIsCurrencyMenuOpen] = useState(false);
  const [currencyCoords, setCurrencyCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const [isCopied, setIsCopied] = useState(false);

  const colorBtnRef = useRef<HTMLButtonElement>(null);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const styleBtnRef = useRef<HTMLButtonElement>(null);
  const styleMenuRef = useRef<HTMLDivElement>(null);
  const mergeBtnRef = useRef<HTMLButtonElement>(null);
  const mergeMenuRef = useRef<HTMLDivElement>(null);
  const deleteBtnRef = useRef<HTMLButtonElement>(null);
  const deleteMenuRef = useRef<HTMLDivElement>(null);
  const fxBtnRef = useRef<HTMLButtonElement>(null);
  const fxMenuRef = useRef<HTMLDivElement>(null);
  const numFmtBtnRef = useRef<HTMLButtonElement>(null);
  const numFmtMenuRef = useRef<HTMLDivElement>(null);
  const currencyBtnRef = useRef<HTMLButtonElement>(null);
  const currencyMenuRef = useRef<HTMLDivElement>(null);

  const computeCoords = (btn: HTMLButtonElement | null, popoverWidth: number) => {
    if (!btn) return { top: 0, left: 0 };
    const rect = btn.getBoundingClientRect();
    const margin = 10;
    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - margin) {
      left = window.innerWidth - popoverWidth - margin;
    }
    if (left < margin) left = margin;
    return { top: rect.bottom + 6, left };
  };

  const updateColorPosition = useCallback(() => setColorCoords(computeCoords(colorBtnRef.current, 196)), []);
  const updateStylePosition = useCallback(() => setStyleCoords(computeCoords(styleBtnRef.current, 250)), []);
  const updateMergePosition = useCallback(() => setMergeCoords(computeCoords(mergeBtnRef.current, 224)), []);
  const updateDeletePosition = useCallback(() => setDeleteCoords(computeCoords(deleteBtnRef.current, 210)), []);
  const updateFxPosition = useCallback(() => setFxCoords(computeCoords(fxBtnRef.current, 244)), []);
  const updateNumFmtPosition = useCallback(() => setNumFmtCoords(computeCoords(numFmtBtnRef.current, 236)), []);
  const updateCurrencyPosition = useCallback(() => setCurrencyCoords(computeCoords(currencyBtnRef.current, 210)), []);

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
        deleteMenuRef.current &&
        !deleteMenuRef.current.contains(target) &&
        deleteBtnRef.current &&
        !deleteBtnRef.current.contains(target)
      ) {
        setIsDeleteMenuOpen(false);
      }
      if (
        fxMenuRef.current &&
        !fxMenuRef.current.contains(target) &&
        fxBtnRef.current &&
        !fxBtnRef.current.contains(target)
      ) {
        setIsFxMenuOpen(false);
      }
      if (
        numFmtMenuRef.current &&
        !numFmtMenuRef.current.contains(target) &&
        numFmtBtnRef.current &&
        !numFmtBtnRef.current.contains(target)
      ) {
        setIsNumFmtMenuOpen(false);
      }
      if (
        currencyMenuRef.current &&
        !currencyMenuRef.current.contains(target) &&
        currencyBtnRef.current &&
        !currencyBtnRef.current.contains(target)
      ) {
        setIsCurrencyMenuOpen(false);
      }
    };

    if (
      isColorMenuOpen ||
      isStyleMenuOpen ||
      isMergeMenuOpen ||
      isDeleteMenuOpen ||
      isFxMenuOpen ||
      isNumFmtMenuOpen ||
      isCurrencyMenuOpen
    ) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [
    isColorMenuOpen,
    isStyleMenuOpen,
    isMergeMenuOpen,
    isDeleteMenuOpen,
    isFxMenuOpen,
    isNumFmtMenuOpen,
    isCurrencyMenuOpen,
  ]);

  useEffect(() => {
    const handleResizeOrScroll = () => {
      if (isColorMenuOpen) updateColorPosition();
      if (isStyleMenuOpen) updateStylePosition();
      if (isMergeMenuOpen) updateMergePosition();
      if (isDeleteMenuOpen) updateDeletePosition();
      if (isFxMenuOpen) updateFxPosition();
      if (isNumFmtMenuOpen) updateNumFmtPosition();
      if (isCurrencyMenuOpen) updateCurrencyPosition();
    };
    window.addEventListener('resize', handleResizeOrScroll, { passive: true });
    window.addEventListener('scroll', handleResizeOrScroll, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll);
    };
  }, [
    isColorMenuOpen,
    isStyleMenuOpen,
    isMergeMenuOpen,
    isDeleteMenuOpen,
    isFxMenuOpen,
    isNumFmtMenuOpen,
    isCurrencyMenuOpen,
    updateColorPosition,
    updateStylePosition,
    updateMergePosition,
    updateDeletePosition,
    updateFxPosition,
    updateNumFmtPosition,
    updateCurrencyPosition,
  ]);

  if (!editor) return null;

  const closeAllMenus = () => {
    setIsColorMenuOpen(false);
    setIsStyleMenuOpen(false);
    setIsMergeMenuOpen(false);
    setIsDeleteMenuOpen(false);
    setIsFxMenuOpen(false);
    setIsNumFmtMenuOpen(false);
    setIsCurrencyMenuOpen(false);
  };

  const activeNumFmt = getActiveCellNumberFormat(editor);
  const activeNumFmtMeta =
    NUMBER_FORMAT_OPTIONS.find((opt) => opt.id === activeNumFmt.format) || NUMBER_FORMAT_OPTIONS[0];

  const currentTableAttrs = (() => {
    try {
      const tableParent = findParentNode((node) => node.type.name === 'table')(editor.state.selection);
      if (tableParent?.node?.attrs) {
        return {
          tableStyle: (tableParent.node.attrs.tableStyle || 'default') as string,
          borderColor: (tableParent.node.attrs.borderColor || null) as string | null,
          tableAlign: (tableParent.node.attrs.tableAlign || 'left') as 'left' | 'center' | 'right',
        };
      }
    } catch {
      // ignore
    }
    return { tableStyle: 'default', borderColor: null, tableAlign: 'left' as 'left' | 'center' | 'right' };
  })();

  const setTableAttr = (key: 'tableStyle' | 'borderColor' | 'tableAlign', value: string | null) => {
    try {
      const tableParent = findParentNode((node) => node.type.name === 'table')(editor.state.selection);
      if (!tableParent) return;
      const { tr } = editor.state;
      tr.setNodeMarkup(tableParent.pos, undefined, {
        ...tableParent.node.attrs,
        [key]: value,
      });
      editor.view.dispatch(tr);
    } catch {
      // ignore
    }
  };

  const tableInfo = getTableSelectionInfo(editor);
  const selectedCellCount = tableInfo.colspan * tableInfo.rowspan;

  const handleApplyFormula = (presetId: string, snippet: string) => {
    let initial = snippet;
    if (presetId === 'sum') {
      const smartRange = getSmartAutoSumRange(editor);
      if (smartRange) {
        initial = `=SUMA(${smartRange})`;
      }
    }
    closeAllMenus();
    startCellFormulaEdit(editor, initial, 'cell');
  };

  const handleCopyTable = async () => {
    const ok = await copyTableToClipboard(editor);
    if (ok) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const ribbonBtn = (
    isActive: boolean,
    onClick: () => void,
    icon: React.ReactNode,
    label: string,
    title: string,
    disabled = false,
    btnRef?: React.RefObject<HTMLButtonElement | null>
  ) => (
    <button
      ref={btnRef}
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'h-6 px-2 rounded-md transition-colors flex items-center gap-1 cursor-pointer shrink-0 text-[11px] font-medium disabled:opacity-35 disabled:pointer-events-none',
        isActive
          ? 'bg-accent/15 text-accent font-semibold'
          : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
      )}
    >
      {icon}
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );

  const iconBtn = (
    isActive: boolean,
    onClick: () => void,
    icon: React.ReactNode,
    title: string
  ) => (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      title={title}
      className={cn(
        'h-5 w-5 rounded transition-colors flex items-center justify-center cursor-pointer shrink-0',
        isActive
          ? 'bg-accent text-white dark:text-black shadow-2xs'
          : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
      )}
    >
      {icon}
    </button>
  );

  return (
    <>
      <div
        ref={sectionRef}
        className="flex items-stretch ml-2 pl-2 pr-2.5 py-0.5 rounded-lg bg-accent/[0.06] border border-accent/25 shrink-0 animate-veyra-ribbon-in-right"
      >
        {/* Indicativo visual contextual de Tabla */}
        <div className="flex flex-col items-center justify-center gap-1 pr-2.5 mr-2 border-r border-accent/25 shrink-0">
          <TableIcon className="w-3.5 h-3.5 text-accent" />
          <span className="text-[9px] font-bold tracking-wider uppercase text-accent leading-none">
            Tabla
          </span>
        </div>

        {/* Grupo 1: Filas y Columnas (claro estilo Word) */}
        <div className="flex flex-col justify-between shrink-0 pr-2.5">
          <div className="flex-1 flex items-center gap-1.5">
            <div className="flex flex-col justify-center gap-0.5">
              <div className="flex items-center gap-0.5">
                {ribbonBtn(
                  false,
                  () => editor.chain().focus().addRowBefore().run(),
                  <ArrowUp className="w-3 h-3 text-accent shrink-0" />,
                  '+ Fila arriba',
                  'Insertar fila encima'
                )}
                {ribbonBtn(
                  false,
                  () => editor.chain().focus().addRowAfter().run(),
                  <ArrowDown className="w-3 h-3 text-accent shrink-0" />,
                  '+ Fila abajo',
                  'Insertar fila debajo (Ctrl+Enter)'
                )}
              </div>
              <div className="flex items-center gap-0.5">
                {ribbonBtn(
                  false,
                  () => editor.chain().focus().addColumnBefore().run(),
                  <ArrowLeft className="w-3 h-3 text-accent shrink-0" />,
                  '+ Col. izq.',
                  'Insertar columna a la izquierda'
                )}
                {ribbonBtn(
                  false,
                  () => editor.chain().focus().addColumnAfter().run(),
                  <ArrowRight className="w-3 h-3 text-accent shrink-0" />,
                  '+ Col. der.',
                  'Insertar columna a la derecha'
                )}
              </div>
            </div>

            <button
              ref={deleteBtnRef}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const next = !isDeleteMenuOpen;
                closeAllMenus();
                if (next) {
                  updateDeletePosition();
                  setIsDeleteMenuOpen(true);
                }
              }}
              title="Eliminar fila, columna o tabla completa"
              className={cn(
                'h-[48px] px-2 rounded-md transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0',
                isDeleteMenuOpen
                  ? 'bg-rose-500/15 text-rose-500 font-semibold'
                  : 'text-veyra-muted hover:text-rose-500 hover:bg-rose-500/10'
              )}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="text-[10px] font-medium leading-none flex items-center gap-0.5">
                Eliminar
                <ChevronDown className="w-2.5 h-2.5 opacity-75" />
              </span>
            </button>
          </div>
          <div className="text-[10px] leading-none text-veyra-muted/80 font-medium text-center pt-1 tracking-tight">
            Filas y columnas
          </div>
        </div>

        <div className="w-[1px] self-stretch my-1 bg-accent/20 shrink-0" />

        {/* Grupo 2: Celdas */}
        <div className="flex flex-col justify-between shrink-0 px-2.5">
          <div className="flex-1 flex flex-col justify-center gap-0.5">
            {tableInfo.canMergeSelection ? (
              <button
                ref={mergeBtnRef}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  editor.chain().focus().mergeCells().run();
                  setIsMergeMenuOpen(false);
                }}
                title={`Combinar las ${selectedCellCount} celdas seleccionadas`}
                className="h-6 px-2 rounded-md text-[11px] font-semibold bg-accent text-white dark:text-black hover:opacity-90 flex items-center gap-1.5 cursor-pointer transition-opacity shrink-0"
              >
                <Combine className="w-3.5 h-3.5" />
                <span>Combinar ({selectedCellCount})</span>
              </button>
            ) : (
              <button
                ref={mergeBtnRef}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const next = !isMergeMenuOpen;
                  closeAllMenus();
                  if (next) {
                    updateMergePosition();
                    setIsMergeMenuOpen(true);
                  }
                }}
                title="Combinar con celda adyacente"
                className={cn(
                  'h-6 px-2 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer shrink-0',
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

            {ribbonBtn(
              false,
              () => editor.chain().focus().splitCell().run(),
              <Split className="w-3.5 h-3.5" />,
              'Dividir celda',
              tableInfo.canSplit
                ? 'Dividir celda combinada'
                : 'Solo disponible en celdas combinadas',
              !tableInfo.canSplit
            )}
          </div>
          <div className="text-[10px] leading-none text-veyra-muted/80 font-medium text-center pt-1 tracking-tight">
            Celdas
          </div>
        </div>

        <div className="w-[1px] self-stretch my-1 bg-accent/20 shrink-0" />

        {/* Grupo 3: Diseño */}
        <div className="flex flex-col justify-between shrink-0 px-2.5">
          <div className="flex-1 flex flex-col justify-center gap-0.5">
            <div className="flex items-center gap-0.5">
              {ribbonBtn(
                isColorMenuOpen,
                () => {
                  const next = !isColorMenuOpen;
                  closeAllMenus();
                  if (next) {
                    updateColorPosition();
                    setIsColorMenuOpen(true);
                  }
                },
                <Palette className="w-3.5 h-3.5" />,
                'Fondo',
                'Color de fondo de celda',
                false,
                colorBtnRef
              )}
              {ribbonBtn(
                isStyleMenuOpen,
                () => {
                  const next = !isStyleMenuOpen;
                  closeAllMenus();
                  if (next) {
                    updateStylePosition();
                    setIsStyleMenuOpen(true);
                  }
                },
                <TableProperties className="w-3.5 h-3.5 text-accent" />,
                'Estilo',
                'Estilo visual y bordes de tabla',
                false,
                styleBtnRef
              )}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().toggleHeaderRow().run()}
                title="Alternar fila de cabecera (TH)"
                className={cn(
                  'h-6 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer shrink-0',
                  editor.isActive('tableHeader')
                    ? 'bg-accent/15 text-accent'
                    : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
                )}
              >
                Cabecera
              </button>
            </div>

            <div className="flex items-center gap-2 px-1">
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-veyra-muted font-medium">Tabla:</span>
                <div className="inline-flex items-center gap-0.5 bg-black/5 dark:bg-white/5 rounded-md p-0.5">
                  {iconBtn(
                    currentTableAttrs.tableAlign === 'left',
                    () => setTableAttr('tableAlign', 'left'),
                    <AlignLeft className="w-3 h-3" />,
                    'Alinear tabla a la izquierda'
                  )}
                  {iconBtn(
                    currentTableAttrs.tableAlign === 'center',
                    () => setTableAttr('tableAlign', 'center'),
                    <AlignCenter className="w-3 h-3" />,
                    'Centrar tabla en la hoja'
                  )}
                  {iconBtn(
                    currentTableAttrs.tableAlign === 'right',
                    () => setTableAttr('tableAlign', 'right'),
                    <AlignRight className="w-3 h-3" />,
                    'Alinear tabla a la derecha'
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-[10px] text-veyra-muted font-medium">Texto:</span>
                <div className="inline-flex items-center gap-0.5 bg-black/5 dark:bg-white/5 rounded-md p-0.5">
                  {iconBtn(
                    editor.isActive({ textAlign: 'left' }),
                    () => editor.chain().focus().setTextAlign('left').run(),
                    <AlignLeft className="w-3 h-3" />,
                    'Alinear texto de celda a la izquierda'
                  )}
                  {iconBtn(
                    editor.isActive({ textAlign: 'center' }),
                    () => editor.chain().focus().setTextAlign('center').run(),
                    <AlignCenter className="w-3 h-3" />,
                    'Centrar texto de celda'
                  )}
                  {iconBtn(
                    editor.isActive({ textAlign: 'right' }),
                    () => editor.chain().focus().setTextAlign('right').run(),
                    <AlignRight className="w-3 h-3" />,
                    'Alinear texto de celda a la derecha'
                  )}
                  {iconBtn(
                    editor.isActive({ textAlign: 'justify' }),
                    () => editor.chain().focus().setTextAlign('justify').run(),
                    <AlignJustify className="w-3 h-3" />,
                    'Justificar texto de celda'
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="text-[10px] leading-none text-veyra-muted/80 font-medium text-center pt-1 tracking-tight">
            Diseño
          </div>
        </div>

        <div className="w-[1px] self-stretch my-1 bg-accent/20 shrink-0" />

        {/* Grupo 4: Fórmulas */}
        <div className="flex flex-col justify-between shrink-0 px-2.5">
          <div className="flex-1 flex flex-col justify-center gap-0.5">
            <div className="flex items-center gap-0.5">
              {ribbonBtn(
                false,
                () => handleApplyFormula('sum', '=SUMA('),
                <span className="font-serif font-bold text-accent text-xs leading-none">Σ</span>,
                'Suma',
                'Insertar =SUMA(...) (detecta números arriba o a la izquierda)'
              )}
              {ribbonBtn(
                false,
                () => handleApplyFormula('avg', '=PROMEDIO('),
                <span className="font-mono text-[10px] text-accent font-bold">x̄</span>,
                'Promedio',
                'Insertar =PROMEDIO(...)'
              )}
            </div>
            <div className="flex items-center gap-0.5">
              {ribbonBtn(
                false,
                () => handleApplyFormula('sub', '=RESTA('),
                <span className="font-mono text-[11px] text-accent font-bold">−</span>,
                'Resta',
                'Insertar =RESTA(A1, B1)'
              )}
              <button
                ref={fxBtnRef}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const next = !isFxMenuOpen;
                  closeAllMenus();
                  if (next) {
                    updateFxPosition();
                    setIsFxMenuOpen(true);
                  }
                }}
                title="Más funciones (MIN, MAX, CONTAR, SI, fórmula libre)"
                className={cn(
                  'h-6 px-2 rounded-md transition-colors cursor-pointer flex items-center gap-1 shrink-0 text-[11px] font-medium',
                  isFxMenuOpen
                    ? 'bg-accent/15 text-accent font-semibold'
                    : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
                )}
              >
                <span className="font-serif italic font-semibold text-accent">fx</span>
                <span>Más</span>
                <ChevronDown
                  className={cn(
                    'w-3 h-3 opacity-70 transition-transform duration-150',
                    isFxMenuOpen && 'rotate-180'
                  )}
                />
              </button>
            </div>
          </div>
          <div className="text-[10px] leading-none text-veyra-muted/80 font-medium text-center pt-1 tracking-tight">
            Fórmulas
          </div>
        </div>

        <div className="w-[1px] self-stretch my-1 bg-accent/20 shrink-0" />

        {/* Grupo 4b: Número (Formatos tipo Excel) */}
        <div className="flex flex-col justify-between shrink-0 px-2.5">
          <div className="flex-1 flex flex-col justify-center gap-0.5">
            <button
              ref={numFmtBtnRef}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const next = !isNumFmtMenuOpen;
                closeAllMenus();
                if (next) {
                  updateNumFmtPosition();
                  setIsNumFmtMenuOpen(true);
                }
              }}
              title="Formato de número de las celdas seleccionadas"
              className={cn(
                'h-6 px-2 rounded-md border transition-colors cursor-pointer flex items-center justify-between gap-2 min-w-[126px] text-[11px] font-medium',
                isNumFmtMenuOpen
                  ? 'bg-accent/15 border-accent/40 text-accent'
                  : 'bg-black/5 dark:bg-white/5 border-veyra-border/70 text-veyra-text hover:bg-black/10 dark:hover:bg-white/10'
              )}
            >
              <span className="truncate">{activeNumFmtMeta.label}</span>
              <ChevronDown
                className={cn(
                  'w-3 h-3 opacity-70 shrink-0 transition-transform duration-150',
                  isNumFmtMenuOpen && 'rotate-180'
                )}
              />
            </button>

            <div className="flex items-center gap-0.5">
              <div className="inline-flex items-center">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    applyNumberFormatToSelection(editor, {
                      format: 'currency',
                      currencySymbol: activeNumFmt.currencySymbol || '$',
                    })
                  }
                  title={`Formato de moneda (${activeNumFmt.currencySymbol || '$'})`}
                  className={cn(
                    'h-6 px-1.5 rounded-l-md transition-colors cursor-pointer flex items-center justify-center text-[11.5px] font-semibold',
                    activeNumFmt.format === 'currency' || activeNumFmt.format === 'accounting'
                      ? 'bg-accent/15 text-accent'
                      : 'text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5'
                  )}
                >
                  {activeNumFmt.currencySymbol || '$'}
                </button>
                <button
                  ref={currencyBtnRef}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const next = !isCurrencyMenuOpen;
                    closeAllMenus();
                    if (next) {
                      updateCurrencyPosition();
                      setIsCurrencyMenuOpen(true);
                    }
                  }}
                  title="Elegir símbolo de moneda"
                  className="h-6 px-0.5 rounded-r-md text-veyra-muted hover:text-veyra-text hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center"
                >
                  <ChevronDown className="w-2.5 h-2.5" />
                </button>
              </div>

              {iconBtn(
                activeNumFmt.format === 'percent',
                () => applyNumberFormatToSelection(editor, { format: 'percent' }),
                <span className="text-[11px] font-semibold leading-none">%</span>,
                'Estilo porcentual'
              )}
              {iconBtn(
                activeNumFmt.format === 'number',
                () => applyNumberFormatToSelection(editor, { format: 'number' }),
                <span className="text-[10px] font-mono font-semibold leading-none">000</span>,
                'Estilo millares / número (1,234.50)'
              )}

              <div className="w-[1px] h-3.5 bg-veyra-border mx-0.5 shrink-0" />

              {iconBtn(
                false,
                () => adjustNumberDecimalsInSelection(editor, 1),
                <span className="text-[9.5px] font-mono font-semibold leading-none">←.0</span>,
                'Aumentar decimales'
              )}
              {iconBtn(
                false,
                () => adjustNumberDecimalsInSelection(editor, -1),
                <span className="text-[9.5px] font-mono font-semibold leading-none">.0→</span>,
                'Disminuir decimales'
              )}
            </div>
          </div>
          <div className="text-[10px] leading-none text-veyra-muted/80 font-medium text-center pt-1 tracking-tight">
            Número
          </div>
        </div>

        <div className="w-[1px] self-stretch my-1 bg-accent/20 shrink-0" />

        {/* Grupo 5: Acciones */}
        <div className="flex flex-col justify-between shrink-0 pl-2.5">
          <div className="flex-1 flex flex-col justify-center gap-0.5">
            <div className="flex items-center gap-0.5">
              {ribbonBtn(
                isCopied,
                handleCopyTable,
                isCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                ),
                isCopied ? 'Copiada' : 'Copiar',
                'Copiar tabla completa al portapapeles'
              )}
              {ribbonBtn(
                false,
                () => duplicateTable(editor),
                <CopyPlus className="w-3.5 h-3.5" />,
                'Duplicar',
                'Duplicar tabla debajo'
              )}
            </div>
            {onSaveTableAsTemplate && (
              <div className="flex items-center">
                {ribbonBtn(
                  false,
                  onSaveTableAsTemplate,
                  <BookmarkPlus className="w-3.5 h-3.5 text-accent" />,
                  'Guardar plantilla',
                  'Guardar esta tabla como plantilla reutilizable'
                )}
              </div>
            )}
          </div>
          <div className="text-[10px] leading-none text-veyra-muted/80 font-medium text-center pt-1 tracking-tight">
            Acciones
          </div>
        </div>
      </div>

      {/* Popover: Eliminar fila / columna / tabla */}
      {isDeleteMenuOpen &&
        createPortal(
          <div
            ref={deleteMenuRef}
            style={{ position: 'fixed', top: `${deleteCoords.top}px`, left: `${deleteCoords.left}px`, zIndex: 9999 }}
            className="p-1.5 w-[210px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-0.5 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().deleteRow().run();
                setIsDeleteMenuOpen(false);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-left cursor-pointer"
            >
              <Rows className="w-3.5 h-3.5 text-veyra-muted" />
              <span>Eliminar fila actual</span>
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().deleteColumn().run();
                setIsDeleteMenuOpen(false);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-left cursor-pointer"
            >
              <Columns className="w-3.5 h-3.5 text-veyra-muted" />
              <span>Eliminar columna actual</span>
            </button>
            <div className="h-[1px] bg-veyra-border my-1" />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().deleteTable().run();
                setIsDeleteMenuOpen(false);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 font-medium text-left cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Eliminar tabla completa</span>
            </button>
          </div>,
          document.body
        )}

      {/* Popover: Combinar celdas */}
      {isMergeMenuOpen &&
        createPortal(
          <div
            ref={mergeMenuRef}
            style={{ position: 'fixed', top: `${mergeCoords.top}px`, left: `${mergeCoords.left}px`, zIndex: 9999 }}
            className="p-2 w-[224px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-1 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold text-accent uppercase tracking-wider">
              Combinar celdas
            </div>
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
              <span className="text-[10px] text-veyra-muted font-mono">Col</span>
            </button>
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
          </div>,
          document.body
        )}

      {/* Popover: Fondo de celda */}
      {isColorMenuOpen &&
        createPortal(
          <div
            ref={colorMenuRef}
            style={{ position: 'fixed', top: `${colorCoords.top}px`, left: `${colorCoords.left}px`, zIndex: 9999 }}
            className="p-2 w-[196px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-1.5 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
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
                  onClick={() => {
                    editor.chain().focus().setCellAttribute('backgroundColor', item.value).run();
                    setIsColorMenuOpen(false);
                  }}
                  title={item.label}
                  className={cn(
                    'w-8 h-8 rounded-lg border border-veyra-border flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer',
                    item.bgClass
                  )}
                >
                  {item.value === null && <div className="w-4 h-[1.5px] bg-rose-500 rotate-45" />}
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}

      {/* Popover: Estilo de tabla y bordes */}
      {isStyleMenuOpen &&
        createPortal(
          <div
            ref={styleMenuRef}
            style={{ position: 'fixed', top: `${styleCoords.top}px`, left: `${styleCoords.left}px`, zIndex: 9999 }}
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
                      onClick={() => setTableAttr('tableStyle', preset.id)}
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
                      onClick={() => setTableAttr('borderColor', border.value)}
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

      {/* Popover: Más funciones (fx) */}
      {isFxMenuOpen &&
        createPortal(
          <div
            ref={fxMenuRef}
            style={{ position: 'fixed', top: `${fxCoords.top}px`, left: `${fxCoords.left}px`, zIndex: 9999 }}
            className="p-2 w-[244px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-1 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold text-accent uppercase tracking-wider">
              Más funciones
            </div>
            <div className="space-y-0.5 max-h-[260px] overflow-y-auto pr-0.5">
              {EXTRA_FORMULAS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleApplyFormula(preset.id, preset.snippet)}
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
                  <code className="text-[10px] font-mono text-accent ml-2 shrink-0">{preset.syntax}</code>
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}

      {/* Popover: Selector de Formato de Número */}
      {isNumFmtMenuOpen &&
        createPortal(
          <div
            ref={numFmtMenuRef}
            style={{ position: 'fixed', top: `${numFmtCoords.top}px`, left: `${numFmtCoords.left}px`, zIndex: 9999 }}
            className="p-1.5 w-[236px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-0.5 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold text-accent uppercase tracking-wider">
              Formato de número
            </div>
            <div className="max-h-[290px] overflow-y-auto space-y-0.5 pr-0.5">
              {NUMBER_FORMAT_OPTIONS.map((opt) => {
                const isSelected = activeNumFmt.format === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      applyNumberFormatToSelection(editor, {
                        format: opt.id,
                        currencySymbol:
                          opt.id === 'currency' || opt.id === 'accounting'
                            ? activeNumFmt.currencySymbol || '$'
                            : activeNumFmt.currencySymbol,
                      });
                      setIsNumFmtMenuOpen(false);
                    }}
                    className={cn(
                      'w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg transition-colors text-left cursor-pointer',
                      isSelected
                        ? 'bg-accent/15 text-accent'
                        : 'hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200'
                    )}
                  >
                    <span className="w-6 text-center font-mono text-[11px] font-bold opacity-80 shrink-0">
                      {opt.iconText}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-semibold leading-tight">{opt.label}</div>
                      <div className="text-[10px] text-slate-500 dark:text-zinc-400 leading-tight mt-0.5 truncate">
                        {opt.example}
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-accent" />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}

      {/* Popover: Símbolos de Moneda */}
      {isCurrencyMenuOpen &&
        createPortal(
          <div
            ref={currencyMenuRef}
            style={{ position: 'fixed', top: `${currencyCoords.top}px`, left: `${currencyCoords.left}px`, zIndex: 9999 }}
            className="p-1.5 w-[210px] rounded-xl bg-white dark:bg-[#18181b] border border-slate-200 dark:border-zinc-800 shadow-xl text-xs space-y-0.5 text-slate-800 dark:text-zinc-100 select-none animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold text-accent uppercase tracking-wider">
              Moneda
            </div>
            {CURRENCY_PRESETS.map((cur) => {
              const isSelected =
                (activeNumFmt.format === 'currency' || activeNumFmt.format === 'accounting') &&
                (activeNumFmt.currencySymbol || '$') === cur.symbol;
              return (
                <button
                  key={cur.symbol}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    applyNumberFormatToSelection(editor, {
                      format: activeNumFmt.format === 'accounting' ? 'accounting' : 'currency',
                      currencySymbol: cur.symbol,
                    });
                    setIsCurrencyMenuOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between px-2 py-1.5 rounded-lg transition-colors text-left cursor-pointer',
                    isSelected
                      ? 'bg-accent/15 text-accent font-semibold'
                      : 'hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200'
                  )}
                >
                  <span className="text-[11.5px]">{cur.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-accent" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
};

export interface TableFormulaBarProps {
  editor: Editor | null;
  formulaState: TableFormulaPluginState | null;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

/**
 * Barra de fórmulas fija estilo Excel integrada debajo del ribbon del editor.
 */
export const TableFormulaBar: React.FC<TableFormulaBarProps> = ({
  editor,
  formulaState,
  inputRef,
}) => {
  const localRef = useRef<HTMLInputElement>(null);
  const resolvedRef = inputRef ?? localRef;

  if (!editor) return null;

  const activeEditing = formulaState?.editing ?? null;
  const activeCoord = activeEditing?.cellCoord ?? formulaState?.activeCellCoord ?? null;

  let activeCellText = '';
  if (!activeEditing && !formulaState?.activeCellFormula) {
    const { $from } = editor.state.selection;
    for (let d = $from.depth; d > 0; d--) {
      const node = $from.node(d);
      if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') {
        activeCellText = node.textContent.replace(/\s+/g, ' ').trim();
        break;
      }
    }
  }

  const activeValue = activeEditing
    ? activeEditing.draftFormula
    : formulaState?.activeCellFormula || activeCellText;

  const livePreview =
    activeEditing && activeValue.trim().startsWith('=')
      ? previewFormulaInActiveTable(editor, activeValue)
      : null;

  return (
    <div className="h-8 px-2.5 sm:px-3 border-b border-veyra-border bg-veyra-canvas/85 dark:bg-[#111215] flex items-center gap-2 text-xs shrink-0">
      {activeCoord && (
        <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent font-mono text-[11px] font-bold shrink-0">
          {activeCoord}
        </span>
      )}
      <span className="font-serif italic font-semibold text-veyra-muted text-xs shrink-0 select-none">
        fx
      </span>
      <input
        ref={resolvedRef}
        data-formula-bar-input="true"
        type="text"
        value={activeValue}
        placeholder="Escribe =SUM(A1:A5) o haz clic en celdas para calcular..."
        onFocus={() => {
          if (!activeEditing) {
            startCellFormulaEdit(
              editor,
              formulaState?.activeCellFormula || activeCellText || '=',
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
        className="flex-1 min-w-0 bg-transparent font-mono text-[11.5px] text-veyra-text placeholder:text-veyra-subtle outline-none"
      />

      {livePreview !== null && (
        <span
          className={cn(
            'px-1.5 py-0.5 rounded font-mono text-[10.5px] font-semibold shrink-0 max-w-[140px] truncate',
            livePreview.startsWith('#')
              ? 'bg-rose-500/15 text-rose-500'
              : 'bg-veyra-elevated text-veyra-text'
          )}
          title={`Vista previa: ${livePreview}`}
        >
          = {livePreview}
        </span>
      )}

      {activeEditing && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              commitCellFormula(editor, resolvedRef.current?.value);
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
  );
};
