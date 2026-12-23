import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assess } from '../public/assets/interactive/api-contrato-significado/model.mjs';
test('la adición depende de la política del consumidor', () => {
  assert.equal(assess('baseline', true).fieldsAccepted, true);
  assert.equal(assess('added', true).fieldsAccepted, false);
  assert.equal(assess('added', false).fieldsAccepted, true);
});
test('un entero aceptado no demuestra que ambos interpreten la misma unidad', () => {
  assert.deepEqual(assess('wrongUnit', false), {
    fieldsAccepted: true, producerCents: 125000, consumerCents: 1250, sameMeaning: false,
  });
  assert.equal(assess('baseline', false).sameMeaning, true);
});
