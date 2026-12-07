import { test } from 'node:test';
import assert from 'node:assert/strict';

test('la interfaz actualiza los conteos y oculta resultados inválidos', async () => {
  const nodes = new Map();
  for (const id of ['error', 'output', 'sem-tasks', 'sem-active', 'sem-waiting', 'queue-tasks', 'queue-active', 'queue-queued', 'queue-held', 'queue-remaining', 'status']) {
    nodes.set(`#${id}`, { textContent: '', hidden: false });
  }
  const callbacks = {};
  const form = {
    total: { value: '1000' }, workers: { value: '4' }, capacity: { value: '8' }, valid: true,
    checkValidity() { return this.valid; },
    addEventListener(name, callback) { callbacks[name] = callback; }
  };
  nodes.set('#controls', form);
  globalThis.document = { querySelector(selector) { return nodes.get(selector); } };
  try {
    await import('../public/assets/interactive/python-admission/explorer.mjs');
    assert.equal(nodes.get('#sem-tasks').textContent, '1000');
    assert.equal(nodes.get('#queue-queued').textContent, '8');
    assert.equal(nodes.get('#queue-remaining').textContent, '987');
    form.total.value = '3';
    callbacks.input();
    assert.equal(nodes.get('#queue-active').textContent, '3');
    assert.equal(nodes.get('#queue-held').textContent, '0');
    form.valid = false;
    callbacks.input();
    assert.equal(nodes.get('#output').hidden, true);
    assert.match(nodes.get('#error').textContent, /enteros/);
  } finally {
    delete globalThis.document;
  }
});
