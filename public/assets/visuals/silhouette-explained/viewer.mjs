const points = [0, 1, 2, 8, 9, 10];
function mean(xs) { return xs.reduce((sum, value) => sum + value, 0) / xs.length; }
export function calculate(move) {
  const labels = ['A', 'A', move ? 'B' : 'A', 'B', 'B', 'B'];
  const rows = points.map((point, i) => {
    const own = points.filter((_, j) => i !== j && labels[j] === labels[i]).map(other => Math.abs(point - other));
    const other = points.filter((_, j) => labels[j] !== labels[i]).map(other => Math.abs(point - other));
    const a = mean(own), b = mean(other);
    return { point, label: labels[i], a, b, score: (b - a) / Math.max(a, b) };
  });
  return { rows, average: mean(rows.map(row => row.score)) };
}
if (typeof document !== 'undefined') {
  const select = document.querySelector('#partition');
  function update() {
    const result = calculate(select.value === 'moved');
    document.querySelector('#mean').textContent = result.average.toFixed(3);
    document.querySelector('#rows').innerHTML = result.rows.map(row => `<tr><th scope="row">${row.point}</th><td>${row.label}</td><td>${row.a.toFixed(2)}</td><td>${row.b.toFixed(2)}</td><td>${row.score.toFixed(3)}</td></tr>`).join('');
  }
  select.addEventListener('change', update);
  update();
}
