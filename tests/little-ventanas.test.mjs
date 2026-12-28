import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, requests } from '../public/assets/interactive/little-ventanas/model.mjs'

test('la ventana recorta estancias sin confundirlas con duración de las finalizadas', () => {
  const result = analyze(requests, 0, 10)
  assert.deepEqual(result.contributions.map(r => r.overlap), [2, 2, 4, 2])
  assert.equal(result.area, 10)
  assert.equal(result.meanOccupancy, 1)
  assert.equal(result.completed, 3)
  assert.equal(result.completionRate, 0.3)
  assert.equal(result.meanDuration, 13 / 3)
  assert.ok(Math.abs(result.naiveProduct - 1.3) < 1e-12)
})

test('ventana sin finalizaciones, intervalos adyacentes y entradas inválidas', () => {
  const noCompletions = analyze(requests, 10, 11)
  assert.equal(noCompletions.meanOccupancy, 1)
  assert.equal(noCompletions.naiveProduct, null)
  assert.equal(analyze([{ start: 0, end: 1 }, { start: 1, end: 2 }], 1, 2).area, 1)
  assert.throws(() => analyze(requests, 1, 1))
  assert.throws(() => analyze([{ start: 2, end: 1 }], 0, 3))
  assert.throws(() => analyze(requests, NaN, 3))
})
