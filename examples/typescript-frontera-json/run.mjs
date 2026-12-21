import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const temp = mkdtempSync(join(tmpdir(), 'ts-frontera-'));
try {
  const tsc = resolve('node_modules/.bin/tsc');
  const typescript = execFileSync(tsc, ['--version'], { encoding: 'utf8' }).trim();
  execFileSync(tsc, ['examples/typescript-frontera-json/boundary.mts', '--strict', '--noEmitOnError', '--target', 'ES2022', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--skipLibCheck', '--outDir', temp]);
  const lab = await import(pathToFileURL(join(temp, 'boundary.mjs')).href);
  const user = { id: '42', token: 'simulado', profile: { displayName: 'Ada', internalNote: 'interna' } };
  console.log(JSON.stringify({ node: process.version, typescript, results: Object.fromEntries(['narrow', 'shallow', 'project'].map(key => [key, JSON.parse(JSON.stringify(lab[key](user)))])) }, null, 2));
} finally { rmSync(temp, { recursive: true, force: true }); }
