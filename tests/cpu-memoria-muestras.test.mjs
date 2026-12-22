import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { summarize } from '../public/assets/interactive/cpu-memoria-muestras/model.mjs';
const data = JSON.parse(await readFile(new URL('../public/assets/interactive/cpu-memoria-muestras/results.json', import.meta.url), 'utf8'));
test('la visualización conserva muestras y medianas archivadas', () => {
  const result = summarize(data);
  assert.equal(result.samples.length, 9);
  assert.equal(result.memoryMedian.toFixed(2), '8.36');
  assert.equal(result.fileMedian.toFixed(2), '11.85');
});
test('rechaza resultados inconsistentes', () => {
  const changed = structuredClone(data);
  changed.memory.samples[0].file_sum = -1;
  assert.throws(() => summarize(changed));
});
