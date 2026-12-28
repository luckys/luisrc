export const requests = [
  { id: 'A', start: -5, end: 2 },
  { id: 'B', start: 1, end: 3 },
  { id: 'C', start: 4, end: 8 },
  { id: 'D', start: 8, end: 13 },
]

export function analyze(items, start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
    throw new Error('La ventana debe tener inicio y fin finitos, con fin posterior al inicio.')
  if (!Array.isArray(items) || items.some(r => !Number.isFinite(r.start) || !Number.isFinite(r.end) || r.end <= r.start))
    throw new Error('Cada petición necesita tiempos finitos y una duración positiva.')
  const duration = end - start
  const contributions = items.map(r => ({ ...r, overlap: Math.max(0, Math.min(end, r.end) - Math.max(start, r.start)) }))
  const area = contributions.reduce((sum, r) => sum + r.overlap, 0)
  const completed = items.filter(r => r.end > start && r.end <= end)
  const meanDuration = completed.length ? completed.reduce((sum, r) => sum + r.end - r.start, 0) / completed.length : null
  const completionRate = completed.length / duration
  return { contributions, area, meanOccupancy: area / duration, completed: completed.length, completionRate, meanDuration,
    naiveProduct: meanDuration === null ? null : completionRate * meanDuration }
}
