export const data = {
  k: 10,
  queries: [
    { id: 'Q1', relevant: 2, hits: { A: 2, B: 0 } },
    { id: 'Q2', relevant: 10, hits: { A: 0, B: 6 } },
    { id: 'Q3', relevant: 0, hits: { A: 0, B: 0 } },
  ],
};

export function aggregate(queries, system, k) {
  if (!Number.isInteger(k) || k < 1 || !Array.isArray(queries) || !queries.length) throw new TypeError('Entrada inválida');
  const ids = new Set();
  let hits = 0, relevant = 0, sum = 0, count = 0, skipped = 0;
  for (const q of queries) {
    if (typeof q.id !== 'string' || !q.id || ids.has(q.id)) throw new TypeError('ID inválido o duplicado');
    ids.add(q.id);
    const h = q.hits?.[system];
    if (!Number.isInteger(q.relevant) || q.relevant < 0 || !Number.isInteger(h) || h < 0 || h > q.relevant || h > k) throw new TypeError('Recuentos inválidos');
    if (q.relevant === 0) { skipped++; continue; }
    hits += h; relevant += q.relevant; sum += h / q.relevant; count++;
  }
  return { macro: count ? sum / count : null, micro: relevant ? hits / relevant : null, count, skipped, hits, relevant };
}
