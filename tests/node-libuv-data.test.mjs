import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('el visor usa las mismas doce muestras archivadas que el experimento', async () => {
  const source = await readFile(new URL('../examples/node-libuv-pool/results.jsonl', import.meta.url), 'utf8');
  const published = await readFile(new URL('../public/assets/interactive/node-libuv-pool/results.jsonl', import.meta.url), 'utf8');
  assert.equal(published, source);
  const rows = source.trim().split('\n').map(JSON.parse);
  for (const pool of ['1', '4']) for (const jobs of [0, 4]) {
    const group = rows.filter(row => row.poolSize === pool && row.jobs === jobs);
    assert.equal(group.length, 3);
    assert.ok(group.every(row => row.completed === jobs && Number.isFinite(row.statMs) && Number.isFinite(row.timerMs)));
  }
});
