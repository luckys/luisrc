import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
test('el visor usa los mismos resultados que el experimento con interrupción de proceso', async () => {
  const child = spawnSync('python3', ['examples/cola-efecto-ack/demo.py'], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, timeout: 15000 });
  assert.equal(child.status, 0, child.stderr);
  const recorded = JSON.parse(await readFile(new URL('../public/assets/interactive/cola-efecto-ack/results.json', import.meta.url), 'utf8'));
  assert.deepEqual(JSON.parse(child.stdout), recorded);
  assert.equal(recorded.find(x => x.mode === 'naive').after_retry.total, 2);
  assert.equal(recorded.find(x => x.mode === 'inbox').after_retry.total, 1);
});
