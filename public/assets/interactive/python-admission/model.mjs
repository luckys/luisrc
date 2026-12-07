// Instantánea conceptual: trabajadores retenidos y productor que espera al llenar la cola.
export function snapshot(total, workers, capacity) {
  if (![total, workers, capacity].every(Number.isSafeInteger) || total < 0 || workers < 1 || capacity < 1) {
    throw new RangeError('Se requieren enteros: total no negativo y límites positivos');
  }
  const active = Math.min(total, workers);
  const queued = Math.min(capacity, total - active);
  const held = total > active + queued ? 1 : 0;
  return {
    semaphore: { tasks: total, active, waiting: total - active },
    queue: { tasks: workers + 1, active, queued, held,
      remaining: total - active - queued - held, producerWaiting: held === 1 }
  };
}
