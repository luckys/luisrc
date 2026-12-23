import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname

test('la calculadora actualiza las cifras y rechaza entradas inválidas', async () => {
  const nodes = new Map()
  for (const id of ['#error', '#output', '#average', '#peak-result', '#db-reads', '#db-writes']) {
    nodes.set(id, { textContent: '', hidden: false })
  }
  for (const [id, value] of [
    ['#daily', '1000000'],
    ['#peak', '5'],
    ['#reads', '90'],
    ['#hit', '80'],
  ]) {
    nodes.set(id, { value })
  }
  const callbacks = {}
  const form = {
    valid: true,
    checkValidity() {
      return this.valid
    },
    addEventListener(name, callback) {
      callbacks[name] = callback
    },
  }
  nodes.set('#controls', form)
  globalThis.document = {
    querySelector(selector) {
      return nodes.get(selector)
    },
  }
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

test('los posts ES y EN referencian SVGs e iframes existentes con dimensiones y accesibilidad válidas', () => {
  const posts = [
    { path: 'src/content/posts/es/system-design-fundamentos-guia-practica.md', lang: 'es' },
    { path: 'src/content/posts/en/system-design-practical-foundations.md', lang: 'en' },
  ]

  for (const post of posts) {
    const md = readFileSync(join(ROOT, post.path), 'utf8')

    // Check every SVG <img> reference
    const imgMatches = [...md.matchAll(/<img\s+src="(\/assets\/visuals\/system-design\/[^"]+\.svg)"[^>]*width="(\d+)"\s+height="(\d+)"/g)]
    assert.equal(imgMatches.length, 12, `Expected 12 SVG embeds in ${post.path}`)

    for (const [, src, w, h] of imgMatches) {
      const diskPath = join(ROOT, 'public', src)
      assert.ok(existsSync(diskPath), `Missing SVG on disk: ${diskPath}`)
      const svg = readFileSync(diskPath, 'utf8')
      const vb = svg.match(/viewBox="0 0 (\d+) (\d+)"/)
      assert.ok(vb, `Missing viewBox in ${src}`)
      assert.equal(w, vb[1], `Width mismatch in ${post.path} for ${src}`)
      assert.equal(h, vb[2], `Height mismatch in ${post.path} for ${src}`)
      assert.ok(svg.includes('role="img"') && svg.includes('<title'), `Missing accessibility title in ${src}`)
    }

    // Check every interactive <iframe> reference
    const iframeMatches = [...md.matchAll(/<iframe\s+src="(\/assets\/interactive\/system-design\/[^"]+\.html)"/g)]
    assert.equal(iframeMatches.length, 4, `Expected 4 interactive iframes in ${post.path}`)

    for (const [, src] of iframeMatches) {
      const diskPath = join(ROOT, 'public', src)
      assert.ok(existsSync(diskPath), `Missing interactive HTML on disk: ${diskPath}`)
      const html = readFileSync(diskPath, 'utf8')
      assert.ok(html.includes(`<html lang="${post.lang}">`), `Expected lang="${post.lang}" in ${src}`)
      const h1Count = (html.match(/<h1[\s>]/g) || []).length
      assert.ok(h1Count <= 1, `Expected <= 1 <h1> in ${src}, got ${h1Count}`)
    }
  }
})
