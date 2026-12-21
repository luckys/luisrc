// Simula igualdad de entradas declaradas; no implementa SHA-256 ni persistencia.
export function simulate(policy, change) {
  const first = { path: 'data.csv', snapshot: [1, 2], factor: 2, codeVersion: 'v1' };
  const next = structuredClone(first);
  if (change === 'data') next.snapshot = [1, 3];
  else if (change === 'factor') next.factor = 3;
  else if (change === 'version') next.codeVersion = 'v2';
  else if (change !== 'none') throw new Error('Cambio desconocido');
  const identity = item => policy === 'path_only' ? JSON.stringify([item.path]) :
    policy === 'declared_inputs' ? JSON.stringify([item.snapshot, item.factor, item.codeVersion]) : null;
  const firstKey = identity(first), nextKey = identity(next);
  if (firstKey === null) throw new Error('Política desconocida');
  const reused = firstKey === nextKey;
  const firstOutput = first.snapshot.map(n => n * first.factor);
  return { reused, output: reused ? firstOutput : next.snapshot.map(n => n * next.factor) };
}
