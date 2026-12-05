import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCellValue } from '../tableNumberFormat.ts';
import { evaluateTableGrid, parseCellNumericValue } from '../tableFormulaEngine.ts';

test('Formateo numérico ES/EU: punto para millares y coma para decimales', () => {
  assert.equal(formatCellValue('1200', { format: 'number' }), '1.200');
  assert.equal(formatCellValue('1234.5', { format: 'number', decimals: 2 }), '1.234,50');
  assert.equal(formatCellValue('1200', { format: 'currency', currencySymbol: '$' }), '$ 1.200');
  assert.equal(formatCellValue('1200', { format: 'currency', currencySymbol: '$', omitSymbol: true }), '1.200');
  assert.equal(formatCellValue('1234.5', { format: 'currency', decimals: 2, currencySymbol: '€' }), '€ 1.234,50');
  assert.equal(formatCellValue('-1234.5', { format: 'currency', decimals: 2, currencySymbol: '€' }), '-€ 1.234,50');
  assert.equal(formatCellValue('1234.5', { format: 'accounting', decimals: 2, currencySymbol: '$' }), '$ 1.234,50');
  assert.equal(formatCellValue('-1234.5', { format: 'accounting', decimals: 2, currencySymbol: '$' }), '$ (1.234,50)');
  assert.equal(formatCellValue('0.15', { format: 'percent', decimals: 2 }), '15,00%');
});

test('Formateo avanzado: fracción, científica, fechas, hora y errores', () => {
  assert.equal(formatCellValue('0.5', { format: 'fraction' }), '1/2');
  assert.equal(formatCellValue('1.25', { format: 'fraction' }), '1 1/4');
  assert.equal(formatCellValue('1234', { format: 'scientific', decimals: 2 }), '1.23E+03');
  assert.equal(formatCellValue('2026-12-04', { format: 'shortDate' }), '04/12/2026');
  assert.equal(formatCellValue('14:30:00', { format: 'time' }), '14:30');

  // Errores de fórmula y texto puro no se alteran
  assert.equal(formatCellValue('#DIV/0!', { format: 'currency' }), '#DIV/0!');
  assert.equal(formatCellValue('Total', { format: 'currency' }), 'Total');
});

test('Compatibilidad bidireccional: celdas con punto de millar se suman correctamente en fórmulas', () => {
  const formattedCurrency = formatCellValue('1500.75', { format: 'currency', decimals: 2, currencySymbol: '€' });
  assert.equal(parseCellNumericValue(formattedCurrency, { decimalSeparator: ',' }), 1500.75);

  const formattedPercent = formatCellValue('0.25', { format: 'percent', decimals: 2 });
  assert.equal(parseCellNumericValue(formattedPercent, { decimalSeparator: ',' }), 0.25);

  const { results } = evaluateTableGrid(1, 5, [
    { row: 0, col: 0, text: '1.200', decimalSeparator: ',' },
    { row: 1, col: 0, text: '800', decimalSeparator: ',' },
    { row: 2, col: 0, text: '500', decimalSeparator: ',' },
    { row: 3, col: 0, text: '2.500', decimalSeparator: ',' },
    { row: 4, col: 0, text: '', formula: '=SUMA(A1:A4)' },
  ]);
  assert.equal(results.get('4,0'), '5000');
});

test('Valor 0 en formato número, moneda y contabilidad se muestra como guion', () => {
  assert.equal(formatCellValue('0', { format: 'number' }), '-');
  assert.equal(formatCellValue('0', { format: 'number', decimals: 2 }), '-');
  assert.equal(formatCellValue('-0', { format: 'number' }), '-');
  assert.equal(formatCellValue('0', { format: 'currency', currencySymbol: '$' }), '$ -');
  assert.equal(formatCellValue('0', { format: 'currency', currencySymbol: '€', decimals: 2 }), '€ -');
  assert.equal(formatCellValue('0', { format: 'currency', currencySymbol: '$', omitSymbol: true }), '-');
  assert.equal(formatCellValue('0', { format: 'accounting', currencySymbol: '$' }), '$ -');
  assert.equal(formatCellValue('0', { format: 'accounting', currencySymbol: '$', omitSymbol: true }), '-');

  // El guion en celdas numéricas/moneda se interpreta como 0 cuando treatDashAsZero está activo
  assert.equal(parseCellNumericValue('-', { treatDashAsZero: true }), 0);
  assert.equal(parseCellNumericValue('$ -', { treatDashAsZero: true }), 0);
  assert.equal(parseCellNumericValue('-', { treatDashAsZero: false }), null);

  const { results } = evaluateTableGrid(1, 3, [
    { row: 0, col: 0, text: '-', decimalSeparator: ',', treatDashAsZero: true },
    { row: 1, col: 0, text: '100', decimalSeparator: ',', treatDashAsZero: true },
    { row: 2, col: 0, text: '', formula: '=PROMEDIO(A1:A2)' },
  ]);
  assert.equal(results.get('2,0'), '50');
});
