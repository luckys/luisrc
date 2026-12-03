// Mismos cuatro puntos que scaling.py; solo covarianza diagonal.
export function analyze(scale) {
  if (!Number.isFinite(scale) || scale < 0.5 || scale > 4) throw new RangeError('invalid scale');
  const points = [[2, 0], [-2, 0], [0, scale], [0, -scale]];
  const n = points.length;
  const meanX = points.reduce((sum, [x]) => sum + x, 0) / n;
  const meanY = points.reduce((sum, [, y]) => sum + y, 0) / n;
  const vx = points.reduce((sum, [x]) => sum + (x - meanX) ** 2, 0) / (n - 1);
  const vy = points.reduce((sum, [, y]) => sum + (y - meanY) ** 2, 0) / (n - 1);
  const direction = Math.abs(vx - vy) <= 1e-12 * Math.max(vx, vy) ? 'tie' : (vx > vy ? 'x' : 'y');
  return { points, variance_x: vx, variance_y: vy, direction, retained: Math.max(vx, vy) / (vx + vy) };
}
