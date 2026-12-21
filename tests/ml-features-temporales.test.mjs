import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { selectFeature } from '../public/assets/interactive/ml-features-temporales/model.mjs';
test('la simulación usa los mismos datos del laboratorio SQLite y reproduce sus elecciones', async () => {
  const source = await readFile(new URL('../examples/ml-features-temporales/cases.json', import.meta.url), 'utf8');
  const published = await readFile(new URL('../public/assets/interactive/ml-features-temporales/cases.json', import.meta.url), 'utf8');
  assert.equal(published, source);
  const data = JSON.parse(source);
  assert.deepEqual(data.decisions.map(d => selectFeature(data, d, true)?.id ?? null), [1, 4, null, 5, null]);
  assert.deepEqual(data.decisions.map(d => selectFeature(data, d, false)?.id ?? null), [3, 4, null, 5, null]);
});
