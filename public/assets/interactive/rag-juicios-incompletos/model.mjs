export const rankings = { A: ['a1', 'a2', 'a3'], B: ['b1', 'b2', 'b3'] };
export const judgments = {
  initial: { a1: true, a2: true, a3: false },
  expanded: { a1: true, a2: true, a3: false, b1: true, b2: true, b3: true },
};

export function evaluate(ranking, labels, k) {
  if (!Number.isInteger(k) || k < 1 || !Array.isArray(ranking) || ranking.length < k) throw new TypeError('Lista o k inválido');
  const top = ranking.slice(0, k);
  if (new Set(top).size !== top.length || top.some(id => typeof id !== 'string' || !id)) throw new TypeError('IDs inválidos o duplicados');
  let relevant = 0, irrelevant = 0, unjudged = 0;
  for (const id of top) {
    if (!Object.hasOwn(labels, id)) unjudged++;
    else if (labels[id] === true) relevant++;
    else if (labels[id] === false) irrelevant++;
    else throw new TypeError('Juicio inválido');
  }
  const judged = relevant + irrelevant;
  return { relevant, irrelevant, unjudged, judged, judgedFraction: judged / k,
           pessimistic: relevant / k, optimistic: (relevant + unjudged) / k,
           judgedOnly: judged ? relevant / judged : null };
}
