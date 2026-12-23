import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptsRequest, interpretResponse } from './model.mjs';

test('una petición antigua funciona con ambos servidores; la nueva solo con el actualizado', () => {
  for (const server of ['old', 'new']) assert.equal(acceptsRequest(server, 'pending'), true);
  assert.equal(acceptsRequest('old', 'refunded'), false);
  assert.equal(acceptsRequest('new', 'refunded'), true);
});
test('un cliente estricto rechaza un estado nuevo y uno tolerante no lo trata como pagado', () => {
  assert.deepEqual(interpretResponse('oldStrict', 'refunded'), { kind: 'rejected' });
  assert.deepEqual(interpretResponse('oldCautious', 'refunded'), { kind: 'unknown', raw: 'refunded' });
  assert.deepEqual(interpretResponse('new', 'refunded'), { kind: 'known', status: 'refunded' });
  assert.deepEqual(interpretResponse('oldCautious', 'paid'), { kind: 'known', status: 'paid' });
});
test('las versiones y tipos de entrada desconocidos no se aceptan silenciosamente', () => {
  assert.throws(() => acceptsRequest('bad', 'paid'));
  assert.throws(() => interpretResponse('bad', 'paid'));
  assert.deepEqual(interpretResponse('oldCautious', null), { kind: 'rejected' });
});
