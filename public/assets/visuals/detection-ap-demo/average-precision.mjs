// outcomes: TP/FP flags already sorted by descending score for one class and IoU threshold.
export function averagePrecision101(outcomes, groundTruthCount) {
  if (!Array.isArray(outcomes) || outcomes.some(value => typeof value !== 'boolean')
      || !Number.isSafeInteger(groundTruthCount) || groundTruthCount < 0
      || outcomes.filter(Boolean).length > groundTruthCount) {
    throw new TypeError('invalid outcomes or number of references');
  }
  if (groundTruthCount === 0) return {curve: [], ap: null};
  let tp = 0;
  const curve = outcomes.map((match, i) => {
    if (match) tp++;
    return {recall: tp / groundTruthCount, precision: tp / (i + 1)};
  });
  let sum = 0;
  for (let i = 0; i <= 100; i++) {
    const target = i / 100;
    let best = 0;
    for (const point of curve) if (point.recall >= target) best = Math.max(best, point.precision);
    sum += best;
  }
  return {curve, ap: sum / 101};
}
