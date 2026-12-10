import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estimate } from '../public/assets/interactive/system-design/model.mjs'

test('calcula tráfico en pico y lecturas que llegan a la base de datos', () => {
  const result = estimate({ dailyRequests: 1_000_000, peakFactor: 5, readPercent: 90, hitPercent: 80 })
  assert.ok(Math.abs(result.peakRps - 57.87037037) < 1e-6)
  assert.ok(Math.abs(result.dbReads - 10.41666667) < 1e-6)
  assert.ok(Math.abs(result.dbWrites - 5.78703704) < 1e-6)
})

test('sin cache todas las lecturas llegan a la base de datos', () => {
  const result = estimate({ dailyRequests: 86400, peakFactor: 1, readPercent: 100, hitPercent: 0 })
  assert.equal(result.dbReads, 1)
  assert.equal(result.dbWrites, 0)
})

test('rechaza valores fuera de rango y no finitos', () => {
  const base = { dailyRequests: 1, peakFactor: 1, readPercent: 90, hitPercent: 80 }
  for (const patch of [{ dailyRequests: -1 }, { peakFactor: 0 }, { hitPercent: 101 }, { readPercent: NaN }]) {
    assert.throws(() => estimate({ ...base, ...patch }), RangeError)
  }
})
