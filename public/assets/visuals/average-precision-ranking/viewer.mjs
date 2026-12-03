export function calculate(mode) {
  const labels = mode === 'reordered' ? [1, 1, 0, 0, 1] : [1, 0, 1, 0, 1];
  const scores = [0.9, 0.8, 0.7, 0.6, 0.5], positives = 3;
  let tp = 0, lastRecall = 0, lastPrecision = 1, ap = 0, trapezoid = 0;
  const points = labels.map((label, i) => {
    tp += label;
    const precision = tp / (i + 1), recall = tp / positives, delta = recall - lastRecall;
    ap += delta * precision;
    trapezoid += delta * (lastPrecision + precision) / 2;
    lastRecall = recall; lastPrecision = precision;
    return { threshold: scores[i], tp, count: i + 1, precision, recall };
  });
  return { points, ap, trapezoid };
}
if (typeof document !== 'undefined') {
  const select = document.querySelector('#ranking');
  const xy = (r, p) => `${50 + 340 * r},${220 - 180 * p}`;
  function update() {
    const result = calculate(select.value), path = [xy(0, 1)], step = [xy(0, 1)];
    let previousRecall = 0;
    for (const point of result.points) {
      path.push(xy(point.recall, point.precision));
      step.push(xy(previousRecall, point.precision), xy(point.recall, point.precision));
      previousRecall = point.recall;
    }
    document.querySelector('#line').setAttribute('points', path.join(' '));
    document.querySelector('#steps').setAttribute('points', step.join(' '));
    document.querySelector('#ap').textContent = result.ap.toFixed(3);
    document.querySelector('#area').textContent = result.trapezoid.toFixed(3);
    document.querySelector('#rows').innerHTML = result.points.map(p => `<tr><th scope="row">${p.threshold.toFixed(1)}</th><td>${p.tp}</td><td>${p.count}</td><td>${p.precision.toFixed(3)}</td><td>${p.recall.toFixed(3)}</td></tr>`).join('');
  }
  select.addEventListener('change', update);
  update();
}
