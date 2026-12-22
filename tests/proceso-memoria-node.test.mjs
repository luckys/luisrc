import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { delta } from '../public/assets/interactive/proceso-memoria-node/model.mjs';
const data = JSON.parse(await readFile(new URL('../public/assets/interactive/proceso-memoria-node/results.json', import.meta.url), 'utf8'));
test('las diferencias usan el antes y después archivados', () => {
  assert.equal(delta(data, 'rss'), 8388608);
  assert.equal(delta(data, 'arrayBuffers'), 8388624);
  assert.equal(delta(data, 'heapUsed'), 4544);
  assert.equal(delta(data, 'external'), 8388664);
});
test('no inventa una métrica ausente', () => assert.throws(() => delta(data, 'missing')));
