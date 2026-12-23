import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('el visor usa el modelo probado', async () => {
  const source = await readFile(new URL('../examples/sesion-plazos-actividad/model.mjs', import.meta.url));
  const published = await readFile(new URL('../public/assets/interactive/sesion-plazos-actividad/model.mjs', import.meta.url));
  assert.deepEqual(published, source);
});
