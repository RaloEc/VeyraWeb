import assert from 'node:assert/strict';
import {
  A4_HEIGHT_MM,
  A4_HEIGHT_PX,
  A4_STRIDE_PX,
  A4_WIDTH_MM,
  A4_WIDTH_PX,
  DEFAULT_DOCUMENT_LAYOUT,
  DEFAULT_DOCUMENT_TYPOGRAPHY,
  DOCUMENT_PROFILES,
  LEGACY_LAYOUT,
  WORD_LAYOUT,
  WORD_TYPOGRAPHY,
  getContentAreaMm,
  getPageSizeMm,
  getPageSizePx,
  layoutToCssVars,
  mmToPx,
  ptToPx,
  pxToMm,
  pxToPt,
  sanitizeMargins,
  typographyToCssVars,
} from '../documentLayout.ts';

const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} no es ~${b}`);

// 1. Dimensiones A4 exactas a 96 CSS DPI (sin redondear a 794 / 1123)
close(A4_WIDTH_PX, 793.7008);
close(A4_HEIGHT_PX, 1122.5197);
assert.equal(A4_WIDTH_MM, 210);
assert.equal(A4_HEIGHT_MM, 297);

// 2. Conversión de ida y vuelta sin pérdida
for (const mm of [1, 25.4, 30, 210, 297]) close(pxToMm(mmToPx(mm)), mm, 1e-9);
close(pxToPt(ptToPx(12)), 12, 1e-9);
close(ptToPx(12), 16, 1e-9); // 12pt = 16px
close(mmToPx(25.4), 96, 1e-9); // 1 pulgada

// 3. Sin deriva acumulada: 10 hojas físicas vs. redondeo antiguo (1123 px)
const tenSheetsExact = 10 * A4_HEIGHT_PX;
const tenSheetsLegacy = 10 * 1123;
assert.ok(tenSheetsLegacy - tenSheetsExact > 4, 'el redondeo antiguo acumulaba >4px en 10 hojas');
close(tenSheetsExact, mmToPx(2970), 1e-6);
close(A4_STRIDE_PX, A4_HEIGHT_PX + 36);

// 4. Orientación
assert.deepEqual(getPageSizeMm('portrait'), { widthMm: 210, heightMm: 297 });
assert.deepEqual(getPageSizeMm('landscape'), { widthMm: 297, heightMm: 210 });
const land = getPageSizePx('landscape');
close(land.widthPx, A4_HEIGHT_PX);
close(land.heightPx, A4_WIDTH_PX);

// 5. Márgenes "normales" de Word: área útil 159,2 x 246,2 mm
assert.deepEqual(getContentAreaMm(WORD_LAYOUT), { widthMm: 159.2, heightMm: 246.2 });
// Perfil heredado (documentos existentes): 150 x 247 mm
assert.deepEqual(getContentAreaMm(LEGACY_LAYOUT), { widthMm: 150, heightMm: 247 });
// En horizontal el área útil se intercambia
assert.deepEqual(getContentAreaMm({ ...WORD_LAYOUT, orientation: 'landscape' }), {
  widthMm: 246.2,
  heightMm: 159.2,
});

// 6. El perfil por defecto coincide con Microsoft Word (25,4 mm / Aptos 12 pt)
assert.equal(DEFAULT_DOCUMENT_LAYOUT, WORD_LAYOUT);
assert.equal(DEFAULT_DOCUMENT_TYPOGRAPHY, WORD_TYPOGRAPHY);
assert.deepEqual(DEFAULT_DOCUMENT_LAYOUT.margins, { top: 25.4, right: 25.4, bottom: 25.4, left: 25.4 });
assert.equal(DOCUMENT_PROFILES.word.layout, WORD_LAYOUT);

// 7. Tipografía de referencia Word (pt)
assert.equal(WORD_TYPOGRAPHY.bodyPt, 12);
assert.equal(WORD_TYPOGRAPHY.lineHeight, 1.08);
assert.equal(WORD_TYPOGRAPHY.paragraphAfterPt, 8);
assert.equal(WORD_TYPOGRAPHY.titlePt, 24);
assert.equal(WORD_TYPOGRAPHY.h1Pt, 16);
assert.equal(WORD_TYPOGRAPHY.h2Pt, 14);
assert.equal(WORD_TYPOGRAPHY.h3Pt, 12);
assert.equal(WORD_TYPOGRAPHY.secondaryPt, 10);
assert.equal(WORD_TYPOGRAPHY.footerPt, 9);
assert.equal(WORD_TYPOGRAPHY.color, '#000000');
assert.match(WORD_TYPOGRAPHY.fontStack, /^Aptos/);
assert.match(WORD_TYPOGRAPHY.fontStack, /sans-serif$/); // alternativa genérica si falta Aptos

// 8. Variables CSS: mm para geometría y pt (nunca rem) para tipografía
const geo = layoutToCssVars(DEFAULT_DOCUMENT_LAYOUT);
assert.equal(geo['--a4-margin-left'], '25.4mm');
assert.equal(geo['--a4-page-width'], '210mm');
const typo = typographyToCssVars(DEFAULT_DOCUMENT_TYPOGRAPHY);
for (const [k, v] of Object.entries(typo)) {
  if (k.endsWith('-size')) assert.match(v, /pt$/, `${k} debe estar en pt`);
  assert.doesNotMatch(v, /rem/, `${k} no puede usar rem`);
}
// Equivalencia exacta con Word en px a 96 DPI (12pt = 16px, 16pt = 21.333px, 14pt = 18.667px)
close(ptToPx(DEFAULT_DOCUMENT_TYPOGRAPHY.bodyPt), 16);
close(ptToPx(DEFAULT_DOCUMENT_TYPOGRAPHY.h1Pt), 21.3333);
close(ptToPx(DEFAULT_DOCUMENT_TYPOGRAPHY.h2Pt), 18.6667);
close(ptToPx(DEFAULT_DOCUMENT_TYPOGRAPHY.h3Pt), 16);

// 9. Saneado de márgenes persistidos (no sobrescribe valores válidos, descarta inválidos)
assert.deepEqual(sanitizeMargins({ top: 10, right: 12, bottom: 14, left: 16 }), {
  top: 10,
  right: 12,
  bottom: 14,
  left: 16,
});
assert.deepEqual(sanitizeMargins({ top: -5, right: NaN, bottom: 'x', left: 999 }), LEGACY_LAYOUT.margins);
assert.deepEqual(sanitizeMargins(null), LEGACY_LAYOUT.margins);

// 10. Propiedades independientes explícitas por cada nivel (Title, Subtitle, H1, H2, H3)
for (const key of ['title', 'subtitle', 'h1', 'h2', 'h3']) {
  const spec = DEFAULT_DOCUMENT_TYPOGRAPHY.headingStyles[key];
  assert.ok(spec, `headingStyles.${key} debe existir`);
  assert.equal(typeof spec.fontStack, 'string');
  assert.ok(spec.fontSizePt > 0);
  assert.ok(spec.fontWeight >= 400);
  assert.equal(typeof spec.color, 'string');
  assert.ok(spec.lineHeight > 1);
  assert.ok(spec.marginTopPt >= 0);
  assert.ok(spec.marginBottomPt >= 0);
  assert.equal(typeof spec.letterSpacing, 'string');
  assert.equal(typo[`--a4-${key}-size`], `${spec.fontSizePt}pt`);
  assert.equal(typo[`--a4-${key}-weight`], String(spec.fontWeight));
  assert.equal(typo[`--a4-${key}-line-height`], String(spec.lineHeight));
  assert.equal(typo[`--a4-${key}-margin-top`], `${spec.marginTopPt}pt`);
  assert.equal(typo[`--a4-${key}-margin-bottom`], `${spec.marginBottomPt}pt`);
}

console.log('documentLayout: todas las comprobaciones pasaron');
