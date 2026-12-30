import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { percentile, summarize, selectStage, sharedScale } from '../public/assets/interactive/paysafe-load/logic.mjs';
const data=JSON.parse(await readFile(new URL('../public/assets/interactive/paysafe-load/capture.json',import.meta.url),'utf8'));
test('captured stage agrees with published p95 and preserves all samples',()=>{
 const s=summarize(selectStage(data,12,1),15);
 assert.equal(s.total,120);assert.equal(s.other,0);assert.equal(+s.p95.toFixed(2),40.03);
 assert.equal(data.stages.reduce((n,stage)=>n+stage.samples.length,0),1080);
 assert.ok(sharedScale(data)>=Math.max(...data.stages.flatMap(stage=>stage.samples.map(s=>s.ms))));
});
test('nearest rank and threshold count only successful creations',()=>{
 const stage={elapsed_ms:10,samples:[{ms:1,outcome:'created'},{ms:10,outcome:'created'},{ms:2,outcome:'error'}]};
 const s=summarize(stage,2);assert.equal(s.p50,1);assert.equal(s.p95,10);assert.equal(s.below,1);assert.equal(s.other,1);
 assert.throws(()=>summarize(stage,-1),RangeError);assert.throws(()=>percentile([],0.5),RangeError);
 assert.throws(()=>selectStage(data,99,1),RangeError);
});

test('viewer loads local capture and updates controls without external services',async()=>{
 const {runInNewContext}=await import('node:vm');
 const html=await readFile(new URL('../public/assets/interactive/paysafe-load/explorer.html',import.meta.url),'utf8');
 const match=html.match(/<script type="module">([\s\S]*?)<\/script>/);assert.ok(match);
 const elements=new Map();
 for(const id of ['concurrency','repetition','threshold','summary','graph-desc','xmax','cdf','limit','count','percentiles','below','throughput']) {
  elements.set(id,{textContent:'',value:'',valueAsNumber:NaN,attributes:{},listeners:{},setAttribute(key,value){this.attributes[key]=String(value);},addEventListener(event,fn){this.listeners[event]=fn;}});
 }
 elements.get('concurrency').value='4';elements.get('repetition').value='1';elements.get('threshold').valueAsNumber=15;
 const source=match[1].replace("import {selectStage,sharedScale,summarize} from './logic.mjs';",'');
 const {selectStage,sharedScale,summarize}=await import('../public/assets/interactive/paysafe-load/logic.mjs');
 const sandbox={document:{querySelector(selector){return elements.get(selector.slice(1));}},fetch:async(url)=>{assert.equal(url,'./capture.json');return {ok:true,json:async()=>data};},selectStage,sharedScale,summarize,Intl,Number,Math};
 await runInNewContext(`(async()=>{${source}\n})()`,sandbox);
 assert.match(elements.get('summary').textContent,/Concurrencia 4, repetición 1/);
 assert.equal(elements.get('cdf').attributes.points.split(' ').length,120);
 elements.get('concurrency').value='12';elements.get('concurrency').listeners.input();
 assert.match(elements.get('summary').textContent,/Concurrencia 12, repetición 1/);
 assert.match(elements.get('percentiles').textContent,/40,03/);
 elements.get('threshold').valueAsNumber=-1;elements.get('threshold').listeners.input();
 assert.match(elements.get('summary').textContent,/umbral igual o mayor/);
});
