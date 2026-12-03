export function trajectory(rate, steps) {
  if (!Number.isFinite(rate) || rate < 0 || rate > 0.03 || !Number.isInteger(steps) || steps < 0 || steps > 50) throw new RangeError('invalid input');
  let x = 2, y = 2;
  const path = [];
  for (let step = 0; step <= steps; step++) {
    path.push({ step, x, y, loss: 0.5 * (x * x + 100 * y * y) });
    [x, y] = [x - rate * x, y - rate * 100 * y];
  }
  return path;
}
