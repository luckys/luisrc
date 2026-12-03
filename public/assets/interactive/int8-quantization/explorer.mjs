// The controls use binary-exact steps, so ties can be demonstrated reliably.
export function roundEven(n) {
  const lower = Math.floor(n), fraction = n - lower;
  if (fraction < 0.5) return lower;
  if (fraction > 0.5) return lower + 1;
  return lower % 2 === 0 ? lower : lower + 1;
}

export function quantize(value, scale) {
  if (!Number.isFinite(value) || !Number.isFinite(scale) || scale <= 0) throw new RangeError('Invalid input');
  const raw = roundEven(value / scale);
  const q = Math.max(-128, Math.min(127, raw));
  const reconstructed = scale * q;
  return {q, reconstructed, error: reconstructed - value, saturated: raw !== q};
}
