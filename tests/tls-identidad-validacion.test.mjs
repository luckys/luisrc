import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { cases } from '../public/assets/interactive/tls-identidad-validacion/model.mjs';
const data = JSON.parse(await readFile(new URL('../public/assets/interactive/tls-identidad-validacion/results.json', import.meta.url), 'utf8'));
test('la visualización conserva las tres decisiones registradas', () => {
  assert.deepEqual(cases(data).map(item => item.outcome), ['DEPTH_ZERO_SELF_SIGNED_CERT', 'ERR_TLS_CERT_ALTNAME_INVALID', 'autorizada']);
});
test('rechaza capturas incompletas', () => assert.throws(() => cases({ tls: {} })));
