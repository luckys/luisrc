import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { simulate } from '../public/assets/interactive/ml-cache-etapas/model.mjs';
test('la simulación coincide con el laboratorio Python para el cambio de datos', () => {
  const child = spawnSync('python3', ['examples/ml-cache-etapas/cache.py'], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  for (const item of JSON.parse(child.stdout)) assert.deepEqual(simulate(item.policy, 'data'), item.after_source_change);
});
test('cambios de configuración o versión invalidan solo la clave completa', () => {
  for (const change of ['factor', 'version']) {
    assert.equal(simulate('path_only', change).reused, true);
    assert.equal(simulate('declared_inputs', change).reused, false);
  }
  assert.equal(simulate('declared_inputs', 'none').reused, true);
});
