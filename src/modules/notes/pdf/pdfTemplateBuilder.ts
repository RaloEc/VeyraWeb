import type { NotePage } from '../../../types/notes';
import type { PdfExportConfig } from './pdfExportTypes';
import { PAPER_SIZES } from './pdfExportTypes';
import {
  type A4HeaderFooterConfig,
  getEffectiveZoneHeightPx,
} from '../components/A4HeaderFooterTypes';
import { hydrateMathInHtml } from '../extensions/mathUtils';
import { APTOS_FONT_STACK, pxToMm } from '../layout/documentLayout';
import { sanitizeRichHtml } from '../../../lib/sanitizeHtml';
import katexCssRaw from 'katex/dist/katex.min.css?inline';

const KATEX_INLINE_CSS = katexCssRaw.replace(
  /url\(fonts\//g,
  'url(https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/fonts/'
);

const GOOGLE_FONTS_IMPORT = `@import url('https://fonts.googleapis.com/css2?family=Arimo:ital,wght@0,400;0,600;0,700;1,400&family=Caveat:wght@500;700&family=Fira+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&family=Lora:ital,wght@0,400;0,600;1,400&family=Plus+Jakarta+Sans:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700&family=Quicksand:wght@500;700&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&family=Spectral:ital,wght@0,400;0,600;0,700;1,400&family=STIX+Two+Text:ital,wght@0,400;0,600;0,700;1,400&family=Tinos:ital,wght@0,400;0,700;1,400&display=swap');`;

const UNICODE_FONT_FALLBACKS = `'Plus Jakarta Sans', Roboto, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif`;

export function getFontFamilyStack(fontFamily: PdfExportConfig['fontFamily']): string {
  switch (fontFamily) {
    case 'aptos':
      return APTOS_FONT_STACK;
    case 'times':
      return `'Times New Roman', Times, 'Liberation Serif', serif, ${UNICODE_FONT_FALLBACKS}`;
    case 'arial':
      return `Arial, Helvetica, 'Liberation Sans', sans-serif, ${UNICODE_FONT_FALLBACKS}`;
    case 'calibri':
      return `Calibri, 'Segoe UI', Candara, 'Liberation Sans', sans-serif, ${UNICODE_FONT_FALLBACKS}`;
    case 'georgia':
      return `Georgia, 'Palatino Linotype', 'Book Antiqua', serif, ${UNICODE_FONT_FALLBACKS}`;
    case 'serif':
      return `'Lora', 'Georgia', 'Times New Roman', Cambria, ${UNICODE_FONT_FALLBACKS}`;
    case 'mono':
      return `'JetBrains Mono', 'Fira Code', 'Courier New', Courier, ${UNICODE_FONT_FALLBACKS}`;
    case 'fira':
      return `'Fira Sans', ${UNICODE_FONT_FALLBACKS}`;
    case 'script':
      return `'Caveat', 'Dancing Script', 'Comic Sans MS', cursive, ${UNICODE_FONT_FALLBACKS}`;
    case 'quicksand':
      return `'Quicksand', 'Nunito', ${UNICODE_FONT_FALLBACKS}`;
    case 'sans':
    default:
      return `'Inter', 'Plus Jakarta Sans', ${UNICODE_FONT_FALLBACKS}`;
  }
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function getEffectivePaperDimensions(config: PdfExportConfig): { widthMm: number; heightMm: number } {
  let baseWidth: number;
  let baseHeight: number;

  if (config.paperSizeId === 'custom' && config.customPaperWidthMm && config.customPaperHeightMm) {
    baseWidth = config.customPaperWidthMm;
    baseHeight = config.customPaperHeightMm;
  } else {
    const found = PAPER_SIZES.find((s) => s.id === config.paperSizeId) || PAPER_SIZES[6]; // default A4
    baseWidth = found.widthMm;
    baseHeight = found.heightMm;
  }

  if (config.orientation === 'landscape') {
    return {
      widthMm: Math.max(baseWidth, baseHeight),
      heightMm: Math.min(baseWidth, baseHeight),
    };
  }

  return {
    widthMm: Math.min(baseWidth, baseHeight),
    heightMm: Math.max(baseWidth, baseHeight),
  };
}

export interface BuildPdfHtmlOptions {
  isForPrint?: boolean;
  isDarkCanvas?: boolean;
  zoom?: number;
  headerFooterConfig?: A4HeaderFooterConfig | null;
  authorName?: string;
  showVeyraBranding?: boolean;
  headingNumbering?: boolean;
}

/**
 * Genera el bloque CSS reactivo que cambia con la configuración del usuario.
 */
export function buildDynamicPdfCss(
  config: PdfExportConfig,
  options: BuildPdfHtmlOptions = {}
): string {
  const { isForPrint = true, isDarkCanvas = true, zoom = 0.85 } = options;
  const { widthMm, heightMm } = getEffectivePaperDimensions(config);
  const fontStack = getFontFamilyStack(config.fontFamily);

  const PX_TO_MM = pxToMm(1); // 25,4 / 96, fuente única en documentLayout
  const effectiveTopMm =
    config.includeHeader && options.headerFooterConfig
      ? Math.max(
        config.margins.top,
        Number((getEffectiveZoneHeightPx(options.headerFooterConfig, 'header') * PX_TO_MM).toFixed(2))
      )
      : config.margins.top;
  const effectiveBottomMm =
    config.includeFooter && options.headerFooterConfig
      ? Math.max(
        config.margins.bottom,
        Number((getEffectiveZoneHeightPx(options.headerFooterConfig, 'footer') * PX_TO_MM).toFixed(2))
      )
      : config.margins.bottom;

  const paragraphMarginRule =
    config.paragraphSpacing === 'compact'
      ? '0 0 4pt 0'
      : config.paragraphSpacing === 'relaxed'
        ? '0 0 12pt 0'
        : '0 0 8pt 0';

  const maxImageHeightMm = Math.max(10, heightMm - effectiveTopMm - effectiveBottomMm - 6);

  return `
    @page {
      size: ${widthMm}mm ${heightMm}mm;
      margin: 0;
    }

    html, body {
      margin: 0;
      padding: 0;
      ${!isForPrint ? 'min-height: 100%; overflow: auto; -webkit-overflow-scrolling: touch;' : ''}
      background: ${!isForPrint ? (isDarkCanvas ? '#090A0C' : '#E2E8F0') : '#FFFFFF'};
      color: #000000;
      font-family: ${fontStack};
      font-size: ${config.fontSizePt}pt;
      line-height: ${config.lineHeight};
    }

    ${!isForPrint
      ? `
      #paged-output {
        padding: 24px 12px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 24px;
        box-sizing: border-box;
        zoom: ${zoom};
      }

      .pdf-page-sheet {
        width: ${widthMm}mm;
        height: ${heightMm}mm;
        min-height: ${heightMm}mm;
        max-height: ${heightMm}mm;
        padding: ${effectiveTopMm}mm ${config.margins.right}mm ${effectiveBottomMm}mm ${config.margins.left}mm;
        background: #FFFFFF;
        color: #000000;
        box-shadow: 0 6px 24px rgba(0, 0, 0, ${isDarkCanvas ? '0.65' : '0.14'});
        border: none;
        outline: 1px solid ${isDarkCanvas ? 'rgba(255, 255, 255, 0.08)' : '#CBD5E1'};
        border-radius: 4px;
        position: relative;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        overflow: hidden;
      }
    `
      : `
      #paged-output {
        padding: 0;
        margin: 0;
        width: ${widthMm}mm;
        display: block;
      }

      .pdf-page-sheet {
        width: ${widthMm}mm;
        height: ${heightMm}mm;
        min-height: ${heightMm}mm;
        max-height: ${heightMm}mm;
        padding: ${effectiveTopMm}mm ${config.margins.right}mm ${effectiveBottomMm}mm ${config.margins.left}mm;
        background: #FFFFFF;
        color: #000000;
        margin: 0;
        border: none;
        box-shadow: none;
        border-radius: 0;
        position: relative;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        overflow: hidden;
      }
    `
    }

    @media print {
      html, body {
        background: transparent !important;
        width: ${widthMm}mm !important;
        height: auto !important;
        margin: 0 !important;
        padding: 0 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      #raw-document, script {
        display: none !important;
      }
      #paged-output {
        padding: 0 !important;
        margin: 0 !important;
        gap: 0 !important;
        width: ${widthMm}mm !important;
        display: block !important;
        transform: none !important;
      }
      .sheet-badge {
        display: none !important;
      }
      .pdf-page-sheet {
        width: ${widthMm}mm !important;
        height: ${heightMm}mm !important;
        max-height: ${heightMm}mm !important;
        min-height: ${heightMm}mm !important;
        padding: ${effectiveTopMm}mm ${config.margins.right}mm ${effectiveBottomMm}mm ${config.margins.left}mm !important;
        margin: 0 !important;
        border: none !important;
        box-shadow: none !important;
        border-radius: 0 !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
        display: flex !important;
        flex-direction: column !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      .pdf-page-sheet:not(:last-child) {
        page-break-after: always !important;
        break-after: page !important;
      }
      .pdf-page-sheet:last-child {
        page-break-after: avoid !important;
        break-after: avoid !important;
      }
      .sheet-header {
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        width: 100% !important;
        height: ${effectiveTopMm}mm !important;
        box-sizing: border-box !important;
        overflow: visible !important;
        pointer-events: none !important;
        z-index: 10 !important;
        ${!config.includeHeader ? 'display: none !important;' : 'display: block !important;'}
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .sheet-footer {
        position: absolute !important;
        bottom: 0 !important;
        left: 0 !important;
        right: 0 !important;
        width: 100% !important;
        height: ${effectiveBottomMm}mm !important;
        box-sizing: border-box !important;
        overflow: visible !important;
        pointer-events: none !important;
        z-index: 10 !important;
        ${!config.includeFooter ? 'display: none !important;' : 'display: block !important;'}
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }

    .sheet-header {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      width: 100%;
      height: ${effectiveTopMm}mm;
      box-sizing: border-box;
      overflow: visible;
      pointer-events: none;
      z-index: 10;
      ${!config.includeHeader ? 'display: none !important;' : 'display: block;'}
    }

    .sheet-footer {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      width: 100%;
      height: ${effectiveBottomMm}mm;
      box-sizing: border-box;
      overflow: visible;
      pointer-events: none;
      z-index: 10;
      ${!config.includeFooter ? 'display: none !important;' : 'display: block;'}
    }

    p {
      margin: ${paragraphMarginRule};
      line-height: ${config.lineHeight};
      text-align: ${config.textAlign};
      ${config.firstLineIndentMm > 0 ? `text-indent: ${config.firstLineIndentMm}mm;` : ''}
    }

    p:empty::before,
    p:blank::before {
      content: "\\00a0";
      visibility: hidden;
      display: inline-block;
    }

    /* Una imagen nunca debe superar el área útil de la hoja (evita recortes por overflow:hidden) */
    .sheet-body img {
      max-height: ${maxImageHeightMm.toFixed(2)}mm;
      object-fit: contain;
    }
  `;
}

/**
 * Normaliza las etiquetas <img> en el HTML para asegurar que los anchos porcentuales
 * (ej. presets 25%, 50%, 75%, 100%) se apliquen vía CSS (`width: X%`) y no como píxeles HTML (`width="75"` = 75px).
 */
export function normalizeImagesInHtml(html: string): string {
  if (!html) return html;
  return html.replace(/<img\b([^>]*?)(\/?)>/gi, (match, attrs, selfClose) => {
    // Si ya tiene ancho porcentual en su atributo style, mantenerlo
    if (/style=["'][^"']*width:\s*\d+%/i.test(attrs)) {
      return match;
    }

    const widthAttrMatch = attrs.match(/\b(?:data-)?width=["']?(\d+)%?["']?/i);
    if (widthAttrMatch) {
      const val = parseInt(widthAttrMatch[1], 10);
      if (val > 0 && val <= 100) {
        if (/style=["']/i.test(attrs)) {
          return `<img ${attrs.replace(/style=["']([^"']*)["']/i, `style="$1; width: ${val}%;"`)}${selfClose ? ' /' : ''}>`;
        } else {
          return `<img ${attrs.trim()} style="width: ${val}%;"${selfClose ? ' /' : ''}>`;
        }
      }
    }
    return match;
  });
}

/**
 * Normaliza el contenido HTML de cada hoja para la exportación a PDF:
 * 1. Asegura que los anchos porcentuales de imágenes se apliquen vía CSS.
 * 2. Garantiza que los párrafos vacíos (<p></p> o <p>&nbsp;</p>) generados por presionar Enter
 *    se conserven con altura de línea física completa (<p><br></p>) y no colapsen a 0px.
 */
export function normalizeContentHtmlForPdf(html: string): string {
  if (!html) return '<p><br></p>';
  let processed = normalizeImagesInHtml(html);

  // Convertir párrafos vacíos (<p></p>, <p> </p>, <p>&nbsp;</p>) en párrafos con <br>
  // para que el motor de paginación del PDF preserve los saltos de línea y espaciados (Enters)
  processed = processed.replace(/<p(\s+[^>]*)?>(\s*|&nbsp;)?<\/p>/gi, '<p$1><br></p>');

  return processed;
}

/**
 * Genera el documento HTML con motor de paginación precisa por hojas físicas (A4, Carta, etc.)
 */
export function buildPdfDocumentHtml(
  title: string,
  pages: NotePage[],
  config: PdfExportConfig,
  options: BuildPdfHtmlOptions = {}
): string {
  const { isForPrint = true } = options;
  const cleanTitle = title?.trim() || 'Nota sin título';

  const currentDateFormatted = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const dynamicCss = buildDynamicPdfCss(config, options);

  const rawHojasHtml = pages
    .map(
      (p, idx) => `
      <div class="raw-hoja" data-hoja-index="${idx}">
        ${sanitizeRichHtml(normalizeContentHtmlForPdf(hydrateMathInHtml(p.content || '<p><br></p>')))}
      </div>
    `
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(cleanTitle)}</title>
  <style id="katex-inline-css">
    ${KATEX_INLINE_CSS}
  </style>
  <style id="pdf-static-styles">
    ${GOOGLE_FONTS_IMPORT}

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }

    /* Etiqueta flotante con número de hoja física en vista previa */
    .sheet-badge {
      position: absolute;
      top: 8px;
      right: 12px;
      font-size: 10px;
      font-family: system-ui, sans-serif;
      font-weight: 600;
      color: #94A3B8;
      background: #F1F5F9;
      border: 1px solid #E2E8F0;
      padding: 1px 7px;
      border-radius: 9999px;
      letter-spacing: 0.02em;
      pointer-events: none;
    }

    @media print {
      .sheet-badge {
        display: none !important;
      }
    }

    .sheet-body {
      position: relative;
      isolation: isolate;
      display: flow-root;
      flex: 1;
      width: 100%;
      min-height: 0;
      overflow: hidden;
      box-sizing: border-box;
    }

    .sheet-body > *:first-child,
    .sheet-body > img:first-child,
    .sheet-body > p:first-child > img:first-child {
      margin-top: 0 !important;
    }

    /* Encabezado de página */
    .sheet-header {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      width: 100%;
      height: ${config.margins.top}mm;
      font-size: 8.5pt;
      color: #64748B;
      box-sizing: border-box;
      overflow: visible;
      pointer-events: none;
      z-index: 10;
    }

    /* Pie de página con numeración y fecha */
    .sheet-footer {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      width: 100%;
      height: ${config.margins.bottom}mm;
      font-size: 8.5pt;
      color: #64748B;
      box-sizing: border-box;
      overflow: visible;
      pointer-events: none;
      z-index: 10;
    }

    .sheet-header-inner,
    .sheet-footer-inner {
      position: absolute;
      left: 0;
      right: 0;
      width: 100%;
      box-sizing: border-box;
      pointer-events: none;
    }

    .hf-image {
      position: absolute !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      max-width: none !important;
      pointer-events: none !important;
      user-select: none !important;
      box-sizing: border-box !important;
    }

    .hf-standard-slots {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      position: relative;
    }
    .hf-col {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .hf-left { text-align: left; }
    .hf-center { text-align: center; }
    .hf-right { text-align: right; }

    .hf-movimiento {
      width: 100%;
      display: flex;
      align-items: center;
      font-size: 8.5pt;
    }
    .hf-movimiento.even { justify-content: flex-start; gap: 8px; }
    .hf-movimiento.odd { justify-content: flex-end; gap: 8px; margin-left: auto; }
    .hf-badge {
      background: #F4B183;
      color: #1E293B;
      font-weight: 700;
      padding: 2px 10px;
      border-radius: 2px;
    }
    .hf-title {
      font-weight: 600;
      color: #334155;
    }

    .hf-retrospectiva {
      width: 100%;
      background: #C55A44;
      border-bottom: 2px solid #4472C4;
      color: #FFFFFF;
      padding: 4px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 8pt;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .hf-segmento {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 8.5pt;
      font-weight: 600;
      color: #2F5597;
    }

    .hf-apa7 {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 8.5pt;
      font-family: 'Times New Roman', Times, serif;
    }
    .hf-apa-title {
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    /* Formato tipográfico alineado con Word (16pt / 14pt / 12pt cuando base = 12pt) */
    h1 {
      font-size: 1.3333em;
      font-weight: 700;
      color: #000000;
      margin: 12pt 0 4pt 0;
      line-height: 1.15;
      letter-spacing: -0.015em;
    }

    h2 {
      font-size: 1.1667em;
      font-weight: 600;
      color: #000000;
      margin: 10pt 0 4pt 0;
      line-height: 1.15;
      letter-spacing: -0.01em;
    }

    h3 {
      font-size: 1em;
      font-weight: 600;
      color: #000000;
      margin: 8pt 0 2pt 0;
      line-height: 1.15;
      letter-spacing: -0.005em;
    }

    p[data-doc-style="title"] {
      font-size: 2em;
      font-weight: 700;
      color: #000000;
      margin: 0 0 4pt 0;
      line-height: 1.15;
      letter-spacing: -0.02em;
    }

    p[data-doc-style="subtitle"] {
      font-size: 1.0833em;
      font-weight: 400;
      color: #595959;
      margin: 2pt 0 10pt 0;
      line-height: 1.2;
      letter-spacing: 0em;
    }

    ${options.headingNumbering ? `
    #pdf-pages {
      counter-reset: veyra-h1;
    }
    #pdf-pages h1 {
      counter-increment: veyra-h1;
      counter-reset: veyra-h2 veyra-h3;
    }
    #pdf-pages h2 {
      counter-increment: veyra-h2;
      counter-reset: veyra-h3;
    }
    #pdf-pages h3 {
      counter-increment: veyra-h3;
    }
    #pdf-pages h1::before {
      content: counter(veyra-h1) ". ";
      font-variant-numeric: tabular-nums;
      opacity: 0.78;
    }
    #pdf-pages h2::before {
      content: counter(veyra-h1) "." counter(veyra-h2) ". ";
      font-variant-numeric: tabular-nums;
      opacity: 0.78;
    }
    #pdf-pages h3::before {
      content: counter(veyra-h1) "." counter(veyra-h2) "." counter(veyra-h3) ". ";
      font-variant-numeric: tabular-nums;
      opacity: 0.78;
    }
    ` : ''}

    blockquote {
      border-left: 3px solid #6366F1;
      margin: 10.2pt 0;
      padding: 5.4pt 10.2pt 5.4pt 12pt;
      color: #475569;
      background-color: #F8FAFC;
      border-radius: 0 4px 4px 0;
      font-style: italic;
    }

    blockquote p {
      margin: 0;
    }

    blockquote p:not(:last-child) {
      margin-bottom: 4.2pt;
    }

    /* Custom Counter Styles for Parenthesized Numbering in PDF */
    @counter-style decimal-paren {
      system: numeric;
      symbols: "0" "1" "2" "3" "4" "5" "6" "7" "8" "9";
      suffix: ") ";
    }

    @counter-style lower-alpha-paren {
      system: alphabetic;
      symbols: "a" "b" "c" "d" "e" "f" "g" "h" "i" "j" "k" "l" "m" "n" "o" "p" "q" "r" "s" "t" "u" "v" "w" "x" "y" "z";
      suffix: ") ";
    }

    ul, ol {
      margin: 6pt 0;
      padding-left: 19.2pt;
    }

    ul ul, ol ol:not([data-list-style]) {
      margin: 3pt 0;
      padding-left: 16.8pt;
    }

    ol:not([data-list-style]),
    ol[data-list-style="decimal"] {
      list-style-type: decimal !important;
    }

    ol[data-list-style="decimal-paren"] {
      list-style-type: decimal-paren !important;
    }
    ol[data-list-style="decimal-paren"] > li::marker {
      content: counter(list-item) ") ";
    }

    ol[data-list-style="upper-roman"] {
      list-style-type: upper-roman !important;
    }
    ol[data-list-style="upper-roman"] > li::marker {
      content: counter(list-item, upper-roman) ". ";
    }

    ol[data-list-style="upper-alpha"] {
      list-style-type: upper-alpha !important;
    }
    ol[data-list-style="upper-alpha"] > li::marker {
      content: counter(list-item, upper-alpha) ". ";
    }

    ol[data-list-style="lower-alpha-paren"] {
      list-style-type: lower-alpha-paren !important;
    }
    ol[data-list-style="lower-alpha-paren"] > li::marker {
      content: counter(list-item, lower-alpha) ") ";
    }

    ol[data-list-style="lower-alpha"] {
      list-style-type: lower-alpha !important;
    }
    ol[data-list-style="lower-alpha"] > li::marker {
      content: counter(list-item, lower-alpha) ". ";
    }

    ol[data-list-style="lower-roman"] {
      list-style-type: lower-roman !important;
    }
    ol[data-list-style="lower-roman"] > li::marker {
      content: counter(list-item, lower-roman) ". ";
    }

    li {
      margin: 2.4pt 0;
      padding-left: 1.8pt;
    }

    ul li > p,
    ol li > p,
    li[data-type="taskItem"] p {
      margin: 0 !important;
    }

    /* Math Formulas (KaTeX) Layout in PDF */
    .veyra-math-block, [data-type="math-block"] {
      display: block;
      margin: 12px 0;
      text-align: center;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow-x: auto;
    }

    .veyra-math-inline, [data-type="math-inline"] {
      display: inline-flex;
      align-items: baseline;
      vertical-align: baseline;
      margin: 0 1px;
    }

    .katex {
      font-size: 1.05em;
      text-rendering: auto;
      line-height: normal !important;
      white-space: nowrap;
    }

    .katex, .katex * {
      box-sizing: content-box !important;
    }

    .katex-display {
      margin: 0.6em 0 !important;
      text-align: center !important;
      line-height: normal !important;
    }

    .katex-mathml {
      display: none !important;
    }

    ul[data-type="taskList"] {
      list-style: none;
      padding-left: 2px;
      margin: 6px 0 10px 0;
    }

    ul[data-type="taskList"][data-title]::before {
      content: attr(data-title);
      display: block;
      font-weight: 600;
      font-size: 0.95em;
      color: #1e293b;
      margin-bottom: 6px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e2e8f0;
    }

    li[data-type="taskItem"] {
      display: flex;
      align-items: flex-start;
      gap: 7px;
      margin-bottom: 5px;
    }

    li[data-type="taskItem"] label {
      margin-right: 5px;
      user-select: none;
      pointer-events: none;
    }

    li[data-type="taskItem"] input[type="checkbox"] {
      width: 13px;
      height: 13px;
      margin-top: 3px;
      accent-color: #0D9488;
      pointer-events: none;
      cursor: default;
    }

    li[data-type="taskItem"]:not(:has(input))::before {
      content: "";
      display: inline-block;
      width: 12px;
      height: 12px;
      margin-top: 3px;
      margin-right: 7px;
      border-radius: 3px;
      border: 1.5px solid #0D9488;
      flex-shrink: 0;
    }

    li[data-type="taskItem"][data-checked="true"]:not(:has(input))::before {
      background-color: #0D9488;
      box-shadow: inset 0 0 0 2px #FFFFFF;
    }

    li[data-type="taskItem"][data-checked="true"] > div,
    li[data-type="taskItem"][data-checked="true"] > div > p,
    li[data-type="taskItem"][data-checked="true"] > p {
      text-decoration: line-through;
      color: #64748b;
      opacity: 0.75;
    }

    .sheet-body img {
      max-width: 100% !important;
      height: auto !important;
      border-radius: 4px;
      margin: 10px auto;
      display: block;
    }

    .sheet-body img[style*="text-align: left"]:not([data-wrap="behind"]):not([data-wrap="front"]):not([data-wrap="square"]):not([data-wrap="tight"]):not([data-wrap="through"]),
    .sheet-body img[data-text-align="left"]:not([data-wrap="behind"]):not([data-wrap="front"]):not([data-wrap="square"]):not([data-wrap="tight"]):not([data-wrap="through"]) {
      margin-left: 0 !important;
      margin-right: auto !important;
    }

    .sheet-body img[style*="text-align: right"]:not([data-wrap="behind"]):not([data-wrap="front"]):not([data-wrap="square"]):not([data-wrap="tight"]):not([data-wrap="through"]),
    .sheet-body img[data-text-align="right"]:not([data-wrap="behind"]):not([data-wrap="front"]):not([data-wrap="square"]):not([data-wrap="tight"]):not([data-wrap="through"]) {
      margin-left: auto !important;
      margin-right: 0 !important;
    }

    .sheet-body img[style*="text-align: center"]:not([data-wrap="behind"]):not([data-wrap="front"]):not([data-wrap="square"]):not([data-wrap="tight"]):not([data-wrap="through"]),
    .sheet-body img[data-text-align="center"]:not([data-wrap="behind"]):not([data-wrap="front"]):not([data-wrap="square"]):not([data-wrap="tight"]):not([data-wrap="through"]) {
      margin-left: auto !important;
      margin-right: auto !important;
    }

    .sheet-body img[data-wrap="topBottom"] {
      clear: both;
      display: block;
    }

    .sheet-body .pdf-free-img-anchor {
      height: 0;
      margin: 0;
      padding: 0;
      overflow: visible;
    }

    .sheet-body .pdf-free-img-anchor > img {
      position: absolute;
      margin: 0 !important;
      max-width: 100% !important;
    }

    #paged-output.is-paginating .pdf-free-img-anchor > img {
      display: none !important;
    }

    .sheet-body .pdf-img-figure {
      margin: 10px 0;
      display: block;
    }

    .sheet-body .pdf-img-figure > img {
      margin-top: 0 !important;
      margin-bottom: 0 !important;
    }

    .sheet-body .pdf-img-caption {
      font-size: 0.85em;
      color: #64748b;
      text-align: center;
      margin-top: 4px;
    }

    code {
      background-color: #F1F5F9;
      color: #9333EA;
      padding: 1px 4px;
      border-radius: 3px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9em;
    }

    pre {
      background-color: #0F172A;
      color: #F8FAFC;
      padding: 10.2pt 13.2pt;
      border-radius: 6px;
      font-size: 0.85em;
      line-height: 1.45;
      margin: 10.2pt 0;
      overflow: hidden;
    }

    pre code {
      background: transparent;
      color: inherit;
      padding: 0;
    }

    mark {
      background-color: #FEF08A;
      padding: 1px 3px;
      border-radius: 2px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin: 10px 0 0 0;
      font-size: 1em;
      page-break-inside: auto;
    }

    table:not(:has(col[style*="width"])) {
      table-layout: auto;
    }

    .tableWrapper {
      margin: 10px 0 0 0;
      padding: 0;
      max-width: 100%;
    }

    .tableWrapper table {
      margin: 0 !important;
    }

    table + h1, .tableWrapper + h1 {
      margin-top: 16px !important;
    }

    table + h2, .tableWrapper + h2 {
      margin-top: 14px !important;
    }

    table + h3, .tableWrapper + h3 {
      margin-top: 12px !important;
    }

    table + p, .tableWrapper + p {
      margin-top: 10px !important;
    }

    table + table, .tableWrapper + .tableWrapper {
      margin-top: 10px !important;
    }

    table[data-table-align="center"]:not([style*="width"]),
    table[align="center"]:not([style*="width"]) {
      width: fit-content !important;
      max-width: 100% !important;
    }

    table[data-table-align="right"]:not([style*="width"]),
    table[align="right"]:not([style*="width"]) {
      width: fit-content !important;
      max-width: 100% !important;
    }

    table[data-table-align="center"],
    table[align="center"] {
      margin-left: auto !important;
      margin-right: auto !important;
    }

    table[data-table-align="right"],
    table[align="right"] {
      margin-left: auto !important;
      margin-right: 0 !important;
    }

    table[data-table-align="left"],
    table[align="left"] {
      margin-left: 0 !important;
      margin-right: auto !important;
    }

    tr {
      page-break-inside: avoid;
      page-break-after: auto;
    }

    th, td {
      min-width: 72px;
      border: 1px solid #94A3B8;
      padding: 5px 9px;
      vertical-align: middle;
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      line-height: ${config.lineHeight};
    }

    table p {
      margin: 0 !important;
      line-height: ${config.lineHeight} !important;
    }

    th {
      background-color: #F8FAFC;
      font-weight: 600;
    }
  </style>
  <style id="dynamic-config-styles">
    ${dynamicCss}
  </style>
</head>
<body>
  <div id="raw-document" style="display: none;">
    ${rawHojasHtml}
  </div>

  <div id="paged-output"></div>

  <script>
    (function() {
      var activeConfig = ${JSON.stringify(config).replace(/</g, '\\u003c')};
      var isForPrint = ${isForPrint};
      var hfConfig = ${JSON.stringify(options.headerFooterConfig || null).replace(/</g, '\\u003c')};
      var authorName = ${JSON.stringify(options.authorName || '').replace(/</g, '\\u003c')};
      var noteTitle = ${JSON.stringify(cleanTitle).replace(/</g, '\\u003c')};
      var currentDateFormatted = '${currentDateFormatted}';
      var showVeyraBranding = ${Boolean(options.showVeyraBranding)};

      window.__updatePdfPreview = function(newCss, newConfig) {
        var dynEl = document.getElementById('dynamic-config-styles');
        if (dynEl && newCss) {
          dynEl.textContent = newCss;
        }
        if (newConfig) {
          activeConfig = newConfig;
        }
        runPaginator();
      };

      window.addEventListener('message', function(ev) {
        if (!ev || !ev.data) return;
        if (ev.data.type === 'VEYRA_PDF_UPDATE_PREVIEW') {
          window.__updatePdfPreview(ev.data.css, ev.data.config);
        } else if (ev.data.type === 'VEYRA_PDF_SCROLL_TO') {
          var targetSheet = document.querySelector('[data-sheet-num="' + Number(ev.data.sheetIndex) + '"]');
          if (targetSheet && typeof targetSheet.scrollIntoView === 'function') {
            targetSheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      });

      function runPaginator() {
        var rawDoc = document.getElementById('raw-document');
        var output = document.getElementById('paged-output');
        if (!rawDoc || !output) return;

        output.innerHTML = '';

        var cfg = activeConfig;
        var hasHeader = !!cfg.includeHeader;
        var hasFooter = !!cfg.includeFooter;
        var sheetCount = 0;
        var currentSheet = null;
        var currentBody = null;

        function getZoneSlots(zone, sheetNum) {
          if (!hfConfig) return null;
          if (hfConfig.differentFirstPage && sheetNum === 1) {
            return zone === 'header' ? hfConfig.firstPageHeaderSlots : hfConfig.firstPageFooterSlots;
          }
          if (hfConfig.differentOddEven && sheetNum % 2 === 0) {
            return zone === 'header' ? hfConfig.evenPageHeaderSlots : hfConfig.evenPageFooterSlots;
          }
          return zone === 'header' ? hfConfig.headerSlots : hfConfig.footerSlots;
        }

        function getZonePreset(zone) {
          if (!hfConfig) return 'none';
          return zone === 'header' ? (hfConfig.headerPreset || 'none') : (hfConfig.footerPreset || 'none');
        }

        function interpolateText(raw, sheetNum, total) {
          if (!raw) return '';
          return raw
            .replace(/\{page\}/gi, String(sheetNum))
            .replace(/\{total\}/gi, String(total))
            .replace(/\{date\}/gi, currentDateFormatted)
            .replace(/\{time\}/gi, new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date()))
            .replace(/\{title\}/gi, noteTitle)
            .replace(/\{author\}/gi, authorName);
        }

        function renderZoneHtml(zone, sheetNum, total) {
          var preset = getZonePreset(zone);
          var slots = getZoneSlots(zone, sheetNum);
          var isEven = (sheetNum % 2 === 0);
          var textContentHtml = '';

          var headerDistCm = (hfConfig && typeof hfConfig.headerDistanceCm === 'number') ? hfConfig.headerDistanceCm : 1.25;
          var footerDistCm = (hfConfig && typeof hfConfig.footerDistanceCm === 'number') ? hfConfig.footerDistanceCm : 1.25;

          if (preset === 'movimiento') {
            if (isEven) {
              var leftVal = interpolateText((slots && slots.left) || '{title}', sheetNum, total);
              textContentHtml = '<div class="hf-movimiento even"><div class="hf-badge">' + sheetNum + '</div><div class="hf-title">' + leftVal + '</div></div>';
            } else {
              var rightVal = interpolateText((slots && slots.right) || '{title}', sheetNum, total);
              textContentHtml = '<div class="hf-movimiento odd"><div class="hf-title">' + rightVal + '</div><div class="hf-badge">' + sheetNum + '</div></div>';
            }
          } else if (preset === 'retrospectiva') {
            var leftText = interpolateText((slots && slots.left) || '{title}', sheetNum, total);
            var rightText = interpolateText((slots && slots.right) || (zone === 'header' ? '{date}' : 'Página {page}'), sheetNum, total);
            textContentHtml = '<div class="hf-retrospectiva"><div class="hf-ret-left">' + leftText + '</div><div class="hf-ret-right">' + rightText + '</div></div>';
          } else if (preset === 'segmento') {
            var leftText = interpolateText(slots ? slots.left : '', sheetNum, total);
            var centerText = interpolateText(slots ? slots.center : '', sheetNum, total);
            var rightText = interpolateText((slots && slots.right) || 'Página {page}', sheetNum, total);
            textContentHtml = '<div class="hf-segmento"><span>' + leftText + '</span><span>' + centerText + '</span><span>' + rightText + '</span></div>';
          } else if (preset === 'apa7') {
            var leftText = interpolateText((slots && slots.left) || '{title}', sheetNum, total);
            var rightText = String(sheetNum);
            textContentHtml = '<div class="hf-apa7"><span class="hf-apa-title">' + leftText + '</span><span>' + rightText + '</span></div>';
          } else {
            var hasCustomSlots = slots && (slots.left || slots.center || slots.right);
            if (!hasCustomSlots && preset === 'none') {
              if (zone === 'header') {
                var headerTitleText = cfg.includeHeaderTitle ? noteTitle : '';
                var headerDateText = cfg.includeHeaderDate ? currentDateFormatted : '';
                if (headerTitleText || headerDateText) {
                  textContentHtml = '<div class="hf-standard-slots"><div class="hf-col hf-left font-medium" style="color: #64748B;">' + headerTitleText + '</div><div class="hf-col hf-center"></div><div class="hf-col hf-right" style="color: #94A3B8;">' + headerDateText + '</div></div>';
                }
              } else {
                var leftDate = cfg.includeDate ? currentDateFormatted : '';
                var rightPage = cfg.includePageNumbers ? ('Página ' + sheetNum + ' de ' + total) : '';
                if (leftDate || rightPage) {
                  textContentHtml = '<div class="hf-standard-slots"><div class="hf-col hf-left" style="color: #94A3B8;">' + leftDate + '</div><div class="hf-col hf-center"></div><div class="hf-col hf-right" style="color: #94A3B8;">' + rightPage + '</div></div>';
                }
              }
            } else {
              var left = interpolateText(slots ? slots.left : '', sheetNum, total);
              var center = interpolateText(slots ? slots.center : '', sheetNum, total);
              var right = interpolateText(slots ? slots.right : '', sheetNum, total);

              // Si en slots se usó {title} por defecto pero se desactivó explícitamente includeHeaderTitle
              if (zone === 'header' && cfg.includeHeaderTitle === false && slots && slots.left === '{title}') {
                left = '';
              }

              if (zone === 'footer' && !right && cfg.includePageNumbers) {
                right = 'Página ' + sheetNum + ' de ' + total;
              }
              if (zone === 'footer' && !left && cfg.includeDate) {
                left = currentDateFormatted;
              }

              if (left || center || right) {
                textContentHtml = '<div class="hf-standard-slots"><div class="hf-col hf-left">' + left + '</div><div class="hf-col hf-center">' + center + '</div><div class="hf-col hf-right">' + right + '</div></div>';
              }
            }
          }

          var imagesHtml = '';
          if (slots && Array.isArray(slots.images) && slots.images.length > 0) {
            slots.images.forEach(function(img) {
              if (img && img.src) {
                imagesHtml += '<img class="hf-image" src="' + img.src + '" style="position: absolute; left: ' + (img.x || 0) + 'px; top: ' + (img.y || 0) + 'px; width: ' + (img.width || 80) + 'px !important; height: ' + (img.height || 40) + 'px !important; object-fit: contain;" />';
              }
            });
          }

          if (!imagesHtml && !textContentHtml) {
            return '';
          }

          var innerWrapper = '';
          if (textContentHtml) {
            if (zone === 'header') {
              innerWrapper = '<div class="sheet-header-inner" style="top: ' + headerDistCm + 'cm; padding-left: ' + cfg.margins.left + 'mm; padding-right: ' + cfg.margins.right + 'mm;">' + textContentHtml + '</div>';
            } else {
              innerWrapper = '<div class="sheet-footer-inner" style="bottom: ' + footerDistCm + 'cm; padding-left: ' + cfg.margins.left + 'mm; padding-right: ' + cfg.margins.right + 'mm;">' + textContentHtml + '</div>';
            }
          }

          return imagesHtml + innerWrapper;
        }

        function createNewSheet() {
          sheetCount++;
          var sheet = document.createElement('div');
          sheet.className = 'pdf-page-sheet';
          sheet.setAttribute('data-sheet-num', sheetCount);

          var badge = document.createElement('div');
          badge.className = 'sheet-badge';
          badge.textContent = 'Hoja ' + sheetCount;
          sheet.appendChild(badge);

          var header = document.createElement('div');
          header.className = 'sheet-header';
          if (!hasHeader) {
            header.style.display = 'none';
          }
          sheet.appendChild(header);

          var body = document.createElement('div');
          body.className = 'sheet-body';
          sheet.appendChild(body);

          var footer = document.createElement('div');
          footer.className = 'sheet-footer';
          if (!hasFooter) {
            footer.style.display = 'none';
          }
          sheet.appendChild(footer);

          output.appendChild(sheet);

          currentSheet = sheet;
          currentBody = body;
          return sheet;
        }

        function checkOverflow(container) {
          var last = container.lastElementChild;
          if (!last) return false;
          var cRect = container.getBoundingClientRect();
          var lRect = last.getBoundingClientRect();
          if (cRect.height > 0 && lRect.bottom > (cRect.bottom + 0.5)) return true;
          return false;
        }

        function trimLeadingWhitespace(rootEl) {
          while (rootEl.firstChild) {
            var first = rootEl.firstChild;
            if (first.nodeType === 3) {
              var trimmed = (first.textContent || '').replace(/^\s+/, '');
              if (!trimmed) {
                rootEl.removeChild(first);
                continue;
              }
              first.textContent = trimmed;
              break;
            }
            if (first.nodeType === 1) {
              if (first.tagName === 'BR') {
                rootEl.removeChild(first);
                continue;
              }
              if (!(first.textContent || '').trim() && !first.querySelector('img, svg')) {
                rootEl.removeChild(first);
                continue;
              }
              trimLeadingWhitespace(first);
              break;
            }
            break;
          }
        }

        function splitOverflowingParagraph(pEl, container) {
          if (
            typeof document.createTreeWalker !== 'function' ||
            typeof document.createRange !== 'function'
          ) {
            return null;
          }
          var cRect = container.getBoundingClientRect();
          if (!cRect || cRect.height <= 0) return null;
          var maxBottom = cRect.bottom + 0.5;

          var textNodes = [];
          var walker = document.createTreeWalker(pEl, NodeFilter.SHOW_TEXT, null);
          var curNode = walker.nextNode();
          while (curNode) {
            if (curNode.textContent && curNode.textContent.trim().length > 0) {
              textNodes.push(curNode);
            }
            curNode = walker.nextNode();
          }
          if (textNodes.length === 0) return null;

          var words = [];
          var range = document.createRange();
          for (var tIdx = 0; tIdx < textNodes.length; tIdx++) {
            var tn = textNodes[tIdx];
            var txt = tn.textContent || '';
            var re = /\S+/gu;
            var m;
            while ((m = re.exec(txt)) !== null) {
              try {
                range.setStart(tn, m.index);
                range.setEnd(tn, m.index + m[0].length);
                var rects = range.getClientRects();
                if (rects.length > 0) {
                  var r = rects[0];
                  words.push({
                    top: r.top,
                    bottom: r.bottom,
                    node: tn,
                    startOffset: m.index,
                    endOffset: m.index + m[0].length,
                    endsAtNodeEnd: (m.index + m[0].length) === txt.length,
                    startsAtNodeStart: m.index === 0,
                  });
                }
              } catch (e) {}
            }
          }
          if (words.length < 2) return null;

          var lines = [];
          var currentLine = [words[0]];
          for (var wIdx = 1; wIdx < words.length; wIdx++) {
            var w = words[wIdx];
            var prevW = currentLine[currentLine.length - 1];
            var prevCenter = (prevW.top + prevW.bottom) / 2;
            var curCenter = (w.top + w.bottom) / 2;
            if (Math.abs(curCenter - prevCenter) < 10) {
              currentLine.push(w);
            } else {
              lines.push(currentLine);
              currentLine = [w];
            }
          }
          if (currentLine.length > 0) lines.push(currentLine);
          if (lines.length <= 1) return null;

          var lastFittingIdx = -1;
          for (var lIdx = 0; lIdx < lines.length; lIdx++) {
            var lineBottom = lines[lIdx][0].bottom;
            for (var j = 1; j < lines[lIdx].length; j++) {
              if (lines[lIdx][j].bottom > lineBottom) lineBottom = lines[lIdx][j].bottom;
            }
            if (lineBottom <= maxBottom) {
              lastFittingIdx = lIdx;
            } else {
              break;
            }
          }

          var linesOnCurr = lastFittingIdx + 1;
          // Control de huérfanas (mínimo 2 líneas arriba)
          if (linesOnCurr < 2) return null;

          // Control de viudas (si queda 1 línea sola abajo, retroceder 1)
          var remaining = lines.length - linesOnCurr;
          if (remaining === 1) {
            if (linesOnCurr > 2) {
              lastFittingIdx -= 1;
            } else {
              return null;
            }
          }

          var splitLineWords = lines[lastFittingIdx];
          var lastWord = splitLineWords[splitLineWords.length - 1];
          // Nunca partir en medio de una palabra dividida en múltiples nodos de texto contiguos
          var globalLastIdx = words.indexOf(lastWord);
          if (
            globalLastIdx >= 0 &&
            globalLastIdx + 1 < words.length &&
            lastWord.endsAtNodeEnd &&
            words[globalLastIdx + 1].startsAtNodeStart &&
            lastWord.node !== words[globalLastIdx + 1].node
          ) {
            if (splitLineWords.length > 1) {
              lastWord = splitLineWords[splitLineWords.length - 2];
            } else if (lastFittingIdx > 0) {
              var prevLine = lines[lastFittingIdx - 1];
              lastWord = prevLine[prevLine.length - 1];
            } else {
              return null;
            }
          }
          try {
            var extractRange = document.createRange();
            extractRange.setStart(pEl, 0);
            extractRange.setEnd(lastWord.node, lastWord.endOffset);
            var firstFrag = extractRange.extractContents();
            var firstEl = pEl.cloneNode(false);
            firstEl.appendChild(firstFrag);
            trimLeadingWhitespace(pEl);
            pEl.style.textIndent = '0';
            if (!(pEl.textContent || '').trim()) return null;
            return { firstEl: firstEl, restEl: pEl };
          } catch (e) {
            return null;
          }
        }

        function isHeadingOrLeadElement(el) {
          if (!el) return false;
          if (/^H[1-6]$/.test(el.tagName)) return true;
          if (el.tagName === 'P' && el.getAttribute('data-doc-style') === 'title') return true;
          return false;
        }

        function moveToNewSheet(node) {
          // Mueve el nodo a una hoja nueva; si lo precede una cadena de encabezados (H1-H6 / Title),
          // los arrastra juntos (Keep with next) evitando crear hojas en blanco.
          var kids = Array.from(currentBody.children);
          var idx = kids.indexOf(node);
          var carryNodes = [];
          var cursor = idx - 1;
          while (cursor >= 0 && isHeadingOrLeadElement(kids[cursor])) {
            carryNodes.unshift(kids[cursor]);
            cursor--;
          }
          var canCarry = carryNodes.length > 0 && kids.length > carryNodes.length + 1;
          currentBody.removeChild(node);
          if (canCarry) {
            for (var c = 0; c < carryNodes.length; c++) {
              currentBody.removeChild(carryNodes[c]);
            }
          }
          createNewSheet();
          if (canCarry) {
            for (var c = 0; c < carryNodes.length; c++) {
              currentBody.appendChild(carryNodes[c]);
            }
          }
          currentBody.appendChild(node);
        }

        createNewSheet();

        // Normalizar anchos, alineación y ajuste de texto estilo Word de imágenes
        Array.from(rawDoc.querySelectorAll('img')).forEach(function(img) {
          var widthAttr = img.getAttribute('width');
          var dataWidth = img.getAttribute('data-width');
          var w = dataWidth || widthAttr;
          if (w && !isNaN(Number(w))) {
            var num = Number(w);
            if (num > 0 && num <= 100 && (!img.style.width || !img.style.width.includes('%'))) {
              img.style.width = num + '%';
            }
          }
          var wrap = img.getAttribute('data-wrap') || 'inline';
          var floatSide = img.getAttribute('data-float') === 'right' ? 'right' : 'left';
          var posMode = img.getAttribute('data-pos-mode') === 'page' ? 'page' : 'paragraph';
          var distT = Number(img.getAttribute('data-dist-t') || 8);
          var distB = Number(img.getAttribute('data-dist-b') || 8);
          var distL = Number(img.getAttribute('data-dist-l') || 14);
          var distR = Number(img.getAttribute('data-dist-r') || 14);
          var zOrder = Number(img.getAttribute('data-z-order') || 0);
          var caption = img.getAttribute('data-caption');

          if (wrap === 'square' || wrap === 'tight' || wrap === 'through') {
            img.style.cssFloat = floatSide;
            img.style.clear = 'none';
            img.style.margin = floatSide === 'left'
              ? (distT + 'px ' + distR + 'px ' + distB + 'px 0px')
              : (distT + 'px 0px ' + distB + 'px ' + distL + 'px');
            if ((wrap === 'tight' || wrap === 'through') && img.src) {
              img.style.shapeOutside = 'url("' + img.src + '")';
              img.style.shapeImageThreshold = wrap === 'through' ? '0.05' : '0.18';
              img.style.shapeMargin = Math.max(distL, distR, 6) + 'px';
            }
          } else if (wrap === 'behind' || wrap === 'front') {
            var offsetX = Number(img.getAttribute('data-offset-x') || 0);
            var offsetY = Number(img.getAttribute('data-offset-y') || 0);
            var existingAnchor = img.closest ? img.closest('.pdf-free-img-anchor') : null;
            if (!existingAnchor) {
              var anchor = document.createElement('div');
              anchor.className = 'pdf-free-img-anchor';
              anchor.style.position = posMode === 'page' ? 'static' : 'relative';
              if (img.parentNode) {
                img.parentNode.insertBefore(anchor, img);
              }
              anchor.appendChild(img);
            } else {
              existingAnchor.style.position = posMode === 'page' ? 'static' : 'relative';
            }
            img.style.position = 'absolute';
            img.style.left = offsetX + 'px';
            img.style.top = offsetY + 'px';
            img.style.zIndex = String(wrap === 'behind' ? -10 + zOrder : 15 + zOrder);
            img.style.margin = '0';
            if (wrap === 'behind') {
              img.style.opacity = '0.9';
            }
          } else {
            var textAlign = img.getAttribute('data-text-align') || img.style.textAlign;
            if (textAlign === 'left') {
              img.style.marginLeft = '0';
              img.style.marginRight = 'auto';
            } else if (textAlign === 'right') {
              img.style.marginLeft = 'auto';
              img.style.marginRight = '0';
            } else {
              img.style.marginLeft = 'auto';
              img.style.marginRight = 'auto';
            }
            if (caption && caption.trim() && img.parentNode && !(img.closest && img.closest('.pdf-img-figure'))) {
              var fig = document.createElement('figure');
              fig.className = 'pdf-img-figure';
              img.parentNode.insertBefore(fig, img);
              fig.appendChild(img);
              var figcap = document.createElement('figcaption');
              figcap.className = 'pdf-img-caption';
              figcap.textContent = caption.trim();
              if (img.style.width) figcap.style.width = img.style.width;
              figcap.style.marginLeft = img.style.marginLeft;
              figcap.style.marginRight = img.style.marginRight;
              fig.appendChild(figcap);
            }
          }
        });

        // Asegurar que todos los párrafos vacíos contengan al menos un <br> para respetar saltos de línea (Enters)
        Array.from(rawDoc.querySelectorAll('p')).forEach(function(pEl) {
          if (!pEl.childNodes.length || (pEl.childNodes.length === 1 && pEl.textContent.trim() === '')) {
            if (!pEl.querySelector('br')) {
              pEl.innerHTML = '<br>';
            }
          }
        });

        var rawHojas = Array.from(rawDoc.querySelectorAll('.raw-hoja'));
        output.classList.add('is-paginating');
        // Medir y paginar siempre a escala 1:1 para que la previsualización con zoom coincida exactamente con el PDF exportado
        var prevInlineZoom = output.style.zoom;
        output.style.zoom = '1';

        try {
        rawHojas.forEach(function(hoja, hojaIdx) {
          if (cfg.breakBetweenHojas && hojaIdx > 0 && currentBody.children.length > 0) {
            createNewSheet();
          }

          var elements = Array.from(hoja.children);
          elements.forEach(function(el) {
            if (el.classList && el.classList.contains('pdf-free-img-anchor')) {
              currentBody.appendChild(el.cloneNode(true));
              return;
            }
            if ((el.tagName === 'UL' || el.tagName === 'OL') && el.children.length > 1) {
              var currentList = el.cloneNode(false);
              currentBody.appendChild(currentList);

              var childrenArr = Array.from(el.children);
              var isOrdered = el.tagName === 'OL';
              var isReversed = isOrdered && el.hasAttribute('reversed');
              var step = isReversed ? -1 : 1;
              var rawStart = isOrdered && el.hasAttribute('start') ? parseInt(el.getAttribute('start'), 10) : NaN;
              var liCount = childrenArr.filter(function(c) { return c.tagName === 'LI'; }).length;
              var nextNumber = !isNaN(rawStart) ? rawStart : (isReversed ? liCount : 1);

              childrenArr.forEach(function(li) {
                var itemNumber = null;
                if (isOrdered && li.tagName === 'LI') {
                  var rawVal = li.hasAttribute('value') ? parseInt(li.getAttribute('value'), 10) : NaN;
                  itemNumber = !isNaN(rawVal) ? rawVal : nextNumber;
                  nextNumber = itemNumber + step;
                }

                var liClone = li.cloneNode(true);
                currentList.appendChild(liClone);

                if (checkOverflow(currentBody)) {
                  if (currentList.children.length > 1 || currentBody.children.length > 1) {
                    currentList.removeChild(liClone);
                    if (currentList.children.length === 0) {
                      currentBody.removeChild(currentList);
                    }
                    createNewSheet();
                    currentList = el.cloneNode(false);
                    if (isOrdered) {
                      var continuedStart = itemNumber !== null ? itemNumber : nextNumber;
                      currentList.setAttribute('start', String(continuedStart));
                    }
                    currentBody.appendChild(currentList);
                    currentList.appendChild(liClone);
                  }
                }
              });
              return;
            }

            var tableHost = null;
            var tableEl = null;
            if (el.tagName === 'TABLE') {
              tableEl = el;
            } else if (el.classList && el.classList.contains('tableWrapper')) {
              tableEl = el.querySelector('table');
              tableHost = el;
            }
            if (
              tableEl &&
              tableEl.querySelectorAll('tr').length > 1 &&
              !tableEl.querySelector('[rowspan]') &&
              !tableEl.querySelector('table table')
            ) {
              // Las tablas se reparten por filas entre hojas (repitiendo la cabecera) en lugar de
              // tratarse como un bloque indivisible que quedaría recortado si supera la hoja.
              var allRows = Array.from(tableEl.querySelectorAll('tr'));
              var headerRows = [];
              for (var hr = 0; hr < allRows.length - 1; hr++) {
                var rowCells = Array.from(allRows[hr].children);
                var onlyTh = rowCells.length > 0 && rowCells.every(function(c) { return c.tagName === 'TH'; });
                if (onlyTh) { headerRows.push(allRows[hr]); } else { break; }
              }
              var colGroup = tableEl.querySelector('colgroup');
              var makeTableFragment = function() {
                var host = tableHost ? tableHost.cloneNode(false) : null;
                var tbl = tableEl.cloneNode(false);
                if (colGroup) tbl.appendChild(colGroup.cloneNode(true));
                var tb = document.createElement('tbody');
                tbl.appendChild(tb);
                if (host) host.appendChild(tbl);
                return { root: host || tbl, tbody: tb };
              };
              var tFrag = makeTableFragment();
              currentBody.appendChild(tFrag.root);
              allRows.forEach(function(row) {
                var rowClone = row.cloneNode(true);
                tFrag.tbody.appendChild(rowClone);
                if (checkOverflow(currentBody)) {
                  var canMove = tFrag.tbody.children.length > 1 || currentBody.children.length > 1;
                  if (canMove) {
                    tFrag.tbody.removeChild(rowClone);
                    if (tFrag.tbody.children.length === 0) {
                      currentBody.removeChild(tFrag.root);
                    }
                    createNewSheet();
                    tFrag = makeTableFragment();
                    currentBody.appendChild(tFrag.root);
                    if (headerRows.indexOf(row) === -1) {
                      headerRows.forEach(function(h) { tFrag.tbody.appendChild(h.cloneNode(true)); });
                    }
                    tFrag.tbody.appendChild(rowClone);
                  }
                }
              });
              return;
            }

            var clone = el.cloneNode(true);
            currentBody.appendChild(clone);

            if (checkOverflow(currentBody)) {
              if (
                clone.tagName === 'P' &&
                !(clone.querySelector && clone.querySelector('img, table, iframe'))
              ) {
                while (clone && checkOverflow(currentBody)) {
                  var splitResult = splitOverflowingParagraph(clone, currentBody);
                  if (splitResult) {
                    currentBody.replaceChild(splitResult.firstEl, clone);
                    createNewSheet();
                    clone = splitResult.restEl;
                    currentBody.appendChild(clone);
                  } else {
                    if (currentBody.children.length > 1) {
                      moveToNewSheet(clone);
                    }
                    break;
                  }
                }
              } else if (currentBody.children.length > 1) {
                moveToNewSheet(clone);
              }
            }
          });
        });
        } finally {
          output.style.zoom = prevInlineZoom;
          output.classList.remove('is-paginating');
        }

        var allSheets = Array.from(output.querySelectorAll('.pdf-page-sheet'));
        var total = allSheets.length;

        allSheets.forEach(function(sheet, idx) {
          var sheetNum = idx + 1;
          var badge = sheet.querySelector('.sheet-badge');
          if (badge) {
            badge.textContent = 'Hoja ' + sheetNum + ' / ' + total;
          }

          var header = sheet.querySelector('.sheet-header');
          if (header) {
            if (!hasHeader) {
              header.style.display = 'none';
            } else {
              var headerHtml = renderZoneHtml('header', sheetNum, total);
              if (!headerHtml) {
                header.style.display = 'none';
              } else {
                header.style.display = 'block';
                header.innerHTML = headerHtml;
              }
            }
          }

          var footer = sheet.querySelector('.sheet-footer');
          if (footer) {
            var footerHtml = hasFooter ? renderZoneHtml('footer', sheetNum, total) : '';
            var brandingHtml = showVeyraBranding
              ? '<div style="position:absolute;bottom:4mm;left:0;right:0;text-align:center;font-size:8.5pt;color:#94a3b8;letter-spacing:0.02em;pointer-events:none;">Exportado con Veyra</div>'
              : '';
            if (!footerHtml && !brandingHtml) {
              footer.style.display = 'none';
            } else {
              footer.style.display = 'block';
              footer.innerHTML = footerHtml + brandingHtml;
            }
          }
        });

        try {
          window.__veyra_pagination_ready = true;
          window.parent.postMessage({ type: 'VEYRA_PDF_PAGES_COUNT', count: total }, '*');
        } catch(e) {}
      }

      var hasStartedPagination = false;
      function safeRunPaginator() {
        hasStartedPagination = true;
        try {
          runPaginator();
        } catch (err) {
          var rawDoc = document.getElementById('raw-document');
          var output = document.getElementById('paged-output');
          if (rawDoc && output && output.children.length === 0) {
            output.innerHTML = '<div class="pdf-page-sheet"><div class="sheet-body">' + rawDoc.innerHTML + '</div></div>';
          }
        }
      }

      function init() {
        var fallbackTimer = setTimeout(function() {
          if (!hasStartedPagination) safeRunPaginator();
        }, 500);

        if (document.fonts && document.fonts.ready) {
          document.fonts.ready
            .then(function() {
              clearTimeout(fallbackTimer);
              runWhenImagesLoaded();
            })
            .catch(function() {
              clearTimeout(fallbackTimer);
              runWhenImagesLoaded();
            });
        } else {
          clearTimeout(fallbackTimer);
          runWhenImagesLoaded();
        }
      }

      function runWhenImagesLoaded() {
        var imgs = Array.from(document.images);
        if (imgs.length === 0) {
          safeRunPaginator();
          return;
        }
        var pending = imgs.length;
        var imgFallback = setTimeout(safeRunPaginator, 1500);
        function done() {
          pending--;
          if (pending <= 0) {
            clearTimeout(imgFallback);
            safeRunPaginator();
          }
        }
        imgs.forEach(function(img) {
          if (img.complete) {
            done();
          } else {
            img.addEventListener('load', done);
            img.addEventListener('error', done);
          }
        });
        if (pending <= 0) {
          clearTimeout(imgFallback);
          safeRunPaginator();
        }
      }

      if (document.readyState === 'complete') {
        init();
      } else {
        window.addEventListener('load', init);
      }
    })();
  </script>
</body>
</html>`;
}
