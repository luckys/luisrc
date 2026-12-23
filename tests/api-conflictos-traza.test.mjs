import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { trace } from '../examples/api-conflictos-traza/experiment.mjs';
test('la traza del visor corresponde al código del laboratorio', async () => {
  const stored = JSON.parse(await readFile(new URL('../public/assets/interactive/api-conflictos-traza/results.json', import.meta.url), 'utf8'));
  assert.deepEqual(stored, trace());
});
