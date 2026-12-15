/**
 * Fuente única de verdad para la geometría y tipografía de los documentos A4 de Veyra.
 *
 * Reglas:
 *  - La unidad de referencia es el milímetro; los píxeles se derivan SIN redondear
 *    (1 mm = 96 / 25.4 px CSS) para evitar acumular error entre hojas.
 *  - El editor (NoteEditor / CSS) y el exportador PDF (pdfTemplateBuilder) deben consumir
 *    estas constantes en lugar de literales como 794, 1123 o 30mm.
 *  - Este módulo no depende de React ni del DOM (se puede importar desde tests de Node).
 *    Solo usa sintaxis TypeScript "borrable" (sin enums) para poder ejecutarse con
 *    el soporte nativo de Node para TypeScript.
 */

export const CSS_DPI = 96;
export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;

export const mmToPx = (mm: number): number => (mm * CSS_DPI) / MM_PER_INCH;
export const pxToMm = (px: number): number => (px * MM_PER_INCH) / CSS_DPI;
export const ptToPx = (pt: number): number => (pt * CSS_DPI) / PT_PER_INCH;
export const pxToPt = (px: number): number => (px * PT_PER_INCH) / CSS_DPI;

export type PageOrientation = 'portrait' | 'landscape';

export interface DocumentMarginsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface DocumentLayout {
  format: 'A4';
  orientation: PageOrientation;
  unit: 'mm';
  margins: DocumentMarginsMm;
  headerDistance: number;
  footerDistance: number;
}

/** Dimensiones físicas ISO 216 A4 (vertical). */
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

/** 793,7008 px y 1122,5197 px a 96 CSS DPI (sin redondear). */
export const A4_WIDTH_PX = mmToPx(A4_WIDTH_MM);
export const A4_HEIGHT_PX = mmToPx(A4_HEIGHT_MM);

/** Separación visual (solo en pantalla) entre hojas consecutivas del editor. */
export const A4_PAGE_GAP_PX = 36;
/** Distancia entre el inicio de una hoja y el inicio de la siguiente en el editor. */
export const A4_STRIDE_PX = A4_HEIGHT_PX + A4_PAGE_GAP_PX;

/**
 * Perfil "heredado": son los márgenes con los que ya se han creado los documentos existentes
 * (3 cm laterales, 2,5 cm superior/inferior). Es el perfil por defecto para no reflujar
 * ni alterar documentos guardados.
 */
export const LEGACY_LAYOUT: DocumentLayout = Object.freeze({
  format: 'A4',
  orientation: 'portrait',
  unit: 'mm',
  margins: Object.freeze({ top: 25, right: 30, bottom: 25, left: 30 }),
  headerDistance: 12.5,
  footerDistance: 12.5,
}) as DocumentLayout;

/** Perfil "Word": márgenes normales de Microsoft Word (2,54 cm). Opt-in. */
export const WORD_LAYOUT: DocumentLayout = Object.freeze({
  format: 'A4',
  orientation: 'portrait',
  unit: 'mm',
  margins: Object.freeze({ top: 25.4, right: 25.4, bottom: 25.4, left: 25.4 }),
  headerDistance: 12.7,
  footerDistance: 12.7,
}) as DocumentLayout;

export const DEFAULT_DOCUMENT_LAYOUT: DocumentLayout = WORD_LAYOUT;

export interface HeadingStyleSpec {
  fontStack: string;
  fontSizePt: number;
  fontWeight: number;
  color: string;
  lineHeight: number;
  marginTopPt: number;
  marginBottomPt: number;
  letterSpacing: string;
}

export interface DocumentTypography {
  fontStack: string;
  /** Texto normal en pt. */
  bodyPt: number;
  lineHeight: number;
  paragraphBeforePt: number;
  paragraphAfterPt: number;
  textAlign: 'left' | 'justify';
  color: string;
  titlePt: number;
  subtitlePt: number;
  h1Pt: number;
  h2Pt: number;
  h3Pt: number;
  secondaryPt: number;
  footerPt: number;
  codePt: number;
  headingStyles: {
    title: HeadingStyleSpec;
    subtitle: HeadingStyleSpec;
    h1: HeadingStyleSpec;
    h2: HeadingStyleSpec;
    h3: HeadingStyleSpec;
  };
}

/**
 * Pila de fuentes con alternativas métricas razonables cuando "Aptos" no está instalada
 * (Calibri/Carlito conservan anchos similares). Las últimas son genéricas.
 */
export const APTOS_FONT_STACK =
  "Aptos, 'Aptos Display', Calibri, Carlito, 'Segoe UI', 'Liberation Sans', Arial, sans-serif";

/**
 * Tipografía actual del editor A4 (equivalente en pt a los valores previos: 15px, 30px, 23,2px...).
 * Se mantiene como valor por defecto para no reflujar documentos existentes.
 */
export const LEGACY_TYPOGRAPHY: DocumentTypography = Object.freeze({
  fontStack: "Inter, system-ui, -apple-system, sans-serif",
  bodyPt: 11.25,
  lineHeight: 1.6,
  // Equivalen a los márgenes previos del párrafo (0.25rem / 0.5rem = 4px / 8px)
  paragraphBeforePt: 3,
  paragraphAfterPt: 6,
  textAlign: 'left',
  color: 'inherit',
  titlePt: 22.5,
  subtitlePt: 13.5,
  h1Pt: 22.5,
  h2Pt: 17.4,
  h3Pt: 15,
  secondaryPt: 9.75,
  footerPt: 9,
  codePt: 9.75,
  headingStyles: Object.freeze({
    title: Object.freeze({
      fontStack: "Inter, system-ui, -apple-system, sans-serif",
      fontSizePt: 22.5,
      fontWeight: 700,
      color: 'inherit',
      lineHeight: 1.15,
      marginTopPt: 0,
      marginBottomPt: 4,
      letterSpacing: '-0.025em',
    }),
    subtitle: Object.freeze({
      fontStack: "Inter, system-ui, -apple-system, sans-serif",
      fontSizePt: 13.5,
      fontWeight: 400,
      color: '#64748B',
      lineHeight: 1.3,
      marginTopPt: 2,
      marginBottomPt: 10,
      letterSpacing: '-0.005em',
    }),
    h1: Object.freeze({
      fontStack: "Inter, system-ui, -apple-system, sans-serif",
      fontSizePt: 22.5,
      fontWeight: 700,
      color: 'inherit',
      lineHeight: 1.15,
      marginTopPt: 12,
      marginBottomPt: 4,
      letterSpacing: '-0.025em',
    }),
    h2: Object.freeze({
      fontStack: "Inter, system-ui, -apple-system, sans-serif",
      fontSizePt: 17.4,
      fontWeight: 600,
      color: 'inherit',
      lineHeight: 1.15,
      marginTopPt: 10,
      marginBottomPt: 4,
      letterSpacing: '-0.02em',
    }),
    h3: Object.freeze({
      fontStack: "Inter, system-ui, -apple-system, sans-serif",
      fontSizePt: 15,
      fontWeight: 600,
      color: 'inherit',
      lineHeight: 1.15,
      marginTopPt: 8,
      marginBottomPt: 2,
      letterSpacing: '-0.015em',
    }),
  }),
}) as DocumentTypography;

/** Perfil tipográfico de referencia estilo Word (opt-in). */
export const WORD_TYPOGRAPHY: DocumentTypography = Object.freeze({
  fontStack: APTOS_FONT_STACK,
  bodyPt: 12,
  lineHeight: 1.08,
  paragraphBeforePt: 0,
  paragraphAfterPt: 8,
  textAlign: 'left',
  color: '#000000',
  titlePt: 24,
  subtitlePt: 13,
  h1Pt: 16,
  h2Pt: 14,
  h3Pt: 12,
  secondaryPt: 10,
  footerPt: 9,
  codePt: 10,
  headingStyles: Object.freeze({
    title: Object.freeze({
      fontStack: APTOS_FONT_STACK,
      fontSizePt: 24,
      fontWeight: 700,
      color: '#000000',
      lineHeight: 1.15,
      marginTopPt: 0,
      marginBottomPt: 4,
      letterSpacing: '-0.02em',
    }),
    subtitle: Object.freeze({
      fontStack: APTOS_FONT_STACK,
      fontSizePt: 13,
      fontWeight: 400,
      color: '#595959',
      lineHeight: 1.2,
      marginTopPt: 2,
      marginBottomPt: 10,
      letterSpacing: '0em',
    }),
    h1: Object.freeze({
      fontStack: APTOS_FONT_STACK,
      fontSizePt: 16,
      fontWeight: 700,
      color: '#000000',
      lineHeight: 1.15,
      marginTopPt: 12,
      marginBottomPt: 4,
      letterSpacing: '-0.015em',
    }),
    h2: Object.freeze({
      fontStack: APTOS_FONT_STACK,
      fontSizePt: 14,
      fontWeight: 600,
      color: '#000000',
      lineHeight: 1.15,
      marginTopPt: 10,
      marginBottomPt: 4,
      letterSpacing: '-0.01em',
    }),
    h3: Object.freeze({
      fontStack: APTOS_FONT_STACK,
      fontSizePt: 12,
      fontWeight: 600,
      color: '#000000',
      lineHeight: 1.15,
      marginTopPt: 8,
      marginBottomPt: 2,
      letterSpacing: '-0.005em',
    }),
  }),
}) as DocumentTypography;

export const DEFAULT_DOCUMENT_TYPOGRAPHY: DocumentTypography = WORD_TYPOGRAPHY;

export type DocumentLayoutProfileId = 'legacy' | 'word';

export const DOCUMENT_PROFILES: Record<
  DocumentLayoutProfileId,
  { layout: DocumentLayout; typography: DocumentTypography }
> = {
  legacy: { layout: LEGACY_LAYOUT, typography: LEGACY_TYPOGRAPHY },
  word: { layout: WORD_LAYOUT, typography: WORD_TYPOGRAPHY },
};

/** Dimensiones de la hoja en mm teniendo en cuenta la orientación. */
export function getPageSizeMm(orientation: PageOrientation): { widthMm: number; heightMm: number } {
  return orientation === 'landscape'
    ? { widthMm: A4_HEIGHT_MM, heightMm: A4_WIDTH_MM }
    : { widthMm: A4_WIDTH_MM, heightMm: A4_HEIGHT_MM };
}

export function getPageSizePx(orientation: PageOrientation): { widthPx: number; heightPx: number } {
  const { widthMm, heightMm } = getPageSizeMm(orientation);
  return { widthPx: mmToPx(widthMm), heightPx: mmToPx(heightMm) };
}

/** Área útil (dentro de márgenes) en mm. Normal Word: 159,2 × 246,2 mm. */
export function getContentAreaMm(layout: DocumentLayout): { widthMm: number; heightMm: number } {
  const { widthMm, heightMm } = getPageSizeMm(layout.orientation);
  return {
    widthMm: Number((widthMm - layout.margins.left - layout.margins.right).toFixed(4)),
    heightMm: Number((heightMm - layout.margins.top - layout.margins.bottom).toFixed(4)),
  };
}

/** Valida/normaliza márgenes: números finitos y que dejen un área útil positiva. */
export function sanitizeMargins(
  margins: Partial<DocumentMarginsMm> | null | undefined,
  fallback: DocumentMarginsMm = LEGACY_LAYOUT.margins
): DocumentMarginsMm {
  const pick = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? v : fb;
  return {
    top: pick(margins?.top, fallback.top),
    right: pick(margins?.right, fallback.right),
    bottom: pick(margins?.bottom, fallback.bottom),
    left: pick(margins?.left, fallback.left),
  };
}

/**
 * Variables CSS que consumen los estilos del editor (`.a4-page-mode`).
 * Se expresan en mm/pt para que el navegador haga la conversión exacta.
 */
export function layoutToCssVars(layout: DocumentLayout): Record<string, string> {
  const { widthMm, heightMm } = getPageSizeMm(layout.orientation);
  return {
    '--a4-page-width': `${widthMm}mm`,
    '--a4-page-height': `${heightMm}mm`,
    '--a4-margin-top': `${layout.margins.top}mm`,
    '--a4-margin-right': `${layout.margins.right}mm`,
    '--a4-margin-bottom': `${layout.margins.bottom}mm`,
    '--a4-margin-left': `${layout.margins.left}mm`,
  };
}

function headingStyleVars(prefix: string, spec: HeadingStyleSpec): Record<string, string> {
  return {
    [`--a4-${prefix}-font-family`]: spec.fontStack,
    [`--a4-${prefix}-size`]: `${spec.fontSizePt}pt`,
    [`--a4-${prefix}-weight`]: String(spec.fontWeight),
    [`--a4-${prefix}-color`]: spec.color,
    [`--a4-${prefix}-line-height`]: String(spec.lineHeight),
    [`--a4-${prefix}-margin-top`]: `${spec.marginTopPt}pt`,
    [`--a4-${prefix}-margin-bottom`]: `${spec.marginBottomPt}pt`,
    [`--a4-${prefix}-letter-spacing`]: spec.letterSpacing,
  };
}

export function typographyToCssVars(t: DocumentTypography): Record<string, string> {
  return {
    '--a4-font-family': t.fontStack,
    '--a4-font-size': `${t.bodyPt}pt`,
    '--a4-line-height': String(t.lineHeight),
    '--a4-para-before': `${t.paragraphBeforePt}pt`,
    '--a4-para-after': `${t.paragraphAfterPt}pt`,
    '--a4-title-size': `${t.titlePt}pt`,
    '--a4-subtitle-size': `${t.subtitlePt}pt`,
    '--a4-h1-size': `${t.h1Pt}pt`,
    '--a4-h2-size': `${t.h2Pt}pt`,
    '--a4-h3-size': `${t.h3Pt}pt`,
    '--a4-secondary-size': `${t.secondaryPt}pt`,
    '--a4-footer-size': `${t.footerPt}pt`,
    '--a4-code-size': `${t.codePt}pt`,
    ...headingStyleVars('title', t.headingStyles.title),
    ...headingStyleVars('subtitle', t.headingStyles.subtitle),
    ...headingStyleVars('h1', t.headingStyles.h1),
    ...headingStyleVars('h2', t.headingStyles.h2),
    ...headingStyleVars('h3', t.headingStyles.h3),
  };
}
