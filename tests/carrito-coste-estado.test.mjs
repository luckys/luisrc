import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { counts } from '../public/assets/interactive/carrito-coste-estado/model.mjs';

test('la suma de tamaños coincide con el recorrido paso a paso', () => {
  for (let n = 0; n <= 50; n++) {
    let checked = 0n, copied = 0n;
    for (let size = 1n; size <= BigInt(n); size++) { checked += size; copied += size - 1n; }
    assert.deepEqual(counts(n), { individualChecks: BigInt(n), candidateEntriesChecked: checked, candidateEntriesSummed: checked, priorEntriesCopied: copied });
  }
});
test('el modelo rechaza tamaños fuera de su contrato', () => {
  assert.throws(() => counts(-1)); assert.throws(() => counts(1.5)); assert.throws(() => counts(10001));
});
