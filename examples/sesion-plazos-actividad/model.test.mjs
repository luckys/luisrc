import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from './model.mjs';

test('la inactividad vence exactamente en el límite y no resucita', () => {
  const steps = simulate([{ at: 5, type: 'user' }, { at: 6, type: 'user' }]);
  assert.deepEqual(steps.map(x => x.reason), ['idle', 'idle']);
  assert.equal(steps[0].accepted, false);
});
test('la actividad no prolonga el límite absoluto', () => {
  const steps = simulate([3, 7, 11, 12].map(at => ({ at, type: 'user' })));
  assert.deepEqual(steps.map(x => x.accepted), [true, true, true, false]);
  assert.equal(steps.at(-1).reason, 'absolute');
});
test('la política determina si el tráfico de fondo cuenta como actividad', () => {
  const events = [{ at: 4, type: 'background' }, { at: 6, type: 'user' }];
  assert.equal(simulate(events, false).at(-1).accepted, false);
  assert.equal(simulate(events, true).at(-1).accepted, true);
});
test('eventos no ordenados, tipos desconocidos y valores inválidos se rechazan', () => {
  assert.throws(() => simulate([{ at: 3, type: 'user' }, { at: 2, type: 'user' }]));
  assert.throws(() => simulate([{ at: 1, type: 'other' }]));
  assert.throws(() => simulate([{ at: NaN, type: 'user' }]));
});
