// Controles deterministas: dos variables binarias, 100 filas y etiqueta XOR.
export function scenario(swaps) {
  if (!Number.isInteger(swaps) || swaps < 0 || swaps > 50) throw new RangeError('swaps debe ser entero entre 0 y 50');
  const counts = { '00': 50 - swaps, '01': swaps, '10': swaps, '11': 50 - swaps };
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  return {
    counts,
    total: n,
    xOnes: counts['10'] + counts['11'],
    yOnes: counts['01'] + counts['11'],
    equal: counts['00'] + counts['11'],
    correlation: 1 - swaps / 25,
    jointTV: swaps / 50,
    correctConstantZero: counts['00'] + counts['11'],
    accuracy: (counts['00'] + counts['11']) / n,
  };
}
