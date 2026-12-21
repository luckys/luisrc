import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const entry = fileURLToPath(new URL('../examples/node-esm-identidad/experiment.mjs', import.meta.url));
test('la URL identifica el componente; su dependencia sin query sigue compartida', () => {
  const child = spawnSync(process.execPath, [entry], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  const result = JSON.parse(child.stdout);
  assert.equal(result.aAgainSameNamespace, true);
  assert.equal(result.aAndBDifferentNamespace, true);
  assert.deepEqual(result.counters, { a: 1, sameA: 1, b: 0 });
  assert.equal(result.ticketInstanceOfA, true);
  assert.equal(result.ticketInstanceOfB, false);
  assert.equal(result.sameRegistry, true);
  assert.deepEqual(result.registrations, ['a', 'b']);
});
