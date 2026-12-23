import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trace, unexpectedProblem } from './experiment.mjs';

test('una reserva seguida de versión antigua y falta de stock produce estados distintos', () => {
  const steps = trace();
  assert.deepEqual(steps.map(step => step.status), [200, 409, 409]);
  assert.equal(steps[1].problem.code, 'version_conflict');
  assert.equal(steps[2].problem.code, 'out_of_stock');
  assert.notEqual(steps[1].problem.type, steps[2].problem.type);
  assert.deepEqual(steps.map(step => step.stock), [1, 1, 1]);
  assert.deepEqual(steps.map(step => step.version), [2, 2, 2]);
});
test('el adaptador no devuelve el mensaje de una excepción inesperada', () => {
  const result = unexpectedProblem();
  assert.equal(result.status, 500);
  assert.equal(result.code, 'internal_error');
  assert.doesNotMatch(JSON.stringify(result), /secret-marker/);
});
