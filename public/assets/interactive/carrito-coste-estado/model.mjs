// Contadores lógicos de Cart.add del laboratorio: no son tiempos ni accesos de hardware.
export function counts(n) {
  if (!Number.isInteger(n) || n < 0 || n > 10000) throw new RangeError('n fuera del modelo');
  const size = BigInt(n);
  return {
    individualChecks: size,
    candidateEntriesChecked: size * (size + 1n) / 2n,
    candidateEntriesSummed: size * (size + 1n) / 2n,
    priorEntriesCopied: size * (size - 1n) / 2n,
  };
}
