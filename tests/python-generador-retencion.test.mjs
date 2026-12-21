import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
test('la captura del visor registra ambos recorridos y reproduce la ejecución en la misma versión', async () => {
  const child = spawnSync('python3', ['examples/python-generador-retencion/retention.py'], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(child.status, 0, child.stderr);
  const archived = JSON.parse(await readFile(new URL('../public/assets/interactive/python-generador-retencion/results.json', import.meta.url), 'utf8'));
  const current = JSON.parse(child.stdout);
  assert.equal(archived.scenarios.length, 2);
  if (current.implementation === archived.implementation && current.python === archived.python) {
    assert.deepEqual(current, archived);
  }
  assert.ok(current.scenarios.every(row => row.suspended.alive));
});
