import test from 'node:test'
import assert from 'node:assert/strict'
import { timeline } from '../public/assets/interactive/guardias-aislamiento/model.mjs'

test('la simulación conserva el mismo prefijo y distingue los desenlaces', () => {
  const repeatable = timeline('repeatable')
  const serializable = timeline('serializable')
  assert.deepEqual(repeatable.slice(0, -1), serializable.slice(0, -1))
  assert.deepEqual(repeatable.map(step => step.active), [2, 2, 2, 1, 0])
  assert.deepEqual(serializable.map(step => step.active), [2, 2, 2, 1, 1])
  assert.throws(() => timeline('desconocido'))
})
