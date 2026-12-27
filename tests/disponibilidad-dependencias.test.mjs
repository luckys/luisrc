import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../public/assets/interactive/disponibilidad-dependencias/model.mjs'

test('la unión cuenta una sola vez los fallos coincidentes', () => {
  assert.equal(calculate(1000, 10, 10, 0).success, 980)
  assert.equal(calculate(1000, 10, 10, 10).success, 990)
  assert.equal(calculate(1000, 10, 10, 5).success, 985)
  assert.equal(calculate(1000, 10, 10, 0).independent, 0.9801)
})
test('rechaza intersecciones imposibles', () => {
  assert.throws(() => calculate(1000, 10, 10, 11))
  assert.throws(() => calculate(10, 8, 8, 0))
  assert.throws(() => calculate(0, 0, 0, 0))
})
