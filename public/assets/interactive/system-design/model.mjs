export function estimate({ dailyRequests, peakFactor, readPercent, hitPercent }) {
  const values = [dailyRequests, peakFactor, readPercent, hitPercent]
  if (!values.every(Number.isFinite) || dailyRequests < 0 || peakFactor < 1 || readPercent < 0 || readPercent > 100 || hitPercent < 0 || hitPercent > 100) {
    throw new RangeError('Valores fuera de rango')
  }
  const averageRps = dailyRequests / 86400
  const peakRps = averageRps * peakFactor
  const peakReads = peakRps * readPercent / 100
  const peakWrites = peakRps - peakReads
  return { averageRps, peakRps, peakReads, peakWrites, dbReads: peakReads * (1 - hitPercent / 100), dbWrites: peakWrites }
}
