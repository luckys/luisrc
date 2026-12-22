import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { selectTrace } from '../public/assets/interactive/navegador-traza/model.mjs';
const trace = JSON.parse(await readFile(new URL('../public/assets/interactive/navegador-traza/browser.json', import.meta.url), 'utf8'));
test('la visualización usa los tiempos y el orden archivados', () => {
  const navigation = selectTrace(trace, 'navigation');
  const interaction = selectTrace(trace, 'interaction');
  assert.deepEqual(navigation.map(e => e.name), ['module', 'microtask', 'DOMContentLoaded', 'fetch:response']);
  assert.ok(navigation.every((event, i) => i === 0 || event.time >= navigation[i-1].time));
  assert.ok(interaction[0].time < interaction[1].time && interaction[1].time < interaction[2].time);
  assert.ok(Math.abs((interaction[1].time - interaction[0].time) - 80) < 0.01);
  assert.equal(trace.longTasks[0].duration, 81);
});
test('un evento ausente o duplicado se rechaza', () => {
  assert.throws(() => selectTrace({ events: [] }, 'interaction'));
  assert.throws(() => selectTrace({ events: [...trace.events, trace.events[0]] }, 'navigation'));
});
