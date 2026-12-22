import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { parse } from '../../public/assets/interactive/javascript-closures-medicion/model.mjs';

const lab = process.argv[2];
if (!lab) throw new Error('Uso: node run.mjs RUTA_AL_PAQUETE_JAVASCRIPT_RUNTIME');
const stdout = execFileSync(process.execPath, ['--expose-gc', 'memory.mjs'], { cwd: resolve(lab), encoding: 'utf8', timeout: 30000 });
if (!stdout.includes('Longitud accesible: 2000000') || !stdout.includes('Longitud copiada: 2000000')) throw new Error('Resultados funcionales inesperados');
console.log(JSON.stringify({ node: process.version, observations: parse(stdout), rows: 2000000 }, null, 2));
