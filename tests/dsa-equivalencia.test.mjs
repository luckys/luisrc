import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
const capture = JSON.parse(await readFile(new URL('../public/assets/interactive/dsa-equivalencia/results.json', import.meta.url), 'utf8'));
test('una suma igual no implica resultados iguales', () => {
  const a = [1, 4], b = [2, 3];
  assert.equal(a.reduce((x, y) => x + y, 0), b.reduce((x, y) => x + y, 0));
  assert.notDeepEqual(a, b);
});
test('la captura registra las doce cargas y 2400 comparaciones', () => {
  assert.equal(capture.cases.length, 12);
  assert.equal(capture.cases.reduce((sum, item) => sum + item.queries, 0), 2400);
  assert.equal(capture.compared, 2400);
  assert.deepEqual([...new Set(capture.cases.map(item => item.n))], [1000, 5000, 20000]);
  assert.deepEqual([...new Set(capture.cases.map(item => item.pattern))], ['first', 'last', 'miss', 'mixed']);
});
