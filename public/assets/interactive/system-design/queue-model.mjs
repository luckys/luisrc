export function simulateQueue({
  arrivalRate,
  capacityRate,
  duration = 60,
  mode = 'sustained',
  burstDuration = 30,
  postBurstRate = 60,
}) {
  const nums = [arrivalRate, capacityRate, duration, burstDuration, postBurstRate]
  if (
    !nums.every(Number.isFinite) ||
    arrivalRate < 0 ||
    capacityRate < 0 ||
    duration <= 0 ||
    burstDuration < 0 ||
    (mode === 'burst' && burstDuration > duration) ||
    postBurstRate < 0 ||
    (mode !== 'sustained' && mode !== 'burst')
  ) {
    throw new RangeError('Parámetros de cola fuera de rango')
  }

  const points = [{ t: 0, pending: 0 }]
  let pending = 0
  let peakPending = 0
  let drainedAtSecond = null

  for (let t = 1; t <= duration; t += 1) {
    const rate = mode === 'burst' && t > burstDuration ? postBurstRate : arrivalRate
    const next = Math.max(0, pending + rate - capacityRate)
    if (pending > 0 && next === 0 && drainedAtSecond === null) {
      drainedAtSecond = t
    }
    pending = next
    if (pending > peakPending) peakPending = pending
    points.push({ t, pending })
  }

  const finalPending = pending
  const netRate = arrivalRate - capacityRate
  const postNetRate = mode === 'burst' ? postBurstRate - capacityRate : netRate
  const oldestMessageAgeSeconds =
    finalPending === 0 ? 0 : capacityRate === 0 ? Infinity : finalPending / capacityRate

  return {
    points,
    finalPending,
    peakPending,
    netRate,
    postNetRate,
    oldestMessageAgeSeconds,
    drainedAtSecond,
  }
}
