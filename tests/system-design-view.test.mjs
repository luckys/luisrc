import { test } from 'node:test'
import assert from 'node:assert/strict'

test('la calculadora actualiza las cifras y rechaza entradas inválidas', async () => {
  const nodes = new Map()
  for (const id of ['#error', '#output', '#average', '#peak-result', '#db-reads', '#db-writes']) {
    nodes.set(id, { textContent: '', hidden: false })
  }
  for (const [id, value] of [['#daily', '1000000'], ['#peak', '5'], ['#reads', '90'], ['#hit', '80']]) nodes.set(id, { value })
  const callbacks = {}
  const form = { valid: true, checkValidity() { return this.valid }, addEventListener(name, callback) { callbacks[name] = callback } }
  nodes.set('#controls', form)
  globalThis.document = { querySelector(selector) { return nodes.get(selector) } }
  try {
    await import('../public/assets/interactive/system-design/app.mjs')
    assert.equal(nodes.get('#peak-result').textContent, '57,87')
    assert.equal(nodes.get('#db-reads').textContent, '10,42')
    nodes.get('#hit').value = '0'
    callbacks.input()
    assert.equal(nodes.get('#db-reads').textContent, '52,08')
    form.valid = false
    callbacks.input()
    assert.equal(nodes.get('#output').hidden, true)
    assert.match(nodes.get('#error').textContent, /límites/)
  } finally {
    delete globalThis.document
  }
})
