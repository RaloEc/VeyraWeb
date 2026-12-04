import type { CSSProperties } from 'react';
import {
  DEFAULT_DOCUMENT_LAYOUT,
  DEFAULT_DOCUMENT_TYPOGRAPHY,
  layoutToCssVars,
  typographyToCssVars,
} from './documentLayout';

/**
 * Variables CSS (márgenes, tamaño de hoja y tipografía en pt) que se inyectan como estilo inline
 * en cada hoja `.a4-page-mode`. Derivadas de `documentLayout.ts` (única fuente de verdad).
 */
export const A4_SHEET_STYLE: CSSProperties = {
  ...layoutToCssVars(DEFAULT_DOCUMENT_LAYOUT),
  ...typographyToCssVars(DEFAULT_DOCUMENT_TYPOGRAPHY),
} as CSSProperties;
