import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { experiment } from './experiment.mjs';

test('la cola crece cuando se ignora la señal', async () => {
  assert.deepEqual(await experiment(false), { peak: 2621440, signals: 40, received: 2621440 });
});
test('esperar drain limita la acumulación de este productor, no al umbral', async () => {
  assert.deepEqual(await experiment(true), { peak: 65536, signals: 40, received: 2621440 });
});
