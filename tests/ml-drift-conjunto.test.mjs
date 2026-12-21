import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from '../public/assets/interactive/ml-drift-conjunto/model.mjs';
test('la relación cambia mientras las dos distribuciones individuales permanecen fijas', () => {
  for (let k = 0; k <= 50; k++) {
    const result = scenario(k);
    assert.equal(result.total, 100);
    assert.equal(result.xOnes, 50);
    assert.equal(result.yOnes, 50);
    assert.equal(result.equal, 100 - 2 * k);
    assert.equal(result.correctConstantZero, 100 - 2 * k);
    assert.equal(result.jointTV, k / 50);
  }
  assert.deepEqual(scenario(0).counts, { '00': 50, '01': 0, '10': 0, '11': 50 });
  assert.deepEqual(scenario(50).counts, { '00': 0, '01': 50, '10': 50, '11': 0 });
  assert.equal(scenario(50).accuracy, 0);
});
test('rechaza valores fuera de la simulación discreta', () => {
  for (const input of [-1, 51, 0.5, NaN]) assert.throws(() => scenario(input), RangeError);
});
