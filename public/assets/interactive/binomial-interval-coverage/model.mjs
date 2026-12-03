const Z = 1.959963984540054;
const N = 10;
export function wilson(k) {
  if (!Number.isInteger(k) || k < 0 || k > N) throw new RangeError('invalid count');
  const p = k / N, z2 = Z * Z, denominator = 1 + z2 / N;
  const center = (p + z2 / (2 * N)) / denominator;
  const half = Z * Math.sqrt(p * (1 - p) / N + z2 / (4 * N * N)) / denominator;
  return [k === 0 ? 0 : Math.max(0, center - half), k === N ? 1 : Math.min(1, center + half)];
}
function choose(n, k) {
  let result = 1;
  for (let i = 1; i <= k; i++) result = result * (n - i + 1) / i;
  return result;
}
export function coverage(p) {
  if (!Number.isFinite(p) || p < 0 || p > 1) throw new RangeError('invalid probability');
  let total = 0;
  for (let k = 0; k <= N; k++) {
    const [low, high] = wilson(k);
    if (low <= p && p <= high) total += choose(N, k) * p ** k * (1 - p) ** (N - k);
  }
  return total;
}
