import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { allocate } from '../public/assets/interactive/reparto-unidades/model.mjs';
const recipients = weights => weights.map((weight, i) => ({ id: String(i), weight: BigInt(weight) }));
const values = rows => rows.map(row => row.units);

test('reparte céntimos iguales y desempata por orden', () => {
  assert.deepEqual(values(allocate(100n, recipients([1, 1, 1]))), [34n, 33n, 33n]);
  assert.deepEqual(values(allocate(2n, recipients([1, 1, 1]))), [1n, 1n, 0n]);
});
test('reparte por pesos y admite cero', () => {
  assert.deepEqual(values(allocate(101n, recipients([2, 3, 5]))), [20n, 30n, 51n]);
  assert.deepEqual(values(allocate(0n, recipients([0, 1]))), [0n, 0n]);
});
test('conserva la suma y cada parte es suelo o techo de su cuota', () => {
  for (let total = 0n; total < 100n; total++) {
    const weights = [0n, 2n, 3n, 5n];
    const amounts = values(allocate(total, recipients(weights)));
    assert.equal(amounts.reduce((a, b) => a + b, 0n), total);
    amounts.forEach((value, i) => {
      const num = total * weights[i], floor = num / 10n;
      assert.ok(value === floor || (num % 10n !== 0n && value === floor + 1n));
    });
  }
});
test('rechaza negativos, suma nula e identificadores duplicados', () => {
  assert.throws(() => allocate(-1n, recipients([1])));
  assert.throws(() => allocate(1n, recipients([0, 0])));
  assert.throws(() => allocate(1n, [{ id: 'a', weight: 1n }, { id: 'a', weight: 1n }]));
});
