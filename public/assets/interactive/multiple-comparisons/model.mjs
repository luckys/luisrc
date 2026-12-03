export function familyError(count, alpha, dependence, adjusted) {
  if (!Number.isInteger(count) || count < 1 || count > 100 || !Number.isFinite(alpha) || alpha <= 0 || alpha >= 1 || !['independent', 'identical'].includes(dependence)) throw new RangeError('invalid parameters');
  const threshold = adjusted ? alpha / count : alpha;
  return dependence === 'identical' ? threshold : -Math.expm1(count * Math.log1p(-threshold));
}
