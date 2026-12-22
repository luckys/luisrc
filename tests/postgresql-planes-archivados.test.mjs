import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { summarize } from '../public/assets/interactive/postgresql-planes-archivados/model.mjs';

const data = JSON.parse(await readFile(new URL('../public/assets/interactive/postgresql-planes-archivados/benchmark.json', import.meta.url), 'utf8'));
test('la visualización distingue la mediana del tiempo del plan guardado', () => {
  const a = summarize(data, 'without_index');
  const b = summarize(data, 'with_index');
  assert.deepEqual([a.estimated, a.actual, a.loops, a.median, a.savedPlanTime], [100, 100, 1, 5.211, 5.195]);
  assert.deepEqual([b.estimated, b.actual, b.loops, b.median, b.savedPlanTime], [100, 100, 1, 0.729, 0.505]);
});
test('se muestran los bloques del padre y del hijo sin sumarlos', () => {
  const a = summarize(data, 'without_index');
  const b = summarize(data, 'with_index');
  assert.deepEqual([a.hit, a.read, a.childHit], [1924, 0, null]);
  assert.deepEqual([b.hit, b.read, b.childHit], [102, 0, 2]);
});
test('rechaza una mediana que no coincide con las muestras', () => {
  const changed = structuredClone(data);
  changed.with_index.median_ms = 9;
  assert.throws(() => summarize(changed, 'with_index'));
});
