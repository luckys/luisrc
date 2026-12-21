import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { simulate } from './snapshot.mjs';

test('una sola copia congelada superficialmente comparte los objetos anidados', () => {
  const r = simulate('shallow');
  assert.deepEqual(r, { source: 2, firstError: false, second: 99, history: 99, aliasPreserved: true, cyclePreserved: true });
});
test('una copia por suscriptor evita contaminar al siguiente, no el historial propio', () => {
  const r = simulate('separate');
  assert.deepEqual(r, { source: 2, firstError: false, second: 2, history: 99, aliasPreserved: true, cyclePreserved: true });
});
test('congelación recursiva de este DTO preserva valor y soporta ciclos', () => {
  const r = simulate('deep');
  assert.deepEqual(r, { source: 2, firstError: true, second: 2, history: 2, aliasPreserved: true, cyclePreserved: true });
});
