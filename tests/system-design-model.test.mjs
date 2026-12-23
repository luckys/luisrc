import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estimate } from '../public/assets/interactive/system-design/model.mjs'
import { estimate as estimateEn } from '../public/assets/interactive/system-design/en/model.mjs'
import { simulateQueue } from '../public/assets/interactive/system-design/queue-model.mjs'
import { simulateQueue as simulateQueueEn } from '../public/assets/interactive/system-design/en/queue-model.mjs'
import { flows } from '../public/assets/interactive/system-design/flows.mjs'
import { flows as flowsEn } from '../public/assets/interactive/system-design/en/flows.mjs'

test('calcula tráfico en pico y lecturas que llegan a la base de datos', () => {
  const result = estimate({ dailyRequests: 1_000_000, peakFactor: 5, readPercent: 90, hitPercent: 80 })
  assert.ok(Math.abs(result.peakRps - 57.87037037) < 1e-6)
  assert.ok(Math.abs(result.dbReads - 10.41666667) < 1e-6)
  assert.ok(Math.abs(result.dbWrites - 5.78703704) < 1e-6)
  assert.ok(Math.abs(result.cacheReads - 41.66666667) < 1e-6)
  assert.ok(Math.abs(result.dbTotalOps - 16.2037037) < 1e-6)
  assert.equal(result.dailyStorageMb, 50)
})

test('sin cache todas las lecturas llegan a la base de datos', () => {
  const result = estimate({ dailyRequests: 86400, peakFactor: 1, readPercent: 100, hitPercent: 0 })
  assert.equal(result.dbReads, 1)
  assert.equal(result.dbWrites, 0)
  assert.equal(result.cacheReads, 0)
  assert.equal(result.dailyStorageMb, 0)
})

test('rechaza valores fuera de rango y no finitos', () => {
  const base = { dailyRequests: 1, peakFactor: 1, readPercent: 90, hitPercent: 80 }
  for (const patch of [{ dailyRequests: -1 }, { peakFactor: 0 }, { hitPercent: 101 }, { readPercent: NaN }]) {
    assert.throws(() => estimate({ ...base, ...patch }), RangeError)
    assert.throws(() => estimateEn({ ...base, ...patch }), RangeError)
  }
})

test('la versión EN del modelo de capacidad coincide con la ES', () => {
  const input = { dailyRequests: 2_000_000, peakFactor: 4, readPercent: 50, hitPercent: 70 }
  assert.deepEqual(estimate(input), estimateEn(input))
})

test('simulador de cola: pico sostenido, estado estable, consumo cero y recuperación', () => {
  const sustained = simulateQueue({ arrivalRate: 150, capacityRate: 100, duration: 60, mode: 'sustained' })
  assert.equal(sustained.finalPending, 3000)
  assert.equal(sustained.peakPending, 3000)
  assert.equal(sustained.netRate, 50)
  assert.equal(sustained.oldestMessageAgeSeconds, 30)
  assert.equal(sustained.drainedAtSecond, null)
  assert.equal(sustained.points.length, 61)

  const steady = simulateQueue({ arrivalRate: 90, capacityRate: 100, duration: 60, mode: 'sustained' })
  assert.equal(steady.finalPending, 0)
  assert.equal(steady.oldestMessageAgeSeconds, 0)

  const stalled = simulateQueue({ arrivalRate: 100, capacityRate: 0, duration: 10, mode: 'sustained' })
  assert.equal(stalled.finalPending, 1000)
  assert.equal(stalled.oldestMessageAgeSeconds, Infinity)

  const burst = simulateQueue({
    arrivalRate: 200,
    capacityRate: 100,
    duration: 60,
    mode: 'burst',
    burstDuration: 30,
    postBurstRate: 40,
  })
  assert.equal(burst.peakPending, 3000)
  assert.equal(burst.finalPending, 1200)
  assert.equal(burst.drainedAtSecond, null)

  const drained = simulateQueue({
    arrivalRate: 150,
    capacityRate: 100,
    duration: 60,
    mode: 'burst',
    burstDuration: 20,
    postBurstRate: 50,
  })
  assert.equal(drained.peakPending, 1000)
  assert.equal(drained.finalPending, 0)
  assert.equal(drained.drainedAtSecond, 40)

  assert.deepEqual(sustained, simulateQueueEn({ arrivalRate: 150, capacityRate: 100, duration: 60, mode: 'sustained' }))
})

test('simulador de cola rechaza parámetros inválidos', () => {
  assert.throws(() => simulateQueue({ arrivalRate: -1, capacityRate: 100 }), RangeError)
  assert.throws(() => simulateQueue({ arrivalRate: 100, capacityRate: 100, mode: 'unknown' }), RangeError)
  assert.throws(() => simulateQueueEn({ arrivalRate: 100, capacityRate: 100, mode: 'burst', burstDuration: 90, duration: 60 }), RangeError)
})

test('todos los escenarios de flows ES y EN tienen nodos, aristas y pasos válidos', () => {
  const validKinds = new Set(['request', 'ok', 'warn', 'error'])
  assert.equal(Object.keys(flows).length, 5)
  assert.equal(Object.keys(flowsEn).length, 5)

  for (const catalog of [flows, flowsEn]) {
    for (const [name, flow] of Object.entries(catalog)) {
      const ids = new Set(flow.nodes.map((n) => n.id))
      assert.ok(flow.summary && flow.summary.length > 0, `Missing summary in ${name}`)
      assert.ok(flow.steps.length >= 5, `Expected >= 5 steps in ${name}`)
      for (const [a, b] of flow.edges) {
        assert.ok(ids.has(a) && ids.has(b), `Invalid edge ${a}->${b} in ${name}`)
      }
      for (const s of flow.steps) {
        assert.ok(ids.has(s.from), `Unknown from ${s.from} in ${name}`)
        assert.ok(ids.has(s.to), `Unknown to ${s.to} in ${name}`)
        assert.ok(s.label && s.detail, `Empty label/detail in ${name}`)
        assert.ok(validKinds.has(s.kind), `Invalid kind ${s.kind} in ${name}`)
        assert.ok(Array.isArray(s.state) && s.state.length > 0, `Missing state chips in ${name}`)
      }
    }
  }
})
