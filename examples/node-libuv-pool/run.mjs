import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const probe = fileURLToPath(new URL('./probe.mjs', import.meta.url));
for (const poolSize of [1, 4]) {
  for (const jobs of [0, 4]) {
    for (let sample = 1; sample <= 3; sample++) {
      const child = spawnSync(process.execPath, [probe, String(jobs)], { env: { ...process.env, UV_THREADPOOL_SIZE: String(poolSize) }, encoding: 'utf8' });
      if (child.status !== 0) throw new Error(child.stderr || `child exited ${child.status}`);
      console.log(JSON.stringify({ sample, ...JSON.parse(child.stdout) }));
    }
  }
}
