export function evaluate(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError('entradas no finitas');
  const u1 = x * x + y, u2 = x * y;
  const jacobian = [[2 * x, 1], [y, x]];
  const outer = [2 * u1, 3];
  const gradient = [outer[0] * jacobian[0][0] + outer[1] * jacobian[1][0],
    outer[0] * jacobian[0][1] + outer[1] * jacobian[1][1]];
  return { intermediate: [u1, u2], loss: u1 * u1 + 3 * u2, jacobian, outer, gradient };
}
