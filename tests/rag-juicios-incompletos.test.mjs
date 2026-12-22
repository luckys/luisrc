import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { rankings, judgments, evaluate } from '../public/assets/interactive/rag-juicios-incompletos/model.mjs';

test('la falta de juicios se conserva y no se confunde con irrelevancia', () => {
  const a = evaluate(rankings.A, judgments.initial, 3);
  const b = evaluate(rankings.B, judgments.initial, 3);
  assert.equal(a.pessimistic, 2 / 3);
  assert.deepEqual([b.judgedFraction, b.pessimistic, b.optimistic, b.judgedOnly], [0, 0, 1, null]);
});
test('ampliar juicios cambia el resultado para este conjunto inventado', () => {
  const a = evaluate(rankings.A, judgments.expanded, 3);
  const b = evaluate(rankings.B, judgments.expanded, 3);
  assert.ok(b.pessimistic > a.pessimistic);
  assert.equal(b.judgedFraction, 1);
});
test('rechaza duplicados, juicios inválidos y listas cortas', () => {
  assert.throws(() => evaluate(['x', 'x'], {}, 2));
  assert.throws(() => evaluate(['x'], { x: null }, 1));
  assert.throws(() => evaluate(['x'], {}, 3));
});
