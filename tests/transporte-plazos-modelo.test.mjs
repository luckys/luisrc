import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { transport } from '../public/assets/interactive/computing-series/concepts.mjs';

test('la recuperación retrasa cuatro unidades posteriores y una llega justo al límite', () => {
  const rows = transport({ mode: 'ordered' });
  assert.deepEqual(rows.slice(1, 5).map(r => [r.id, r.delivered, r.deadline, r.late]), [
    [1, 160, 100, true], [2, 160, 120, true], [3, 160, 140, true], [4, 160, 160, false],
  ]);
  assert.equal(rows[5].delivered, 160);
});
test('una unidad perdida se cuenta aparte de las que llegan tarde', () => {
  const rows = transport({ mode: 'datagram', latency: 100, deadline: 80 });
  assert.equal(rows.filter(r => r.delivered === null).length, 1);
  assert.equal(rows.filter(r => r.delivered !== null && r.late).length, 5);
  assert.equal(rows.filter(r => r.delivered !== null && !r.late).length, 0);
});
