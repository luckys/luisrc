import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
test('el visor usa el resultado calculado por el simulador', async () => {
  const child = spawnSync('python3', ['examples/workflow-replay/replay.py'], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(child.status, 0, child.stderr);
  const recorded = JSON.parse(await readFile(new URL('../public/assets/interactive/workflow-replay/results.json', import.meta.url), 'utf8'));
  assert.deepEqual(JSON.parse(child.stdout), recorded);
  assert.equal(recorded.replay_activity_calls, 0);
  assert.equal(recorded.unrecorded_branch, 'mismatch');
});
