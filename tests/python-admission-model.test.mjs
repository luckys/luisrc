import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapshot } from '../public/assets/interactive/python-admission/model.mjs';

test('la instantánea del ejemplo separa tareas, cola y trabajo no admitido', () => {
  assert.deepEqual(snapshot(1000, 4, 8), {
    semaphore: { tasks: 1000, active: 4, waiting: 996 },
    queue: { tasks: 5, active: 4, queued: 8, held: 1, remaining: 987, producerWaiting: true }
  });
});

test('con pocos elementos no hay productor bloqueado', () => {
  const { queue } = snapshot(3, 4, 8);
  assert.deepEqual(queue, { tasks: 5, active: 3, queued: 0, held: 0, remaining: 0, producerWaiting: false });
});

test('rechaza valores no enteros o fuera de rango', () => {
  for (const args of [[-1, 4, 8], [10, 0, 8], [10, 4, 0], [1.5, 4, 8]]) {
    assert.throws(() => snapshot(...args), RangeError);
  }
});

test('la instantánea conserva todos los elementos en múltiples configuraciones', () => {
  for (const total of [0, 1, 4, 5, 12, 13, 1000]) {
    for (const workers of [1, 4, 8]) {
      for (const capacity of [1, 8]) {
        const { semaphore, queue } = snapshot(total, workers, capacity);
        assert.equal(semaphore.active + semaphore.waiting, total);
        assert.equal(queue.active + queue.queued + queue.held + queue.remaining, total);
        assert.ok(queue.active <= workers);
        assert.ok(queue.queued <= capacity);
      }
    }
  }
});
