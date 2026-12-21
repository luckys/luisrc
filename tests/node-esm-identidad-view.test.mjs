import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
test('la captura del visor conserva los resultados funcionales del experimento', async () => {
  const child = spawnSync(process.execPath, ['examples/node-esm-identidad/experiment.mjs'], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  const recorded = JSON.parse(await readFile(new URL('../public/assets/interactive/node-esm-identidad/results.json', import.meta.url), 'utf8'));
  const current = JSON.parse(child.stdout);
  const { node: ignoredRecorded, ...recordedValues } = recorded;
  const { node: ignoredCurrent, ...currentValues } = current;
  assert.deepEqual(currentValues, recordedValues);
});
