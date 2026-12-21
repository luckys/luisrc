import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const probe = fileURLToPath(new URL('../examples/node-libuv-pool/probe.mjs', import.meta.url));
function run(jobs) { return spawnSync(process.execPath, [probe, String(jobs)], { env: { ...process.env, UV_THREADPOOL_SIZE: '1' }, encoding: 'utf8' }); }
test('la sonda completa ambas operaciones y devuelve tiempos no negativos', () => {
  for (const jobs of [0, 2]) {
    const child = run(jobs);
    assert.equal(child.status, 0, child.stderr);
    const result = JSON.parse(child.stdout);
    assert.equal(result.completed, jobs);
    assert.equal(result.poolSize, '1');
    assert.ok(result.statMs >= 0 && result.timerMs >= 0 && result.elapsedMs >= 0);
  }
});
test('la entrada fuera del límite se rechaza', () => { assert.notEqual(run(9).status, 0); });
