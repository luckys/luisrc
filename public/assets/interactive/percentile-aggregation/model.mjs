export function calculate(lastA) {
  if (![10, 1000].includes(lastA)) throw new RangeError('invalid scenario');
  const a = [...Array(19).fill(10), lastA];
  const b = [...Array(18).fill(10), 100, 1000];
  const nearest = rows => [...rows].sort((x, y) => x - y)[Math.ceil(0.95 * rows.length) - 1];
  const all = [...a, ...b];
  const counts = [all.filter(x => x <= 10).length, all.filter(x => x > 10 && x <= 100).length, all.filter(x => x > 100).length];
  return { local_a: nearest(a), local_b: nearest(b), global: nearest(all), average: (nearest(a) + nearest(b)) / 2, counts };
}
