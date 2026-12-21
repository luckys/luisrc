import { gzip } from 'node:zlib';
import { stat } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';

const compress = promisify(gzip);
const jobs = Number(process.argv[2] ?? 4);
if (!Number.isInteger(jobs) || jobs < 0 || jobs > 8) throw new RangeError('jobs debe ser un entero entre 0 y 8');
// El buffer se crea antes de cronometrar; todas las operaciones leen los mismos bytes.
const payload = Buffer.alloc(8 * 1024 * 1024, 97);
const start = performance.now();
const workloads = Array.from({ length: jobs }, () => compress(payload));
const probeStart = performance.now();
const fileProbe = stat(new URL(import.meta.url)).then(() => performance.now() - probeStart);
const timer = new Promise(resolve => setTimeout(() => resolve(performance.now() - start), 0));
const [statMs, timerMs, outputs] = await Promise.all([fileProbe, timer, Promise.all(workloads)]);
console.log(JSON.stringify({ node: process.version, uv: process.versions.uv, platform: process.platform, arch: process.arch, poolSize: process.env.UV_THREADPOOL_SIZE ?? 'default', jobs, payloadBytes: payload.length, statMs, timerMs, completed: outputs.length, elapsedMs: performance.now() - start }));
