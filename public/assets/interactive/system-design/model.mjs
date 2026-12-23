export function estimate({ dailyRequests, peakFactor, readPercent, hitPercent }) {
  const values = [dailyRequests, peakFactor, readPercent, hitPercent]
  if (
    !values.every(Number.isFinite) ||
    dailyRequests < 0 ||
    peakFactor < 1 ||
    readPercent < 0 ||
    readPercent > 100 ||
    hitPercent < 0 ||
    hitPercent > 100
  ) {
    throw new RangeError('Valores fuera de rango')
  }
  const averageRps = dailyRequests / 86400
  const peakRps = averageRps * peakFactor
  const peakReads = (peakRps * readPercent) / 100
  const peakWrites = peakRps - peakReads
  const dbReads = peakReads * (1 - hitPercent / 100)
  const dbWrites = peakWrites
  const cacheReads = peakReads - dbReads
  const dbTotalOps = dbReads + dbWrites
  const cacheSavedPercent = peakReads === 0 ? 0 : (cacheReads / peakReads) * 100
  const dailyWrites = (dailyRequests * (100 - readPercent)) / 100
  const dailyStorageMb = (dailyWrites * 500) / 1_000_000

  return {
    averageRps,
    peakRps,
    peakReads,
    peakWrites,
    dbReads,
    dbWrites,
    cacheReads,
    dbTotalOps,
    cacheSavedPercent,
    dailyStorageMb,
  }
}
