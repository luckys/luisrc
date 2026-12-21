import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { experiment } from './experiment.mjs';

test('la mutación del array heredado afecta a ambas instancias', () => {
  const r = experiment();
  assert.deepEqual(r.shared, { ownBefore: false, sameArray: true, second: ['libro'] });
});
test('la asignación ordinaria sombrea sin modificar el array heredado', () => {
  const r = experiment();
  assert.deepEqual(r.shadow, { ownAfter: true, first: ['bolígrafo'], second: ['libro'] });
});
test('un campo de instancia evita compartir el array pero conserva el método común', () => {
  const r = experiment();
  assert.deepEqual(r.separate, { first: ['libro'], second: [], sameArray: false, sameMethod: true });
});
test('setter heredado y propiedad no escribible no se comportan como sombreado ordinario', () => {
  const r = experiment();
  assert.deepEqual(r.accessor, { calls: 1, receiverIsInstance: true, ownLines: false });
  assert.deepEqual(r.readonly, { throws: true, ownLines: false, value: 1 });
});
