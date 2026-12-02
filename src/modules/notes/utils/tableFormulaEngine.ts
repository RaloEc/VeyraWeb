/**
 * Motor seguro de evaluación de fórmulas tipo Excel para tablas de notas.
 * Soporta coordenadas (A1, AA12), rangos (A1:B5), operadores aritméticos/lógicos,
 * funciones en inglés y español, y detección de ciclos sin usar eval().
 */

export interface CellCoord {
  row: number;
  col: number;
}

export interface FormulaReferenceSpan {
  raw: string;
  cells: CellCoord[];
  colorIndex: number;
}

export interface TableGridCellInput {
  row: number;
  col: number;
  text: string;
  formula?: string | null;
}

export type FormulaErrorCode = '#DIV/0!' | '#REF!' | '#CIRCULAR!' | '#NAME?' | '#ERROR!';

const ERROR_CODES = new Set<string>(['#DIV/0!', '#REF!', '#CIRCULAR!', '#NAME?', '#ERROR!']);

export function isFormulaError(value: string): value is FormulaErrorCode {
  return ERROR_CODES.has(value);
}

/**
 * Convierte índice de columna base 0 a letra(s) de Excel: 0 -> "A", 25 -> "Z", 26 -> "AA".
 */
export function colIndexToLetter(col: number): string {
  if (!Number.isInteger(col) || col < 0) return '';
  let n = col;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

/**
 * Convierte letras de columna a índice base 0 (case-insensitive): "A" -> 0, "AA" -> 26.
 */
export function letterToColIndex(letters: string): number {
  const clean = letters.trim().toUpperCase();
  if (!/^[A-Z]+$/.test(clean)) return -1;
  let col = 0;
  for (let i = 0; i < clean.length; i++) {
    col = col * 26 + (clean.charCodeAt(i) - 64);
  }
  return col - 1;
}

/**
 * Convierte coordenadas base 0 (row, col) a referencia tipo "A1".
 */
export function coordsToCellRef(row: number, col: number): string {
  const colLetter = colIndexToLetter(col);
  if (!colLetter || !Number.isInteger(row) || row < 0) return '';
  return `${colLetter}${row + 1}`;
}

/**
 * Parsea una referencia tipo "A1" o "$B$12" a coordenadas base 0.
 */
export function parseCellRef(ref: string): CellCoord | null {
  const match = ref.trim().match(/^\$?([A-Za-z]{1,3})\$?([1-9]\d*)$/);
  if (!match) return null;
  const col = letterToColIndex(match[1]);
  const row = Number.parseInt(match[2], 10) - 1;
  if (col < 0 || row < 0 || !Number.isFinite(row)) return null;
  return { row, col };
}

/**
 * Expande un rango entre dos referencias (inclusivo), normalizando rangos invertidos.
 */
export function expandRange(startRef: string, endRef: string): CellCoord[] {
  const start = parseCellRef(startRef);
  const end = parseCellRef(endRef);
  if (!start || !end) return [];

  const minRow = Math.min(start.row, end.row);
  const maxRow = Math.max(start.row, end.row);
  const minCol = Math.min(start.col, end.col);
  const maxCol = Math.max(start.col, end.col);

  // Límite de seguridad contra rangos absurdamente grandes
  if ((maxRow - minRow + 1) * (maxCol - minCol + 1) > 10000) {
    return [];
  }

  const cells: CellCoord[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      cells.push({ row: r, col: c });
    }
  }
  return cells;
}

/**
 * Extrae referencias y rangos de una fórmula para resaltado visual con colores cíclicos 0..5.
 * Ignora el contenido dentro de comillas.
 */
export function extractFormulaReferences(formula: string): FormulaReferenceSpan[] {
  if (!formula || !formula.trim().startsWith('=')) return [];

  // Reemplazar strings entre comillas por espacios de la misma longitud para ignorarlos
  const masked = formula.replace(/"(?:[^"\\]|\\.)*"/g, (m) => ' '.repeat(m.length));

  const refOrRangeRegex = /\$?[A-Za-z]{1,3}\$?[1-9]\d*(?:\s*:\s*\$?[A-Za-z]{1,3}\$?[1-9]\d*)?/g;
  const spans: FormulaReferenceSpan[] = [];
  const seenColorByRaw = new Map<string, number>();
  let nextColor = 0;

  let match: RegExpExecArray | null;
  while ((match = refOrRangeRegex.exec(masked)) !== null) {
    const raw = match[0].replace(/\s+/g, '');
    const charBefore = match.index > 0 ? masked[match.index - 1] : '';
    const charAfter = masked[match.index + match[0].length] || '';

    // Evitar confundir nombres de funciones o identificadores pegados (ej. LOG10 o F2X)
    if (/[A-Za-z0-9_]/.test(charBefore) || /[A-Za-z0-9_(]/.test(charAfter)) {
      continue;
    }

    let cells: CellCoord[] = [];
    if (raw.includes(':')) {
      const [startRef, endRef] = raw.split(':');
      cells = expandRange(startRef, endRef);
    } else {
      const single = parseCellRef(raw);
      if (single) cells = [single];
    }

    if (cells.length === 0) continue;

    const normalizedKey = raw.toUpperCase();
    let colorIndex = seenColorByRaw.get(normalizedKey);
    if (colorIndex === undefined) {
      colorIndex = nextColor % 6;
      nextColor++;
      seenColorByRaw.set(normalizedKey, colorIndex);
    }

    spans.push({
      raw,
      cells,
      colorIndex,
    });
  }

  return spans;
}

/**
 * Parsea texto de celda a número soportando monedas, espacios, porcentajes,
 * formato US (1,234.56) y formato ES/EU (1.234,56 o 12,5).
 */
export function parseCellNumericValue(text: string): number | null {
  if (typeof text !== 'string') return null;
  let cleaned = text.trim();
  if (!cleaned) return null;

  // Errores de fórmula o textos no numéricos
  if (isFormulaError(cleaned)) return null;

  let isPercent = false;
  if (cleaned.endsWith('%')) {
    isPercent = true;
    cleaned = cleaned.slice(0, -1).trim();
  }

  // Quitar símbolos de moneda y espacios separadores
  cleaned = cleaned.replace(/[$€£¥₡₲Bs\s]/gi, '');
  if (!cleaned) return null;

  // Paréntesis contables negativos: (123.45) -> -123.45
  let isNegativeParen = false;
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    isNegativeParen = true;
    cleaned = cleaned.slice(1, -1).trim();
  }

  // Solo permitir dígitos, signos, puntos y comas
  if (!/^[+-]?[\d.,]+$/.test(cleaned)) {
    return null;
  }

  const sign = cleaned.startsWith('-') ? -1 : 1;
  const unsigned = cleaned.replace(/^[+-]/, '');
  if (!/\d/.test(unsigned)) return null;

  const hasDot = unsigned.includes('.');
  const hasComma = unsigned.includes(',');

  let normalized = unsigned;

  if (hasDot && hasComma) {
    // El último separador define el decimal
    const lastDot = unsigned.lastIndexOf('.');
    const lastComma = unsigned.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Formato ES/EU: 1.234,56
      normalized = unsigned.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato US: 1,234.56
      normalized = unsigned.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    const parts = unsigned.split(',');
    if (parts.length > 2) {
      // Múltiples comas -> separador de miles: 1,234,567
      if (parts.slice(1).every((p) => p.length === 3)) {
        normalized = parts.join('');
      } else {
        return null;
      }
    } else {
      // Una sola coma: si tiene exactamente 3 dígitos después y parte entera <= 3 dígitos no nulos?
      // En español/Excel "12,5" o "12,50" o "1,500" -> si son 3 dígitos tras coma y parte entera >=1, en locales ambiguos suele ser miles solo si >3 o decimal.
      // Regla práctica: si parte decimal !== 3 dígitos -> decimal; si es 3 dígitos y parte entera es "0" -> decimal; si es 3 dígitos (ej. "1,200") -> miles si len(parts[0]) <= 3? En notas en español, "1,5" o "12,25" es común y "1,000" puede ser miles.
      const [intPart, decPart] = parts;
      if (decPart.length === 3 && intPart !== '0' && intPart.length >= 1 && intPart.length <= 3) {
        normalized = `${intPart}${decPart}`;
      } else {
        normalized = `${intPart}.${decPart}`;
      }
    }
  } else if (hasDot && !hasComma) {
    const parts = unsigned.split('.');
    if (parts.length > 2) {
      // Múltiples puntos -> separador de miles ES: 1.234.567
      if (parts.slice(1).every((p) => p.length === 3)) {
        normalized = parts.join('');
      } else {
        return null;
      }
    } else {
      // Un solo punto: estándar decimal (12.5, 1.234 -> 1.234 o 1234? En JS/Excel estándar un punto es decimal)
      normalized = unsigned;
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;

  let result = num * sign;
  if (isNegativeParen) result = -Math.abs(result);
  if (isPercent) result = result / 100;
  return Object.is(result, -0) ? 0 : result;
}

/**
 * Formatea un resultado numérico eliminando ruido de punto flotante (ej. 0.30000000000000004).
 */
export function formatFormulaResult(val: number | string | boolean): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'boolean') return val ? 'VERDADERO' : 'FALSO';
  if (!Number.isFinite(val)) return '#ERROR!';

  const rounded = Number(val.toPrecision(12));
  const clean = Object.is(rounded, -0) ? 0 : rounded;
  return String(clean);
}

/**
 * Cierra paréntesis faltantes al confirmar una fórmula con Enter.
 */
export function autoCloseParentheses(formula: string): string {
  const trimmed = formula.trim();
  if (!trimmed.startsWith('=')) return trimmed;

  let balance = 0;
  let inQuotes = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '"' && (i === 0 || trimmed[i - 1] !== '\\')) {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch === '(') balance++;
    else if (ch === ')' && balance > 0) balance--;
  }

  return balance > 0 ? `${trimmed}${')'.repeat(balance)}` : trimmed;
}

/**
 * Indica si en la posición actual del cursor corresponde insertar una nueva referencia de celda al hacer clic.
 */
export function canInsertCellReferenceAtCursor(textBeforeCursor: string): boolean {
  const trimmed = textBeforeCursor.trimEnd();
  if (!trimmed) return false;
  const lastChar = trimmed[trimmed.length - 1];
  return ['=', '+', '-', '*', '/', '^', '(', ',', ';', '<', '>', '!'].includes(lastChar);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tokenizer + Parser Recursivo Descendente Seguro
// ─────────────────────────────────────────────────────────────────────────────

type Token =
  | { type: 'number'; value: number }
  | { type: 'string'; value: string }
  | { type: 'boolean'; value: boolean }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'colon' }
  | { type: 'sep' }
  | { type: 'eof' };

class FormulaEvalError extends Error {
  code: FormulaErrorCode;
  constructor(code: FormulaErrorCode) {
    super(code);
    this.code = code;
  }
}

type EvalValue =
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'empty' }
  | { kind: 'range'; cells: EvalValue[] };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Cadenas entre comillas
    if (ch === '"') {
      i++;
      let str = '';
      while (i < expr.length && expr[i] !== '"') {
        if (expr[i] === '\\' && i + 1 < expr.length) {
          i++;
        }
        str += expr[i];
        i++;
      }
      if (i >= expr.length) throw new FormulaEvalError('#ERROR!');
      i++; // consumir comilla de cierre
      tokens.push({ type: 'string', value: str });
      continue;
    }

    // Números (incluye decimales con punto)
    if (/\d/.test(ch) || (ch === '.' && i + 1 < expr.length && /\d/.test(expr[i + 1]))) {
      let numStr = '';
      let dotCount = 0;
      while (i < expr.length && (/\d/.test(expr[i]) || expr[i] === '.')) {
        if (expr[i] === '.') dotCount++;
        if (dotCount > 1) throw new FormulaEvalError('#ERROR!');
        numStr += expr[i];
        i++;
      }
      // Porcentaje literal (ej. 15%)
      let value = Number(numStr);
      if (!Number.isFinite(value)) throw new FormulaEvalError('#ERROR!');
      if (i < expr.length && expr[i] === '%') {
        value = value / 100;
        i++;
      }
      tokens.push({ type: 'number', value });
      continue;
    }

    // Identificadores, referencias ($A$1) y nombres de función
    if (/[A-Za-z_$]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[A-Za-z0-9_$]/.test(expr[i])) {
        ident += expr[i];
        i++;
      }
      const upper = ident.toUpperCase();
      if (upper === 'TRUE' || upper === 'VERDADERO') {
        tokens.push({ type: 'boolean', value: true });
      } else if (upper === 'FALSE' || upper === 'FALSO') {
        tokens.push({ type: 'boolean', value: false });
      } else {
        tokens.push({ type: 'ident', value: ident });
      }
      continue;
    }

    // Operadores de comparación de 2 caracteres
    const twoChar = expr.slice(i, i + 2);
    if (twoChar === '<=' || twoChar === '>=' || twoChar === '<>' || twoChar === '!=') {
      tokens.push({ type: 'op', value: twoChar });
      i += 2;
      continue;
    }

    if ('+-*/^=<>'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'colon' });
      i++;
      continue;
    }
    if (ch === ',' || ch === ';') {
      tokens.push({ type: 'sep' });
      i++;
      continue;
    }

    throw new FormulaEvalError('#ERROR!');
  }

  tokens.push({ type: 'eof' });
  return tokens;
}

function toNumber(val: EvalValue, strictEmptyAsZero = true): number {
  switch (val.kind) {
    case 'number':
      return val.value;
    case 'boolean':
      return val.value ? 1 : 0;
    case 'empty':
      return strictEmptyAsZero ? 0 : NaN;
    case 'string': {
      const parsed = parseCellNumericValue(val.value);
      if (parsed === null) throw new FormulaEvalError('#ERROR!');
      return parsed;
    }
    case 'range':
      throw new FormulaEvalError('#ERROR!');
  }
}

function toBoolean(val: EvalValue): boolean {
  switch (val.kind) {
    case 'boolean':
      return val.value;
    case 'number':
      return val.value !== 0;
    case 'empty':
      return false;
    case 'string':
      return val.value.length > 0 && val.value.toUpperCase() !== 'FALSE' && val.value !== '0';
    case 'range':
      return val.cells.length > 0;
  }
}

function toComparable(val: EvalValue): number | string | boolean {
  switch (val.kind) {
    case 'number':
      return val.value;
    case 'boolean':
      return val.value;
    case 'string':
      return val.value;
    case 'empty':
      return 0;
    case 'range':
      throw new FormulaEvalError('#ERROR!');
  }
}

function collectNumericValues(args: EvalValue[], includeDirectEmptyAsZero = false): number[] {
  const numbers: number[] = [];

  for (const arg of args) {
    if (arg.kind === 'range') {
      for (const cellVal of arg.cells) {
        if (cellVal.kind === 'number') {
          numbers.push(cellVal.value);
        } else if (cellVal.kind === 'boolean') {
          numbers.push(cellVal.value ? 1 : 0);
        } else if (cellVal.kind === 'string') {
          const parsed = parseCellNumericValue(cellVal.value);
          if (parsed !== null) numbers.push(parsed);
        }
        // empty o texto puro en un rango se ignora (como en Excel)
      }
    } else if (arg.kind === 'number') {
      numbers.push(arg.value);
    } else if (arg.kind === 'boolean') {
      numbers.push(arg.value ? 1 : 0);
    } else if (arg.kind === 'string') {
      const parsed = parseCellNumericValue(arg.value);
      if (parsed !== null) numbers.push(parsed);
      else throw new FormulaEvalError('#ERROR!');
    } else if (arg.kind === 'empty' && includeDirectEmptyAsZero) {
      numbers.push(0);
    }
  }

  return numbers;
}

function callFunction(name: string, args: EvalValue[]): EvalValue {
  const fn = name.toUpperCase();

  switch (fn) {
    case 'SUM':
    case 'SUMA': {
      const nums = collectNumericValues(args);
      const sum = nums.reduce((acc, n) => acc + n, 0);
      return { kind: 'number', value: sum };
    }

    case 'AVG':
    case 'AVERAGE':
    case 'PROMEDIO': {
      const nums = collectNumericValues(args);
      if (nums.length === 0) throw new FormulaEvalError('#DIV/0!');
      const sum = nums.reduce((acc, n) => acc + n, 0);
      return { kind: 'number', value: sum / nums.length };
    }

    case 'SUB':
    case 'RESTA': {
      const nums = collectNumericValues(args, true);
      if (nums.length === 0) return { kind: 'number', value: 0 };
      const res = nums.slice(1).reduce((acc, n) => acc - n, nums[0]);
      return { kind: 'number', value: res };
    }

    case 'PRODUCT':
    case 'PRODUCTO':
    case 'MUL': {
      const nums = collectNumericValues(args);
      if (nums.length === 0) return { kind: 'number', value: 0 };
      const prod = nums.reduce((acc, n) => acc * n, 1);
      return { kind: 'number', value: prod };
    }

    case 'MIN': {
      const nums = collectNumericValues(args);
      if (nums.length === 0) return { kind: 'number', value: 0 };
      return { kind: 'number', value: Math.min(...nums) };
    }

    case 'MAX': {
      const nums = collectNumericValues(args);
      if (nums.length === 0) return { kind: 'number', value: 0 };
      return { kind: 'number', value: Math.max(...nums) };
    }

    case 'COUNT':
    case 'CONTAR': {
      const nums = collectNumericValues(args);
      return { kind: 'number', value: nums.length };
    }

    case 'ABS': {
      if (args.length !== 1) throw new FormulaEvalError('#ERROR!');
      return { kind: 'number', value: Math.abs(toNumber(args[0])) };
    }

    case 'ROUND':
    case 'REDONDEAR': {
      if (args.length < 1 || args.length > 2) throw new FormulaEvalError('#ERROR!');
      const num = toNumber(args[0]);
      const digits = args.length === 2 ? Math.trunc(toNumber(args[1])) : 0;
      const factor = Math.pow(10, digits);
      return { kind: 'number', value: Math.round(num * factor) / factor };
    }

    case 'IF':
    case 'SI': {
      if (args.length < 2 || args.length > 3) throw new FormulaEvalError('#ERROR!');
      const cond = toBoolean(args[0]);
      if (cond) return args[1];
      return args.length === 3 ? args[2] : { kind: 'boolean', value: false };
    }

    default:
      throw new FormulaEvalError('#NAME?');
  }
}

export interface GridEvalResult {
  /** Mapa `"row,col"` -> texto formateado resultante (o código de error `#...`). */
  results: Map<string, string>;
}

/**
 * Evalúa todas las celdas con fórmula de una tabla usando memoización y detección de ciclos.
 */
export function evaluateTableGrid(
  width: number,
  height: number,
  cells: TableGridCellInput[]
): GridEvalResult {
  const cellMap = new Map<string, TableGridCellInput>();
  for (const cell of cells) {
    cellMap.set(`${cell.row},${cell.col}`, cell);
  }

  const memo = new Map<string, EvalValue>();
  const errorMemo = new Map<string, FormulaErrorCode>();
  const visiting = new Set<string>();

  function resolveSingleCell(row: number, col: number): EvalValue {
    if (row < 0 || col < 0 || row >= height || col >= width) {
      throw new FormulaEvalError('#REF!');
    }

    const key = `${row},${col}`;
    if (errorMemo.has(key)) {
      throw new FormulaEvalError(errorMemo.get(key)!);
    }
    if (memo.has(key)) {
      return memo.get(key)!;
    }
    if (visiting.has(key)) {
      throw new FormulaEvalError('#CIRCULAR!');
    }

    const cell = cellMap.get(key);
    if (!cell) {
      return { kind: 'empty' };
    }

    const formula = cell.formula?.trim();
    if (formula && formula.startsWith('=')) {
      visiting.add(key);
      try {
        const val = evaluateFormulaExpression(formula, resolveSingleCell);
        if (val.kind === 'range') {
          throw new FormulaEvalError('#ERROR!');
        }
        memo.set(key, val);
        return val;
      } catch (err) {
        const code = err instanceof FormulaEvalError ? err.code : '#ERROR!';
        errorMemo.set(key, code);
        throw new FormulaEvalError(code);
      } finally {
        visiting.delete(key);
      }
    }

    const rawText = cell.text.trim();
    if (!rawText) {
      const val: EvalValue = { kind: 'empty' };
      memo.set(key, val);
      return val;
    }

    if (isFormulaError(rawText)) {
      throw new FormulaEvalError(rawText);
    }

    const num = parseCellNumericValue(rawText);
    const val: EvalValue =
      num !== null ? { kind: 'number', value: num } : { kind: 'string', value: rawText };
    memo.set(key, val);
    return val;
  }

  const results = new Map<string, string>();

  for (const cell of cells) {
    const formula = cell.formula?.trim();
    if (!formula || !formula.startsWith('=')) continue;

    const key = `${cell.row},${cell.col}`;
    try {
      const val = resolveSingleCell(cell.row, cell.col);
      if (val.kind === 'empty') {
        results.set(key, '0');
      } else if (val.kind === 'number') {
        results.set(key, formatFormulaResult(val.value));
      } else if (val.kind === 'boolean') {
        results.set(key, formatFormulaResult(val.value));
      } else if (val.kind === 'string') {
        results.set(key, val.value);
      } else {
        results.set(key, '#ERROR!');
      }
    } catch (err) {
      const code = err instanceof FormulaEvalError ? err.code : '#ERROR!';
      results.set(key, code);
    }
  }

  return { results };
}

function evaluateFormulaExpression(
  formula: string,
  resolveCell: (row: number, col: number) => EvalValue
): EvalValue {
  const expr = formula.trim().slice(1).trim();
  if (!expr) return { kind: 'empty' };

  const tokens = tokenize(expr);
  let pos = 0;

  const peek = (): Token => tokens[pos] || { type: 'eof' };
  const consume = (): Token => tokens[pos++] || { type: 'eof' };

  function parseComparison(): EvalValue {
    let left = parseAdditive();

    while (peek().type === 'op' && ['=', '!=', '<>', '<', '>', '<=', '>='].includes((peek() as { type: 'op'; value: string }).value)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseAdditive();

      const a = toComparable(left);
      const b = toComparable(right);

      let res: boolean;
      if (op === '=') res = a === b;
      else if (op === '!=' || op === '<>') res = a !== b;
      else {
        const na = typeof a === 'number' ? a : toNumber(left);
        const nb = typeof b === 'number' ? b : toNumber(right);
        if (op === '<') res = na < nb;
        else if (op === '>') res = na > nb;
        else if (op === '<=') res = na <= nb;
        else res = na >= nb;
      }

      left = { kind: 'boolean', value: res };
    }

    return left;
  }

  function parseAdditive(): EvalValue {
    let left = parseMultiplicative();

    while (peek().type === 'op' && ['+', '-'].includes((peek() as { type: 'op'; value: string }).value)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseMultiplicative();
      const a = toNumber(left);
      const b = toNumber(right);
      left = { kind: 'number', value: op === '+' ? a + b : a - b };
    }

    return left;
  }

  function parseMultiplicative(): EvalValue {
    let left = parsePower();

    while (peek().type === 'op' && ['*', '/'].includes((peek() as { type: 'op'; value: string }).value)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parsePower();
      const a = toNumber(left);
      const b = toNumber(right);
      if (op === '/') {
        if (b === 0) throw new FormulaEvalError('#DIV/0!');
        left = { kind: 'number', value: a / b };
      } else {
        left = { kind: 'number', value: a * b };
      }
    }

    return left;
  }

  function parsePower(): EvalValue {
    const base = parseUnary();
    if (peek().type === 'op' && (peek() as { type: 'op'; value: string }).value === '^') {
      consume();
      const exp = parsePower();
      return { kind: 'number', value: Math.pow(toNumber(base), toNumber(exp)) };
    }
    return base;
  }

  function parseUnary(): EvalValue {
    if (peek().type === 'op' && ['+', '-'].includes((peek() as { type: 'op'; value: string }).value)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const val = parseUnary();
      const n = toNumber(val);
      return { kind: 'number', value: op === '-' ? -n : n };
    }
    return parsePrimary();
  }

  function parsePrimary(): EvalValue {
    const tok = peek();

    if (tok.type === 'number') {
      consume();
      return { kind: 'number', value: tok.value };
    }

    if (tok.type === 'string') {
      consume();
      return { kind: 'string', value: tok.value };
    }

    if (tok.type === 'boolean') {
      consume();
      return { kind: 'boolean', value: tok.value };
    }

    if (tok.type === 'lparen') {
      consume();
      const inner = parseComparison();
      if (peek().type !== 'rparen') throw new FormulaEvalError('#ERROR!');
      consume();
      return inner;
    }

    if (tok.type === 'ident') {
      consume();

      // Llamada a función: IDENT(...)
      if (peek().type === 'lparen') {
        consume();
        const args: EvalValue[] = [];
        if (peek().type !== 'rparen') {
          args.push(parseComparison());
          while (peek().type === 'sep') {
            consume();
            args.push(parseComparison());
          }
        }
        if (peek().type !== 'rparen') throw new FormulaEvalError('#ERROR!');
        consume();
        return callFunction(tok.value, args);
      }

      // Rango: A1:B5
      if (peek().type === 'colon') {
        consume();
        const nextTok = peek();
        if (nextTok.type !== 'ident') throw new FormulaEvalError('#REF!');
        consume();
        const coords = expandRange(tok.value, nextTok.value);
        if (coords.length === 0) throw new FormulaEvalError('#REF!');
        const cells = coords.map((c) => resolveCell(c.row, c.col));
        return { kind: 'range', cells };
      }

      // Referencia simple: A1
      const coord = parseCellRef(tok.value);
      if (!coord) throw new FormulaEvalError('#NAME?');
      return resolveCell(coord.row, coord.col);
    }

    throw new FormulaEvalError('#ERROR!');
  }

  const finalValue = parseComparison();
  if (peek().type !== 'eof') {
    throw new FormulaEvalError('#ERROR!');
  }
  return finalValue;
}
