import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { aggregate, data } from '../public/assets/interactive/rag-recall-agregacion/model.mjs';

test('la elección depende del denominador', () => {
  const a = aggregate(data.queries, 'A', data.k);
  const b = aggregate(data.queries, 'B', data.k);
  assert.equal(a.macro, 0.5); assert.equal(b.macro, 0.3);
  assert.equal(a.micro, 2 / 12); assert.equal(b.micro, 6 / 12);
  assert.equal(a.count, 2); assert.equal(a.skipped, 1);
});
test('gold vacío es indefinido y se informa, sin convertirse en cero', () => {
  const r = aggregate([data.queries[2]], 'A', 10);
  assert.equal(r.macro, null); assert.equal(r.micro, null); assert.equal(r.skipped, 1);
});
test('recuentos incoherentes y consultas duplicadas se rechazan', () => {
  assert.throws(() => aggregate([data.queries[0], data.queries[0]], 'A', 10));
  assert.throws(() => aggregate([{ id: 'q', relevant: 2, hits: { A: 3 } }], 'A', 10));
  assert.throws(() => aggregate(data.queries, 'C', 10));
});
