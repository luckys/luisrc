import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { labels, parse } from '../public/assets/interactive/javascript-closures-medicion/model.mjs';
const data = JSON.parse(await readFile(new URL('../public/assets/interactive/javascript-closures-medicion/results.json', import.meta.url), 'utf8'));
test('la captura conserva cinco lecturas, no una garantía de GC', () => {
  assert.deepEqual(data.observations.map(x => x.label), labels);
  assert.ok(data.observations.every(x => Number.isFinite(x.heapMiB) && x.heapMiB >= 0));
  assert.equal(data.rows, 2000000);
});
test('rechaza lecturas ausentes o repetidas', () => {
  assert.throws(() => parse(''));
  const text = labels.map(label => `${label}: 1.0 MiB de heap usado`).join('\n');
  assert.equal(parse(text).length, 5);
  assert.throws(() => parse(`${text}\nInicio: 1.0 MiB de heap usado`));
});
