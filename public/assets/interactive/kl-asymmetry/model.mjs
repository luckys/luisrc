function distribution(values) {
  if (!values.length || values.some(x => !Number.isFinite(x) || x < 0 || x > 1) || Math.abs(values.reduce((a, b) => a + b, 0) - 1) > 1e-12) throw new RangeError('invalid distribution');
}
export function kl(p, q) {
  distribution(p); distribution(q);
  if (p.length !== q.length) throw new RangeError('different dimensions');
  let total = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] === 0) continue;
    if (q[i] === 0) return Infinity;
    total += p[i] * (Math.log(p[i]) - Math.log(q[i]));
  }
  return total;
}
export function example(epsilon) {
  if (!Number.isFinite(epsilon) || epsilon < 0 || epsilon > 0.5) throw new RangeError('invalid epsilon');
  const p = [0.5, 0.5], q = [1 - epsilon, epsilon];
  return { forward: kl(p, q), reverse: kl(q, p) };
}
