import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { selectTrace, scenarioLabels } from '../public/assets/interactive/node-queue-order/logic.mjs';
const capture=JSON.parse(await readFile(new URL('../public/assets/interactive/node-queue-order/capture.json',import.meta.url),'utf8'));
test('captured traces distinguish direct ESM in Node 26.13 and 26.14',()=>{
 assert.deepEqual(selectTrace(capture,'v26.13.1','esm_entry').entryOrder,['microtask','promise','nextTick']);
 assert.deepEqual(selectTrace(capture,'v26.14.0','esm_entry').entryOrder,['nextTick','microtask','promise']);
 assert.deepEqual(selectTrace(capture,'v26.15.1','esm_dynamic').entryOrder,['microtask','promise','nextTick']);
});
test('all 30 traces have nine distinct valid steps and invalid selections fail',()=>{
 assert.equal(capture.versions.length,6);
 for(const row of capture.versions)for(const scenario of Object.keys(scenarioLabels))assert.equal(selectTrace(capture,row.runtime.node,scenario).steps.length,9);
 assert.throws(()=>selectTrace(capture,'v0','esm_entry'),RangeError);
 assert.throws(()=>selectTrace(capture,'v26.15.1','unknown'),RangeError);
 assert.throws(()=>selectTrace({versions:[{runtime:{node:'v1'},scenarios:{esm_entry:Array(9).fill('entry:nextTick')}}]},'v1','esm_entry'),RangeError);
});
