// Solo para grafos de objetos literales, arrays y valores primitivos de esta demo.
function freezeDto(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) freezeDto(child, seen);
  return Object.freeze(value);
}

export function simulate(strategy) {
  if (!['shallow', 'separate', 'deep'].includes(strategy)) throw new TypeError('Estrategia desconocida');
  const nested = { limit: 2 };
  const source = { retry: nested, alias: nested };
  source.self = source;
  const first = structuredClone(source);
  if (strategy === 'shallow') Object.freeze(first);
  if (strategy === 'deep') freezeDto(first);
  const secondSnapshot = strategy === 'separate' ? structuredClone(source) : first;
  const aliasPreserved = first.retry === first.alias;
  const cyclePreserved = first.self === first;
  let firstError = false;
  try { first.retry.limit = 99; } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    firstError = true;
  }
  return { source: source.retry.limit, firstError, second: secondSnapshot.retry.limit, history: first.retry.limit, aliasPreserved, cyclePreserved };
}
