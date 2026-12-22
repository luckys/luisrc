import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import os from 'node:os';
const lab = process.argv[2];
if (!lab) throw new Error('Uso: node run.mjs RUTA_AL_PAQUETE_NODE_WORKER_RESPONSIVENESS');
const samples = [];
for (let i = 0; i < 3; i++) {
  const lines = execFileSync(process.execPath, ['probe.mjs'], { cwd: resolve(lab), encoding: 'utf8', timeout: 10000 }).trim().split(/\r?\n/).map(JSON.parse);
  if (lines.length !== 2 || lines[0].mode !== 'main' || lines[1].mode !== 'worker' || lines.some(x => x.ping !== 'pong' || !Number.isFinite(x.elapsedMs) || x.elapsedMs < 0 || !Number.isInteger(x.iterations) || x.iterations < 1)) throw new Error('Resultado inesperado del experimento');
  samples.push({ main: lines[0], worker: lines[1] });
}
console.log(JSON.stringify({ node: process.version, kernel: os.release(), samples }, null, 2));
