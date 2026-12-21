import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
test('el visor muestra los valores calculados por los controles de contexto', async () => {
  const child = spawnSync('python3', ['examples/python-contexto-tareas/context_demo.py'], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(child.status, 0, child.stderr);
  const archived = JSON.parse(await readFile(new URL('../public/assets/interactive/python-contexto-tareas/results.json', import.meta.url), 'utf8'));
  assert.deepEqual(JSON.parse(child.stdout), archived);
});
