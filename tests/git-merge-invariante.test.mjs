import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';

test('una fusión textual limpia puede romper una invariante', () => {
  const output = execFileSync('bash', ['examples/git-merge-invariante/run.sh'], { encoding: 'utf8', timeout: 10000 });
  const r = JSON.parse(output);
  assert.deepEqual(r, { branches_valid: true, merge_clean: true, merged_min: 8, merged_max: 5, merged_valid: false, repaired_max: 12, repaired_valid: true, merge_parents: 2 });
});
