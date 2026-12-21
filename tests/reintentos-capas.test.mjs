import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../public/assets/interactive/reintentos-capas/model.mjs';
test('en el peor caso secuencial los intentos se multiplican', () => {
  assert.deepEqual(simulate([3, 3, 3]), { counts: [3, 9, 27], backendCalls: 27, maxPossible: 27 });
  assert.deepEqual(simulate([2, 4, 3]).counts, [2, 8, 24]);
  assert.equal(simulate([1, 1, 1]).backendCalls, 1);
});
test('un límite por solicitud restringe las llamadas inferiores y permite cero', () => {
  assert.equal(simulate([3, 3, 3], 5).backendCalls, 5);
  assert.equal(simulate([3, 3, 3], 0).backendCalls, 0);
  assert.equal(simulate([2, 2, 2], 100).backendCalls, 8);
});
test('rechaza entradas fuera de la simulación', () => {
  for (const levels of [[], [0], [1.5], Array(6).fill(1)]) assert.throws(() => simulate(levels), RangeError);
  assert.throws(() => simulate([3], -1), RangeError);
});
