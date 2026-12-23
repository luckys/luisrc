import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runScenario } from './experiment.mjs';

test('una escritura obsoleta sin condición sobrescribe el cambio anterior', async () => {
  const result = await runScenario(false);
  assert.deepEqual(result.statuses, [200, 200]);
  assert.deepEqual(result.final, { label: 'Original', amountMinor: 1500 });
});
test('la condición obsoleta rechaza la escritura y permite resolverla tras releer', async () => {
  const result = await runScenario(true);
  assert.deepEqual(result.statuses, [200, 412, 200]);
  assert.deepEqual(result.afterConflict, { label: 'Urgente', amountMinor: 1000 });
  assert.deepEqual(result.final, { label: 'Urgente', amountMinor: 1500 });
});
