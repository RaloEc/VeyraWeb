import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateTableGrid,
  parseCellNumericValue,
  formatTodayDate,
  FORMULA_FUNCTION_CATALOG,
} from '../tableFormulaEngine.ts';

function evalSingle(formula, extraCells = []) {
  const cells = [
    ...extraCells,
    { row: 0, col: 0, text: '', formula }, // A1 si no se sobreescribe
  ];
  // Si extraCells ya incluye (0,0), poner la fórmula en Z1 (row 0, col 25)
  const hasA1 = extraCells.some((c) => c.row === 0 && c.col === 0);
  if (hasA1) {
    const targetRow = 9;
    const targetCol = 9; // J10
    const { results } = evaluateTableGrid(10, 10, [
      ...extraCells,
      { row: targetRow, col: targetCol, text: '', formula },
    ]);
    return results.get(`${targetRow},${targetCol}`);
  }
  const { results } = evaluateTableGrid(10, 10, cells);
  return results.get('0,0');
}

test('Casos mínimos obligatorios del motor', () => {
  assert.equal(evalSingle('=SUMA(10;20;30)'), '60');
  assert.equal(evalSingle('=PROMEDIO(10;20;30)'), '20');
  assert.equal(evalSingle('=RESTA(20;5;3)'), '12');
  assert.equal(evalSingle('=PRODUCTO(2;3;4)'), '24');
  assert.equal(evalSingle('=MIN(10;50;20)'), '10');
  assert.equal(evalSingle('=MAX(10;50;20)'), '50');
  assert.equal(evalSingle('=ABS(-25)'), '25');
  assert.equal(evalSingle('=REDONDEAR(-1.5;0)'), '-2');
  assert.equal(evalSingle('=2^3'), '8');
  assert.equal(evalSingle('=200*15%'), '30');
  assert.equal(evalSingle('=SI(10>5;100;0)'), '100');

  // División protegida: B1 = 0 -> devuelve 0 sin #DIV/0!
  assert.equal(
    evalSingle('=SI(B1=0;0;A1/B1)', [
      { row: 0, col: 0, text: '100' }, // A1
      { row: 0, col: 1, text: '0' },   // B1
    ]),
    '0'
  );
  // Cuando B1 != 0 -> ejecuta A1/B1
  assert.equal(
    evalSingle('=SI(B1=0;0;A1/B1)', [
      { row: 0, col: 0, text: '100' },
      { row: 0, col: 1, text: '4' },
    ]),
    '25'
  );
});

test('SI / IF: evaluación perezosa, validación sintáctica y casos límite', () => {
  // Condición verdadera y falsa
  assert.equal(evalSingle('=SI(5>2;"Sí";"No")'), 'Sí');
  assert.equal(evalSingle('=SI(5<2;"Sí";"No")'), 'No');

  // Rama no seleccionada con errores (#DIV/0! o función inexistente) no se ejecuta
  assert.equal(evalSingle('=SI(1=1;42;1/0)'), '42');
  assert.equal(evalSingle('=SI(1=2;1/0;99)'), '99');
  assert.equal(evalSingle('=SI(1=1;42;NOEXISTE(1))'), '42');

  // Error en la condición se propaga
  assert.equal(evalSingle('=SI(1/0=1;10;20)'), '#DIV/0!');

  // Validación sintáctica de rama no seleccionada
  assert.equal(evalSingle('=SI(1=1;10;5+)'), '#ERROR!');
  assert.equal(evalSingle('=SI(1=1;10;(2+3)'), '#ERROR!');

  // Tercer argumento omitido -> FALSO cuando la condición es falsa
  assert.equal(evalSingle('=SI(1>5;100)'), 'FALSO');
  assert.equal(evalSingle('=SI(5>1;100)'), '100');

  // Funciones anidadas y celdas vacías
  assert.equal(
    evalSingle('=SI(A1>10;SI(B1=0;0;A1/B1);-1)', [
      { row: 0, col: 0, text: '20' },
      { row: 0, col: 1, text: '0' },
    ]),
    '0'
  );
  assert.equal(
    evalSingle('=SI(A1=0;"Vacía";"Con dato")', [{ row: 0, col: 0, text: '' }]),
    'Vacía'
  );
});

test('CONTAR / COUNT: rangos vs argumentos directos y tipos de datos', () => {
  const grid = [
    { row: 0, col: 0, text: '10' },                         // A1: número
    { row: 1, col: 0, text: 'Hola' },                       // A2: texto
    { row: 2, col: 0, text: '', formula: '=SI(1=1;"123";"x")' }, // A3: texto numérico retornado por fórmula
    { row: 3, col: 0, text: '', formula: '=10>5' },         // A4: booleano VERDADERO
    { row: 4, col: 0, text: '' },                           // A5: celda vacía
    { row: 5, col: 0, text: '45320' },                      // A6: fecha almacenada numéricamente (serial Excel)
    { row: 6, col: 0, text: 'VERDADERO' },                  // A7: texto booleano
  ];

  // En rango A1:A7 solo cuentan A1 (10) y A6 (45320) -> 2
  assert.equal(evalSingle('=CONTAR(A1:A7)', grid), '2');

  // Referencia directa a celda no numérica también se ignora (como en Excel)
  assert.equal(evalSingle('=CONTAR(A1;A2;A3;A4;A5)', grid), '1');

  // Argumentos directos: números, strings numéricos y booleanos sí cuentan; texto puro no
  assert.equal(evalSingle('=CONTAR(10;20;"30";VERDADERO;"hola")'), '4');
});

test('REDONDEAR / ROUND: positivos, negativos, mitades y precisión decimal', () => {
  assert.equal(evalSingle('=REDONDEAR(1.5;0)'), '2');
  assert.equal(evalSingle('=REDONDEAR(-1.5;0)'), '-2');
  assert.equal(evalSingle('=REDONDEAR(1.25;1)'), '1.3');
  assert.equal(evalSingle('=REDONDEAR(-1.25;1)'), '-1.3');
  assert.equal(evalSingle('=REDONDEAR(1234;-2)'), '1200');
  assert.equal(evalSingle('=REDONDEAR(1250;-2)'), '1300');
  assert.equal(evalSingle('=REDONDEAR(1.005;2)'), '1.01');
  assert.equal(evalSingle('=REDONDEAR(-1.005;2)'), '-1.01');
  assert.equal(evalSingle('=REDONDEAR(0;2)'), '0');
});

test('SUMA, PROMEDIO, RESTA, PRODUCTO, MIN, MAX, ABS y operadores', () => {
  const grid = [
    { row: 0, col: 0, text: '10' },
    { row: 1, col: 0, text: 'Texto' },
    { row: 2, col: 0, text: '', formula: '=10>5' }, // booleano en rango debe ignorarse
    { row: 3, col: 0, text: '' },
    { row: 4, col: 0, text: '20' },
  ];

  assert.equal(evalSingle('=SUMA(A1:A5)', grid), '30');
  assert.equal(evalSingle('=PROMEDIO(A1:A5)', grid), '15');
  assert.equal(evalSingle('=PROMEDIO(A2:A4)', grid), '#DIV/0!');

  // RESTA: vacías directas -> 0; vacías en rango -> ignoradas
  assert.equal(evalSingle('=RESTA(A4;A1)', grid), '-10');
  assert.equal(evalSingle('=RESTA(A1:A5)', grid), '-10');

  // PRODUCTO, MIN, MAX
  assert.equal(evalSingle('=PRODUCTO(A1:A5)', grid), '200');
  assert.equal(evalSingle('=PRODUCTO(A2:A4)', grid), '0');
  assert.equal(evalSingle('=MIN(A2:A4)', grid), '0');
  assert.equal(evalSingle('=MAX(A2:A4)', grid), '0');
  assert.equal(evalSingle('=MIN(-5;-10;2)'), '-10');
  assert.equal(evalSingle('=MAX(-5;-10;2)'), '2');

  // ABS errores y valores
  assert.equal(evalSingle('=ABS(-12.5)'), '12.5');
  assert.equal(evalSingle('=ABS(1;2)'), '#ERROR!');

  // Precedencia de operadores y división por cero
  assert.equal(evalSingle('=2+3*4^2'), '50');
  assert.equal(evalSingle('=(2+3)*4'), '20');
  assert.equal(evalSingle('=10/0'), '#DIV/0!');
});

test('Dependencias encadenadas, ciclos y referencias inválidas', () => {
  const { results } = evaluateTableGrid(3, 3, [
    { row: 0, col: 0, text: '10' },                        // A1
    { row: 0, col: 1, text: '', formula: '=A1*2' },        // B1 = 20
    { row: 0, col: 2, text: '', formula: '=SUMA(A1:B1)' }, // C1 = 30
    { row: 1, col: 0, text: '', formula: '=B2+1' },        // A2 -> ciclo con B2
    { row: 1, col: 1, text: '', formula: '=A2+1' },        // B2 -> ciclo con A2
    { row: 2, col: 0, text: '', formula: '=Z99' },         // A3 -> fuera de tabla
  ]);

  assert.equal(results.get('0,1'), '20');
  assert.equal(results.get('0,2'), '30');
  assert.equal(results.get('1,0'), '#CIRCULAR!');
  assert.equal(results.get('1,1'), '#CIRCULAR!');
  assert.equal(results.get('2,0'), '#REF!');
});

test('Alias en inglés/español y catálogo de UI (10 funciones)', () => {
  assert.equal(evalSingle('=SUM(10;20)'), '30');
  assert.equal(evalSingle('=AVG(10;20)'), '15');
  assert.equal(evalSingle('=AVERAGE(10;20)'), '15');
  assert.equal(evalSingle('=SUB(20;5)'), '15');
  assert.equal(evalSingle('=PRODUCT(2;3)'), '6');
  assert.equal(evalSingle('=MUL(2;3)'), '6');
  assert.equal(evalSingle('=COUNT(1;2;3)'), '3');
  assert.equal(evalSingle('=ROUND(-1.5;0)'), '-2');
  assert.equal(evalSingle('=IF(2>1;10;20)'), '10');

  const names = FORMULA_FUNCTION_CATALOG.map((f) => f.name);
  assert.deepEqual(names, [
    'SUMA',
    'PROMEDIO',
    'RESTA',
    'PRODUCTO',
    'MIN',
    'MAX',
    'CONTAR',
    'ABS',
    'REDONDEAR',
    'SI',
    'HOY',
  ]);
});

test('Función =HOY([formato]) / =TODAY([formato]) y tokens de fecha', () => {
  const sampleDate = new Date(2026, 11, 5); // Sábado 5 de diciembre de 2026
  assert.equal(formatTodayDate(sampleDate), '05/12/2026');
  assert.equal(formatTodayDate(sampleDate, 'YYYY-MM-DD'), '2026-12-05');
  assert.equal(formatTodayDate(sampleDate, 'AAAA-MM-DD'), '2026-12-05');
  assert.equal(formatTodayDate(sampleDate, 'D de MMMM de YYYY'), '5 de diciembre de 2026');
  assert.equal(formatTodayDate(sampleDate, 'DDDD, DD MMM YY'), 'sábado, 05 dic 26');
  assert.equal(formatTodayDate(sampleDate, 'iso'), '2026-12-05');
  assert.equal(formatTodayDate(sampleDate, 'largo'), '5 de diciembre de 2026');

  const today = new Date();
  assert.equal(evalSingle('=HOY()'), formatTodayDate(today));
  assert.equal(evalSingle('=TODAY()'), formatTodayDate(today));
  assert.equal(evalSingle('=HOY("YYYY-MM-DD")'), formatTodayDate(today, 'YYYY-MM-DD'));
  assert.equal(evalSingle('=HOY("D de MMMM de YYYY")'), formatTodayDate(today, 'D de MMMM de YYYY'));
  assert.equal(evalSingle('=HOY("DD/MM/YYYY"; "extra")'), '#ERROR!');
});

test('Formatos numéricos internacionales en parseCellNumericValue', () => {
  assert.equal(parseCellNumericValue('$1,234.56'), 1234.56);
  assert.equal(parseCellNumericValue('€1.234,56'), 1234.56);
  assert.equal(parseCellNumericValue('12,5'), 12.5);
  assert.equal(parseCellNumericValue('(100)'), -100);
  assert.equal(parseCellNumericValue('15%'), 0.15);
  assert.equal(parseCellNumericValue('1,200'), 1200);
  assert.equal(parseCellNumericValue('1,200', { decimalSeparator: ',' }), 1.2);
  assert.equal(parseCellNumericValue('1.200', { decimalSeparator: ',' }), 1200);
  assert.equal(parseCellNumericValue('texto libre'), null);
});
