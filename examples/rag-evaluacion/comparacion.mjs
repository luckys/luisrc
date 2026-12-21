function indexByQuery(records) {
  const result = new Map();
  for (const record of records) {
    if (typeof record.queryId !== 'string' || record.queryId.trim() === '' || result.has(record.queryId)) {
      throw new Error('Cada registro necesita un queryId único y no vacío');
    }
    result.set(record.queryId, record);
  }
  return result;
}

function scored(record) {
  return record?.outcome === 'generated' && record.validation?.valid === true &&
    Number.isFinite(record.score) && record.score >= 0 && record.score <= 1;
}

// La escala [0,1] es una decisión de este ejemplo, no una propiedad de todos los jueces.
export function comparePairs(aRecords, bRecords) {
  const a = indexByQuery(aRecords);
  const b = indexByQuery(bRecords);
  const ids = [...new Set([...a.keys(), ...b.keys()])].sort();
  const counts = { planned: ids.length, comparable: 0, unscored: 0, aWins: 0, bWins: 0, ties: 0 };
  const rows = ids.map(queryId => {
    const left = a.get(queryId);
    const right = b.get(queryId);
    if (!scored(left) || !scored(right)) {
      counts.unscored++;
      return { queryId, outcome: 'unscored' };
    }
    counts.comparable++;
    const outcome = left.score > right.score ? 'aWins' : left.score < right.score ? 'bWins' : 'ties';
    counts[outcome]++;
    return { queryId, outcome };
  });
  return { counts, rows };
}

export function decideGate({ comparable, aWins, minimumPairs, validRate, minimumValidRate, p95Ms, maximumP95Ms }) {
  if (!Number.isInteger(comparable) || comparable < 0 || !Number.isInteger(aWins) || aWins < 0 || aWins > comparable ||
      !Number.isInteger(minimumPairs) || minimumPairs < 1 ||
      !Number.isFinite(minimumValidRate) || minimumValidRate < 0 || minimumValidRate > 1 ||
      !Number.isFinite(maximumP95Ms) || maximumP95Ms < 0) throw new Error('Umbrales o recuentos inválidos');
  const hasRate = Number.isFinite(validRate) && validRate >= 0 && validRate <= 1;
  const hasLatency = Number.isFinite(p95Ms) && p95Ms >= 0;
  const failures = [];
  if (hasRate && validRate < minimumValidRate) failures.push('contract_validity_below_floor');
  if (hasLatency && p95Ms > maximumP95Ms) failures.push('latency_above_budget');
  if (aWins > 0) failures.push('paired_regression');
  if (failures.length) return { decision: 'fail', reasons: failures };
  const missing = [];
  if (!hasRate) missing.push('missing_valid_rate');
  if (!hasLatency) missing.push('missing_latency');
  if (comparable < minimumPairs) missing.push('too_few_scored_pairs');
  return missing.length ? { decision: 'insufficient_evidence', reasons: missing } : { decision: 'pass', reasons: [] };
}
