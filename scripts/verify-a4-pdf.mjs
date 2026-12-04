/**
 * Verificación real (navegador Chromium/Edge headless) del exportador PDF A4 de Veyra.
 *
 * - Genera el HTML con el MISMO builder que usa la app (`buildPdfDocumentHtml`).
 * - Lo carga en Edge/Chrome headless, deja correr el paginador de hojas y mide el DOM.
 * - Imprime a PDF (`--print-to-pdf`) y compara nº de hojas del DOM vs nº de páginas del PDF,
 *   tamaño de página (MediaBox), recortes de contenido, hojas vacías, encabezados huérfanos,
 *   filas de tabla perdidas, cabeceras repetidas e imágenes que exceden la hoja.
 *
 * Uso:  node scripts/verify-a4-pdf.mjs
 * Requiere Microsoft Edge o Google Chrome instalado (no añade dependencias).
 */
import { createServer } from 'vite';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BROWSERS = [
  process.env.VEYRA_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const browser = BROWSERS.find((p) => existsSync(p));
if (!browser) {
  console.error('No se encontró Chrome/Edge. Define VEYRA_BROWSER con la ruta del ejecutable.');
  process.exit(2);
}

const work = mkdtempSync(path.join(tmpdir(), 'veyra-a4-'));

const stubSanitize = {
  name: 'stub-sanitize-html',
  enforce: 'pre',
  resolveId(id) {
    if (id.replace(/\\/g, '/').endsWith('lib/sanitizeHtml')) return '\0stub-sanitize';
    return null;
  },
  load(id) {
    if (id === '\0stub-sanitize') return 'export const sanitizeRichHtml = (h) => h;';
    return null;
  },
};

const server = await createServer({
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true, include: [] },
  plugins: [stubSanitize],
});

const { buildPdfDocumentHtml } = await server.ssrLoadModule('/src/modules/notes/pdf/pdfTemplateBuilder.ts');
const { DEFAULT_PDF_CONFIG } = await server.ssrLoadModule('/src/modules/notes/pdf/pdfExportTypes.ts');

// ───────────────────────── Contenido sintético ─────────────────────────
const LOREM =
  'Programación avanzada: está diseñada para que el niño, la señora y el ingeniero comprendan ' +
  'cómo se distribuye el texto entre páginas; además verifica acentos (á é í ó ú), la eñe (ñ) y ' +
  '¿signos de apertura? ¡correctamente! ';

const para = (n, marker) =>
  `<p>${marker ? `[[${marker}]] ` : ''}${LOREM.repeat(n)}</p>`;

const docOnePage = [`<h1>Documento corto</h1>${para(2, 'ONE-1')}${para(1, 'ONE-2')}`];

const docTen = [
  Array.from({ length: 45 }, (_, i) => `<h2>Sección ${i + 1}</h2>${para(4, `TEN-${i + 1}`)}`).join(''),
];

const docHeadings = [
  Array.from({ length: 80 }, (_, i) => `<h2>Encabezado ${i + 1}</h2>${para(2 + (i % 5), `HDG-${i + 1}`)}`).join(''),
];

const svg = (w, h, color) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${color}"/><text x="20" y="60" font-size="48" fill="white">${w}x${h}</text></svg>`
  )}`;

const docImages = [
  `<p>[[IMG-0]] antes</p>` +
    `<img src="${svg(120, 80, '#2563eb')}" alt="pequena" />` +
    para(3, 'IMG-1') +
    `<img src="${svg(2000, 3200, '#dc2626')}" alt="alta" style="width: 100%;" />` +
    para(3, 'IMG-2') +
    `<img src="${svg(2400, 600, '#16a34a')}" alt="ancha" />` +
    para(2, 'IMG-3'),
];

const rows = (n) =>
  Array.from(
    { length: n },
    (_, i) => `<tr><td>Fila ${i + 1}</td><td>Descripción de la fila ${i + 1}: acentos áéíóú ñ</td><td>${i * 7}</td></tr>`
  ).join('');

const docTable = [
  `${para(3, 'TBL-0')}<table><tbody><tr><th>Id</th><th>Detalle</th><th>Valor</th></tr>${rows(90)}</tbody></table>${para(2, 'TBL-1')}`,
];

const docHojas = [para(3, 'H1'), para(3, 'H2'), para(3, 'H3')];

// ───────────────────────── Medición dentro del navegador ─────────────────────────
const MEASURE_SCRIPT = `
<script>
(function () {
  function measure() {
    var sheets = Array.prototype.slice.call(document.querySelectorAll('.pdf-page-sheet'));
    var out = { sheets: sheets.length, clipped: [], empty: [], headingLast: [], images: [], tableRows: 0, tableHeaderRepeats: 0, tableFragments: 0, text: document.getElementById('paged-output') ? document.getElementById('paged-output').textContent : '' };
    sheets.forEach(function (sheet, idx) {
      var body = sheet.querySelector('.sheet-body');
      if (!body) return;
      var bb = body.getBoundingClientRect();
      var kids = Array.prototype.slice.call(body.children);
      if (body.scrollHeight > body.clientHeight + 1) out.clipped.push(idx + 1);
      kids.forEach(function (k) { if (k.getBoundingClientRect().bottom > bb.bottom + 1) out.clipped.push(idx + 1); });
      var visible = kids.filter(function (k) { return (k.textContent || '').trim() || k.tagName === 'IMG' || k.tagName === 'TABLE' || k.querySelector('img,table'); });
      if (visible.length === 0) out.empty.push(idx + 1);
      var last = kids[kids.length - 1];
      if (last && /^H[1-6]$/.test(last.tagName)) out.headingLast.push(idx + 1);
      Array.prototype.slice.call(body.querySelectorAll('img')).forEach(function (img) {
        var r = img.getBoundingClientRect();
        var nat = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
        out.images.push({ sheet: idx + 1, w: r.width, h: r.height, bodyW: bb.width, bodyH: bb.height, ratioNatural: nat });
      });
      Array.prototype.slice.call(body.querySelectorAll('table')).forEach(function (t) {
        out.tableFragments++;
        var trs = Array.prototype.slice.call(t.querySelectorAll('tr'));
        trs.forEach(function (tr) { if (!tr.querySelector('th')) out.tableRows++; });
        if (idx > 0 && trs[0] && trs[0].querySelector('th')) out.tableHeaderRepeats++;
      });
    });
    var pre = document.createElement('pre');
    pre.id = 'veyra-metrics';
    pre.textContent = JSON.stringify(out);
    document.body.appendChild(pre);
  }
  var tries = 0;
  (function wait() {
    if (window.__veyra_pagination_ready || tries++ > 200) { setTimeout(measure, 400); return; }
    setTimeout(wait, 50);
  })();
})();
</script>`;

function runBrowser(args) {
  return spawnSync(browser, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 180000 });
}

function pdfInfo(file) {
  const buf = readFileSync(file).toString('latin1');
  const counts = [...buf.matchAll(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)/g)].map((m) => Number(m[1]));
  const alt = [...buf.matchAll(/\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages/g)].map((m) => Number(m[1]));
  const pageObjs = [...buf.matchAll(/\/Type\s*\/Page(?![s\w])/g)].length;
  const pages = Math.max(0, ...counts, ...alt) || pageObjs;
  const mb = buf.match(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/);
  return {
    pages,
    widthPt: mb ? Number(mb[3]) - Number(mb[1]) : null,
    heightPt: mb ? Number(mb[4]) - Number(mb[2]) : null,
  };
}

const cases = [];
const add = (name, hojas, cfg = {}, expect = {}) => cases.push({ name, hojas, cfg, expect });

add('1. Documento de una página', docOnePage, {}, { sheets: 1 });
add('2/3. Documento largo (>=10 páginas) con múltiples saltos automáticos', docTen, {}, { minSheets: 10 });
add('5. Encabezados cerca del final de página (sin huérfanos)', docHeadings, {}, { noHeadingLast: true, minSheets: 5 });
add('6. Imágenes pequeñas y grandes', docImages, {}, { imagesFit: true });
add('7. Tabla de 90 filas en varias páginas (cabecera repetida)', docTable, {}, { tableRows: 90, headerRepeats: true });
add('8. Varias hojas Veyra (saltos manuales/entre hojas)', docHojas, { breakBetweenHojas: true }, { minSheets: 3 });
add('9. Orientación horizontal', docTen, { orientation: 'landscape' }, { landscape: true, minSheets: 10 });
add(
  '10. Márgenes Word normales (25,4 mm)',
  docTen,
  { margins: { top: 25.4, right: 25.4, bottom: 25.4, left: 25.4 }, marginPresetId: 'custom' },
  { minSheets: 10 }
);
add('11. Caracteres españoles', docOnePage, {}, { text: ['á é í ó ú', 'ñ', '¿signos de apertura?', '¡correctamente!'] });

const results = [];
let failures = 0;
const fail = (c, msg) => {
  failures++;
  c.problems.push(msg);
};

for (const c of cases) {
  c.problems = [];
  const config = { ...DEFAULT_PDF_CONFIG, includeHeader: false, includeFooter: false, ...c.cfg };
  const pages = c.hojas.map((content, i) => ({ id: `p${i}`, content }));
  const cleanHtml = buildPdfDocumentHtml('Verificación A4', pages, config, { isForPrint: true });
  const domHtml = cleanHtml.replace('</body>', `${MEASURE_SCRIPT}</body>`);
  const safe = c.name.replace(/[^\w]+/g, '_').slice(0, 40);
  const domHtmlPath = path.join(work, `${safe}.dom.html`);
  const pdfHtmlPath = path.join(work, `${safe}.pdf.html`);
  const pdfPath = path.join(work, `${safe}.pdf`);
  writeFileSync(domHtmlPath, domHtml, 'utf8');
  writeFileSync(pdfHtmlPath, cleanHtml, 'utf8');
  const domUrl = pathToFileURL(domHtmlPath).href;
  const pdfUrl = pathToFileURL(pdfHtmlPath).href;
  const common = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    `--user-data-dir=${path.join(work, 'profile')}`,
    '--virtual-time-budget=25000',
  ];

  const dump = runBrowser([...common, '--dump-dom', domUrl]);
  const m = (dump.stdout || '').match(/<pre id="veyra-metrics">([\s\S]*?)<\/pre>/);
  if (!m) {
    fail(c, 'No se obtuvieron métricas del DOM (el paginador no terminó).');
    results.push(c);
    continue;
  }
  const metrics = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));

  runBrowser([...common, '--no-pdf-header-footer', `--print-to-pdf=${pdfPath}`, pdfUrl]);
  const info = existsSync(pdfPath) ? pdfInfo(pdfPath) : { pages: 0 };
  c.metrics = { domSheets: metrics.sheets, pdfPages: info.pages, mediaBoxPt: [info.widthPt, info.heightPt] };

  if (metrics.sheets !== info.pages) fail(c, `Hojas del DOM (${metrics.sheets}) != páginas del PDF (${info.pages})`);
  if (metrics.clipped.length) fail(c, `Contenido recortado en hojas: ${[...new Set(metrics.clipped)].join(',')}`);
  if (metrics.empty.length) fail(c, `Hojas vacías: ${metrics.empty.join(',')}`);

  const expectW = c.expect.landscape ? 841.89 : 595.28;
  const expectH = c.expect.landscape ? 595.28 : 841.89;
  if (info.widthPt == null || Math.abs(info.widthPt - expectW) > 1 || Math.abs(info.heightPt - expectH) > 1) {
    fail(c, `Tamaño de página ${info.widthPt}x${info.heightPt}pt != ${expectW}x${expectH}pt`);
  }
  if (c.expect.sheets && metrics.sheets !== c.expect.sheets) fail(c, `Se esperaban ${c.expect.sheets} hojas, hay ${metrics.sheets}`);
  if (c.expect.minSheets && metrics.sheets < c.expect.minSheets) fail(c, `Se esperaban >= ${c.expect.minSheets} hojas, hay ${metrics.sheets}`);
  if (c.expect.noHeadingLast && metrics.headingLast.length) fail(c, `Encabezado huérfano al final de hoja(s): ${metrics.headingLast.join(',')}`);
  if (c.expect.imagesFit) {
    for (const im of metrics.images) {
      if (im.h > im.bodyH + 1 || im.w > im.bodyW + 1) fail(c, `Imagen excede la hoja (${im.w.toFixed(0)}x${im.h.toFixed(0)} en cuerpo ${im.bodyW.toFixed(0)}x${im.bodyH.toFixed(0)})`);
    }
    if (metrics.images.length !== 3) fail(c, `Se esperaban 3 imágenes, hay ${metrics.images.length}`);
  }
  if (c.expect.tableRows && metrics.tableRows !== c.expect.tableRows) fail(c, `Filas de tabla ${metrics.tableRows} != ${c.expect.tableRows}`);
  if (c.expect.headerRepeats && !(metrics.tableFragments > 1 && metrics.tableHeaderRepeats === metrics.tableFragments - 1)) {
    fail(c, `Cabecera de tabla no repetida (fragmentos=${metrics.tableFragments}, repeticiones=${metrics.tableHeaderRepeats})`);
  }
  for (const t of c.expect.text || []) if (!metrics.text.includes(t)) fail(c, `Falta texto "${t}" en el documento paginado`);

  // Ningún marcador de contenido debe perderse
  const markers = new Set();
  for (const h of c.hojas) for (const mm of h.matchAll(/\[\[([^\]]+)\]\]/g)) markers.add(mm[1]);
  for (const mk of markers) if (!metrics.text.includes(`[[${mk}]]`)) fail(c, `Se perdió contenido: marcador ${mk}`);

  results.push(c);
}

await server.close();
try { rmSync(work, { recursive: true, force: true }); } catch { /* noop */ }

console.log(`\nNavegador: ${browser}\n`);
for (const c of results) {
  const status = c.problems.length ? 'FALLO' : 'OK   ';
  console.log(`[${status}] ${c.name}`);
  if (c.metrics) console.log(`        DOM=${c.metrics.domSheets} hojas | PDF=${c.metrics.pdfPages} páginas | MediaBox=${c.metrics.mediaBoxPt.map((n) => n && n.toFixed(2)).join('x')}pt`);
  for (const p of c.problems) console.log(`        - ${p}`);
}
console.log(failures ? `\n${failures} problema(s) detectado(s).` : '\nTodas las verificaciones PDF pasaron.');
process.exit(failures ? 1 : 0);
