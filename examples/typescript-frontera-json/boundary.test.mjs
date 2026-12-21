import { test, before, after } from 'node:test';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

let temp, lab;
before(async () => {
  temp = mkdtempSync(join(tmpdir(), 'ts-frontera-'));
  execFileSync(resolve('node_modules/.bin/tsc'), ['examples/typescript-frontera-json/boundary.mts', '--strict', '--noEmitOnError', '--target', 'ES2022', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--skipLibCheck', '--outDir', temp], { stdio: 'pipe' });
  lab = await import(pathToFileURL(join(temp, 'boundary.mjs')).href);
});
after(() => { if (temp) rmSync(temp, { recursive: true, force: true }); });
const user = () => ({ id: '42', token: 'simulado', profile: { displayName: 'Ada', internalNote: 'interna' } });
test('la anotación estrecha deja intactas propiedades de la raíz y anidadas', () => {
  const original = user();
  assert.equal(lab.narrow(original), original);
  assert.deepEqual(JSON.parse(JSON.stringify(lab.narrow(original))), original);
});
test('reconstruir solo la raíz deja pasar propiedades anidadas', () => {
  const original = user();
  assert.deepEqual(JSON.parse(JSON.stringify(lab.shallow(original))), { id: '42', profile: original.profile });
});
test('proyección explícita en ambos niveles conserva solo los campos previstos', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(lab.project(user()))), { id: '42', profile: { displayName: 'Ada' } });
});
