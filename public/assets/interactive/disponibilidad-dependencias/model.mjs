// Ventanas ilustrativas: dos dependencias requeridas por cada operación.
export function calculate(total, failuresA, failuresB, overlap) {
  for (const n of [total, failuresA, failuresB, overlap])
    if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Se requieren enteros no negativos')
  if (total === 0 || failuresA > total || failuresB > total ||
      overlap > Math.min(failuresA, failuresB) || overlap < Math.max(0, failuresA + failuresB - total))
    throw new RangeError('Intersección imposible')
  const failed = failuresA + failuresB - overlap
  return { failed, success: total - failed, fraction: (total - failed) / total,
    independent: (1 - failuresA / total) * (1 - failuresB / total) }
}
