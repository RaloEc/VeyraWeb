import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractHashtags,
  extractHashtagsFromNote,
  computeTagSyncDiff,
} from '../hashtagParser.ts';

test('extractHashtags ignora colores hexadecimales, entidades y URLs con #ancla', () => {
  const sample =
    'Revisar #clase y #universidad. Color #FF0000 o #abc no es tag. ' +
    'Entidad &#39;cita&#39; ni URL https://ejemplo.com/docs#seccion-2 tampoco. ' +
    'Número #2026 tampoco.';
  const tags = extractHashtags(sample);
  assert.deepEqual(tags, ['clase', 'universidad']);
});

test('extractHashtagsFromNote extrae hashtags del título y del contenido paginado HTML decodificando entidades', () => {
  const paginatedContent = JSON.stringify({
    isPaginated: true,
    version: 2,
    pages: [
      {
        id: 'p1',
        content:
          '<p>Apuntes de &#39;Física&#39; <span style="color: #0D9488">#fisica</span></p>' +
          '<p>Ver https://uni.edu/guia#tema1 para #examen_final</p>',
      },
    ],
  });

  const tags = extractHashtagsFromNote('Resumen #parcial', paginatedContent);
  assert.deepEqual(tags, ['parcial', 'fisica', 'examen_final']);
});

test('computeTagSyncDiff detecta altas y bajas cuando un hashtag desaparece del contenido', () => {
  const current = ['tag-clase', 'tag-examen'];
  const desired = ['tag-clase', 'tag-proyecto'];
  const diff = computeTagSyncDiff(current, desired);
  assert.deepEqual(diff.toAdd, ['tag-proyecto']);
  assert.deepEqual(diff.toRemove, ['tag-examen']);
});
