import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_A4_HEADER_FOOTER_CONFIG,
  hasMeaningfulA4HeaderFooter,
} from '../../components/A4HeaderFooterTypes.ts';
import {
  parseTemplateContentPayload,
  serializeTemplateContentPayload,
} from '../templatesData.ts';

test('hasMeaningfulA4HeaderFooter returns false for null, undefined, and default config', () => {
  assert.equal(hasMeaningfulA4HeaderFooter(null), false);
  assert.equal(hasMeaningfulA4HeaderFooter(undefined), false);
  assert.equal(hasMeaningfulA4HeaderFooter(DEFAULT_A4_HEADER_FOOTER_CONFIG), false);
});

test('hasMeaningfulA4HeaderFooter returns true when preset or slot content is present', () => {
  assert.equal(
    hasMeaningfulA4HeaderFooter({
      ...DEFAULT_A4_HEADER_FOOTER_CONFIG,
      headerPreset: 'apa7',
    }),
    true
  );

  assert.equal(
    hasMeaningfulA4HeaderFooter({
      ...DEFAULT_A4_HEADER_FOOTER_CONFIG,
      footerSlots: { left: 'Confidencial', center: '', right: '', images: [] },
    }),
    true
  );

  assert.equal(
    hasMeaningfulA4HeaderFooter({
      ...DEFAULT_A4_HEADER_FOOTER_CONFIG,
      firstPageHeaderSlots: {
        left: '',
        center: '',
        right: '',
        logoUrl: 'https://example.com/logo.webp',
        images: [],
      },
    }),
    true
  );

  assert.equal(
    hasMeaningfulA4HeaderFooter({
      ...DEFAULT_A4_HEADER_FOOTER_CONFIG,
      evenPageFooterSlots: {
        left: '',
        center: '',
        right: '',
        images: [{ id: '1', src: 'https://example.com/a.png', x: 0, y: 0, width: 100, height: 40 }],
      },
    }),
    true
  );
});

test('serializeTemplateContentPayload returns plain HTML when header/footer is empty', () => {
  const html = '<p>Hola mundo</p>';
  assert.equal(serializeTemplateContentPayload(html, null), html);
  assert.equal(serializeTemplateContentPayload(html, DEFAULT_A4_HEADER_FOOTER_CONFIG), html);
});

test('serialize/parse round-trips v2 payload with header and footer', () => {
  const html = '<h1>Informe</h1><p>Contenido</p>';
  const hf = {
    ...DEFAULT_A4_HEADER_FOOTER_CONFIG,
    headerPreset: 'blank_3',
    headerSlots: { left: 'Mi Empresa', center: '', right: '{date}', images: [] },
    footerSlots: { left: '', center: 'Página {page}', right: '', images: [] },
  };

  const serialized = serializeTemplateContentPayload(html, hf);
  assert.equal(serialized.startsWith('{'), true);

  const parsed = parseTemplateContentPayload(serialized);
  assert.equal(parsed.html, html);
  assert.ok(parsed.a4HeaderFooterConfig);
  assert.equal(parsed.a4HeaderFooterConfig.headerPreset, 'blank_3');
  assert.equal(parsed.a4HeaderFooterConfig.headerSlots.left, 'Mi Empresa');
  assert.equal(parsed.a4HeaderFooterConfig.footerSlots.center, 'Página {page}');
});

test('parseTemplateContentPayload handles legacy plain HTML templates gracefully', () => {
  const legacyHtml = '<table class="veyra-table"><tr><td>Dato</td></tr></table>';
  const parsed = parseTemplateContentPayload(legacyHtml);
  assert.equal(parsed.html, legacyHtml);
  assert.equal(parsed.a4HeaderFooterConfig, undefined);
});

test('hasMeaningfulA4HeaderFooter and parseTemplateContentPayload support mobile-shaped configs and JSON strings', () => {
  const mobileCfg = {
    differentFirstPage: false,
    oddEvenDifferent: true,
    headerTopCm: 1.5,
    footerBottomCm: 1.4,
    header: { left: 'Universidad', center: '', right: '{date}', images: [] },
    footer: { left: '', center: 'Página {page}', right: '', images: [] },
  };
  assert.equal(hasMeaningfulA4HeaderFooter(mobileCfg), true);
  assert.equal(hasMeaningfulA4HeaderFooter(JSON.stringify(mobileCfg)), true);

  const payload = JSON.stringify({
    __veyraTemplateV: 2,
    html: '<p>Cuerpo</p>',
    a4HeaderFooterConfig: mobileCfg,
  });
  const parsed = parseTemplateContentPayload(payload);
  assert.equal(parsed.html, '<p>Cuerpo</p>');
  assert.ok(parsed.a4HeaderFooterConfig);
  assert.equal(parsed.a4HeaderFooterConfig.headerSlots.left, 'Universidad');
  assert.equal(parsed.a4HeaderFooterConfig.footerSlots.center, 'Página {page}');
  assert.equal(parsed.a4HeaderFooterConfig.differentOddEven, true);
  assert.equal(parsed.a4HeaderFooterConfig.headerDistanceCm, 1.5);
  assert.equal(parsed.a4HeaderFooterConfig.footerDistanceCm, 1.4);
});
