import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
test('la visualización conserva los valores calculados por las consultas SQLite', async () => {
  const child = spawnSync('python3', ['examples/sql-antijoin-null/query.py'], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(child.status, 0, child.stderr);
  const captured = JSON.parse(await readFile(new URL('../public/assets/interactive/sql-antijoin-null/results.json', import.meta.url), 'utf8'));
  const current = JSON.parse(child.stdout);
  // La versión de SQLite puede variar; las filas son el contrato comprobado.
  assert.deepEqual(current.scenarios, captured.scenarios);
  assert.equal(captured.scenarios.null_on_right.find(r => r.name === 'Beto').not_in, null);
  assert.equal(captured.scenarios.empty_right.find(r => r.name === 'Sin clave').not_in, 1);
});
