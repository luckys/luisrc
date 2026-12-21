import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePairs, decideGate } from '../examples/rag-evaluacion/comparacion.mjs';
const result = (queryId, score) => ({ queryId, outcome: 'generated', validation: { valid: true }, score });
const gate = overrides => decideGate({ comparable: 2, aWins: 0, minimumPairs: 2, validRate: 1, minimumValidRate: 0.9, p95Ms: 200, maximumP95Ms: 300, ...overrides });

test('la validez técnica sin dos puntuaciones reales no produce un empate', () => {
  const actual = comparePairs([result('q1', undefined), result('q2', 0.8)], [result('q1', undefined), result('q2', 0.5)]);
  assert.deepEqual(actual.counts, { planned: 2, comparable: 1, unscored: 1, aWins: 1, bWins: 0, ties: 0 });
});
test('un resultado ausente, inválido o sin puntuación finita no es comparable', () => {
  const actual = comparePairs([result('q1', NaN), result('q2', 1), result('q3', 0.1)], [result('q1', 1), { ...result('q2', 1), validation: { valid: false } }]);
  assert.equal(actual.counts.unscored, 3);
  assert.equal(actual.counts.comparable, 0);
});
test('rechaza identificadores duplicados en lugar de reemplazarlos silenciosamente', () => {
  assert.throws(() => comparePairs([result('q1', 1), result('q1', 0)], []), /único/);
});
test('un gate no aprueba sin latencia, validez o pares evaluados', () => {
  assert.equal(gate({ p95Ms: null }).decision, 'insufficient_evidence');
  assert.equal(gate({ validRate: null }).decision, 'insufficient_evidence');
  assert.equal(gate({ comparable: 0 }).decision, 'insufficient_evidence');
  assert.equal(gate({}).decision, 'pass');
});
test('una barrera incumplida falla incluso si faltan otras mediciones', () => {
  assert.deepEqual(gate({ p95Ms: null, validRate: 0, comparable: 0 }), { decision: 'fail', reasons: ['contract_validity_below_floor'] });
  assert.throws(() => gate({ comparable: 0, aWins: 1 }), /inválidos/);
});
