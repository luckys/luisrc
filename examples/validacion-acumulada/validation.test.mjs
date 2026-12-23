import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateOrder } from './validation.mjs';
import { createServer } from './server.mjs';

const valid = { quantity: 2, unitPriceMinor: 500, discountMinor: 100 };

test('accumulates independent problems without reflecting user data', () => {
  const result = validateOrder({ quantity: -1, unitPriceMinor: 'private-marker', discountMinor: -1, 'secret-field': 7 });
  assert.deepEqual(result.issues, [
    { field: 'quantity', code: 'out_of_range' },
    { field: 'unitPriceMinor', code: 'expected_integer' },
    { field: 'discountMinor', code: 'out_of_range' },
    { code: 'unknown_fields' },
  ]);
  assert.doesNotMatch(JSON.stringify(result), /private-marker|secret-field/);
});

test('checks dependent rule only after its inputs are valid', () => {
  assert.deepEqual(validateOrder({ ...valid, discountMinor: 1001 }).issues,
    [{ field: 'discountMinor', code: 'discount_exceeds_subtotal' }]);
  assert.deepEqual(validateOrder({ ...valid, quantity: null, discountMinor: 1001 }).issues,
    [{ field: 'quantity', code: 'expected_integer' }]);
  assert.equal(validateOrder(valid).ok, true);
  assert.deepEqual(validateOrder(null).issues, [{ code: 'expected_object' }]);
});

async function withServer(fn, validate) {
  const server = createServer(validate);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { await fn(`http://127.0.0.1:${server.address().port}/order`); }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
const post = (url, body) => fetch(url, { method: 'POST', body });

test('HTTP maps validation, malformed JSON, size and success', async () => {
  await withServer(async url => {
    let response = await post(url, JSON.stringify({ ...valid, quantity: -1, unitPriceMinor: 'private-marker' }));
    assert.equal(response.status, 400);
    assert.match(response.headers.get('content-type'), /^application\/problem\+json/);
    let text = await response.text();
    assert.doesNotMatch(text, /private-marker/);
    assert.equal(JSON.parse(text).errors.length, 2);
    response = await post(url, '{');
    assert.equal(response.status, 400);
    assert.equal((await response.json()).errors[0].code, 'invalid_json');
    response = await post(url, 'x'.repeat(4097));
    assert.equal(response.status, 413);
    response = await post(url, JSON.stringify(valid));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { totalMinor: 900 });
  });
});

test('unexpected exceptions never expose their message', async () => {
  await withServer(async url => {
    const response = await post(url, JSON.stringify(valid));
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /private-marker/);
  }, () => { throw new Error('private-marker'); });
});
