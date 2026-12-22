import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
const data = JSON.parse(await readFile(new URL('../public/assets/interactive/node-workers-muestras/results.json', import.meta.url), 'utf8'));
test('la captura conserva tres ejecuciones y ambas respuestas', () => {
  assert.equal(data.samples.length, 3);
  for (const sample of data.samples) {
    assert.equal(sample.main.mode, 'main');
    assert.equal(sample.worker.mode, 'worker');
    for (const row of [sample.main, sample.worker]) {
      assert.equal(row.ping, 'pong');
      assert.ok(Number.isFinite(row.elapsedMs) && row.elapsedMs >= 0);
      assert.ok(Number.isInteger(row.iterations) && row.iterations > 0);
    }
  }
});
