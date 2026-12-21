import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { run } from './experiment.mjs';

test('una secuencia completa repartida entre fragmentos se reconstruye', async () => {
  for (const mode of ['replace', 'fatal']) assert.deepEqual(await run('complete', mode), { output: 'A€', error: null });
});
test('el final incompleto reemplaza o falla durante la finalización', async () => {
  assert.deepEqual(await run('truncated', 'replace'), { output: 'A�', error: null });
  assert.deepEqual(await run('truncated', 'fatal'), { output: 'A', error: 'TypeError' });
});
test('un byte inválido falla sin deshacer el prefijo ya entregado', async () => {
  assert.deepEqual(await run('invalid', 'replace'), { output: 'A�B', error: null });
  assert.deepEqual(await run('invalid', 'fatal'), { output: 'A', error: 'TypeError' });
});
