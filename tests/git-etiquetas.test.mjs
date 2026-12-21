import test from 'node:test';
import assert from 'node:assert/strict';
import { stages } from '../public/assets/interactive/git-etiquetas/model.mjs';

test('la simulación distingue publicación y rechazo de mover la etiqueta', () => {
  assert.equal(stages.length, 4);
  assert.match(stages[1].remote, /sin etiquetas/);
  assert.match(stages[2].remote, /tag → A/);
  assert.match(stages[3].local, /→ B/);
  assert.match(stages[3].remote, /→ A/);
  assert.match(stages[3].note, /rechaza/);
});

test('los controles recorren los estados y se detienen en ambos extremos', async () => {
  const elements = Object.fromEntries(['previous', 'next', 'position', 'title', 'local', 'remote', 'note'].map(id => [id, {
    textContent: '', disabled: false, listeners: {},
    addEventListener(event, callback) { this.listeners[event] = callback; },
    click() { if (!this.disabled) this.listeners.click(); },
  }]));
  const originalDocument = globalThis.document;
  globalThis.document = { querySelector(selector) { return elements[selector.slice(1)]; } };
  try {
    await import('../public/assets/interactive/git-etiquetas/view.mjs');
    assert.equal(elements.position.textContent, '1 de 4');
    assert.equal(elements.previous.disabled, true);
    elements.next.click();
    elements.next.click();
    elements.next.click();
    assert.equal(elements.position.textContent, '4 de 4');
    assert.match(elements.remote.textContent, /→ A/);
    assert.equal(elements.next.disabled, true);
    elements.previous.click();
    assert.equal(elements.position.textContent, '3 de 4');
    assert.equal(elements.next.disabled, false);
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});
